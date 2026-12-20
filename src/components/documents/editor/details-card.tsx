"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { Field } from "~/components/shared/field";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { labelsFor, LANGUAGE_NAMES, LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";
import { DOC_LANGUAGES, type DocLang, type DocTextField } from "~/lib/documents/types";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

import { ClientPicker } from "./client-picker";
import { readText, type SalesEditorState, type SalesKind, switchLanguage, writeText, type Writing } from "./model";

// Currencies with three decimals are left out: amounts are stored in hundredths.
const CURRENCIES = ["TRY", "USD", "EUR", "GBP", "SAR", "AED", "QAR", "EGP", "MAD", "CHF", "AZN", "RUB", "CAD", "AUD", "SEK", "INR", "JPY"];

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Who the document is for and when: the few things every document needs. */
export function DetailsCard({
  kind,
  state,
  writing,
  onChange,
  onLanguage,
}: {
  kind: SalesKind;
  state: SalesEditorState;
  writing: Writing;
  onChange: (next: SalesEditorState) => void;
  onLanguage: (lang: DocLang) => void;
}) {
  const translating = writing.lang !== writing.main;
  const endField = kind === "QUOTATION" ? "validUntil" : "dueDate";
  const end = state[endField];
  const set = (patch: Partial<SalesEditorState>) => onChange({ ...state, ...patch });

  function setIssueDate(issueDate: string) {
    // The period stays the same length when the date moves.
    const moved = issueDate && state.issueDate && end ? addDays(issueDate, daysBetween(state.issueDate, end)) : end;
    set({ issueDate, [endField]: moved });
  }

  if (translating) {
    return (
      <section className="glass-card space-y-4 p-4" aria-label="Details">
        <DocTextInput field="subject" label="Subject" {...{ kind, state, writing, onChange }} />
        {state.title ? <DocTextInput field="title" label="Document heading" {...{ kind, state, writing, onChange }} /> : null}
        {state.subtitle ? <DocTextInput field="subtitle" label="Subtitle" {...{ kind, state, writing, onChange }} /> : null}
        {state.footerNote ? <DocTextInput field="footerNote" label="Footer note" {...{ kind, state, writing, onChange }} /> : null}
      </section>
    );
  }

  const currencies = CURRENCIES.includes(state.currencyCode) || !state.currencyCode ? CURRENCIES : [state.currencyCode, ...CURRENCIES];

  return (
    <section className="glass-card @container p-4" aria-label="Details">
      <div className="grid gap-4 @md:grid-cols-2">
        <div className="min-w-0">
          <Field id="docCompany" label="Client" required>
            <ClientPicker
              id="docCompany"
              companyId={state.companyId}
              onPick={(c) =>
                set({
                  companyId: c.id,
                  contactId: null,
                  projectId: null,
                  contractId: null,
                  currencyCode: c.currencyCode ?? state.currencyCode,
                })
              }
            />
          </Field>
        </div>
        <DocTextInput field="subject" label="Subject" placeholder="What this is for" {...{ kind, state, writing, onChange }} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 @xl:grid-cols-4">
        <Field id="docIssue" label="Date" required>
          <Input id="docIssue" type="date" value={state.issueDate} onChange={(e) => setIssueDate(e.target.value)} />
        </Field>
        <div>
          <Field id="docEnd" label={kind === "QUOTATION" ? "Valid until" : "Due date"}>
            <Input id="docEnd" type="date" value={end} onChange={(e) => set({ [endField]: e.target.value })} />
          </Field>
          {state.issueDate ? (
            <div className="mt-1 flex gap-0.5" role="group" aria-label={kind === "QUOTATION" ? "Validity in days" : "Payment period in days"}>
              {(kind === "QUOTATION" ? [7, 15, 30, 60] : [0, 7, 14, 30]).map((d) => {
                const on = Boolean(end) && daysBetween(state.issueDate, end) === d;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ [endField]: addDays(state.issueDate, d) })}
                    className={cn(
                      "h-6 cursor-pointer rounded-sm px-1.5 text-sm tabular-nums",
                      on ? "bg-secondary font-medium text-ink" : "text-ink-subtle hover:bg-subtle-hover hover:text-ink",
                    )}
                  >
                    {d === 0 ? "Today" : `${d}d`}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <Field id="docCurrency" label="Currency">
          <Select value={state.currencyCode} onValueChange={(v) => set({ currencyCode: v })}>
            <SelectTrigger id="docCurrency">
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              {currencies.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="docLanguage" label="Language">
          <Select
            value={state.language}
            onValueChange={(v) => {
              onChange(switchLanguage(state, v as DocLang));
              onLanguage(v as DocLang);
            }}
          >
            <SelectTrigger id="docLanguage">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOC_LANGUAGES.map((l) => (
                <SelectItem key={l} value={l}>
                  {LANGUAGE_NAMES[l]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <MoreDetails {...{ kind, state, writing, onChange }} />
    </section>
  );
}

interface Shared {
  kind: SalesKind;
  state: SalesEditorState;
  writing: Writing;
  onChange: (next: SalesEditorState) => void;
}

function DocTextInput({
  field,
  label,
  hint,
  placeholder,
  state,
  writing,
  onChange,
}: Shared & { field: DocTextField; label: string; hint?: string; placeholder?: string }) {
  const translating = writing.lang !== writing.main;
  return (
    <Field id={`doc-${field}`} label={label} hint={hint}>
      <Input
        id={`doc-${field}`}
        dir="auto"
        value={readText(state, field, writing)}
        placeholder={translating && state[field] ? `${LANGUAGE_NAMES_EN[writing.main]}: ${state[field]}` : placeholder}
        onChange={(e) => onChange(writeText(state, field, e.target.value, writing))}
      />
    </Field>
  );
}

const NONE = "none";

/** What only some documents need, folded away until asked for. */
function MoreDetails({ kind, state, writing, onChange }: Shared) {
  const set = (patch: Partial<SalesEditorState>) => onChange({ ...state, ...patch });
  const filled = [
    state.contactId,
    state.projectId,
    state.title,
    state.subtitle,
    state.footerNote,
    state.internalNotes,
    state.branchCount,
    state.templateId,
    state.splitTemplateId,
  ].filter(Boolean).length;
  const [open, setOpen] = useState(false);
  const { data: contacts } = api.contact.listByCompany.useQuery(state.companyId, { enabled: open && Boolean(state.companyId) });
  const { data: projects } = api.project.list.useQuery({ companyId: state.companyId }, { enabled: open && Boolean(state.companyId) });
  const { data: layouts } = api.document.templates.useQuery({ kind }, { enabled: open });
  const { data: splits } = api.split.templates.useQuery(undefined, { enabled: open && kind === "INVOICE" });
  const shared = { kind, state, writing, onChange };

  const pick = (
    id: string,
    label: string,
    value: string | null,
    key: "contactId" | "projectId" | "templateId" | "splitTemplateId",
    none: string,
    options: { id: string; name: string }[] | undefined,
    hint?: string,
  ) => (
    <Field id={id} label={label} hint={hint}>
      <Select value={value ?? NONE} onValueChange={(v) => set({ [key]: v === NONE ? null : v })}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{none}</SelectItem>
          {options?.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );

  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="-ms-1.5 inline-flex h-8 cursor-pointer items-center gap-1 rounded-sm px-1.5 text-md text-ink-secondary hover:bg-subtle-hover hover:text-ink"
      >
        <ChevronRight aria-hidden className={cn("size-4 transition-transform", open && "rotate-90")} />
        More details
        {filled && !open ? <span className="text-sm text-ink-subtle">({filled} filled in)</span> : null}
      </button>
      {open ? (
        <div className="mt-2 grid gap-4 @md:grid-cols-2">
          {pick("docContact", "For the attention of", state.contactId, "contactId", "Nobody in particular", contacts)}
          {pick("docProject", "Project", state.projectId, "projectId", "No project", projects)}
          {pick(
            "docLayout",
            "Printed layout",
            state.templateId,
            "templateId",
            "Default layout",
            layouts?.map((l) => ({ id: l.id, name: l.isDefault ? `${l.name} (default)` : l.name })),
          )}
          <Field id="docBranches" label="Number of branches" hint="Multiplies lines priced per branch.">
            <Input
              id="docBranches"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={state.branchCount}
              onChange={(e) => set({ branchCount: e.target.value })}
            />
          </Field>
          <DocTextInput
            field="title"
            label="Document heading"
            placeholder={labelsFor(state.language)[kind === "QUOTATION" ? "quotation" : "invoice"]}
            {...shared}
          />
          <DocTextInput field="subtitle" label="Subtitle" placeholder="Under the subject" {...shared} />
          <DocTextInput field="footerNote" label="Footer note" hint="Empty prints which currency the prices are in." {...shared} />
          {kind === "INVOICE"
            ? pick(
                "docSplit",
                "Payment split",
                state.splitTemplateId,
                "splitTemplateId",
                "Contract's or default split",
                splits,
                "How money received for this invoice is shared.",
              )
            : null}
          <div className="@md:col-span-2">
            <Field id="docInternal" label="Internal notes" hint="Never printed.">
              <Textarea
                id="docInternal"
                rows={2}
                className="min-h-0"
                value={state.internalNotes}
                onChange={(e) => set({ internalNotes: e.target.value })}
              />
            </Field>
          </div>
        </div>
      ) : null}
    </div>
  );
}
