"use client";

import { Building2, Plus } from "lucide-react";

import { blankLine, blankPriceSection, commonTaxRate, type SalesEditorState } from "~/components/documents/editor/model";
import { Button } from "~/components/ui/button";
import { branchesLabel, branchMonthlyMinor } from "~/lib/billing";
import { branchChargeText } from "~/lib/documents/blocks";
import { formatMinor } from "~/lib/money";
import { api } from "~/trpc/react";

/**
 * For a client billed per branch (company "Per branch" model or an active
 * per-branch contract): one click adds the monthly charge as a per-branch
 * line and sets the invoice's number of branches.
 */
export function BranchChargeHint({
  state,
  onChange,
}: {
  state: SalesEditorState;
  onChange: (next: SalesEditorState) => void;
}) {
  const companyId = state.companyId;
  const { data: company } = api.company.byId.useQuery(companyId, { enabled: Boolean(companyId) });
  const { data: contracts } = api.contract.listByCompany.useQuery(companyId, { enabled: Boolean(companyId) });
  const { data: settings } = api.settings.get.useQuery();

  const charges = [
    ...(company?.billingModel === "PER_BRANCH" && company.defaultRateMinor && company.branchCount
      ? [{ key: "company", contractId: null, name: "Monthly service", branches: company.branchCount, priceMinor: company.defaultRateMinor }]
      : []),
    ...(contracts ?? [])
      .filter((c) => c.status === "ACTIVE" && c.pricePerBranchMinor != null && c.branchCount)
      .map((c) => ({ key: c.id, contractId: c.id, name: c.title, branches: c.branchCount!, priceMinor: c.pricePerBranchMinor! })),
  ];
  if (!charges.length) return null;

  const currency = state.currencyCode || company?.currencyCode || "USD";

  function add(charge: (typeof charges)[number]) {
    const rate = commonTaxRate(state) ?? settings?.defaultTaxRatePct ?? 20;
    const { base, translations } = branchChargeText(state.language, new Date(state.issueDate || Date.now()));
    const line = {
      ...blankLine(rate),
      ...base,
      translations,
      // A contract's own title says more than "Monthly service per branch".
      ...(charge.contractId ? { description: charge.name, details: base.description } : {}),
      unitPriceMinor: charge.priceMinor,
      perBranch: true,
    };
    if (charge.contractId) {
      line.translations = Object.fromEntries(
        Object.entries(translations).map(([lang, t]) => [lang, { details: t?.description, periodText: t?.periodText }]),
      );
    }
    const sections = [...state.sections];
    const i = sections.findIndex((s) => s.kind === "STANDARD");
    if (i === -1) {
      sections.unshift({ ...blankPriceSection("STANDARD", rate), lines: [line] });
    } else {
      const lines = sections[i]!.lines.filter((l) => l.description.trim());
      sections[i] = { ...sections[i]!, lines: [...lines, line] };
    }
    onChange({
      ...state,
      sections,
      branchCount: String(charge.branches),
      contractId: charge.contractId ?? state.contractId,
    });
  }

  return (
    <div className="glass-card mb-3 space-y-2 px-4 py-3 text-md">
      <p className="flex items-center gap-2 text-ink">
        <Building2 aria-hidden className="size-4 text-icon-subtle" />
        {company?.name} is billed per branch. Add the monthly charge:
      </p>
      <div className="flex flex-wrap gap-2">
        {charges.map((c) => (
          <Button key={c.key} variant="secondary" size="sm" onClick={() => add(c)}>
            <Plus aria-hidden />
            {c.name}: {branchesLabel(c.branches)} × {formatMinor(c.priceMinor, currency)} ={" "}
            {formatMinor(branchMonthlyMinor(c.priceMinor, c.branches) ?? 0, currency)}
          </Button>
        ))}
      </div>
    </div>
  );
}
