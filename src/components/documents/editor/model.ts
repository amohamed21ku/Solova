import {
  type StarterContent,
  translateReadyLines,
  translateReadyText,
} from "~/lib/documents/blocks";
import { computeLine, priceTableKind } from "~/lib/documents/calc";
import {
  type DocLang,
  type DocLine,
  DOC_LANGUAGES,
  type DocOptions,
  type DocSection,
  type DocTextField,
  LINE_TEXT_FIELDS,
  type ListStyle,
  type SalesDocInput,
  SECTION_TEXT_FIELDS,
  type Translations,
} from "~/lib/documents/types";
import { type DocumentPresetPayload } from "~/schemas/documents";

/**
 * What the quotation / invoice editor works on, and every change to it that is
 * more than setting one value. No React here, so all of it is unit-tested
 * (tests/document-editor.test.ts).
 */

export type SalesKind = "QUOTATION" | "INVOICE";

export interface EditorLine extends Omit<DocLine, "startDate" | "endDate"> {
  key: string;
  startDate: string;
  endDate: string;
}

export interface EditorSection extends Omit<DocSection, "lines"> {
  key: string;
  lines: EditorLine[];
}

/** The part of a document that templates and copies carry over. */
export interface EditorContent {
  taxEnabled: boolean;
  templateId: string | null;
  title: string;
  subtitle: string;
  subject: string;
  notes: string;
  terms: string;
  footerNote: string;
  internalNotes: string;
  translations: Translations<DocTextField>;
  options: DocOptions;
  sections: EditorSection[];
}

export interface SalesEditorState extends EditorContent {
  companyId: string;
  contactId: string | null;
  projectId: string | null;
  contractId: string | null;
  issueDate: string;
  validUntil: string;
  dueDate: string;
  currencyCode: string;
  /** The main language; the others are translations of it. */
  language: DocLang;
  /** Number of branches; "" = not given (per-branch prices print "/ branch"). */
  branchCount: string;
  /** Invoices: how payments are split (null = contract's / default). */
  splitTemplateId: string | null;
}

// ── building blocks ──────────────────────────────────────────────────────────

let keySeq = 0;
export const newKey = () => `k${Date.now().toString(36)}${(keySeq++).toString(36)}`;

/** A priced line. KDV is switched on or off for the whole document, so lines start taxed. */
export function blankLine(taxRatePct: number): EditorLine {
  return {
    key: newKey(),
    productId: null,
    description: "",
    details: "",
    unit: "",
    quantity: 1,
    unitPriceMinor: 0,
    discountPct: 0,
    cycle: "ONE_TIME",
    intervalCount: 1,
    startDate: "",
    endDate: "",
    periodText: "",
    isIncluded: false,
    taxEnabled: true,
    taxRatePct,
    perBranch: false,
    perUse: false,
    translations: {},
  };
}

/** An item of a text block: a line without a price. */
export const blankItem = (): EditorLine => ({ ...blankLine(0), isIncluded: true, taxEnabled: false });

export function blankPriceSection(kind: "STANDARD" | "OPTIONAL", taxRatePct: number): EditorSection {
  return {
    key: newKey(),
    kind,
    title: kind === "OPTIONAL" ? null : "",
    description: "",
    optionRule: "ANY",
    listStyle: null,
    translations: {},
    lines: [blankLine(taxRatePct)],
  };
}

const dateInput = (v: unknown) =>
  !v ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

/** Sections from the API, the library or a template → editor sections. */
export function sectionsToEditor(sections: DocSection[]): EditorSection[] {
  return sections.map((s) => ({
    key: newKey(),
    kind: s.kind,
    title: s.title,
    description: s.description ?? "",
    optionRule: s.optionRule,
    listStyle: s.kind === "CONTENT" ? (s.listStyle ?? "NUMBERED") : null,
    translations: s.translations ?? {},
    lines: s.lines.map((l) => ({
      ...l,
      key: newKey(),
      details: l.details ?? "",
      unit: l.unit ?? "",
      periodText: l.periodText ?? "",
      startDate: dateInput(l.startDate),
      endDate: dateInput(l.endDate),
      perBranch: l.perBranch ?? false,
      perUse: l.perUse ?? false,
      translations: l.translations ?? {},
    })),
  }));
}

const orNull = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

/** "" → null, else a whole number ≥ 1. */
export function parseBranchCount(value: string): number | null {
  const n = Math.round(Number(value));
  return value.trim() && Number.isFinite(n) && n >= 1 ? n : null;
}

/** Editor sections → the API payload. Lines and blocks without text are dropped. */
export function editorToSections(sections: EditorSection[]) {
  return sections
    .map((s) => ({
      kind: s.kind,
      title: s.title === null ? null : (orNull(s.title) ?? ""),
      description: orNull(s.description),
      optionRule: s.optionRule,
      listStyle: s.listStyle ?? null,
      translations: s.translations ?? {},
      lines: s.lines
        .filter((l) => l.description.trim())
        .map((l) => ({
          productId: l.productId ?? null,
          description: l.description.trim(),
          details: orNull(l.details),
          unit: orNull(l.unit),
          quantity: l.quantity,
          unitPriceMinor: l.unitPriceMinor,
          discountPct: l.discountPct,
          cycle: l.cycle,
          intervalCount: l.intervalCount,
          startDate: l.startDate ? new Date(`${l.startDate}T00:00:00Z`) : null,
          endDate: l.endDate ? new Date(`${l.endDate}T00:00:00Z`) : null,
          periodText: orNull(l.periodText),
          isIncluded: l.isIncluded,
          taxEnabled: l.taxEnabled,
          taxRatePct: l.taxRatePct,
          perBranch: l.perBranch ?? false,
          perUse: l.perUse ?? false,
          translations: l.translations ?? {},
        })),
    }))
    .filter((s) => s.lines.length > 0 || (s.kind === "CONTENT" && Boolean(s.description)));
}

/** Header text for the API (empty → null). */
export function editorText(state: EditorContent) {
  return {
    title: orNull(state.title),
    subtitle: orNull(state.subtitle),
    subject: orNull(state.subject),
    notes: orNull(state.notes),
    terms: orNull(state.terms),
    footerNote: orNull(state.footerNote),
    internalNotes: orNull(state.internalNotes),
    translations: state.translations,
  };
}

/** The fields quotations and invoices share, ready for create / update. */
export function editorPayload(state: SalesEditorState) {
  return {
    companyId: state.companyId,
    contactId: state.contactId,
    projectId: state.projectId,
    issueDate: new Date(`${state.issueDate}T00:00:00Z`),
    currencyCode: state.currencyCode,
    language: state.language,
    taxEnabled: state.taxEnabled,
    branchCount: parseBranchCount(state.branchCount),
    templateId: state.templateId,
    options: state.options,
    ...editorText(state),
    sections: editorToSections(state.sections),
  };
}

/** What stops the document from being saved, in words for the person; null = fine. */
export function saveProblem(state: SalesEditorState): string | null {
  if (!state.companyId) return "Choose a client first.";
  if (!state.issueDate) return "Set the date.";
  if (state.currencyCode.length !== 3) return "Choose a currency.";
  if (!editorToSections(state.sections).length) return "Add at least one line with a description.";
  return null;
}

/** Editor state → printable input for the live preview. */
export function editorToDocInput(
  kind: SalesKind,
  state: SalesEditorState,
  extra: {
    number: string;
    status?: string;
    client: SalesDocInput["client"];
    paidMinor?: number;
    quotationNumber?: string | null;
  },
): SalesDocInput {
  return {
    kind,
    number: extra.number,
    status: extra.status,
    issueDate: state.issueDate,
    validUntil: kind === "QUOTATION" ? state.validUntil || null : null,
    dueDate: kind === "INVOICE" ? state.dueDate || null : null,
    currencyCode: state.currencyCode || "USD",
    taxEnabled: state.taxEnabled,
    branchCount: parseBranchCount(state.branchCount),
    title: state.title,
    subtitle: state.subtitle,
    subject: state.subject,
    notes: state.notes,
    terms: state.terms,
    footerNote: state.footerNote,
    translations: state.translations,
    options: state.options,
    // Print what would be saved: rows still empty don't show.
    sections: editorToSections(state.sections) as DocSection[],
    client: extra.client,
    paidMinor: extra.paidMinor,
    quotationNumber: extra.quotationNumber,
  };
}

// ── text in three languages ──────────────────────────────────────────────────

/** Which text is being written: the main language, or a translation of it. */
export interface Writing {
  main: DocLang;
  lang: DocLang;
  /** Marks of the translations ChatGPT made (DocOptions.machine). */
  machine?: ReadonlySet<string>;
}

type LangKey = "en" | "tr" | "ar";
const langKey = (lang: DocLang) => lang.toLowerCase() as LangKey;

interface Translated {
  translations?: Translations | null;
}

/** A short mark that recognises a machine translation as long as nobody edits it. */
export function machineMark(lang: DocLang, text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of `${lang}:${text}`) {
    const n = c.codePointAt(0)!;
    a = Math.imul(a ^ n, 2654435761);
    b = Math.imul(b ^ n, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** What the field holds in the language being written ("" = not translated yet). */
export function readText<T extends Translated>(obj: T, field: keyof T & string, w: Writing): string {
  if (w.lang !== w.main) return obj.translations?.[langKey(w.lang)]?.[field] ?? "";
  return (obj[field] as string | null | undefined) ?? "";
}

function withTranslation(translations: Translations, lang: DocLang, field: string, value: string | null): Translations {
  const key = langKey(lang);
  const fields = { ...(translations[key] ?? {}) };
  if (value === null) delete fields[field];
  else fields[field] = value;
  return { ...translations, [key]: fields };
}

/**
 * Sets a text. Changing the main text also keeps its ready-made translations
 * honest: while a translation is the library's version of the old text, it
 * follows the new one (and is dropped when the library has none), so a
 * document never prints a translation of something that has since been
 * rewritten. The same goes for ChatGPT's translations nobody has edited.
 * Translations typed by hand are never touched.
 */
export function writeText<T extends Translated>(obj: T, field: keyof T & string, value: string, w: Writing): T {
  if (w.lang !== w.main) {
    return { ...obj, translations: withTranslation(obj.translations ?? {}, w.lang, field, value || null) };
  }
  const translate = field === "terms" ? translateReadyLines : translateReadyText;
  const before = (obj[field] as string | null | undefined) ?? "";
  let translations: Translations = obj.translations ?? {};
  for (const lang of DOC_LANGUAGES) {
    if (lang === w.main) continue;
    const current = translations[langKey(lang)]?.[field] ?? null;
    const isMachine = current !== null && value !== before && Boolean(w.machine?.has(machineMark(lang, current)));
    if (!isMachine && current !== translate(before, w.main, lang)) continue;
    const next = translate(value, w.main, lang);
    if (next !== current) translations = withTranslation(translations, lang, field, next);
  }
  return { ...obj, [field]: value, translations };
}

const DOC_FIELDS = ["title", "subtitle", "subject", "notes", "terms", "footerNote"] as const;

/** Makes `to` the main text of one object; the old main text becomes a translation. */
function swapMain<T extends Translated>(obj: T, fields: readonly (keyof T & string)[], from: DocLang, to: DocLang): T {
  const next = { ...obj } as Record<string, unknown>;
  let translations: Translations = obj.translations ?? {};
  for (const field of fields) {
    const base = (obj[field] as string | null | undefined) ?? "";
    const translated = translations[langKey(to)]?.[field];
    if (!base.trim() && !translated) continue;
    if (base.trim()) translations = withTranslation(translations, from, field, base);
    if (translated) next[field] = translated;
    translations = withTranslation(translations, to, field, null);
  }
  next.translations = translations;
  return next as T;
}

/**
 * Changes the main language. Texts that are translated swap places; texts that
 * are not stay as they are until someone translates them.
 */
export function switchLanguage(state: SalesEditorState, to: DocLang): SalesEditorState {
  const from = state.language;
  if (from === to) return state;
  return {
    ...swapMain(state, DOC_FIELDS, from, to),
    language: to,
    sections: state.sections.map((s) => ({
      ...swapMain(s, SECTION_TEXT_FIELDS, from, to),
      lines: s.lines.map((l) => swapMain(l, LINE_TEXT_FIELDS, from, to)),
    })),
  };
}

/** One printed text without a version in some language, and where it belongs. */
export interface MissingText {
  /** Key of the section or line; "" = the document itself. */
  owner: string;
  field: string;
  /** What it is on the page. */
  role: string;
  text: string;
}

const ROLES = {
  title: "document title",
  subtitle: "subtitle",
  subject: "subject of the document",
  notes: "note to the client",
  terms: "terms and conditions, one per line",
  footerNote: "small note at the foot of the page",
} as const;

/** The printed texts that have no version in `lang` yet, in page order. */
export function missingTexts(state: SalesEditorState, lang: DocLang): MissingText[] {
  if (lang === state.language) return [];
  const key = langKey(lang);
  const missing = <T extends Translated>(owner: string, obj: T, roles: Partial<Record<keyof T & string, string>>) =>
    Object.entries(roles).flatMap(([field, role]): MissingText[] => {
      const text = obj[field as keyof T] as string | null | undefined;
      // Digits and symbols ("40%", "2–3") read the same in every language.
      if (!text || !/\p{L}/u.test(text) || obj.translations?.[key]?.[field]?.trim()) return [];
      return [{ owner, field, role: role as string, text }];
    });
  const { notes, terms, footerNote, ...top } = ROLES;
  return [
    ...missing("", state, top),
    ...state.sections.flatMap((s) => [
      ...missing(s.key, s, { title: "heading", description: "paragraph under a heading" }),
      ...s.lines.flatMap((l) =>
        missing(l.key, l, {
          periodText: "label or period beside an item",
          description: s.kind === "CONTENT" ? "list item" : "item in a price table",
          details: "details under an item",
          unit: 'unit of a price, as in "75 / hour"',
        }),
      ),
    ]),
    ...missing("", state, { notes, terms, footerNote }),
  ];
}

/** How many printed texts have no version in `lang` yet. */
export const missingTranslations = (state: SalesEditorState, lang: DocLang): number => missingTexts(state, lang).length;

/**
 * Fills in translations that came back for `texts`. Translating takes a few
 * seconds in which the person may go on writing: a text that has changed or
 * was translated by hand meanwhile is left alone.
 */
export function withMachineTranslations(
  state: SalesEditorState,
  lang: DocLang,
  texts: MissingText[],
  results: (string | null)[],
): SalesEditorState {
  const key = langKey(lang);
  const marks = new Set(state.options.machine ?? []);
  const byOwner = new Map<string, { field: string; text: string; result: string }[]>();
  texts.forEach(({ owner, field, text }, i) => {
    const result = results[i]?.trim();
    if (result) byOwner.set(owner, [...(byOwner.get(owner) ?? []), { field, text, result }]);
  });
  const fill = <T extends Translated>(owner: string, obj: T): T => {
    let translations = obj.translations ?? {};
    for (const { field, text, result } of byOwner.get(owner) ?? []) {
      if (obj[field as keyof T] !== text || translations[key]?.[field]?.trim()) continue;
      translations = withTranslation(translations, lang, field, result);
      marks.add(machineMark(lang, result));
    }
    return translations === obj.translations ? obj : { ...obj, translations };
  };
  const sections = state.sections.map((s) => ({ ...fill(s.key, s), lines: s.lines.map((l) => fill(l.key, l)) }));
  const next = { ...fill("", state), sections };
  // Marks of translations that are gone or were edited since are let go.
  const used = DOC_LANGUAGES.flatMap((l) => machineTexts(next, l, marks));
  return used.length ? { ...next, options: { ...next.options, machine: [...new Set(used)] } } : next;
}

/** The marks, among `marks`, of translations into `lang` that are still in the document. */
function machineTexts(state: SalesEditorState, lang: DocLang, marks: ReadonlySet<string>): string[] {
  const key = langKey(lang);
  const of = (obj: Translated) =>
    Object.values(obj.translations?.[key] ?? {}).flatMap((t) => (t ? [machineMark(lang, t)] : []));
  return [of(state), ...state.sections.flatMap((s) => [of(s), ...s.lines.map(of)])].flat().filter((m) => marks.has(m));
}

/** Whether `lang` still has translations from ChatGPT that nobody has edited. */
export const hasMachineTranslations = (state: SalesEditorState, lang: DocLang): boolean =>
  machineTexts(state, lang, new Set(state.options.machine ?? [])).length > 0;

// ── changes to blocks ────────────────────────────────────────────────────────

/**
 * A quotation's price table totals by cycle as soon as a line repeats, so the
 * person never has to pick a "recurring section". On an invoice every line is
 * charged, and its tables stay as they are.
 */
export function withLines(kind: SalesKind, section: EditorSection, lines: EditorLine[]): EditorSection {
  if (kind === "INVOICE" || (section.kind !== "STANDARD" && section.kind !== "RECURRING")) {
    return { ...section, lines };
  }
  const next = priceTableKind(lines.filter((l) => l.description.trim() || l.unitPriceMinor > 0));
  return { ...section, kind: next, title: next === section.kind ? section.title : (section.title ?? ""), lines };
}

/** Price table → text block: the lines become items, prices are dropped. */
export function toTextBlock(section: EditorSection): EditorSection {
  return {
    ...section,
    kind: "CONTENT",
    listStyle: "NUMBERED",
    title: section.title ?? "",
    optionRule: "ANY",
    lines: section.lines.map((l) => ({
      ...blankItem(),
      key: l.key,
      description: l.description,
      details: l.details,
      translations: l.translations,
    })),
  };
}

/** Text block → price table. */
export function toPriceTable(section: EditorSection, taxRatePct: number): EditorSection {
  return {
    ...section,
    kind: "STANDARD",
    listStyle: null,
    lines: (section.lines.length ? section.lines : [blankItem()]).map((l) => ({
      ...blankLine(taxRatePct),
      key: l.key,
      description: l.description,
      details: l.details,
      translations: l.translations,
    })),
  };
}

/** Every line is free: a list that was typed into a price table. */
export function looksLikeText(section: EditorSection): boolean {
  const lines = section.lines.filter((l) => l.description.trim());
  return (
    (section.kind === "STANDARD" || section.kind === "RECURRING") &&
    lines.length > 0 &&
    lines.every((l) => l.isIncluded)
  );
}

export function copySection(section: EditorSection): EditorSection {
  return { ...section, key: newKey(), lines: section.lines.map((l) => ({ ...l, key: newKey() })) };
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

// ── KDV ──────────────────────────────────────────────────────────────────────

const chargedLines = (state: Pick<EditorContent, "sections">) =>
  state.sections.flatMap((s) => (s.kind === "CONTENT" ? [] : s.lines.filter((l) => !l.isIncluded)));

const rateOf = (line: EditorLine) => (line.taxEnabled ? line.taxRatePct : 0);

/** The rate all charged lines share; null when they differ; undefined without lines. */
export function commonTaxRate(state: Pick<EditorContent, "sections">): number | null | undefined {
  const rates = new Set(chargedLines(state).map(rateOf));
  return rates.size === 0 ? undefined : rates.size === 1 ? [...rates][0] : null;
}

/** One rate for every priced line. */
export function setTaxRate<T extends Pick<EditorContent, "sections">>(state: T, ratePct: number): T {
  return {
    ...state,
    sections: state.sections.map((s) =>
      s.kind === "CONTENT"
        ? s
        : { ...s, lines: s.lines.map((l) => ({ ...l, taxEnabled: ratePct > 0, taxRatePct: ratePct })) },
    ),
  };
}

/** The document's KDV switch. Switching it on always charges something. */
export function setTaxEnabled(state: SalesEditorState, on: boolean, defaultRatePct: number): SalesEditorState {
  const next = { ...state, taxEnabled: on };
  return on && chargedLines(state).every((l) => rateOf(l) === 0) ? setTaxRate(next, defaultRatePct) : next;
}

// ── typing and pasting ───────────────────────────────────────────────────────

/**
 * "1.250,50", "1,250.50", "₺ 1250" → 1250.5. A single separator followed by
 * exactly three digits groups thousands — money never has three decimals.
 */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normal: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? "." : ",";
    normal = s.split(decimal === "." ? "," : ".").join("").replace(",", ".");
  } else if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) {
    normal = s.replace(/[.,]/g, "");
  } else {
    normal = s.replace(",", ".");
  }
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

export interface PastedLine {
  description: string;
  quantity?: number;
  price?: number;
}

/** Text of one row without the bullet or number it was listed with. */
const withoutBullet = (s: string) => s.replace(/^\s*(?:[-–•*✓✔]|\(?\d{1,2}[.)])\s+/, "").trim();

/**
 * Clipboard text → rows: one per line. Cells from a spreadsheet (tabs) are
 * read as description, quantity, price — or description, price.
 */
export function parsePasted(text: string): PastedLine[] {
  return text
    .split(/\r?\n/)
    .filter((row) => row.trim())
    .map((row) => {
      const [first = "", ...rest] = row.split("\t").map((c) => c.trim());
      const numbers = rest.filter(Boolean).map(parseAmount).filter((n): n is number => n !== null && n >= 0);
      return {
        description: withoutBullet(first).slice(0, 500),
        ...(numbers.length >= 2 ? { quantity: numbers[0], price: numbers[1] } : {}),
        ...(numbers.length === 1 ? { price: numbers[0] } : {}),
      };
    })
    .filter((l) => l.description);
}

// ── templates ────────────────────────────────────────────────────────────────

/** The document as a reusable template: content only, no client or dates. */
export function toPreset(state: SalesEditorState): DocumentPresetPayload {
  return {
    language: state.language,
    currencyCode: state.currencyCode || null,
    taxEnabled: state.taxEnabled,
    templateId: state.templateId,
    options: state.options,
    ...editorText(state),
    sections: editorToSections(state.sections),
  };
}

type Source = Pick<
  DocumentPresetPayload,
  "taxEnabled" | "options" | "title" | "subtitle" | "subject" | "notes" | "terms" | "footerNote" | "internalNotes"
> & { language: string; templateId?: string | null; translations?: unknown; sections: DocSection[] };

/**
 * Starts the document from a template or another document. Client, dates and
 * currency stay; lines are copied with new keys.
 */
export function withContent(state: SalesEditorState, source: Source, layouts?: { id: string }[]): SalesEditorState {
  return {
    ...state,
    language: source.language as DocLang,
    taxEnabled: source.taxEnabled,
    // The layout may have been deleted since the template was saved.
    templateId: layouts && !layouts.some((l) => l.id === source.templateId) ? null : (source.templateId ?? null),
    title: source.title ?? "",
    subtitle: source.subtitle ?? "",
    subject: source.subject ?? "",
    notes: source.notes ?? "",
    terms: source.terms ?? "",
    footerNote: source.footerNote ?? "",
    internalNotes: source.internalNotes ?? "",
    translations: (source.translations ?? {}) as Translations<DocTextField>,
    options: source.options ?? {},
    sections: sectionsToEditor(source.sections),
  };
}

/** Starts the document from a built-in starting point. What is already in the details stays. */
export function withStarter(state: SalesEditorState, starter: StarterContent): SalesEditorState {
  let next: SalesEditorState = {
    ...state,
    notes: "",
    terms: starter.terms,
    options: starter.signature ? { ...state.options, signature: true } : { ...state.options, signature: undefined },
    sections: sectionsToEditor(starter.sections),
  };
  for (const lang of DOC_LANGUAGES) {
    if (lang === state.language) continue;
    const text = starter.termsTranslations[langKey(lang)]?.terms ?? null;
    let translations: Translations = withTranslation(next.translations, lang, "terms", text);
    translations = withTranslation(translations, lang, "notes", null);
    next = { ...next, translations };
  }
  return next;
}

/** The content only, to tell whether anything was written since a starting point. */
export function contentFingerprint(state: SalesEditorState): string {
  // Subject and currency belong to the details: typing them first is no reason to ask.
  return JSON.stringify(toPreset({ ...state, subject: "", currencyCode: "" }));
}

// ── amounts ──────────────────────────────────────────────────────────────────

/** What one line comes to before KDV, as printed in its row. */
export const lineAmount = (line: EditorLine, branchCount: number | null): number =>
  computeLine(line as unknown as DocLine, false, branchCount).netMinor;

export const LIST_STYLE_NAMES: Record<ListStyle, string> = {
  NUMBERED: "Numbered",
  BULLETS: "Bullets",
  CHECKS: "Check marks",
  CROSSES: "Crosses",
  LABELS: "With labels",
  PLAIN: "Plain text",
};
