import { type BillingCycle, type DocLine, type DocSection } from "./types";

/**
 * Money maths for document lines. Everything is integer minor units and every
 * rounding happens per line, so a printed line always adds up to the printed
 * total.
 *
 *  gross    = quantity × unit price
 *  discount = gross × discount%
 *  net      = gross − discount          (the line amount)
 *  tax      = net × KDV%                (when KDV is on for the document and the line)
 *
 * Per-branch lines are multiplied by the document's branch count. With no
 * count given they are priced for one branch and the totals keep the
 * per-branch part apart, so it can print as "… + 100 / branch".
 *
 * STANDARD sections add up to the document total, whatever their lines'
 * cycles (an invoice charges everything on it). RECURRING sections are
 * totalled by cycle instead: monthly lines make a monthly total with its own
 * KDV, one-time lines join the document total, and prices per use ("75 /
 * hour") are not totalled. OPTIONAL sections are extras the client may pick,
 * and CONTENT sections are text — neither reaches a total.
 */

export interface LineAmounts {
  grossMinor: number;
  discountMinor: number;
  netMinor: number;
  taxMinor: number;
  totalMinor: number;
}

const ZERO: LineAmounts = {
  grossMinor: 0,
  discountMinor: 0,
  netMinor: 0,
  taxMinor: 0,
  totalMinor: 0,
};

export function lineIsTaxed(line: Pick<DocLine, "taxEnabled" | "taxRatePct" | "isIncluded">, docTaxEnabled: boolean) {
  return docTaxEnabled && line.taxEnabled && !line.isIncluded && line.taxRatePct > 0;
}

/** How many times a line's price is charged for the branches. */
export function branchMultiplier(line: Pick<DocLine, "perBranch">, branchCount?: number | null) {
  if (!line.perBranch) return 1;
  return branchCount && branchCount > 0 ? branchCount : 1;
}

export function computeLine(
  line: Pick<
    DocLine,
    "quantity" | "unitPriceMinor" | "discountPct" | "isIncluded" | "taxEnabled" | "taxRatePct" | "perBranch"
  >,
  docTaxEnabled: boolean,
  branchCount?: number | null,
): LineAmounts {
  if (line.isIncluded) return ZERO;
  const quantity =
    (Number.isFinite(line.quantity) ? line.quantity : 0) * branchMultiplier(line, branchCount);
  const unit = Number.isFinite(line.unitPriceMinor) ? line.unitPriceMinor : 0;
  const pct = Math.min(Math.max(line.discountPct || 0, 0), 100);
  const grossMinor = Math.round(quantity * unit);
  const discountMinor = Math.round((grossMinor * pct) / 100);
  const netMinor = grossMinor - discountMinor;
  const taxMinor = lineIsTaxed(line, docTaxEnabled)
    ? Math.round((netMinor * line.taxRatePct) / 100)
    : 0;
  return { grossMinor, discountMinor, netMinor, taxMinor, totalMinor: netMinor + taxMinor };
}

/**
 * A price per unit used ("75 / hour", "0.10 / transaction"): how much is used is
 * only known when it is billed, so a quotation never totals it.
 */
export function isRate(line: Pick<DocLine, "cycle" | "perUse">): boolean {
  return line.cycle === "ON_DEMAND" || Boolean(line.perUse);
}

/** Cycles a contract can bill on its own schedule. */
export function isRecurringCycle(cycle: BillingCycle): boolean {
  return cycle !== "ONE_TIME" && cycle !== "ON_DEMAND" && cycle !== "DAILY";
}

/**
 * The kind a quotation's price table needs for its totals to come out right:
 * once any line repeats or is on demand, the table is totalled by cycle.
 */
export function priceTableKind(lines: Pick<DocLine, "cycle">[]): "STANDARD" | "RECURRING" {
  return lines.some((l) => l.cycle !== "ONE_TIME") ? "RECURRING" : "STANDARD";
}

export interface TaxBucket {
  ratePct: number;
  baseMinor: number;
  taxMinor: number;
}

export interface RecurringBucket {
  cycle: BillingCycle;
  intervalCount: number;
  /** Per-branch charges while the branch count is not given. */
  perBranch: boolean;
  grossMinor: number;
  discountMinor: number;
  netMinor: number;
  taxMinor: number;
  totalMinor: number;
  taxes: TaxBucket[];
}

export interface DocTotals {
  /** STANDARD sections, plus the one-time lines of RECURRING ones. */
  grossMinor: number;
  discountMinor: number;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  taxes: TaxBucket[];
  /** RECURRING-section charges grouped by cycle. */
  recurring: RecurringBucket[];
  /** Sum of OPTIONAL-section lines (informational). */
  optionalMinor: number;
  /** Some line is per-branch and no branch count was given. */
  branchesOpen: boolean;
  /** With branchesOpen: the STANDARD totals split into fixed and per-branch parts. */
  fixedTotalMinor: number;
  perBranchTotalMinor: number;
}

function addTax(buckets: TaxBucket[], ratePct: number, amounts: LineAmounts) {
  let bucket = buckets.find((b) => b.ratePct === ratePct);
  if (!bucket) {
    bucket = { ratePct, baseMinor: 0, taxMinor: 0 };
    buckets.push(bucket);
    buckets.sort((a, b) => b.ratePct - a.ratePct);
  }
  bucket.baseMinor += amounts.netMinor;
  bucket.taxMinor += amounts.taxMinor;
}

export function computeTotals(
  sections: DocSection[],
  docTaxEnabled: boolean,
  branchCount?: number | null,
): DocTotals {
  const open = !(branchCount && branchCount > 0);
  const totals: DocTotals = {
    grossMinor: 0,
    discountMinor: 0,
    subtotalMinor: 0,
    taxMinor: 0,
    totalMinor: 0,
    taxes: [],
    recurring: [],
    optionalMinor: 0,
    branchesOpen: false,
    fixedTotalMinor: 0,
    perBranchTotalMinor: 0,
  };
  const recurring = new Map<string, RecurringBucket>();

  for (const section of sections) {
    if (section.kind === "CONTENT") continue;
    for (const line of section.lines) {
      const a = computeLine(line, docTaxEnabled, branchCount);
      const taxed = lineIsTaxed(line, docTaxEnabled);
      const openBranch = open && Boolean(line.perBranch) && !line.isIncluded;
      if (section.kind === "OPTIONAL") {
        totals.optionalMinor += a.netMinor;
        continue;
      }
      if (openBranch) totals.branchesOpen = true;
      if (section.kind === "STANDARD" || line.cycle === "ONE_TIME") {
        if (openBranch) totals.perBranchTotalMinor += a.totalMinor;
        else totals.fixedTotalMinor += a.totalMinor;
        totals.grossMinor += a.grossMinor;
        totals.discountMinor += a.discountMinor;
        totals.subtotalMinor += a.netMinor;
        totals.taxMinor += a.taxMinor;
        if (taxed) addTax(totals.taxes, line.taxRatePct, a);
        continue;
      }
      // "Included" lines add nothing, and prices per use have no total.
      if (line.isIncluded || isRate(line)) continue;
      const intervalCount = line.cycle === "EVERY_N_MONTHS" ? line.intervalCount : 1;
      const key = `${line.cycle}:${intervalCount}:${openBranch}`;
      const bucket = recurring.get(key) ?? {
        cycle: line.cycle,
        intervalCount,
        perBranch: openBranch,
        grossMinor: 0,
        discountMinor: 0,
        netMinor: 0,
        taxMinor: 0,
        totalMinor: 0,
        taxes: [],
      };
      bucket.grossMinor += a.grossMinor;
      bucket.discountMinor += a.discountMinor;
      bucket.netMinor += a.netMinor;
      bucket.taxMinor += a.taxMinor;
      bucket.totalMinor += a.totalMinor;
      if (taxed) addTax(bucket.taxes, line.taxRatePct, a);
      recurring.set(key, bucket);
    }
  }

  totals.totalMinor = totals.subtotalMinor + totals.taxMinor;
  totals.recurring = [...recurring.values()];
  return totals;
}
