"use client";

import { ChevronDown, Plus, Trash2 } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { toast } from "~/components/ui/toast";
import { blockToSection, CONTENT_BLOCKS } from "~/lib/documents/blocks";
import { type DocLang, type DocSection } from "~/lib/documents/types";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

import { blankItem, blankPriceSection, type EditorSection, type SalesKind, sectionsToEditor } from "./model";

/** Where a ready-made block belongs when the person just clicks it. */
const BEFORE_PRICES = ["scope", "scope-support", "scope-software", "scope-app", "deliverables", "timeline"];
/** An invoice says what was done, not what will be. */
const ON_INVOICES = ["scope", "deliverables", "payments", "text"];

const chip =
  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface-raised px-3 text-sm text-ink hover:border-line-strong hover:bg-surface-hover [&_svg]:size-3.5 [&_svg]:text-icon-subtle";

/** Blocks to add, one click each; everything on them can be rewritten. */
export function AddBlock({
  kind,
  sections,
  lang,
  taxRatePct,
  onAdd,
}: {
  kind: SalesKind;
  sections: EditorSection[];
  lang: DocLang;
  taxRatePct: number;
  onAdd: (section: EditorSection, at: number) => void;
}) {
  const utils = api.useUtils();
  const { data: presets } = api.document.presets.useQuery();
  const remove = api.document.deletePreset.useMutation({
    onSuccess: async () => {
      await utils.document.presets.invalidate();
      toast.success("Saved block deleted");
    },
    onError: (e) => toast.error(e.message),
  });

  const firstPrice = sections.findIndex((s) => s.kind !== "CONTENT");
  const beforePrices = firstPrice === -1 ? sections.length : firstPrice;

  function addContent(key: string) {
    const block = CONTENT_BLOCKS.find((b) => b.key === key)!;
    const section = sectionsToEditor([blockToSection(block, lang)])[0]!;
    if (!section.lines.length && block.listStyle !== "PLAIN") section.lines = [blankItem()];
    onAdd(section, key === "intro" ? 0 : BEFORE_PRICES.includes(key) ? beforePrices : sections.length);
  }

  const blocks = CONTENT_BLOCKS.filter((b) => kind === "QUOTATION" || ON_INVOICES.includes(b.key));
  const scopes = blocks.filter((b) => b.key.startsWith("scope"));
  const others = blocks.filter((b) => !b.key.startsWith("scope"));

  return (
    <section className="mb-3 rounded-[var(--radius-lg)] border border-dashed border-line-strong p-3 sm:p-4" aria-label="Add a block">
      <h2 className="mb-2 text-md font-medium text-ink">Add a block</h2>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip} onClick={() => onAdd(blankPriceSection("STANDARD", taxRatePct), sections.length)}>
          <Plus aria-hidden />
          Price table
        </button>
        {kind === "QUOTATION" ? (
          <button type="button" className={chip} onClick={() => onAdd(blankPriceSection("OPTIONAL", taxRatePct), sections.length)}>
            <Plus aria-hidden />
            Optional extras
          </button>
        ) : null}
        {scopes.length > 1 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={chip}>
                <Plus aria-hidden />
                Scope of work
                <ChevronDown aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {scopes.map((b) => (
                <DropdownMenuItem key={b.key} onSelect={() => addContent(b.key)}>
                  <span>
                    <span className="block">{b.name}</span>
                    <span className="block text-sm text-ink-subtle">{b.description}</span>
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          scopes.map((b) => (
            <button key={b.key} type="button" title={b.description} className={chip} onClick={() => addContent(b.key)}>
              <Plus aria-hidden />
              {b.name}
            </button>
          ))
        )}
        {others.map((b) => (
          <button key={b.key} type="button" title={b.description} className={chip} onClick={() => addContent(b.key)}>
            <Plus aria-hidden />
            {b.name}
          </button>
        ))}
      </div>

      {presets?.sections.length ? (
        <>
          <h3 className="mt-3 mb-1.5 text-sm text-ink-subtle">Your saved blocks</h3>
          <div className="flex flex-wrap gap-1.5">
            {presets.sections.map((p) => (
              <span key={p.id} className={cn(chip, "gap-0 p-0")}>
                <button
                  type="button"
                  className="inline-flex h-full cursor-pointer items-center gap-1.5 ps-3 pe-1"
                  onClick={() =>
                    onAdd(
                      sectionsToEditor([p.payload as DocSection])[0]!,
                      p.payload.kind === "CONTENT" ? beforePrices : sections.length,
                    )
                  }
                >
                  <Plus aria-hidden />
                  {p.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete the saved block ${p.name}`}
                  className="me-1 inline-flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-subtle-hover"
                  onClick={() => {
                    if (confirm(`Delete the saved block “${p.name}”? Documents that use it keep their text.`)) remove.mutate(p.id);
                  }}
                >
                  <Trash2 aria-hidden />
                </button>
              </span>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
