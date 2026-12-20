import { afterEach, describe, expect, it, vi } from "vitest";

import {
  blankPriceSection,
  hasMachineTranslations,
  missingTexts,
  missingTranslations,
  type SalesEditorState,
  toTextBlock,
  withMachineTranslations,
  type Writing,
  writeText,
} from "~/components/documents/editor/model";
import { type DocLang } from "~/lib/documents/types";
import { quotationInput } from "~/schemas/documents";
import { isFaithful, translateTexts } from "~/server/services/documents/translate";

vi.mock("~/env", () => ({ env: { OPENAI_API_KEY: "test-key", OPENAI_MODEL: "test-model" } }));

/** Answers like OpenAI, with `reply` deciding each translation; returns the requests made. */
function openAi(reply: (text: string, attempt: number) => string | null) {
  const requests: { instructions: string; input: { n: number; role: string; text: string }[] }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { instructions: string; input: string; store: boolean };
    expect(body.store).toBe(false);
    const input = JSON.parse(body.input) as { n: number; role: string; text: string }[];
    requests.push({ instructions: body.instructions, input });
    const items = input.flatMap(({ n, text }) => {
      const t = reply(text, requests.length);
      return t === null ? [] : [{ n, text: t }];
    });
    return Response.json({
      status: "completed",
      output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: JSON.stringify({ items }) }] }],
    });
  });
  return requests;
}

const item = (text: string) => ({ role: "list item", text });

describe("what comes back from OpenAI", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("must keep the numbers and the lines", () => {
    expect(isFaithful("Payable within 14 days", "14 gün içinde ödenir")).toBe(true);
    expect(isFaithful("Payable within 14 days", "15 gün içinde ödenir")).toBe(false);
    expect(isFaithful("Total 1,250.50 USD", "Toplam 1.250,50 USD")).toBe(true);
    expect(isFaithful("Within 30 days", "خلال ٣٠ يومًا")).toBe(true);
    expect(isFaithful("Fixed price", "Sabit fiyat 500")).toBe(false);
    expect(isFaithful("One\nTwo", "Bir İki")).toBe(false);
    expect(isFaithful("Support", "  ")).toBe(false);
  });

  it("is returned in the order asked", async () => {
    openAi((t) => `${t} (tr)`);
    expect(await translateTexts("EN", "TR", [item("One"), item("Two")])).toEqual(["One (tr)", "Two (tr)"]);
  });

  it("is asked for again when a number is wrong, and only that text", async () => {
    const requests = openAi((t, attempt) => (t.includes("14") && attempt === 1 ? "15 gün" : t.includes("14") ? "14 gün" : "Destek"));
    expect(await translateTexts("EN", "TR", [item("Support"), item("14 days")])).toEqual(["Destek", "14 gün"]);
    expect(requests.map((r) => r.input.map((i) => i.text))).toEqual([["Support", "14 days"], ["14 days"]]);
  });

  it("is left out when it stays wrong or is missing", async () => {
    openAi((t) => (t === "14 days" ? "15 gün" : t === "Gone" ? null : "Destek"));
    expect(await translateTexts("EN", "TR", [item("14 days"), item("Gone"), item("Support")])).toEqual([null, null, "Destek"]);
  });

  it("failures are explained without showing the key", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fail = (status: number, code: string) =>
      vi.stubGlobal("fetch", async () => Response.json({ error: { code, message: "key test-key is bad" } }, { status }));
    fail(401, "invalid_api_key");
    await expect(translateTexts("EN", "TR", [item("Hi")])).rejects.toThrow(/refused the key/);
    fail(429, "insufficient_quota");
    await expect(translateTexts("EN", "TR", [item("Hi")])).rejects.toThrow(/no credit/);
    vi.stubGlobal("fetch", async () => Response.json({ status: "incomplete", output: [] }));
    await expect(translateTexts("EN", "TR", [item("Hi")])).rejects.toThrow(/incomplete/);
    expect(JSON.stringify(log.mock.calls)).not.toContain("test-key");
  });
});

describe("translations in the editor", () => {
  function state(): SalesEditorState {
    const price = blankPriceSection("STANDARD", 20);
    price.lines[0] = { ...price.lines[0]!, description: "Odoo ERP support", unitPriceMinor: 50_000 };
    const scope = blankPriceSection("STANDARD", 20);
    scope.title = "What we look after";
    scope.lines[0] = { ...scope.lines[0]!, description: "Bug fixes", details: "Within 2 days" };
    return {
      companyId: "c", contactId: null, projectId: null, contractId: null, issueDate: "2026-12-01", validUntil: "", dueDate: "",
      currencyCode: "USD", language: "EN", taxEnabled: true, branchCount: "", splitTemplateId: null, templateId: null,
      title: "", subtitle: "", subject: "Odoo services", notes: "", terms: "Pay within 14 days", footerNote: "",
      internalNotes: "Client haggles", translations: {}, options: {}, sections: [price, toTextBlock(scope)],
    };
  }
  const writing = (s: SalesEditorState, lang: DocLang = s.language): Writing => ({
    main: s.language,
    lang,
    machine: new Set(s.options.machine),
  });
  const translated = (s: SalesEditorState, lang: DocLang) => {
    const texts = missingTexts(s, lang);
    return withMachineTranslations(s, lang, texts, texts.map((t) => `${lang}:${t.text}`));
  };

  it("sends the printed texts, in page order, and nothing private", () => {
    const texts = missingTexts(state(), "TR");
    expect(texts.map((t) => [t.role, t.text])).toEqual([
      ["subject of the document", "Odoo services"],
      ["item in a price table", "Odoo ERP support"],
      ["heading", "What we look after"],
      ["list item", "Bug fixes"],
      ["details under an item", "Within 2 days"],
      ["terms and conditions, one per line", "Pay within 14 days"],
    ]);
  });

  it("fills in every text and can be saved", () => {
    const s = translated(translated(state(), "TR"), "AR");
    expect([missingTranslations(s, "TR"), missingTranslations(s, "AR")]).toEqual([0, 0]);
    expect(s.translations.tr?.subject).toBe("TR:Odoo services");
    expect(s.sections[1]!.lines[0]!.translations?.ar?.details).toBe("AR:Within 2 days");
    expect(quotationInput.shape.options.parse(s.options)?.machine).toHaveLength(12);
  });

  it("leaves alone what was written or changed while it was translating", () => {
    const s = state();
    const texts = missingTexts(s, "TR");
    let now = writeText(s, "subject", "Odoo and POS services", writing(s));
    now = writeText(now, "terms", "14 gün içinde ödeyiniz", writing(now, "TR"));
    now = withMachineTranslations(now, "TR", texts, texts.map((t) => `TR:${t.text}`));
    expect(now.translations.tr).toEqual({ terms: "14 gün içinde ödeyiniz" });
    expect(missingTexts(now, "TR").map((t) => t.text)).toEqual(["Odoo and POS services"]);
  });

  it("drops a machine translation when its source changes, and only that one", () => {
    const s = translated(state(), "TR");
    const changed = writeText(s, "subject", "Odoo services for 2 branches", writing(s));
    expect(missingTexts(changed, "TR").map((t) => t.text)).toEqual(["Odoo services for 2 branches"]);
    expect(changed.translations.tr?.terms).toBe("TR:Pay within 14 days");
  });

  it("keeps a translation the person corrected", () => {
    let s = translated(state(), "TR");
    s = writeText(s, "subject", "Odoo hizmetleri", writing(s, "TR"));
    s = writeText(s, "subject", "Odoo services, updated", writing(s));
    expect(s.translations.tr?.subject).toBe("Odoo hizmetleri");
  });

  it("says which versions still hold unread machine text", () => {
    const s = translated(state(), "TR");
    expect([hasMachineTranslations(s, "TR"), hasMachineTranslations(s, "AR")]).toEqual([true, false]);
  });

  it("leaves a text out when no translation could be trusted", () => {
    const s = state();
    const texts = missingTexts(s, "TR");
    const next = withMachineTranslations(s, "TR", texts, texts.map((t) => (t.text.includes("14") ? null : "x")));
    expect(missingTexts(next, "TR").map((t) => t.text)).toEqual(["Pay within 14 days"]);
  });
});
