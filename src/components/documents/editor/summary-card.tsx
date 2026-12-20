"use client";

import { useMemo } from "react";

import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { isRate } from "~/lib/documents/calc";
import { labelsFor } from "~/lib/documents/i18n";
import { type DocSection, resolveOptions } from "~/lib/documents/types";
import { totalsView } from "~/lib/documents/view-model";
import { cn } from "~/lib/utils";

import { BareNumber, InlineField } from "./fields";
import {
  commonTaxRate,
  editorToSections,
  parseBranchCount,
  type SalesEditorState,
  type SalesKind,
  setTaxEnabled,
  setTaxRate,
} from "./model";

/** KDV for the whole document, and what the client will pay: the same sums the document prints. */
export function SummaryCard({
  kind,
  state,
  defaultRatePct,
  readOnly,
  onChange,
}: {
  kind: SalesKind;
  state: SalesEditorState;
  defaultRatePct: number;
  readOnly?: boolean;
  onChange: (next: SalesEditorState) => void;
}) {
  const rate = commonTaxRate(state);
  const totals = useMemo(
    () =>
      totalsView(editorToSections(state.sections) as DocSection[], {
        lang: "EN",
        currency: state.currencyCode || "USD",
        taxEnabled: state.taxEnabled,
        t: labelsFor("EN"),
        branchCount: parseBranchCount(state.branchCount),
        isInvoice: kind === "INVOICE",
      }),
    [state.sections, state.currencyCode, state.taxEnabled, state.branchCount, kind],
  );
  const printed = resolveOptions(kind, state.options).total;
  const perUse = state.sections.some(
    (s) => s.kind !== "CONTENT" && s.lines.some((l) => isRate(l) && !l.isIncluded && l.unitPriceMinor > 0),
  );
  const perBranch = state.sections.some((s) => s.lines.some((l) => l.perBranch && !l.isIncluded));

  return (
    <section className="glass-card @container mb-3 p-4" aria-label="VAT and total">
      <div className="grid gap-x-8 gap-y-5 @lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex h-9 cursor-pointer items-center gap-2.5 text-md font-medium text-ink">
              <Switch
                checked={state.taxEnabled}
                onCheckedChange={(on) => onChange(setTaxEnabled(state, on, defaultRatePct || 20))}
              />
              Add VAT (KDV)
            </label>
            {state.taxEnabled ? (
              rate === null ? (
                <span className="flex items-center gap-2 text-md text-ink-secondary">
                  Rates differ by line
                  {readOnly ? null : (
                    <Button variant="secondary" size="sm" onClick={() => onChange(setTaxRate(state, defaultRatePct || 20))}>
                      Use {defaultRatePct || 20}% for all
                    </Button>
                  )}
                </span>
              ) : (
                <InlineField label="%" className="w-24">
                  <BareNumber
                    aria-label="VAT rate in percent"
                    value={rate ?? defaultRatePct}
                    max={100}
                    onValueChange={(v) => onChange(setTaxRate(state, v))}
                  />
                </InlineField>
              )
            ) : null}
          </div>
          <p className="text-sm text-ink-subtle">
            {state.taxEnabled
              ? totals.hasGroups && printed
                ? "Prices are entered without VAT. It is added once, in the total."
                : "Prices are entered without VAT. The rate is printed beside each price."
              : "The document shows no VAT."}
          </p>
          {kind === "QUOTATION" && totals.hasGroups ? (
            <label className="flex h-9 w-fit cursor-pointer items-center gap-2.5 text-md font-medium text-ink">
              <Switch
                checked={printed}
                onCheckedChange={(total) => onChange({ ...state, options: { ...state.options, total } })}
              />
              Print the total
            </label>
          ) : null}
          {perBranch ? (
            <div>
              <InlineField label="Number of branches" className="w-56">
                <input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  placeholder="Open"
                  value={state.branchCount}
                  onChange={(e) => onChange({ ...state, branchCount: e.target.value })}
                  className="h-full w-full min-w-0 bg-transparent text-end tabular-nums text-ink outline-none placeholder:text-ink-subtle focus-visible:shadow-none"
                />
              </InlineField>
              <p className="mt-1 text-sm text-ink-subtle">Left open, totals are printed per branch.</p>
            </div>
          ) : null}
        </div>

        <div className="space-y-4" aria-live="polite">
          {totals.hasGroups && printed ? (
            totals.groups.map((g) => (
              <dl key={g.title} className="space-y-1 text-md">
                {g.rows.map((r) => (
                  <div key={r.label} className="flex justify-between gap-6">
                    <dt className="text-ink-secondary">{r.label}</dt>
                    <dd className="tabular-nums text-ink">{r.amount}</dd>
                  </div>
                ))}
                <div
                  className={cn(
                    "flex items-baseline justify-between gap-6 font-semibold text-ink",
                    g.rows.length > 0 && "border-t border-line pt-1.5",
                  )}
                >
                  <dt>{g.totalLabel}</dt>
                  <dd className="text-lg tabular-nums">
                    {g.total} <span className="text-sm font-normal text-ink-subtle">{state.currencyCode}</span>
                  </dd>
                </div>
              </dl>
            ))
          ) : (
            <p className="text-md text-ink-subtle">
              {totals.hasGroups
                ? "The page is printed without a total."
                : perUse
                  ? "These prices are charged per use, so no total is printed."
                  : "The total appears here once a line has a price."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
