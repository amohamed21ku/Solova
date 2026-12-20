import argon2 from "argon2";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  blankPriceSection,
  editorPayload,
  editorToDocInput,
  editorToSections,
  missingTranslations,
  parseAmount,
  parsePasted,
  type SalesEditorState,
  toPreset,
  toPriceTable,
  toTextBlock,
  withContent,
  withLines,
  withStarter,
  writeText,
} from "~/components/documents/editor/model";
import { STARTERS, starterContent } from "~/lib/documents/blocks";
import { builtinFor } from "~/lib/documents/builtin-templates";
import { labelsFor } from "~/lib/documents/i18n";
import { renderDocument } from "~/lib/documents/render";
import { type DocSection, resolveOptions } from "~/lib/documents/types";
import { buildDocumentContext, totalsView } from "~/lib/documents/view-model";
import { appRouter } from "~/server/api/root";
import { createCallerFactory } from "~/server/api/trpc";
import { ensureDefaultTemplates } from "~/server/services/documents/load";

import { testDb, truncateAll } from "./helpers";

vi.mock("~/server/auth", () => ({ auth: async () => null, getCurrentUser: async () => null }));

const createCaller = createCallerFactory(appRouter);

async function admin() {
  const user = await testDb.user.create({
    data: {
      email: "owner",
      displayName: "Owner",
      role: "ADMIN",
      passwordHash: await argon2.hash("not-used-123"),
    },
  });
  return createCaller({
    db: testDb,
    headers: new Headers(),
    session: { user: { id: user.id }, expires: new Date(Date.now() + 3600_000).toISOString() },
  });
}

const blank = (over: Partial<SalesEditorState> = {}): SalesEditorState => ({
  companyId: "00000000-0000-4000-8000-000000000000",
  contactId: null,
  projectId: null,
  contractId: null,
  issueDate: "2026-12-01",
  validUntil: "2026-12-31",
  dueDate: "",
  currencyCode: "USD",
  language: "EN",
  taxEnabled: true,
  branchCount: "",
  splitTemplateId: null,
  templateId: null,
  title: "",
  subtitle: "",
  subject: "",
  notes: "",
  terms: "",
  footerNote: "",
  internalNotes: "",
  translations: {},
  options: {},
  sections: [blankPriceSection("STANDARD", 20)],
  ...over,
});

const starter = (key: string) => {
  const s = STARTERS.find((x) => x.key === key)!;
  return starterContent(s, { lang: "EN", taxRatePct: 20, dueDays: 14, date: new Date("2026-12-01") });
};

/** The "Monthly service" quotation at 500 a month. */
function monthlyQuotation(): SalesEditorState {
  const state = withStarter(blank({ subject: "Odoo ERP services" }), starter("q-monthly"));
  return {
    ...state,
    sections: state.sections.map((s) =>
      s.kind === "CONTENT" ? s : { ...s, lines: s.lines.map((l) => ({ ...l, unitPriceMinor: 50_000 })) },
    ),
  };
}

const totals = (state: SalesEditorState, lang: "EN" | "TR" | "AR" = "EN") =>
  totalsView(editorToSections(state.sections) as DocSection[], {
    lang,
    currency: state.currencyCode,
    taxEnabled: state.taxEnabled,
    t: labelsFor(lang),
  });

describe("what a quotation adds up to", () => {
  it("a monthly service prints one total, with its VAT", () => {
    const { groups } = totals(monthlyQuotation());
    expect(groups).toHaveLength(1);
    expect(groups[0]!.rows.map((r) => [r.label, r.amount])).toEqual([
      ["Subtotal", "500"],
      ["VAT 20%", "100"],
    ]);
    expect([groups[0]!.totalLabel, groups[0]!.total]).toEqual(["Total per month", "600"]);
  });

  it("the same total is named in Turkish", () => {
    const { groups } = totals(monthlyQuotation(), "TR");
    expect(groups[0]!.rows[1]!.label).toBe("KDV %20");
    expect(groups[0]!.totalLabel).toBe("Aylık toplam");
  });

  it("a set-up fee next to a monthly fee gives one total each, both with VAT", () => {
    const state = monthlyQuotation();
    const i = state.sections.findIndex((s) => s.kind !== "CONTENT");
    const table = state.sections[i]!;
    const setup = { ...table.lines[0]!, key: "setup", cycle: "ONE_TIME" as const, unitPriceMinor: 100_000 };
    state.sections[i] = withLines("QUOTATION", table, [setup, ...table.lines]);
    expect(totals(state).groups.map((g) => [g.isRecurring, g.rows[1]!.amount, g.total])).toEqual([
      [false, "200", "1,200"],
      [true, "100", "600"],
    ]);
  });

  it("text blocks never count, whatever their lines carry", () => {
    const state = blank();
    state.sections[0]!.lines[0] = { ...state.sections[0]!.lines[0]!, description: "Design", unitPriceMinor: 10_000 };
    const before = totals(state).groups;
    const text = toTextBlock({ ...state.sections[0]!, key: "copy" });
    expect(totals({ ...state, sections: [...state.sections, text] }).groups).toEqual(before);
  });

  it("without VAT there is only the total", () => {
    const { groups } = totals({ ...monthlyQuotation(), taxEnabled: false });
    expect(groups).toHaveLength(1);
    expect(groups[0]!.rows).toEqual([]);
    expect(groups[0]!.total).toBe("500");
  });
});

/** A layout saved from the designer before text blocks and monthly totals existed. */
const OLD_LAYOUT = `{{#each sections}}
  <h2>{{title}}</h2>
  <table>{{#each lines}}<tr><td>{{description}}</td>{{#if ../showTax}}<td>{{taxRate}}</td>{{/if}}<td>{{amount}}</td></tr>{{/each}}</table>
  {{#if showTotalsAfter}}
    {{#if @root.totals.total}}<p>{{@root.t.subtotal}} {{@root.totals.subtotal}}</p>{{#each @root.totals.taxes}}<p>{{label}} {{amount}}</p>{{/each}}<p>{{@root.t.total}} {{@root.totals.total}}</p>{{/if}}
    {{#if @root.totals.hasRecurring}}<h4>RECURRING CHARGES</h4>{{#each @root.totals.recurring}}<p>{{label}} {{amount}}</p>{{/each}}{{/if}}
  {{/if}}
{{/each}}<footer>{{doc.footerNote}}</footer>`;

const TABLE = `<h2>{{title}}</h2><table>{{#each lines}}<tr><td>{{description}}</td><td>{{amount}}</td></tr>{{/each}}</table>`;
const OWN_TOTAL = `{{#if @root.totals.totalMinor}}<p>{{@root.t.total}} {{@root.totals.total}}</p>{{/if}}{{#if @root.totals.hasRecurring}}<h4>RECURRING CHARGES</h4>{{#each @root.totals.recurring}}<p>{{label}} {{amount}}</p>{{/each}}{{/if}}`;

/** Other ways to write the same old layout: more than one trip through the sections. */
const OLD_LAYOUTS: Record<string, string> = {
  "everything in one loop": OLD_LAYOUT,
  "tables, then totals in a second loop": `{{#each sections}}${TABLE}{{/each}}{{#each sections}}{{#if showTotalsAfter}}${OWN_TOTAL}{{/if}}{{/each}}`,
  "a second loop naming the sections again": `{{#each sections}}${TABLE}{{/each}}<ul>{{#each @root.sections}}<li>{{title}}</li>{{/each}}</ul>`,
  "one loop per kind": `{{#each sections}}{{#if isStandard}}${TABLE}{{/if}}{{/each}}{{#each sections}}{{#if isRecurring}}${TABLE}{{/if}}{{/each}}`,
};

const BUSINESS = { name: "MexCode", accentColor: "#1d5cff" } as never;

/** The text of the printed page, in reading order. */
function printed(state: SalesEditorState, html: string, lang: "EN" | "TR" | "AR" = "EN") {
  const input = editorToDocInput("QUOTATION", state, { number: "Q-1", client: { name: "Client" } } as never);
  const page = renderDocument({ html, css: "" }, buildDocumentContext(input, BUSINESS, lang), { fontCss: "" });
  expect(page.error).toBeNull();
  return page.html
    .slice(page.html.indexOf("<body>"))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("layouts saved before monthly totals existed", () => {
  const price = () => {
    const s = blankPriceSection("STANDARD", 20);
    return withLines("QUOTATION", { ...s, title: "Service Fees" }, [
      { ...s.lines[0]!, description: "Odoo ERP support", unitPriceMinor: 50_000, cycle: "MONTHLY" },
    ]);
  };
  const scope = () => {
    const s = blankPriceSection("STANDARD", 20);
    return { ...s, title: "Scope of Work", lines: [{ ...s.lines[0]!, description: "Bug fixes", isIncluded: true }] };
  };
  const BREAKDOWN = "Subtotal 500 VAT 20% 100 Total per month 600 USD";

  it("print 500 + 100 = 600 once, right under the price", () => {
    const text = printed(blank({ sections: [price(), scope()] }), OLD_LAYOUT);
    expect(text).toContain(`Odoo ERP support 20% 500 / month ${BREAKDOWN} Scope of Work`);
    expect(text.match(/600/g)).toHaveLength(1);
    expect(text).not.toContain("RECURRING CHARGES");
  });

  it("keep the total when the scope becomes a text block, which prints as a list", () => {
    const text = printed(blank({ sections: [price(), toTextBlock(scope())] }), OLD_LAYOUT);
    expect(text).toContain(BREAKDOWN);
    expect(text).toMatch(/Scope of Work 1 Bug fixes/);
  });

  it("print their own one-time total, and the monthly one beside it", () => {
    const setup = blankPriceSection("STANDARD", 20);
    setup.lines[0] = { ...setup.lines[0]!, description: "Set-up", unitPriceMinor: 100_000 };
    const text = printed(blank({ sections: [setup, price()] }), OLD_LAYOUT);
    expect(text).toContain("Set-up 20% 1,000 Subtotal 1,000 VAT 20% 200 Total 1,200");
    expect(text).toContain(BREAKDOWN);
    expect(text.match(/1,200/g)).toHaveLength(1);
  });

  for (const [name, layout] of Object.entries(OLD_LAYOUTS)) {
    it(`add the total and the text once: ${name}`, () => {
      const once = (text: string, part: string) => expect(text.split(part).length - 1, part).toBe(1);
      for (const work of [scope(), toTextBlock(scope())]) {
        const text = printed(blank({ sections: [price(), work] }), layout);
        once(text, "Total per month 600 USD");
        once(text, "VAT 20% 100");
        once(text, "Bug fixes");
        expect(text).not.toContain("RECURRING CHARGES");
        // Under the price it explains.
        expect(text).toMatch(/Odoo ERP support.*?500 \/ month Subtotal 500/);
      }
    });
  }

  it("print two documents one after the other the same way", () => {
    const state = blank({ sections: [price(), toTextBlock(scope())] });
    for (const layout of Object.values(OLD_LAYOUTS)) expect(printed(state, layout)).toBe(printed(state, layout));
  });

  /** Every layout a workspace may have: saved long ago, saved recently, or the new one. */
  const ALL_LAYOUTS: Record<string, string> = {
    ...OLD_LAYOUTS,
    classic: builtinFor("QUOTATION", "classic-quotation").html,
    modern: builtinFor("QUOTATION", "modern-quotation").html,
  };
  const perTransaction = () => {
    const s = blankPriceSection("STANDARD", 20);
    return withLines("QUOTATION", { ...s, title: "Service Fees" }, [
      { ...s.lines[0]!, description: "Loyalty app", unitPriceMinor: 10, cycle: "ON_DEMAND", unit: "transaction" },
    ]);
  };

  const perTransactionMonthly = (unit = "transaction") => {
    const s = perTransaction();
    return withLines("QUOTATION", s, [{ ...s.lines[0]!, cycle: "MONTHLY", perUse: true, unit }]);
  };

  for (const [name, layout] of Object.entries(ALL_LAYOUTS)) {
    it(`a price per transaction, billed monthly, has no total: ${name}`, () => {
      const text = printed(blank({ sections: [perTransactionMonthly(), scope()] }), layout);
      // Modern has the month in its own column, the others say it after the price.
      expect(text).toContain(name === "modern" ? "Monthly 20% 0.10 / transaction" : "0.10 / transaction / month");
      expect(text).not.toMatch(/\bTotal\b|\b0\.00\b|0\.12|Subtotal/);
    });

    it(`a price per transaction has no total: ${name}`, () => {
      for (const work of [scope(), toTextBlock(scope())]) {
        const text = printed(blank({ sections: [perTransaction(), work] }), layout);
        expect(text).toContain("0.10 / transaction");
        expect(text).toContain("Bug fixes");
        expect(text).not.toMatch(/\bTotal\b|\b0\.00\b|Subtotal/);
      }
    });

    it(`"Print the total" off takes every total away: ${name}`, () => {
      const setup = blankPriceSection("STANDARD", 20);
      setup.lines[0] = { ...setup.lines[0]!, description: "Set-up", unitPriceMinor: 100_000 };
      const text = printed(blank({ sections: [setup, price(), scope()], options: { total: false } }), layout);
      expect(text).toMatch(/Set-up.*1,000/);
      expect(text).not.toMatch(/\bTotal\b|1,200|600|Subtotal|RECURRING CHARGES/);
    });

    it(`signature lines print once, and only when switched on: ${name}`, () => {
      const page = (signature: boolean) =>
        printed(blank({ sections: [price()], notes: "Thank you", options: { signature } }), layout);
      expect(page(false)).not.toContain("Signature");
      expect(page(true).split("Signature").length - 1).toBe(2); // ours and the client's
    });
  }

  it("prices per use stay out of the total of the other prices", () => {
    const fee = price();
    const both = withLines("QUOTATION", fee, [...fee.lines, ...perTransactionMonthly().lines]);
    const text = printed(blank({ sections: [both] }), ALL_LAYOUTS.modern!);
    expect(text).toContain("Subtotal 500.00 VAT 20% 100.00 Total per month 600.00 USD");
  });

  it("prices per use are said in Turkish and Arabic, with or without a unit", () => {
    const state = (unit?: string) => {
      const s = withStarter(blank(), starter("q-usage"));
      return { ...s, sections: s.sections.map((x) => ({ ...x, lines: x.lines.map((l) => (l.perUse ? { ...l, unitPriceMinor: 10, ...(unit === undefined ? {} : { unit, translations: {} }) } : l)) })) };
    };
    const { classic } = ALL_LAYOUTS;
    expect(printed(state(), classic!, "TR")).toContain("0,10 / işlem / ay");
    expect(printed(state(), classic!, "AR")).toContain("0.10 / معاملة / شهر");
    expect(printed(state(""), classic!, "EN")).toContain("0.10 / use / month");
    expect(printed(state(""), classic!, "TR")).toContain("0,10 / kullanım / ay");
  });

  it("without a total, the VAT rate stands beside the price", () => {
    for (const key of ["classic", "modern"]) {
      for (const options of [{ total: false }, {}]) {
        const sections = options.total === false ? [price()] : [perTransaction()];
        expect(printed(blank({ sections, options }), ALL_LAYOUTS[key]!), key).toContain("20%");
      }
    }
  });

  it("an invoice always prints its total", () => {
    const input = editorToDocInput("INVOICE", blank({ sections: [price()], options: { total: false } }), {
      number: "INV-1",
      client: { name: "Client" },
    } as never);
    const { html } = renderDocument({ html: ALL_LAYOUTS.modern!, css: "" }, buildDocumentContext(input, BUSINESS, "EN"), { fontCss: "" });
    expect(html).toContain("600");
  });

  it("say it in Turkish", () => {
    expect(printed(blank({ sections: [price()] }), OLD_LAYOUT, "TR")).toContain(
      "Ara toplam 500 KDV %20 100 Aylık toplam 600",
    );
  });

  it("leave layouts that print these themselves alone", () => {
    for (const key of ["modern-quotation", "classic-quotation"]) {
      const { html } = builtinFor("QUOTATION", key);
      const text = printed(blank({ sections: [price(), scope()] }), html);
      expect(text.match(/600/g), key).toHaveLength(1);
      expect(text, key).toContain("VAT 20% 100");
    }
  });
});

describe("writing a document", () => {
  it("reads amounts the way people type and paste them", () => {
    const cases: [string, number | null][] = [
      ["1200", 1200],
      ["1.250,50", 1250.5],
      ["1,250.50", 1250.5],
      ["1.200", 1200],
      ["15,5", 15.5],
      ["₺ 1250", 1250],
      ["free", null],
    ];
    for (const [text, n] of cases) expect(parseAmount(text), text).toBe(n);
  });

  it("turns pasted lists and spreadsheet rows into lines", () => {
    expect(parsePasted("- Stock\n2. Purchase\n\n• Sales")).toEqual([
      { description: "Stock" },
      { description: "Purchase" },
      { description: "Sales" },
    ]);
    expect(parsePasted("Website\t1\t1.200,00\nLogo\t300")).toEqual([
      { description: "Website", quantity: 1, price: 1200 },
      { description: "Logo", price: 300 },
    ]);
    // A number that belongs to the text stays.
    expect(parsePasted("24 hour support")).toEqual([{ description: "24 hour support" }]);
  });

  it("every starting point is complete in all three languages", () => {
    for (const s of STARTERS) {
      const state = withStarter(blank(), starter(s.key));
      expect(missingTranslations(state, "TR"), `${s.key} TR`).toBe(0);
      expect(missingTranslations(state, "AR"), `${s.key} AR`).toBe(0);
    }
  });

  it("keeps a translation the person wrote when the main text changes", () => {
    const main = { lang: "EN", main: "EN" } as const;
    const tr = { lang: "TR", main: "EN" } as const;
    let state = blank();
    state = writeText(state, "subject", "Website", main);
    state = writeText(state, "subject", "Web sitesi", tr);
    state = writeText(state, "subject", "New website", main);
    expect(state.subject).toBe("New website");
    expect(JSON.stringify(state.translations)).toContain("Web sitesi");
  });

  it("a table typed as text becomes a list, and back", () => {
    const section = blankPriceSection("STANDARD", 20);
    section.lines[0]!.description = "Daily backups";
    const text = toTextBlock(section);
    expect(text.kind).toBe("CONTENT");
    expect(text.lines.map((l) => l.description)).toEqual(["Daily backups"]);
    const back = toPriceTable(text, 20);
    expect(back.kind).not.toBe("CONTENT");
    expect(back.lines[0]).toMatchObject({ description: "Daily backups", taxRatePct: 20, isIncluded: false });
  });

  it("a template gives back the content, not the client or dates", () => {
    const source = monthlyQuotation();
    const preset = toPreset(source);
    expect(JSON.stringify(preset)).not.toContain(source.companyId);
    const next = withContent(blank({ companyId: "other", issueDate: "2027-01-05" }), preset as never);
    expect([next.companyId, next.issueDate]).toEqual(["other", "2027-01-05"]);
    expect(next.terms).toBe(source.terms);
    expect(totals(next).groups).toEqual(totals(source).groups);
  });

  it("signature lines are optional and bank details start on for invoices only", () => {
    expect(resolveOptions("QUOTATION", {})).toEqual({ signature: false, bankDetails: false, total: true });
    expect(resolveOptions("INVOICE", {})).toEqual({ signature: false, bankDetails: true, total: true });
    expect(resolveOptions("INVOICE", { bankDetails: false }).bankDetails).toBe(false);
  });

  it("the preview is made from what would be saved", () => {
    const state = monthlyQuotation();
    const input = editorToDocInput("QUOTATION", state, { number: "Q-1", client: { name: "Client" } } as never);
    expect(input.sections.map((s) => s.kind)).toEqual(editorPayload(state).sections.map((s) => s.kind));
  });
});

describe("saving, accepting and layouts", () => {
  beforeEach(async () => {
    await truncateAll();
    await testDb.settings.create({ data: { id: 1 } });
  });
  afterAll(() => testDb.$disconnect());

  const draft = async () => {
    const api = await admin();
    const company = await api.company.create({ name: "Yasemin Kahve", billingModel: "MONTHLY_RETAINER" });
    const state = { ...monthlyQuotation(), companyId: company.id, options: { signature: true } };
    const q = await api.quotation.create({ ...editorPayload(state), validUntil: new Date("2026-12-31") });
    return { api, state, q };
  };

  it("a quotation comes back as it was written", async () => {
    const { api, state, q } = await draft();
    const saved = await api.quotation.byId(q.id);
    expect(saved.sections.map((s) => [s.kind, s.title, s.listStyle])).toEqual(
      editorPayload(state).sections.map((s) => [s.kind, s.title, s.listStyle ?? null]),
    );
    expect(saved.options).toEqual({ signature: true });
    const [row] = await api.quotation.list();
    expect(row!.recurring).toEqual([{ cycle: "MONTHLY", intervalCount: 1, perBranch: false, totalMinor: 60_000 }]);
  });

  it("a duplicate keeps the text blocks and switches", async () => {
    const { api, q } = await draft();
    const copy = await api.quotation.duplicate(q.id);
    const [a, b] = [await api.quotation.byId(q.id), await api.quotation.byId(copy.id)];
    expect(b.sections.map((s) => [s.kind, s.lines.length])).toEqual(a.sections.map((s) => [s.kind, s.lines.length]));
    expect(b.options).toEqual(a.options);
  });

  it("accepting bills the prices and leaves the text blocks out", async () => {
    const { api, q } = await draft();
    const saved = await api.quotation.byId(q.id);
    // Every line of every block, text included: only the priced ones count.
    const lineKeys = saved.sections.flatMap((s, i) => s.lines.map((_, j) => `${i}.${j}`));
    const { invoice } = await api.quotation.accept({ id: q.id, lineKeys, issueDate: new Date("2026-12-02") });
    const bill = await api.accounting.invoiceById(invoice!.id);
    expect(bill.sections.some((s) => s.kind === "CONTENT")).toBe(false);
    expect([Number(bill.subtotalMinor), Number(bill.taxMinor), Number(bill.totalMinor)]).toEqual([50_000, 10_000, 60_000]);
  });

  it("a price per use is saved, listed without a total, and counted on the invoice", async () => {
    const api = await admin();
    const company = await api.company.create({ name: "Caffe Del Bello", billingModel: "MONTHLY_RETAINER" });
    const table = blankPriceSection("STANDARD", 20);
    const state = blank({
      companyId: company.id,
      sections: [
        withLines("QUOTATION", table, [
          { ...table.lines[0]!, description: "Loyalty app", unitPriceMinor: 10, cycle: "MONTHLY", perUse: true, unit: "transaction" },
        ]),
      ],
    });
    const q = await api.quotation.create({ ...editorPayload(state), validUntil: null });
    const saved = await api.quotation.byId(q.id);
    expect(saved.sections[0]!.lines[0]).toMatchObject({ perUse: true, cycle: "MONTHLY", unit: "transaction" });
    const [row] = await api.quotation.list();
    expect([row!.totalMinor, row!.recurring]).toEqual([0, []]);
    const copy = await api.quotation.byId((await api.quotation.duplicate(q.id)).id);
    expect(copy.sections[0]!.lines[0]!.perUse).toBe(true);

    // Even with a contract, it waits for the number instead of billing one transaction a month.
    const { invoice, contract, scheduled } = await api.quotation.accept({
      id: q.id,
      lineKeys: ["0.0"],
      createContract: true,
      issueDate: new Date("2026-12-02"),
    });
    expect([Boolean(contract), scheduled]).toEqual([true, 0]);
    const bill = await api.accounting.invoiceById(invoice!.id);
    expect([bill.sections[0]!.lines[0]!.quantity, Number(bill.totalMinor)]).toEqual([0, 0]);

    // 5,000 transactions at 0.10 = 500 + 100 KDV, printed as an ordinary quantity.
    const line = { ...bill.sections[0]!.lines[0]!, quantity: 5000 };
    const context = buildDocumentContext(
      { kind: "INVOICE", number: "INV-1", issueDate: "2026-12-02", currencyCode: "USD", taxEnabled: true, client: { name: "C" }, sections: [{ ...bill.sections[0]!, lines: [line] }] } as never,
      BUSINESS,
      "EN",
    );
    expect(context.sections[0]!.lines[0]).toMatchObject({
      quantity: "5,000",
      unit: "transactions",
      unitPrice: "0.10",
      netAmount: "500.00",
    });
    expect(context.totals.groups.at(-1)!.total).toBe("600.00");
  });

  it("the invoice keeps the terms about paying, not those about the offer", async () => {
    const { api, state, q } = await draft();
    expect(state.terms).toContain("This quotation is valid until");
    const own = { ...state, terms: `${state.terms}\nBring two copies.` };
    await api.quotation.update({ id: q.id, data: { ...editorPayload(own), validUntil: null } });
    const saved = await api.quotation.byId(q.id);
    const i = saved.sections.findIndex((s) => s.kind !== "CONTENT");
    const { invoice } = await api.quotation.accept({ id: q.id, lineKeys: [`${i}.0`], issueDate: new Date("2026-12-02") });
    const bill = await api.accounting.invoiceById(invoice!.id);
    expect(bill.terms?.split("\n")).toEqual([
      "Prices in the table exclude VAT; VAT is added in the total.",
      "Invoices are payable within 14 days of the invoice date.",
      "Bring two copies.",
    ]);
    expect(JSON.stringify(bill.translations)).not.toContain("Bu teklif");
  });

  it("only one template is the starting point of new documents", async () => {
    const api = await admin();
    const payload = toPreset(monthlyQuotation()) as never;
    const save = (name: string, kind: "QUOTATION" | "INVOICE") =>
      api.document.savePreset({ type: "DOCUMENT", name, kind, isDefault: true, payload });
    await save("First", "QUOTATION");
    await save("Second", "QUOTATION");
    await save("Bill", "INVOICE");
    const defaults = (await api.document.presets()).documents.filter((p) => p.isDefault).map((p) => p.name);
    expect(defaults.sort()).toEqual(["Bill", "Second"]);
    await api.document.setDefaultPreset({ kind: "QUOTATION", id: null });
    expect((await api.document.presets()).documents.filter((p) => p.isDefault).map((p) => p.name)).toEqual(["Bill"]);
  });

  it("the new layouts arrive once and never touch the existing ones", async () => {
    await testDb.settings.update({ where: { id: 1 }, data: { docLayoutVersion: 0 } });
    const own = await testDb.documentTemplate.create({
      data: { name: "Ours", kind: "QUOTATION", html: "<p>ours</p>", css: "", isDefault: true },
    });
    await ensureDefaultTemplates(testDb as never);
    const after = await testDb.documentTemplate.findMany({ where: { kind: "QUOTATION" }, orderBy: { name: "asc" } });
    expect(after.map((t) => [t.name, t.isDefault])).toEqual([
      ["Modern quotation", true],
      ["Ours", false],
    ]);
    expect(after[1]!.html).toBe("<p>ours</p>");

    // Choosing the old one again sticks, also after the next start.
    await testDb.documentTemplate.updateMany({ where: { kind: "QUOTATION" }, data: { isDefault: false } });
    await testDb.documentTemplate.update({ where: { id: own.id }, data: { isDefault: true } });
    await ensureDefaultTemplates(testDb as never);
    const chosen = await testDb.documentTemplate.findMany({ where: { kind: "QUOTATION", isDefault: true } });
    expect(chosen.map((t) => t.name)).toEqual(["Ours"]);
  });
});
