"use client";

import {
  BookmarkPlus,
  Check,
  Copy,
  FileSignature,
  MoreHorizontal,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { DocWorkspace } from "~/components/documents/doc-workspace";
import { QUOTATION_BADGE } from "~/components/documents/status";
import { editorPayload, editorToDocInput, parseBranchCount, saveProblem } from "~/components/documents/editor/model";
import { SalesDocEditor } from "~/components/documents/sales-doc-editor";
import { SaveTemplateDialog } from "~/components/documents/save-template-dialog";
import { TranslateButton } from "~/components/documents/translate-button";
import { useClientProfile, usePreview, useSalesDocState } from "~/components/documents/use-sales-doc";
import { useTranslate } from "~/components/documents/use-translate";
import { Field } from "~/components/shared/field";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter } from "~/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { toast } from "~/components/ui/toast";
import { computeLine, isRate, isRecurringCycle } from "~/lib/documents/calc";
import { cycleLabel, usageSuffix } from "~/lib/documents/i18n";
import { type DocLang } from "~/lib/documents/types";
import { minorUnitFactor } from "~/lib/money";
import { api, type RouterOutputs } from "~/trpc/react";

export function QuotationView({ id, companyId }: { id: string | null; companyId: string | null }) {
  const router = useRouter();
  const utils = api.useUtils();
  const isNew = id === null;
  const { data: saved, isLoading } = api.quotation.byId.useQuery(id ?? "", { enabled: !isNew });
  const { state, setState, dirty, markSaved, startedFrom } = useSalesDocState("QUOTATION", saved, isNew, companyId);
  const [previewLang, setPreviewLang] = useState<DocLang | null>(null);
  const lang = previewLang ?? state?.language ?? "EN";
  const client = useClientProfile(state?.companyId ?? "", state?.contactId ?? null);

  const input = useMemo(
    () =>
      state
        ? editorToDocInput("QUOTATION", state, {
            number: saved?.number ?? (isNew ? "New" : "—"),
            status: saved?.status,
            client,
          })
        : null,
    [state, saved?.number, saved?.status, client, isNew],
  );
  const preview = usePreview("QUOTATION", state?.templateId ?? null, input, lang);

  const create = api.quotation.create.useMutation();
  const update = api.quotation.update.useMutation();
  const onDone = async () => {
    await utils.quotation.invalidate();
  };
  const markSent = api.quotation.markSent.useMutation({ onSuccess: onDone, onError: (e) => toast.error(e.message) });
  const reopen = api.quotation.reopen.useMutation({ onSuccess: onDone, onError: (e) => toast.error(e.message) });
  const duplicate = api.quotation.duplicate.useMutation({ onError: (e) => toast.error(e.message) });
  const remove = api.quotation.delete.useMutation({ onError: (e) => toast.error(e.message) });

  const [acceptOpen, setAcceptOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);

  const status = saved?.status ?? "DRAFT";
  const editable = isNew || ["DRAFT", "SENT", "EXPIRED"].includes(status);
  const translate = useTranslate(state, setState, editable);

  if ((!isNew && isLoading) || !state) return <Skeleton className="h-[70dvh]" />;
  if (!isNew && !saved) return <p className="text-ink-secondary">Quotation not found.</p>;


  /** Saves and returns the document; null when something stopped it. */
  async function save(): Promise<{ id: string; number: string } | null> {
    const next = state!;
    const problem = saveProblem(next);
    if (problem) {
      toast.error(problem);
      return null;
    }
    const payload = {
      ...editorPayload(next),
      validUntil: next.validUntil ? new Date(`${next.validUntil}T00:00:00Z`) : null,
    };
    try {
      if (isNew) {
        const created = await create.mutateAsync(payload);
        markSaved(next);
        toast.success(`Quotation ${created.number} created`);
        await onDone();
        router.replace(`/accounting/quotations/${created.id}`);
        return created;
      }
      await update.mutateAsync({ id: id!, data: payload });
      markSaved(next);
      toast.success("Quotation saved");
      await onDone();
      return { id: id!, number: saved!.number };
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
      return null;
    }
  }
  /** For actions on the saved document: pending changes are saved first. */
  const afterSave = async (action: () => void) => {
    if (dirty && !(await save())) return;
    action();
  };

  const open = !isNew && status !== "ACCEPTED" && status !== "REJECTED";
  const sendable = !isNew && (status === "DRAFT" || status === "EXPIRED");

  const actions = (
    <>
      {editable ? (
        <Button onClick={() => void save()} loading={create.isPending || update.isPending} disabled={!isNew && !dirty}>
          <Save aria-hidden />
          {isNew ? "Create quotation" : dirty ? "Save" : "Saved"}
        </Button>
      ) : null}
      {sendable ? (
        <Button variant="secondary" onClick={() => void afterSave(() => markSent.mutate(id!))} loading={markSent.isPending}>
          <Send aria-hidden />
          Mark as sent
        </Button>
      ) : null}
      {open && !sendable ? (
        <Button variant="secondary" onClick={() => void afterSave(() => setAcceptOpen(true))}>
          <Check aria-hidden />
          Accept
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More actions">
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {open && sendable ? (
            <DropdownMenuItem onSelect={() => void afterSave(() => setAcceptOpen(true))}>
              <Check aria-hidden className="size-4" />
              Accept
            </DropdownMenuItem>
          ) : null}
          {open ? (
            <DropdownMenuItem onSelect={() => void afterSave(() => setRejectOpen(true))}>
              <X aria-hidden className="size-4" />
              Reject
            </DropdownMenuItem>
          ) : null}
          {status === "ACCEPTED" || status === "REJECTED" ? (
            <DropdownMenuItem onSelect={() => reopen.mutate(id!)}>
              <RotateCcw aria-hidden className="size-4" />
              Reopen as draft
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => setTemplateOpen(true)}>
            <BookmarkPlus aria-hidden className="size-4" />
            Save as template
          </DropdownMenuItem>
          {!isNew ? (
            <DropdownMenuItem
              onSelect={async () => {
                const copy = await duplicate.mutateAsync(id!);
                toast.success(`Created ${copy.number}`);
                await onDone();
                router.push(`/accounting/quotations/${copy.id}`);
              }}
            >
              <Copy aria-hidden className="size-4" />
              Duplicate
            </DropdownMenuItem>
          ) : null}
          {!isNew && !saved?.invoices.length ? (
            <DropdownMenuItem
              danger
              onSelect={async () => {
                if (!confirm(`Delete quotation ${saved?.number}? This cannot be undone.`)) return;
                await remove.mutateAsync(id!);
                toast.success("Quotation deleted");
                await onDone();
                router.push("/accounting?tab=quotations");
              }}
            >
              <Trash2 aria-hidden className="size-4" />
              Delete
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <>
      <DocWorkspace
        backHref="/accounting?tab=quotations"
        backLabel="Quotations"
        title={isNew ? "New quotation" : saved!.number}
        badges={
          <>
            <Badge variant={QUOTATION_BADGE[status] ?? "neutral"}>{status.toLowerCase()}</Badge>
            {dirty && !isNew ? <Badge variant="warning">unsaved</Badge> : null}
          </>
        }
        actions={actions}
        previewHtml={preview.html}
        previewError={preview.error}
        previewLang={lang}
        onPreviewLang={setPreviewLang}
        previewTools={<TranslateButton translating={translate} />}
        saved={{ kind: "quotation", id, number: saved?.number ?? "", dirty, prepare: editable ? save : undefined }}
        onSave={editable ? () => void save() : undefined}
      >
        {saved && (saved.invoices.length || saved.contracts.length || saved.decisionNote) ? (
          <div className="glass-card mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-md">
            {saved.invoices.map((inv) => (
              <Link key={inv.id} href={`/accounting/invoices/${inv.id}`} className="text-ink-link hover:underline">
                Invoice {inv.invoiceNumber} ({inv.status.toLowerCase()})
              </Link>
            ))}
            {saved.contracts.map((c) => (
              <Link key={c.id} href={`/accounting/contracts/${c.id}`} className="inline-flex items-center gap-1 text-ink-link hover:underline">
                <FileSignature aria-hidden className="size-4" />
                Contract {c.number ?? c.title}
              </Link>
            ))}
            {saved.decisionNote ? <span className="text-ink-secondary">Note: {saved.decisionNote}</span> : null}
          </div>
        ) : null}
        {!editable ? (
          <p className="mb-3 text-md text-ink-secondary">
            This quotation was {status.toLowerCase()}. To change it, reopen it (if no invoice was created) or duplicate it.
          </p>
        ) : null}
        <SalesDocEditor
          kind="QUOTATION"
          state={state}
          onChange={setState}
          lang={lang}
          onLang={setPreviewLang}
          readOnly={!editable}
          start={isNew ? { from: startedFrom } : null}
          translate={translate}
        />
      </DocWorkspace>

      {templateOpen ? <SaveTemplateDialog kind="QUOTATION" state={state} onClose={() => setTemplateOpen(false)} /> : null}
      {saved ? (
        <>
          {acceptOpen ? (
            <AcceptDialog
              open
              onOpenChange={setAcceptOpen}
              quotation={saved}
              onAccepted={async (result) => {
                await Promise.all([onDone(), utils.accounting.invalidate(), utils.contract.invalidate()]);
                if (result.invoice) router.push(`/accounting/invoices/${result.invoice.id}`);
                else if (result.contract) router.push(`/accounting/contracts/${result.contract.id}`);
              }}
            />
          ) : null}
          <RejectDialog open={rejectOpen} onOpenChange={setRejectOpen} id={saved.id} onDone={onDone} />
        </>
      ) : null}
    </>
  );
}

type SavedQuotation = RouterOutputs["quotation"]["byId"];

function AcceptDialog({
  open,
  onOpenChange,
  quotation,
  onAccepted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quotation: SavedQuotation;
  onAccepted: (result: {
    invoice: { id: string } | null;
    contract: { id: string } | null;
  }) => Promise<void>;
}) {
  const accept = api.quotation.accept.useMutation();
  const factor = minorUnitFactor(quotation.currencyCode);
  const defaultKeys = useMemo(
    () =>
      new Set(
        quotation.sections.flatMap((s, i) =>
          // Everything offered, except extras the client has to ask for.
          s.kind === "STANDARD" || s.kind === "RECURRING" ? s.lines.map((_, j) => `${i}.${j}`) : [],
        ),
      ),
    [quotation.sections],
  );
  const [chosen, setChosen] = useState<Set<string>>(defaultKeys);
  const [createInvoice, setCreateInvoice] = useState(true);
  const [createContract, setCreateContract] = useState(false);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [branches, setBranches] = useState(quotation.branchCount ? String(quotation.branchCount) : "");
  const [scheduleRecurring, setScheduleRecurring] = useState(true);
  const [activateContract, setActivateContract] = useState(true);
  const branchCount = parseBranchCount(branches);
  const hasPerBranch = quotation.sections.some((s) => s.lines.some((l) => l.perBranch));
  const recurringChosen = quotation.sections.some((s, i) =>
    s.lines.some((l, j) => chosen.has(`${i}.${j}`) && isRecurringCycle(l.cycle) && !isRate(l)),
  );
  const ratesChosen = quotation.sections.some((s, i) =>
    s.lines.some((l, j) => chosen.has(`${i}.${j}`) && isRate(l) && l.quantity === 1),
  );
  const scheduling = createContract && scheduleRecurring && recurringChosen;

  function toggle(si: number, li: number, on: boolean) {
    const section = quotation.sections[si]!;
    setChosen((prev) => {
      const next = new Set(prev);
      if (on && section.kind === "OPTIONAL" && section.optionRule === "ONE") {
        section.lines.forEach((_, j) => next.delete(`${si}.${j}`));
      }
      if (on) next.add(`${si}.${li}`);
      else next.delete(`${si}.${li}`);
      return next;
    });
  }

  let total = 0;
  quotation.sections.forEach((s, i) =>
    s.lines.forEach((l, j) => {
      if (!chosen.has(`${i}.${j}`)) return;
      // What is priced per use is counted on the invoice itself.
      if (isRate(l) && l.quantity === 1) return;
      if (scheduling && isRecurringCycle(l.cycle) && !isRate(l)) return;
      total += computeLine(l, quotation.taxEnabled, branchCount).totalMinor;
    }),
  );

  async function submit() {
    try {
      const result = await accept.mutateAsync({
        id: quotation.id,
        lineKeys: [...chosen],
        createInvoice,
        createContract,
        issueDate: new Date(`${issueDate}T00:00:00Z`),
        note: note || null,
        branchCount,
        scheduleRecurring,
        activateContract,
      });
      toast.success(
        `Accepted${result.invoice ? ` · draft invoice ${result.invoice.invoiceNumber}` : ""}${result.contract ? ` · contract ${result.contract.number}` : ""}${result.scheduled ? ` · ${result.scheduled} recurring line(s) on the contract's billing schedule` : ""}`,
      );
      onOpenChange(false);
      await onAccepted(result);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not accept");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        wide
        title={`Accept ${quotation.number}`}
        description="Untick what the client did not take. Optional extras are billed only if you tick them."
      >
        <div className="space-y-4">
          {quotation.sections.map((s, si) => s.kind === "CONTENT" ? null : (
            <fieldset key={s.id ?? si}>
              <legend className="mb-1.5 text-sm font-semibold text-ink-secondary">
                {s.title || (s.kind === "STANDARD" ? "Items" : s.kind === "RECURRING" ? "Recurring charges" : "Optional services")}
                {s.kind === "OPTIONAL" && s.optionRule === "ONE" ? (
                  <span className="ms-2 font-normal text-ink-subtle">(one at most)</span>
                ) : null}
              </legend>
              <ul className="space-y-1">
                {s.lines.map((l, li) => {
                  const key = `${si}.${li}`;
                  const amount = computeLine(l, quotation.taxEnabled, branchCount);
                  return (
                    <li key={key}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 hover:bg-surface-hover">
                        <Checkbox checked={chosen.has(key)} onCheckedChange={(v) => toggle(si, li, v === true)} />
                        <span className="flex-1 text-md text-ink">
                          {l.description}
                          {l.cycle !== "ONE_TIME" ? (
                            <span className="ms-2 text-sm text-ink-subtle">
                              {cycleLabel(l.cycle, l.intervalCount, "EN").toLowerCase()}
                            </span>
                          ) : null}
                          {l.perBranch ? (
                            <span className="ms-2 text-sm text-ink-subtle">
                              {branchCount ? `× ${branchCount} branches` : "per branch"}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-sm tabular-nums text-ink-secondary">
                          {l.isIncluded
                            ? "Included"
                            : isRate(l)
                              ? `${(l.unitPriceMinor / factor).toFixed(factor === 1 ? 0 : 2)} ${usageSuffix(l.cycle, l.unit, "EN")}`
                              : (amount.totalMinor / factor).toLocaleString()}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}

          <p className="text-end text-md font-semibold text-ink">
            First invoice: {(total / factor).toLocaleString()} {quotation.currencyCode}
            {hasPerBranch && !branchCount ? (
              <span className="ms-1 font-normal text-ink-subtle">(per-branch lines for 1 branch)</span>
            ) : null}
          </p>
          {ratesChosen ? (
            <p className="text-end text-sm text-ink-subtle">
              Prices per use start at a quantity of 0. Enter what was used on the draft invoice.
            </p>
          ) : null}
          {scheduling ? (
            <p className="text-end text-sm text-ink-subtle">
              Recurring lines are billed by the contract on their own dates, at the contract&apos;s branch count.
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2.5 text-md text-ink">
              <Switch checked={createInvoice} onCheckedChange={setCreateInvoice} />
              Create a draft invoice
            </label>
            <label className="flex items-center gap-2.5 text-md text-ink">
              <Switch checked={createContract} onCheckedChange={setCreateContract} />
              Create a contract
            </label>
            {hasPerBranch || createContract ? (
              <Field
                id="acceptBranches"
                label="Branches"
                hint={
                  createContract
                    ? "Starts the contract's branch count; change it later on the contract."
                    : "Per-branch lines are charged for this many branches."
                }
              >
                <Input
                  id="acceptBranches"
                  type="number"
                  min={1}
                  step={1}
                  placeholder={hasPerBranch ? "Required to bill per branch" : "Optional"}
                  value={branches}
                  onChange={(e) => setBranches(e.target.value)}
                />
              </Field>
            ) : null}
            {createContract && recurringChosen ? (
              <>
                <label className="flex items-center gap-2.5 text-md text-ink">
                  <Switch checked={scheduleRecurring} onCheckedChange={setScheduleRecurring} />
                  Bill recurring lines from the contract
                </label>
                <label className="flex items-center gap-2.5 text-md text-ink">
                  <Switch
                    checked={activateContract}
                    disabled={!scheduleRecurring}
                    onCheckedChange={setActivateContract}
                  />
                  Activate the contract (start billing)
                </label>
              </>
            ) : null}
            <Field id="acceptDate" label="Invoice / contract date">
              <Input id="acceptDate" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </Field>
            <Field id="acceptNote" label="Note (internal)">
              <Textarea id="acceptNote" rows={1} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="subtle" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={accept.isPending} disabled={!chosen.size}>
            <Check aria-hidden />
            Accept quotation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({
  open,
  onOpenChange,
  id,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  id: string;
  onDone: () => Promise<void>;
}) {
  const reject = api.quotation.reject.useMutation();
  const [note, setNote] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Reject quotation" description="Record why, for later.">
        <Field id="rejectNote" label="Reason">
          <Textarea id="rejectNote" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="subtle" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={reject.isPending}
            onClick={async () => {
              try {
                await reject.mutateAsync({ id, note: note || null });
                toast.success("Quotation rejected");
                onOpenChange(false);
                await onDone();
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Could not reject");
              }
            }}
          >
            Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
