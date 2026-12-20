"use client";

import { DragDropContext, Droppable, type DropResult } from "@hello-pangea/dnd";
import { ArrowDown, ArrowUp, BookmarkPlus, Copy, Languages, List, Table2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "~/components/ui/dropdown-menu";
import { toast } from "~/components/ui/toast";
import { labelsFor, LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";
import { type DocLang } from "~/lib/documents/types";
import { api } from "~/trpc/react";

import { AddBlock } from "./editor/add-block";
import { BlockCard } from "./editor/block-card";
import { ClosingCard } from "./editor/closing-card";
import { DetailsCard } from "./editor/details-card";
import {
  commonTaxRate,
  copySection,
  type EditorSection,
  editorToSections,
  hasMachineTranslations,
  missingTranslations,
  moved,
  parseBranchCount,
  readText,
  type SalesEditorState,
  type SalesKind,
  toPriceTable,
  toTextBlock,
  withLines,
  writeText,
  type Writing,
} from "./editor/model";
import { NameDialog } from "./editor/name-dialog";
import { PriceBlock } from "./editor/price-block";
import { StartGallery } from "./editor/start-gallery";
import { SummaryCard } from "./editor/summary-card";
import { TextBlock } from "./editor/text-block";
import { type Translating } from "./use-translate";

/**
 * The quotation / invoice editor. From top to bottom it follows the printed
 * page: who and when, the blocks in their order, the total, the closing text.
 */
export function SalesDocEditor({
  kind,
  state,
  onChange,
  lang,
  onLang,
  readOnly,
  start,
  translate,
}: {
  kind: SalesKind;
  state: SalesEditorState;
  onChange: (next: SalesEditorState) => void;
  /** The language shown in the preview is the one being written. */
  lang: DocLang;
  onLang: (lang: DocLang) => void;
  readOnly?: boolean;
  /** New documents: offer starting points. */
  start?: { from: string | null } | null;
  /** Translating with ChatGPT, where the server can. */
  translate?: Translating | null;
}) {
  const utils = api.useUtils();
  const { data: settings } = api.settings.get.useQuery();
  const { data: products } = api.product.list.useQuery({ activeOnly: true });
  const savePreset = api.document.savePreset.useMutation();
  const [saving, setSaving] = useState<EditorSection | null>(null);

  const machine = useMemo(() => new Set(state.options.machine ?? []), [state.options.machine]);
  const writing: Writing = { main: state.language, lang, machine };
  const translating = lang !== state.language;
  const missing = translating ? missingTranslations(state, lang) : 0;
  const dueDays = settings?.invoiceDueDays ?? 14;
  const settingsRate = settings?.defaultTaxRatePct ?? 20;
  const newLineRate = commonTaxRate(state) ?? settingsRate;

  const setSections = (sections: EditorSection[]) => onChange({ ...state, sections });
  const setSection = (index: number, next: EditorSection) =>
    setSections(state.sections.map((s, i) => (i === index ? next : s)));

  // A block that was just added scrolls into view with the cursor in it.
  const added = useRef<string | null>(null);
  useEffect(() => {
    if (!added.current) return;
    const block = document.getElementById(`block-${added.current}`);
    if (!block) return;
    added.current = null;
    block.scrollIntoView({ block: "center", behavior: "smooth" });
    block.querySelector<HTMLElement>("textarea, input")?.focus({ preventScroll: true });
  });
  function insertSection(section: EditorSection, at: number) {
    const sections = [...state.sections];
    sections.splice(at, 0, section);
    added.current = section.key;
    setSections(sections);
  }

  function onDragEnd({ type, source, destination }: DropResult) {
    if (!destination) return;
    if (type === "BLOCK") return setSections(moved(state.sections, source.index, destination.index));
    const from = state.sections.find((s) => s.key === source.droppableId);
    const line = from?.lines[source.index];
    if (!from || !line) return;
    setSections(
      state.sections.map((s) => {
        if (s.key !== source.droppableId && s.key !== destination.droppableId) return s;
        const lines = s.key === from.key ? s.lines.filter((l) => l.key !== line.key) : [...s.lines];
        if (s.key === destination.droppableId) lines.splice(destination.index, 0, line);
        return withLines(kind, s, lines);
      }),
    );
  }

  const placeholderTitle = (s: EditorSection) => {
    if (translating && s.title) return `${LANGUAGE_NAMES_EN[state.language]}: ${s.title}`;
    const t = labelsFor(lang);
    if (s.title === null && s.kind === "OPTIONAL") return t.optionalServices;
    if (s.title === null && s.kind === "RECURRING") return t.recurringCharges;
    return "Heading (optional)";
  };

  return (
    <>
      <fieldset disabled={readOnly} className="min-w-0">
        {start && !translating && settings ? (
          <StartGallery
            kind={kind}
            state={state}
            startedFrom={start.from}
            taxRatePct={settingsRate}
            dueDays={dueDays}
            onChange={onChange}
          />
        ) : null}

        {translating ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md bg-status-info px-4 py-2.5 text-md text-ink">
            <p className="min-w-0 flex-1 basis-60">
              Writing the {LANGUAGE_NAMES_EN[lang]} version.{" "}
              {missing
                ? `${missing} ${missing === 1 ? "text is" : "texts are"} still in ${LANGUAGE_NAMES_EN[state.language]}.`
                : hasMachineTranslations(state, lang)
                  ? "ChatGPT translated parts of it, so read it through before you send it."
                  : "Everything is translated."}
            </p>
            <div className="flex flex-wrap gap-2">
              {translate && missing ? (
                <Button size="sm" loading={translate.busy} disabled={translate.busy} onClick={() => void translate.run([lang])}>
                  {translate.busy ? null : <Languages aria-hidden />}
                  {translate.busy ? "Translating" : "Translate"}
                </Button>
              ) : null}
              <Button variant="secondary" size="sm" className="bg-surface-raised" onClick={() => onLang(state.language)}>
                Back to {LANGUAGE_NAMES_EN[state.language]}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mb-3">
          <DetailsCard kind={kind} state={state} writing={writing} onChange={onChange} onLanguage={onLang} />
        </div>

        <DragDropContext onDragEnd={onDragEnd}>
          <Droppable droppableId="blocks" type="BLOCK">
            {(drop) => (
              <div ref={drop.innerRef} {...drop.droppableProps}>
                {state.sections.map((section, i) => (
                  <BlockCard
                    key={section.key}
                    id={section.key}
                    index={i}
                    readOnly={readOnly === true || translating}
                    title={readText(section, "title", writing)}
                    titlePlaceholder={placeholderTitle(section)}
                    onTitle={(v) => setSection(i, writeText(section, "title", v, writing))}
                    note={section.kind === "OPTIONAL" ? "Not in the total" : undefined}
                    menu={
                      <>
                        <DropdownMenuItem disabled={i === 0} onSelect={() => setSections(moved(state.sections, i, i - 1))}>
                          <ArrowUp aria-hidden className="size-4" />
                          Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={i === state.sections.length - 1}
                          onSelect={() => setSections(moved(state.sections, i, i + 1))}
                        >
                          <ArrowDown aria-hidden className="size-4" />
                          Move down
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => insertSection(copySection(section), i + 1)}>
                          <Copy aria-hidden className="size-4" />
                          Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            if (!editorToSections([section]).length) return toast.error("Write something in the block first.");
                            setSaving(section);
                          }}
                        >
                          <BookmarkPlus aria-hidden className="size-4" />
                          Save block for reuse
                        </DropdownMenuItem>
                        {section.kind === "CONTENT" ? (
                          <DropdownMenuItem onSelect={() => setSection(i, toPriceTable(section, newLineRate))}>
                            <Table2 aria-hidden className="size-4" />
                            Turn into price table
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onSelect={() => {
                              const priced = section.lines.some((l) => l.unitPriceMinor > 0 && !l.isIncluded);
                              if (priced && !confirm("The prices in this table are removed. Continue?")) return;
                              setSection(i, toTextBlock(section));
                            }}
                          >
                            <List aria-hidden className="size-4" />
                            Turn into text
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem danger onSelect={() => setSections(state.sections.filter((_, j) => j !== i))}>
                          <Trash2 aria-hidden className="size-4" />
                          Remove block
                        </DropdownMenuItem>
                      </>
                    }
                  >
                    {section.kind === "CONTENT" ? (
                      <TextBlock section={section} writing={writing} readOnly={readOnly} onChange={(next) => setSection(i, next)} />
                    ) : (
                      <PriceBlock
                        kind={kind}
                        section={section}
                        writing={writing}
                        currency={state.currencyCode || "USD"}
                        branchCount={parseBranchCount(state.branchCount)}
                        taxEnabled={state.taxEnabled}
                        taxRatePct={newLineRate}
                        catalogue={products ?? []}
                        readOnly={readOnly}
                        onChange={(next) => setSection(i, next)}
                      />
                    )}
                  </BlockCard>
                ))}
                {drop.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>

        {readOnly || translating ? null : (
          <AddBlock kind={kind} sections={state.sections} lang={state.language} taxRatePct={newLineRate} onAdd={insertSection} />
        )}
        {translating ? null : (
          <SummaryCard kind={kind} state={state} defaultRatePct={settingsRate} readOnly={readOnly} onChange={onChange} />
        )}
        {translating && !state.terms && !state.notes ? null : (
          <ClosingCard kind={kind} state={state} writing={writing} dueDays={dueDays} readOnly={readOnly} onChange={onChange} />
        )}
      </fieldset>

      {saving ? (
        <NameDialog
          title="Save block for reuse"
          description="It appears under “Your saved blocks” on every quotation and invoice."
          initial={saving.title ?? ""}
          busy={savePreset.isPending}
          onClose={() => setSaving(null)}
          onSave={async (name) => {
            try {
              await savePreset.mutateAsync({ type: "SECTION", name, payload: editorToSections([saving])[0]! });
              await utils.document.presets.invalidate();
              toast.success("Block saved");
              setSaving(null);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not save the block");
            }
          }}
        />
      ) : null}
    </>
  );
}
