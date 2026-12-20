"use client";

import { ListChecks } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Switch } from "~/components/ui/switch";
import { clauseText, termClauses } from "~/lib/documents/blocks";
import { LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";
import { resolveOptions } from "~/lib/documents/types";
import { api } from "~/trpc/react";

import { AutoTextarea } from "./fields";
import { readText, type SalesEditorState, type SalesKind, writeText, type Writing } from "./model";

/** What stands at the end: terms, notes, signature lines, bank details. */
export function ClosingCard({
  kind,
  state,
  writing,
  dueDays,
  readOnly,
  onChange,
}: {
  kind: SalesKind;
  state: SalesEditorState;
  writing: Writing;
  dueDays: number;
  readOnly?: boolean;
  onChange: (next: SalesEditorState) => void;
}) {
  const translating = writing.lang !== writing.main;
  const { data: business } = api.document.business.useQuery(undefined, { staleTime: 60_000 });
  const options = resolveOptions(kind, state.options);
  const clauses = useMemo(() => termClauses(kind, dueDays), [kind, dueDays]);
  const terms = readText(state, "terms", writing);
  const lines = state.terms.split("\n").map((l) => l.trim());

  function toggleClause(text: string, on: boolean) {
    const kept = state.terms.split("\n").filter((l) => l.trim() && l.trim() !== text);
    onChange(writeText(state, "terms", (on ? [...kept, text] : kept).join("\n"), { main: writing.main, lang: writing.main }));
  }

  return (
    <section className="glass-card space-y-4 p-4" aria-label="Terms and closing">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <Label htmlFor="docTerms" className="mb-0">
            Terms and conditions
          </Label>
          {readOnly || translating ? null : (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="secondary" size="sm">
                  <ListChecks aria-hidden />
                  Ready-made terms
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(28rem,calc(100vw-2rem))] p-2">
                <p className="px-2 pt-1 pb-2 text-sm text-ink-subtle">
                  Tick what applies, then edit the text as you like. Have a lawyer check terms you rely on.
                </p>
                <ul className="max-h-96 overflow-y-auto">
                  {clauses.map((c) => {
                    const text = clauseText(c, writing.main);
                    return (
                      <li key={c.key}>
                        <label className="flex cursor-pointer items-start gap-2.5 rounded-sm px-2 py-2 hover:bg-subtle-hover">
                          <Checkbox
                            className="mt-0.5"
                            checked={lines.includes(text)}
                            onCheckedChange={(v) => toggleClause(text, v === true)}
                          />
                          <span className="min-w-0">
                            <span className="block text-md text-ink">{c.name}</span>
                            <span className="block text-sm text-ink-subtle" dir="auto">
                              {text}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </PopoverContent>
            </Popover>
          )}
        </div>
        <AutoTextarea
          id="docTerms"
          value={terms}
          placeholder={translating && state.terms ? `${LANGUAGE_NAMES_EN[writing.main]}: ${state.terms}` : "One term per line. They are numbered when printed."}
          onChange={(e) => onChange(writeText(state, "terms", e.target.value, writing))}
          className="min-h-20"
        />
      </div>

      {translating && !state.notes ? null : (
        <div>
          <Label htmlFor="docNotes">Note to the client</Label>
          <AutoTextarea
            id="docNotes"
            value={readText(state, "notes", writing)}
            placeholder={translating ? `${LANGUAGE_NAMES_EN[writing.main]}: ${state.notes}` : "Optional"}
            onChange={(e) => onChange(writeText(state, "notes", e.target.value, writing))}
          />
        </div>
      )}

      {translating ? null : (
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-md text-ink">
            <Switch
              checked={options.signature}
              onCheckedChange={(signature) => onChange({ ...state, options: { ...state.options, signature } })}
            />
            Signature lines
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-md text-ink">
            <Switch
              checked={options.bankDetails}
              onCheckedChange={(bankDetails) => onChange({ ...state, options: { ...state.options, bankDetails } })}
            />
            Bank details
          </label>
          {options.bankDetails && business && !business.bankDetails?.trim() ? (
            <p className="basis-full text-sm text-ink-warning">
              No bank details are saved yet, so none are printed.{" "}
              <Link href="/settings" className="text-ink-link hover:underline">
                Add them in Settings
              </Link>
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
