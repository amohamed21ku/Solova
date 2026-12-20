import { marked } from "marked";

import { minorUnitFactor } from "~/lib/money";

import { computeLine, computeTotals, isRate, lineIsTaxed, type DocTotals, type TaxBucket } from "./calc";
import {
  allPricesNote,
  branchCountText,
  currencyShort,
  cycleLabel,
  cycleTotalLabel,
  formatDocAmount,
  formatDocDate,
  formatDocDateRange,
  formatPct,
  formatQuantity,
  intlLocale,
  isRtl,
  labelsFor,
  optionMarker,
  priceSuffix,
  startingFrom,
  taxRowLabel,
  unitAfter,
  usageSuffix,
  type DocLabels,
} from "./i18n";
import {
  type BusinessProfile,
  type ClientProfile,
  type ContractDocInput,
  type DocLang,
  type DocSection,
  type DocumentInput,
  pickText,
  resolveOptions,
  type SalesDocInput,
} from "./types";

/**
 * Turns a document into the plain object templates render ("the context").
 * Every printed string is already translated and formatted, so templates stay
 * logic-free: {{doc.number}}, {{#each sections}}…{{/each}}, {{totals.total}}.
 *
 * The designer's variable reference is generated from SAMPLE contexts built
 * with these same functions, so what it lists is always what exists.
 */

export interface LineView {
  marker: string;
  description: string;
  details: string;
  period: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
  hasDiscount: boolean;
  taxRate: string;
  isTaxed: boolean;
  tax: string;
  /** Net amount with its cycle suffix, or the word "Included". */
  amount: string;
  /** The same without "/ month", for layouts that show the period in a column ("0.10 / transaction"). */
  netAmount: string;
  /** Text sections: what stands beside the item ("Week 1–2", "40%"). */
  label: string;
  total: string;
  isIncluded: boolean;
  isRecurring: boolean;
  cycle: string;
  isPerBranch: boolean;
  /** "5 branches × 100" when the branch count is known. */
  branchNote: string;
}

export interface SectionView {
  index: number;
  kind: string;
  isStandard: boolean;
  isRecurring: boolean;
  isOptional: boolean;
  /** A text section (scope of work, timeline…): items without prices. */
  isContent: boolean;
  /** Text sections: NUMBERED, BULLETS, CHECKS, CROSSES, LABELS or PLAIN. */
  listStyle: string;
  /** Text sections: some item has details under its title. */
  hasDetails: boolean;
  /** Text sections: many short items, which read better in two columns. */
  twoColumns: boolean;
  title: string;
  description: string;
  /** Option-rule sentence for optional sections. */
  note: string;
  showPeriod: boolean;
  showQuantity: boolean;
  showDiscount: boolean;
  showTax: boolean;
  /** Lines differ in KDV rate (or have no total to state it in). */
  showTaxColumn: boolean;
  /** True on the last price table: where layouts print totals.groups. */
  showGroupsAfter: boolean;
  /** Columns in the table, for colspan in total rows. */
  columnCount: number;
  /** True on the last STANDARD section — templates print totals after it. */
  showTotalsAfter: boolean;
  subtotal: string;
  lines: LineView[];
}

/** One total the client pays at one rhythm: once, every month, every year… */
export interface TotalsGroupView {
  /** "One-time", "Monthly"… — for documents with more than one group. */
  title: string;
  isRecurring: boolean;
  /** How the total comes about: subtotal, discount, KDV. Empty = total only. */
  rows: { label: string; amount: string }[];
  totalLabel: string;
  total: string;
}

export interface TotalsView {
  groups: TotalsGroupView[];
  hasGroups: boolean;
  severalGroups: boolean;
  hasLines: boolean;
  hasDiscount: boolean;
  hasTax: boolean;
  gross: string;
  discount: string;
  subtotal: string;
  tax: string;
  total: string;
  taxes: { label: string; base: string; amount: string }[];
  recurring: { label: string; amount: string }[];
  hasRecurring: boolean;
  paid: string;
  balance: string;
  hasPayments: boolean;
  totalMinor: number;
  /** Per-branch lines without a branch count: totals read "… + 100 / branch". */
  branchesOpen: boolean;
  branchNote: string;
}

export interface DocumentContext {
  lang: string;
  dir: "rtl" | "ltr";
  isRtl: boolean;
  locale: string;
  t: DocLabels;
  /** onColor is readable on top of color: white, or near-black on light accents. */
  brand: { color: string; onColor: string };
  business: BusinessProfile & { displayName: string };
  client: ClientProfile & { displayName: string; addressLines: string[]; contactLine: string };
  doc: Record<string, string | boolean | number>;
  sections: SectionView[];
  hasSections: boolean;
  /** Notes and terms, one entry per line, without typed numbering. */
  notesItems: string[];
  termsItems: string[];
  /** More than one term: numbered; a lot of them: in two columns. */
  severalTerms: boolean;
  longTerms: boolean;
  totals: TotalsView;
  /** Totals added to a layout that can't print them itself (old-layouts.ts). */
  addedTotals?: TotalsGroupView[];
  /** Contracts only: clauses rendered from Markdown. */
  bodyHtml?: string;
}

/** White or near-black, whichever has more contrast on `hex`. */
export function readableOn(hex: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "#ffffff";
  const [r, g, b] = m.slice(1).map((x) => {
    const c = parseInt(x, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast of white vs. near-black (#15181e, luminance ≈ 0.009).
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.059 ? "#ffffff" : "#15181e";
}

function clientView(client: ClientProfile) {
  const addressLines = [
    client.address,
    [client.city, client.country].filter(Boolean).join(", "),
  ].filter((x): x is string => Boolean(x && x.trim()));
  const contactLine = [client.phone, client.email].filter(Boolean).join(" · ");
  return {
    ...client,
    displayName: client.legalName?.trim() || client.name,
    addressLines,
    contactLine,
  };
}

function periodText(line: DocSection["lines"][number], lang: DocLang): string {
  const custom = pickText(line.periodText, line.translations, "periodText", lang);
  if (custom) return custom;
  const isRecurring = line.cycle !== "ONE_TIME" && line.cycle !== "ON_DEMAND";
  if (!isRecurring && line.startDate && line.endDate) {
    return formatDocDateRange(line.startDate, line.endDate, lang);
  }
  const base = cycleLabel(line.cycle, line.intervalCount, lang);
  if (isRecurring && line.startDate) {
    const sep = lang === "AR" ? "، " : ", ";
    return `${base}${sep}${startingFrom(formatDocDate(line.startDate, lang), lang)}`;
  }
  return base;
}

/** Some amount has cents, so every amount prints them. */
function usesDecimals(
  sections: DocSection[],
  currency: string,
  taxEnabled: boolean,
  branchCount?: number | null,
): boolean {
  const factor = minorUnitFactor(currency);
  return sections.some(
    (s) =>
      s.kind !== "CONTENT" &&
      s.lines.some((l) => {
        if (l.isIncluded) return false;
        const a = computeLine(l, taxEnabled, branchCount);
        return [l.unitPriceMinor, a.grossMinor, a.netMinor, a.taxMinor].some((m) => m % factor !== 0);
      }),
  );
}

/** "1. Payment within 14 days" / "- …" → "Payment within 14 days". */
export function textItems(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-–•*]|\(?\d{1,2}[.)])\s+/, "").trim())
    .filter(Boolean);
}

/** A text section: what each item says, with blanks for everything priced. */
function contentSection(section: DocSection, index: number, lang: DocLang, t: DocLabels): SectionView {
  const lines = section.lines.map(
    (line, i): LineView => ({
      marker: String(i + 1),
      label: pickText(line.periodText, line.translations, "periodText", lang),
      description: pickText(line.description, line.translations, "description", lang),
      details: pickText(line.details, line.translations, "details", lang),
      period: "",
      quantity: "",
      unit: "",
      unitPrice: "",
      discount: "",
      hasDiscount: false,
      taxRate: "",
      isTaxed: false,
      tax: "",
      amount: "",
      netAmount: "",
      total: "",
      isIncluded: false,
      isRecurring: false,
      cycle: "",
      isPerBranch: false,
      branchNote: "",
    }),
  );
  return {
    index,
    kind: "CONTENT",
    isStandard: false,
    isRecurring: false,
    isOptional: false,
    isContent: true,
    listStyle: section.listStyle ?? "NUMBERED",
    hasDetails: lines.some((l) => l.details),
    twoColumns:
      lines.length >= 6 &&
      ["NUMBERED", "BULLETS", "CHECKS", "CROSSES"].includes(section.listStyle ?? "NUMBERED") &&
      lines.every((l) => !l.details && l.description.length <= 60),
    title: pickText(section.title, section.translations, "title", lang),
    description: pickText(section.description, section.translations, "description", lang),
    note: "",
    showPeriod: false,
    showQuantity: false,
    showDiscount: false,
    showTax: false,
    showTaxColumn: false,
    showGroupsAfter: false,
    columnCount: 4,
    showTotalsAfter: false,
    subtotal: "",
    lines,
  };
}

export function buildSections(
  sections: DocSection[],
  opts: {
    lang: DocLang;
    currency: string;
    taxEnabled: boolean;
    t: DocLabels;
    branchCount?: number | null;
    isInvoice?: boolean;
  },
): SectionView[] {
  const { lang, currency, taxEnabled, t, branchCount } = opts;
  const branchesKnown = Boolean(branchCount && branchCount > 0);
  const decimals = usesDecimals(sections, currency, taxEnabled, branchCount);
  const money = (minor: number) => formatDocAmount(minor, currency, lang, decimals);
  const lastStandard = sections.map((s) => s.kind).lastIndexOf("STANDARD");
  // Totals stand under the prices they add up: a table of "Included" items
  // after them doesn't pull the totals away.
  const lastTable = (counts: (s: DocSection) => boolean) =>
    sections.reduce(
      (last, s, i) => ((s.kind === "STANDARD" || s.kind === "RECURRING") && s.lines.length && counts(s) ? i : last),
      -1,
    );
  const withPrices = lastTable((s) => s.lines.some((l) => !l.isIncluded));
  const lastPriced = withPrices >= 0 ? withPrices : lastTable(() => true);

  return sections
    .map((section, index): SectionView => {
      if (section.kind === "CONTENT") return contentSection(section, index, lang, t);
      const lines = section.lines.map((line, i): LineView => {
        const a = computeLine(line, taxEnabled, branchCount);
        const isRecurring = line.cycle !== "ONE_TIME";
        const isPerBranch = Boolean(line.perBranch) && !line.isIncluded;
        const perBranchOpen = isPerBranch && !branchesKnown;
        // On an invoice what was used is counted: an ordinary quantity × price.
        const perUse = !opts.isInvoice && isRate(line);
        const net = perUse ? computeLine({ ...line, quantity: 1 }, taxEnabled, branchCount).netMinor : a.netMinor;
        const unit = pickText(line.unit, line.translations, "unit", lang);
        const join = (...parts: string[]) => parts.filter(Boolean).join(" ");
        const netAmount = line.isIncluded
          ? t.included
          : join(
              money(net),
              perBranchOpen ? `/ ${t.branch}` : "",
              perUse ? usageSuffix(line.cycle, unit, lang) : "",
            );
        const amount = line.isIncluded ? t.included : join(netAmount, priceSuffix(line.cycle, lang));
        const perBranchUnit = computeLine(line, taxEnabled, 1).netMinor;
        return {
          marker: section.kind === "OPTIONAL" ? optionMarker(i, lang) : String(i + 1),
          description: pickText(line.description, line.translations, "description", lang),
          details: pickText(line.details, line.translations, "details", lang),
          period: periodText(line, lang),
          quantity: formatQuantity(line.quantity, lang),
          unit: unitAfter(line.quantity, unit, lang),
          unitPrice: line.isIncluded ? "—" : money(line.unitPriceMinor),
          discount: line.discountPct > 0 ? formatPct(line.discountPct, lang) : "",
          hasDiscount: line.discountPct > 0 && !line.isIncluded,
          taxRate: lineIsTaxed(line, taxEnabled) ? formatPct(line.taxRatePct, lang) : "—",
          isTaxed: lineIsTaxed(line, taxEnabled),
          tax: money(a.taxMinor),
          amount,
          netAmount,
          label: "",
          total: line.isIncluded ? t.included : money(a.totalMinor),
          isIncluded: line.isIncluded,
          isRecurring,
          cycle: cycleLabel(line.cycle, line.intervalCount, lang),
          isPerBranch,
          branchNote:
            isPerBranch && branchesKnown
              ? `${branchCountText(branchCount!, lang)} × ${money(perBranchUnit)}`
              : "",
        };
      });

      const showQuantity = section.lines.some((l) => l.quantity !== 1);
      const showDiscount = lines.some((l) => l.hasDiscount);
      const showTax = lines.some((l) => l.isTaxed);
      // One rate for everything is stated once, in the totals.
      const rates = new Set(lines.filter((l) => !l.isIncluded).map((l) => l.taxRate));
      const hasTotal = section.kind !== "OPTIONAL" && section.lines.some((l) => opts.isInvoice || !isRate(l));
      const defaultTitle =
        section.kind === "RECURRING"
          ? t.recurringCharges
          : section.kind === "OPTIONAL"
            ? t.optionalServices
            : "";
      const title = pickText(section.title, section.translations, "title", lang);
      const subtotal = section.lines.reduce(
        (s, l) => s + computeLine(l, taxEnabled, branchCount).netMinor,
        0,
      );

      return {
        index,
        kind: section.kind,
        isStandard: section.kind === "STANDARD",
        isRecurring: section.kind === "RECURRING",
        isOptional: section.kind === "OPTIONAL",
        isContent: false,
        listStyle: "",
        hasDetails: lines.some((l) => l.details),
        twoColumns: false,
        title: section.title === null || section.title === undefined ? defaultTitle : title,
        description: pickText(section.description, section.translations, "description", lang),
        note:
          section.kind === "OPTIONAL"
            ? section.optionRule === "ONE"
              ? t.optionsOne
              : t.optionsAny
            : "",
        // A plain one-off price needs no "One-time payment" beside it.
        showPeriod: section.lines.some(
          (l) =>
            l.cycle !== "ONE_TIME" ||
            Boolean(pickText(l.periodText, l.translations, "periodText", lang)) ||
            Boolean(l.startDate && l.endDate),
        ),
        showQuantity,
        showDiscount,
        showTax,
        showTaxColumn: showTax && (rates.size > 1 || !hasTotal),
        showGroupsAfter: index === lastPriced,
        columnCount: 3 + 1 + (showQuantity ? 2 : 0) + (showDiscount ? 1 : 0) + (showTax ? 1 : 0),
        showTotalsAfter: index === lastStandard,
        subtotal: money(subtotal),
        lines,
      };
    })
    .filter((s) => s.lines.length > 0 || (s.isContent && Boolean(s.description || s.title)));
}

export function totalsView(
  sections: DocSection[],
  opts: {
    lang: DocLang;
    currency: string;
    taxEnabled: boolean;
    t: DocLabels;
    paidMinor?: number;
    branchCount?: number | null;
    isInvoice?: boolean;
  },
): TotalsView {
  const { lang, currency, taxEnabled, t, branchCount } = opts;
  const totals = computeTotals(sections, taxEnabled, branchCount);
  // Without a branch count, split each figure into its fixed part and its
  // per-branch part: priced for 1 and for 2 branches, the difference is
  // what one branch adds.
  const two = totals.branchesOpen ? computeTotals(sections, taxEnabled, 2) : null;
  const decimals = usesDecimals(sections, currency, taxEnabled, branchCount);
  const plain = (minor: number) => formatDocAmount(minor, currency, lang, decimals);
  const split = (one: number, twice: number | undefined) => {
    if (twice === undefined) return plain(one);
    const perBranch = twice - one;
    const fixed = one - perBranch;
    if (perBranch === 0) return plain(one);
    const tail = `${plain(perBranch)} / ${t.branch}`;
    return fixed === 0 ? tail : `${plain(fixed)} + ${tail}`;
  };
  const money = plain;
  const paid = opts.paidMinor ?? 0;

  // What makes up a total: only worth listing when something is added or taken off.
  const breakdown = (
    part: { grossMinor: number; discountMinor: number; taxes: TaxBucket[] },
    show: (minor: number, pick: (t: DocTotals) => number) => string,
  ) => {
    if (!part.discountMinor && !part.taxes.length) return [];
    return [
      { label: t.subtotal, amount: show(part.grossMinor, (x) => x.grossMinor) },
      ...(part.discountMinor
        ? [{ label: t.discount, amount: `−${show(part.discountMinor, (x) => x.discountMinor)}` }]
        : []),
      ...part.taxes.map((b) => {
        const bucketOf = (x: DocTotals) => x.taxes.find((y) => y.ratePct === b.ratePct);
        return {
          label: taxRowLabel(
            t.taxShort,
            b.ratePct,
            part.taxes.length > 1 ? show(b.baseMinor, (x) => bucketOf(x)?.baseMinor ?? 0) : null,
            lang,
          ),
          amount: show(b.taxMinor, (x) => bucketOf(x)?.taxMinor ?? 0),
        };
      }),
    ];
  };
  const groups: TotalsGroupView[] = [];
  const hasOneTimeLines = sections.some(
    (s) => s.kind === "STANDARD" || (s.kind === "RECURRING" && s.lines.some((l) => l.cycle === "ONE_TIME")),
  );
  // "Included" items and prices per use ("0.10 / transaction") add up to
  // nothing yet: no total, rather than a total of 0. An invoice always has one.
  if (totals.grossMinor > 0 || (opts.isInvoice && hasOneTimeLines && !totals.recurring.length)) {
    const show = (minor: number, pick: (x: DocTotals) => number) => split(minor, two ? pick(two) : undefined);
    groups.push({
      title: t.oneTime,
      isRecurring: false,
      rows: breakdown(totals, show),
      totalLabel: opts.isInvoice && !paid ? t.totalDue : t.total,
      total: show(totals.totalMinor, (x) => x.totalMinor),
    });
  }
  for (const r of totals.recurring) {
    const show = (minor: number) => `${plain(minor)}${r.perBranch ? ` / ${t.branch}` : ""}`;
    groups.push({
      title: cycleLabel(r.cycle, r.intervalCount, lang),
      isRecurring: true,
      rows: breakdown(r, show),
      totalLabel: cycleTotalLabel(r.cycle, r.intervalCount, lang),
      total: show(r.totalMinor),
    });
  }

  return {
    groups,
    hasGroups: groups.length > 0,
    severalGroups: groups.length > 1,
    hasLines: sections.some((s) => s.kind === "STANDARD" && s.lines.length > 0),
    hasDiscount: totals.discountMinor > 0,
    hasTax: totals.taxes.length > 0,
    gross: split(totals.grossMinor, two?.grossMinor),
    discount: split(totals.discountMinor, two?.discountMinor),
    subtotal: split(totals.subtotalMinor, two?.subtotalMinor),
    tax: split(totals.taxMinor, two?.taxMinor),
    total: split(totals.totalMinor, two?.totalMinor),
    taxes: totals.taxes.map((b) => {
      const other = two?.taxes.find((x) => x.ratePct === b.ratePct);
      return {
        label: `${t.taxShort} ${formatPct(b.ratePct, lang)}`,
        base: split(b.baseMinor, other?.baseMinor),
        amount: split(b.taxMinor, other?.taxMinor),
      };
    }),
    recurring: totals.recurring.map((r) => ({
      label: cycleLabel(r.cycle, r.intervalCount, lang),
      amount: `${money(r.totalMinor)}${r.perBranch ? ` / ${t.branch}` : ""}`,
    })),
    hasRecurring: totals.recurring.length > 0,
    paid: money(paid),
    balance: money(Math.max(totals.totalMinor - paid, 0)),
    hasPayments: paid > 0,
    totalMinor: totals.totalMinor,
    branchesOpen: totals.branchesOpen,
    branchNote: totals.branchesOpen ? t.branchesOpenNote : "",
  };
}

/** The document without its totals, as if nothing added up. */
const withoutTotals = (totals: TotalsView): TotalsView => ({
  ...totals,
  groups: [],
  hasGroups: false,
  severalGroups: false,
  recurring: [],
  hasRecurring: false,
  branchNote: "",
});

/**
 * Sections know where totals belong; this keeps the place only where there is a
 * total to print. Without any, the KDV rate stands beside each price instead.
 */
const placeTotals = (sections: SectionView[], totals: TotalsView): SectionView[] => {
  const oneTime = totals.groups.some((g) => !g.isRecurring);
  return sections.map((s) => ({
    ...s,
    showTotalsAfter: s.showTotalsAfter && oneTime,
    showGroupsAfter: s.showGroupsAfter && totals.hasGroups,
    showTaxColumn: s.showTaxColumn || (s.showTax && !totals.hasGroups),
  }));
};

function businessView(business: BusinessProfile) {
  return { ...business, displayName: business.legalName?.trim() || business.name };
}

function salesContext(
  input: SalesDocInput,
  business: BusinessProfile,
  lang: DocLang,
): DocumentContext {
  const t = labelsFor(lang);
  const currency = input.currencyCode;
  const text = (field: "title" | "subtitle" | "subject" | "notes" | "terms" | "footerNote") =>
    pickText(input[field], input.translations, field, lang);
  const isQuote = input.kind === "QUOTATION";
  const common = { lang, currency, taxEnabled: input.taxEnabled, t, branchCount: input.branchCount, isInvoice: !isQuote };
  const branches = input.branchCount && input.branchCount > 0 ? input.branchCount : null;
  const options = resolveOptions(input.kind, input.options);
  const termsItems = textItems(text("terms"));
  const sums = totalsView(input.sections, { ...common, paidMinor: input.paidMinor });
  const totals = options.total ? sums : withoutTotals(sums);

  return {
    lang: lang.toLowerCase(),
    dir: isRtl(lang) ? "rtl" : "ltr",
    isRtl: isRtl(lang),
    locale: intlLocale(lang),
    t,
    brand: { color: business.accentColor, onColor: readableOn(business.accentColor) },
    business: businessView(business),
    client: clientView(input.client),
    doc: {
      kind: input.kind,
      isQuotation: isQuote,
      isInvoice: !isQuote,
      heading: text("title") || (isQuote ? t.quotation : t.invoice),
      numberLabel: isQuote ? t.quotationNo : t.invoiceNo,
      number: input.number,
      status: input.status ?? "",
      issueDate: formatDocDate(input.issueDate, lang),
      validUntil: formatDocDate(input.validUntil, lang),
      dueDate: formatDocDate(input.dueDate, lang),
      subtitle: text("subtitle"),
      subject: text("subject"),
      notes: text("notes"),
      terms: text("terms"),
      footerNote: text("footerNote") || allPricesNote(currency, lang),
      currency,
      currencyLabel: currencyShort(currency, lang),
      quotationNumber: input.quotationNumber ?? "",
      branchCount: branches ?? "",
      branches: branches ? branchCountText(branches, lang) : "",
      showSignature: options.signature,
      showBankDetails: options.bankDetails && Boolean(business.bankDetails?.trim()),
    },
    sections: placeTotals(buildSections(input.sections, common), totals),
    hasSections: input.sections.some((s) => s.lines.length > 0),
    notesItems: textItems(text("notes")),
    termsItems,
    severalTerms: termsItems.length > 1,
    longTerms: termsItems.length > 5,
    totals,
  };
}

function contractContext(
  input: ContractDocInput,
  business: BusinessProfile,
  lang: DocLang,
): DocumentContext {
  const t = labelsFor(lang);
  const currency = input.currencyCode;
  const body = pickText(input.body, input.translations, "body", lang);
  const sections = input.quotation?.sections ?? [];
  const taxEnabled = input.quotation?.taxEnabled ?? false;
  const common = { lang, currency, taxEnabled, t, branchCount: input.branchCount };
  const totals = totalsView(sections, common);
  const money = (minor: number | null | undefined) =>
    minor ? formatDocAmount(minor, currency, lang) : "";
  const billing =
    input.billingPeriod === "MONTHLY"
      ? cycleLabel("MONTHLY", 1, lang)
      : input.billingPeriod === "ONE_TIME"
        ? cycleLabel("ONE_TIME", 1, lang)
        : input.billingPeriod === "MILESTONE"
          ? lang === "AR"
            ? "حسب المراحل"
            : lang === "TR"
              ? "Aşamalara göre"
              : "By milestone"
          : "";

  return {
    lang: lang.toLowerCase(),
    dir: isRtl(lang) ? "rtl" : "ltr",
    isRtl: isRtl(lang),
    locale: intlLocale(lang),
    t,
    brand: { color: business.accentColor, onColor: readableOn(business.accentColor) },
    business: businessView(business),
    client: clientView(input.client),
    doc: {
      kind: "CONTRACT",
      heading: pickText(input.title, input.translations, "title", lang) || t.contract,
      defaultHeading: t.contract,
      numberLabel: t.contractNo,
      number: input.number,
      status: input.status ?? "",
      startDate: formatDocDate(input.startDate, lang),
      endDate: formatDocDate(input.endDate, lang),
      signedAt: formatDocDate(input.signedAt, lang),
      issueDate: formatDocDate(input.signedAt ?? input.startDate ?? new Date(), lang),
      value: money(input.valueMinor),
      monthlyAmount: money(input.monthlyAmountMinor),
      billing,
      currency,
      currencyLabel: currencyShort(currency, lang),
      quotationNumber: input.quotation?.number ?? "",
      footerNote: allPricesNote(currency, lang),
    },
    sections: placeTotals(buildSections(sections, common), totals),
    hasSections: sections.some((s) => s.lines.length > 0),
    notesItems: [],
    termsItems: [],
    severalTerms: false,
    longTerms: false,
    totals,
    bodyHtml: body ? (marked.parse(body, { async: false, gfm: true, breaks: true }) as string) : "",
  };
}

export function buildDocumentContext(
  input: DocumentInput,
  business: BusinessProfile,
  lang: DocLang,
): DocumentContext {
  return input.kind === "CONTRACT"
    ? contractContext(input, business, lang)
    : salesContext(input, business, lang);
}
