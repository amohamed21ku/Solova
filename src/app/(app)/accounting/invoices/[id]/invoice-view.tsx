"use client";

import { Ban, BookmarkPlus, Copy, HandCoins, MoreHorizontal, Save, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { BranchChargeHint } from "~/components/accounting/branch-charge-hint";
import { SplitEditor, splitIsValid } from "~/components/accounting/split-editor";
import { DocWorkspace } from "~/components/documents/doc-workspace";
import { INVOICE_BADGE } from "~/components/documents/status";
import { editorPayload, editorToDocInput, saveProblem } from "~/components/documents/editor/model";
import { SalesDocEditor } from "~/components/documents/sales-doc-editor";
import { SaveTemplateDialog } from "~/components/documents/save-template-dialog";
import { TranslateButton } from "~/components/documents/translate-button";
import { useClientProfile, usePreview, useSalesDocState } from "~/components/documents/use-sales-doc";
import { useTranslate } from "~/components/documents/use-translate";
import { Field } from "~/components/shared/field";
import { MoneyText } from "~/components/shared/money";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "~/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import { toast } from "~/components/ui/toast";
import { type DocLang } from "~/lib/documents/types";
import { minorUnitFactor } from "~/lib/money";
import { type ShareInput } from "~/lib/split";
import { paymentMethods } from "~/schemas/accounting";
import { api } from "~/trpc/react";

export function InvoiceView({ id, companyId }: { id: string | null; companyId: string | null }) {
  const router = useRouter();
  const utils = api.useUtils();
  const isNew = id === null;
  const { data: saved, isLoading } = api.accounting.invoiceById.useQuery(id ?? "", { enabled: !isNew });
  const { state, setState, dirty, markSaved, startedFrom } = useSalesDocState("INVOICE", saved, isNew, companyId);
  const [previewLang, setPreviewLang] = useState<DocLang | null>(null);
  const lang = previewLang ?? state?.language ?? "EN";
  const client = useClientProfile(state?.companyId ?? "", state?.contactId ?? null);

  const input = useMemo(
    () =>
      state
        ? editorToDocInput("INVOICE", state, {
            number: saved?.invoiceNumber ?? (isNew ? "New" : "—"),
            status: saved?.status,
            client,
            paidMinor: saved?.paidMinor,
            quotationNumber: saved?.quotation?.number ?? null,
          })
        : null,
    [state, saved?.invoiceNumber, saved?.status, saved?.paidMinor, saved?.quotation?.number, client, isNew],
  );
  const preview = usePreview("INVOICE", state?.templateId ?? null, input, lang);

  const create = api.accounting.createInvoice.useMutation();
  const update = api.accounting.updateInvoice.useMutation();
  const onDone = async () => {
    await Promise.all([utils.accounting.invalidate(), utils.quotation.invalidate(), utils.dashboard.invalidate()]);
  };
  const fail = (e: { message: string }) => toast.error(e.message);
  const post = api.accounting.postInvoice.useMutation({
    onSuccess: async () => {
      toast.success("Invoice issued — posted to the ledger");
      await onDone();
    },
    onError: fail,
  });
  const voidInvoice = api.accounting.voidInvoice.useMutation({
    onSuccess: async () => {
      toast.success("Invoice voided — reversing entry posted");
      await onDone();
    },
    onError: fail,
  });
  const duplicate = api.accounting.duplicateInvoice.useMutation({ onError: fail });
  const remove = api.accounting.deleteDraftInvoice.useMutation({ onError: fail });
  const [payOpen, setPayOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);

  const status = saved?.status ?? "DRAFT";
  const editable = isNew || status === "DRAFT";
  const translate = useTranslate(state, setState, editable);

  if ((!isNew && isLoading) || !state) return <Skeleton className="h-[70dvh]" />;
  if (!isNew && !saved) return <p className="text-ink-secondary">Invoice not found.</p>;

  const balance = saved ? saved.totalMinor - saved.paidMinor : 0;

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
      contractId: next.contractId,
      dueDate: next.dueDate ? new Date(`${next.dueDate}T00:00:00Z`) : null,
      splitTemplateId: next.splitTemplateId,
    };
    try {
      if (isNew) {
        const created = await create.mutateAsync(payload);
        markSaved(next);
        toast.success(`Invoice ${created.invoiceNumber} created as draft`);
        await onDone();
        router.replace(`/accounting/invoices/${created.id}`);
        return { id: created.id, number: created.invoiceNumber };
      }
      await update.mutateAsync({ id: id!, data: payload });
      markSaved(next);
      toast.success("Invoice saved");
      await onDone();
      return { id: id!, number: saved!.invoiceNumber };
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
      return null;
    }
  }

  const actions = (
    <>
      {editable ? (
        <Button
          onClick={() => void save()}
          loading={create.isPending || update.isPending}
          disabled={!isNew && !dirty}
        >
          <Save aria-hidden />
          {isNew ? "Create invoice" : dirty ? "Save" : "Saved"}
        </Button>
      ) : null}
      {!isNew && status === "DRAFT" ? (
        <Button
          variant="secondary"
          loading={post.isPending}
          onClick={async () => {
            if (dirty && !(await save())) return;
            if (!confirm(`Issue ${saved!.invoiceNumber}? It is posted to the ledger and can no longer be edited (only voided).`)) return;
            post.mutate(id!);
          }}
        >
          <Send aria-hidden />
          Issue invoice
        </Button>
      ) : null}
      {!isNew && ["SENT", "PARTIAL", "OVERDUE"].includes(status) ? (
        <Button variant="secondary" onClick={() => setPayOpen(true)}>
          <HandCoins aria-hidden />
          Record payment
        </Button>
      ) : null}
      <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="More actions">
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setTemplateOpen(true)}>
              <BookmarkPlus aria-hidden className="size-4" />
              Save as template
            </DropdownMenuItem>
            {!isNew ? (
              <DropdownMenuItem
                onSelect={async () => {
                  const copy = await duplicate.mutateAsync(id!);
                  toast.success(`Created draft ${copy.invoiceNumber}`);
                  await onDone();
                  router.push(`/accounting/invoices/${copy.id}`);
                }}
              >
                <Copy aria-hidden className="size-4" />
                Duplicate as new draft
              </DropdownMenuItem>
            ) : null}
            {!isNew && status !== "DRAFT" && status !== "VOID" && saved!.paidMinor === 0 ? (
              <DropdownMenuItem
                onSelect={() => {
                  if (!confirm(`Void ${saved!.invoiceNumber}? A reversing journal entry is posted.`)) return;
                  voidInvoice.mutate(id!);
                }}
              >
                <Ban aria-hidden className="size-4" />
                Void invoice
              </DropdownMenuItem>
            ) : null}
            {!isNew && status === "DRAFT" ? (
              <DropdownMenuItem
                danger
                onSelect={async () => {
                  if (!confirm(`Delete draft ${saved!.invoiceNumber}?`)) return;
                  await remove.mutateAsync(id!);
                  toast.success("Draft deleted");
                  await onDone();
                  router.push("/accounting?tab=invoices");
                }}
              >
                <Trash2 aria-hidden className="size-4" />
                Delete draft
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <>
      <DocWorkspace
        backHref="/accounting?tab=invoices"
        backLabel="Invoices"
        title={isNew ? "New invoice" : saved!.invoiceNumber}
        badges={
          <>
            <Badge variant={INVOICE_BADGE[status] ?? "neutral"}>{status.toLowerCase()}</Badge>
            {dirty && !isNew ? <Badge variant="warning">unsaved</Badge> : null}
          </>
        }
        actions={actions}
        previewHtml={preview.html}
        previewError={preview.error}
        previewLang={lang}
        onPreviewLang={setPreviewLang}
        previewTools={<TranslateButton translating={translate} />}
        saved={{ kind: "invoice", id, number: saved?.invoiceNumber ?? "", dirty, prepare: editable ? save : undefined }}
        onSave={editable ? () => void save() : undefined}
      >
        {saved && (saved.quotation || saved.contract || saved.payments.length || status !== "DRAFT") ? (
          <div className="glass-card mb-3 space-y-2 px-4 py-3 text-md">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {saved.quotation ? (
                <Link href={`/accounting/quotations/${saved.quotation.id}`} className="text-ink-link hover:underline">
                  From quotation {saved.quotation.number}
                </Link>
              ) : null}
              {saved.contract ? (
                <Link href={`/accounting/contracts/${saved.contract.id}`} className="text-ink-link hover:underline">
                  Contract: {saved.contract.title}
                </Link>
              ) : null}
              {status !== "DRAFT" ? (
                <span className="text-ink-secondary">
                  Total <MoneyText minor={saved.totalMinor} currency={saved.currencyCode} /> · paid{" "}
                  <MoneyText minor={saved.paidMinor} currency={saved.currencyCode} /> · balance{" "}
                  <strong className="text-ink">
                    <MoneyText minor={balance} currency={saved.currencyCode} />
                  </strong>
                </span>
              ) : null}
            </div>
            {saved.payments.length ? (
              <ul className="text-sm text-ink-secondary">
                {saved.payments.map((p) => (
                  <li key={p.id}>
                    {new Date(p.paidAt).toLocaleDateString()} · <MoneyText minor={p.amountMinor} currency={saved.currencyCode} />{" "}
                    · {p.method.toLowerCase()}
                    {p.reference ? ` · ${p.reference}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {!editable ? (
          <p className="mb-3 text-md text-ink-secondary">
            An issued invoice is in the ledger and can&apos;t be edited. To correct it, void it and duplicate it.
          </p>
        ) : null}
        {editable && state.companyId ? <BranchChargeHint state={state} onChange={setState} /> : null}
        <SalesDocEditor
          kind="INVOICE"
          state={state}
          onChange={setState}
          lang={lang}
          onLang={setPreviewLang}
          readOnly={!editable}
          start={isNew ? { from: startedFrom } : null}
          translate={translate}
        />
      </DocWorkspace>

      {templateOpen ? <SaveTemplateDialog kind="INVOICE" state={state} onClose={() => setTemplateOpen(false)} /> : null}
      {saved ? (
        <PaymentDialog
          open={payOpen}
          onOpenChange={setPayOpen}
          invoice={{ id: saved.id, companyId: saved.companyId, currencyCode: saved.currencyCode, balance }}
          onDone={onDone}
        />
      ) : null}
    </>
  );
}

function PaymentDialog({
  open,
  onOpenChange,
  invoice,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: { id: string; companyId: string; currencyCode: string; balance: number };
  onDone: () => Promise<void>;
}) {
  const factor = minorUnitFactor(invoice.currencyCode);
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<(typeof paymentMethods)[number]>("BANK");
  const [reference, setReference] = useState("");
  const [shares, setShares] = useState<ShareInput[] | null>(null);
  const create = api.accounting.createPayment.useMutation();
  const shown = amount || String(invoice.balance / factor);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amountMinor = Math.round(parseFloat(shown) * factor);
    if (!amountMinor || amountMinor <= 0) return toast.error("Enter a positive amount.");
    if (!splitIsValid(shares)) return toast.error("The split adds up to more than 100%.");
    try {
      await create.mutateAsync({
        companyId: invoice.companyId,
        invoiceId: invoice.id,
        amountMinor,
        paidAt: new Date(paidAt),
        method,
        reference: reference || null,
        shares: shares ?? undefined,
      });
      toast.success("Payment recorded");
      setShares(null);
      await onDone();
      setAmount("");
      setReference("");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record payment");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Record payment" description="Money received against this invoice.">
        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <Field id="ipAmount" label={`Amount (${invoice.currencyCode})`} required>
            <Input
              id="ipAmount"
              type="number"
              min={0}
              step={factor === 1 ? 1 : 0.01}
              value={shown}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field id="ipDate" label="Paid on" required>
            <Input id="ipDate" type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </Field>
          <Field id="ipMethod" label="Method">
            <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
              <SelectTrigger id="ipMethod">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {paymentMethods.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m.toLowerCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="ipRef" label="Reference">
            <Input id="ipRef" value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <SplitEditor
              invoiceId={invoice.id}
              amountMinor={Math.round((parseFloat(shown) || 0) * factor)}
              currency={invoice.currencyCode}
              value={shares}
              onChange={setShares}
            />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button variant="subtle" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              Record payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
