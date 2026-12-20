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
import { labelsFor } from "~/lib/documents/i18n";
import { type DocSection, resolveOptions } from "~/lib/documents/types";
import { totalsView } from "~/lib/documents/view-model";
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
    expect(resolveOptions("QUOTATION", {})).toEqual({ signature: false, bankDetails: false });
    expect(resolveOptions("INVOICE", {})).toEqual({ signature: false, bankDetails: true });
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
