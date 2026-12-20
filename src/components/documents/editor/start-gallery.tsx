"use client";

import { MoreHorizontal } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { toast } from "~/components/ui/toast";
import { type Starter, starterContent, STARTERS } from "~/lib/documents/blocks";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

import { contentFingerprint, type SalesEditorState, type SalesKind, withContent, withStarter } from "./model";

const option =
  "flex h-full w-full cursor-pointer flex-col items-start rounded-md border border-line bg-surface-raised px-3 py-2.5 text-start hover:border-line-strong hover:bg-surface-hover";

/**
 * First thing on a new document: pick something close to what is needed and
 * the blocks, prices and terms are laid out, ready to fill in.
 */
export function StartGallery({
  kind,
  state,
  startedFrom,
  taxRatePct,
  dueDays,
  onChange,
}: {
  kind: SalesKind;
  state: SalesEditorState;
  /** Name of the default template the document opened with. */
  startedFrom: string | null;
  taxRatePct: number;
  dueDays: number;
  onChange: (next: SalesEditorState) => void;
}) {
  const utils = api.useUtils();
  const word = kind === "QUOTATION" ? "quotation" : "invoice";
  const [from, setFrom] = useState<string | null>(startedFrom);
  const [open, setOpen] = useState(!startedFrom);
  const applied = useRef(contentFingerprint(state));
  const { data: presets } = api.document.presets.useQuery();
  const { data: layouts } = api.document.templates.useQuery({ kind });
  const quotations = api.quotation.list.useQuery(undefined, { enabled: open && kind === "QUOTATION" });
  const invoices = api.accounting.invoices.useQuery(undefined, { enabled: open && kind === "INVOICE" });
  const [copying, setCopying] = useState(false);

  const refresh = () => utils.document.presets.invalidate();
  const setDefault = api.document.setDefaultPreset.useMutation({ onSuccess: refresh, onError: (e) => toast.error(e.message) });
  const remove = api.document.deletePreset.useMutation({ onSuccess: refresh, onError: (e) => toast.error(e.message) });

  const previous =
    kind === "QUOTATION"
      ? (quotations.data ?? []).map((q) => ({ id: q.id, number: q.number, client: q.company.name, subject: q.subject }))
      : (invoices.data ?? []).map((i) => ({ id: i.id, number: i.invoiceNumber, client: i.company.name, subject: i.subject }));

  function start(next: SalesEditorState, name: string) {
    if (
      contentFingerprint(state) !== applied.current &&
      !confirm("Replace the blocks, prices and terms you have written so far?")
    ) {
      return;
    }
    applied.current = contentFingerprint(next);
    onChange(next);
    setFrom(name);
    setOpen(false);
  }

  const startWith = (s: Starter) =>
    start(
      withStarter(
        state,
        starterContent(s, {
          lang: state.language,
          taxRatePct,
          dueDays,
          date: new Date(`${state.issueDate || new Date().toISOString().slice(0, 10)}T00:00:00Z`),
        }),
      ),
      s.name,
    );

  async function copyPrevious(id: string) {
    setCopying(true);
    try {
      const doc =
        kind === "QUOTATION" ? await utils.quotation.byId.fetch(id) : await utils.accounting.invoiceById.fetch(id);
      const next = withContent(state, doc, layouts);
      start(
        {
          ...next,
          companyId: state.companyId || doc.companyId,
          currencyCode: state.companyId ? state.currencyCode : doc.currencyCode,
          branchCount: doc.branchCount ? String(doc.branchCount) : "",
        },
        previous.find((p) => p.id === id)?.number ?? word,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not copy it");
    } finally {
      setCopying(false);
    }
  }

  if (!open) {
    return (
      <div className="mb-3 flex flex-wrap items-center gap-x-2 text-md text-ink-secondary">
        <span>
          Started from <strong className="font-medium text-ink">{from}</strong>
        </span>
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          Change
        </Button>
      </div>
    );
  }

  const saved = presets?.documents.filter((p) => p.kind === kind) ?? [];

  return (
    <section className="glass-card @container mb-3 p-4" aria-label="Start from">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">Start from</h2>
        {previous.length ? (
          <Select value="" onValueChange={(v) => void copyPrevious(v)} disabled={copying}>
            <SelectTrigger aria-label={`Copy a previous ${word}`} className="h-8 w-60 text-sm">
              <SelectValue placeholder={copying ? "Copying…" : `Copy a previous ${word}`} />
            </SelectTrigger>
            <SelectContent className="max-w-[min(28rem,calc(100vw-2rem))]">
              {previous.slice(0, 50).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {[p.number, p.client, p.subject].filter(Boolean).join(" · ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      {saved.length ? (
        <>
          <h3 className="mb-1.5 text-sm text-ink-subtle">Your templates</h3>
          <ul className="mb-4 grid gap-2 @md:grid-cols-2 @2xl:grid-cols-3">
            {saved.map((p) => (
              <li key={p.id} className="relative">
                <button type="button" className={cn(option, "pe-11")} onClick={() => start(withContent({ ...state, currencyCode: state.companyId ? state.currencyCode : (p.payload.currencyCode ?? state.currencyCode) }, p.payload, layouts), p.name)}>
                  <span className="text-md font-medium text-ink">{p.name}</span>
                  <span className="text-sm text-ink-subtle">
                    {p.isDefault ? `Used for every new ${word}` : `${p.payload.sections.length} ${p.payload.sections.length === 1 ? "block" : "blocks"}`}
                  </span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="iconSm" className="absolute end-1.5 top-1.5" aria-label={`Actions for ${p.name}`}>
                      <MoreHorizontal aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setDefault.mutate({ kind, id: p.isDefault ? null : p.id })}>
                      {p.isDefault ? `Don't use for every new ${word}` : `Use for every new ${word}`}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      danger
                      onSelect={() => {
                        if (confirm(`Delete the template “${p.name}”?`)) remove.mutate(p.id);
                      }}
                    >
                      Delete template
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
          <h3 className="mb-1.5 text-sm text-ink-subtle">Ready-made</h3>
        </>
      ) : null}
      <ul className="grid gap-2 @md:grid-cols-2 @2xl:grid-cols-3">
        {STARTERS.filter((s) => s.kind === kind).map((s) => (
          <li key={s.key}>
            <button type="button" className={option} onClick={() => startWith(s)}>
              <span className="text-md font-medium text-ink">{s.name}</span>
              <span className="text-sm text-ink-subtle">{s.description}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
