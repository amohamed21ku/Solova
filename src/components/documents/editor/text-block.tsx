"use client";

import { Draggable, Droppable } from "@hello-pangea/dnd";
import { Check, Plus, X } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";
import { LIST_STYLES, type ListStyle } from "~/lib/documents/types";
import { cn } from "~/lib/utils";

import { DragHandle, useRowFocus } from "./block-card";
import { AutoTextarea } from "./fields";
import {
  blankItem,
  type EditorLine,
  type EditorSection,
  LIST_STYLE_NAMES,
  parsePasted,
  readText,
  writeText,
  type Writing,
} from "./model";

function Sign({ style, index }: { style: ListStyle; index: number }) {
  return (
    <span aria-hidden className="flex h-9 w-5 shrink-0 items-center justify-center text-sm tabular-nums text-ink-subtle">
      {style === "NUMBERED" ? (
        index + 1
      ) : style === "CHECKS" ? (
        <Check className="size-3.5" />
      ) : style === "CROSSES" ? (
        <X className="size-3.5" />
      ) : style === "BULLETS" ? (
        <span className="size-1.5 rounded-full bg-current" />
      ) : null}
    </span>
  );
}

/** Inside of a text block: an optional paragraph and a list written row by row. */
export function TextBlock({
  section,
  writing,
  readOnly,
  onChange,
}: {
  section: EditorSection;
  writing: Writing;
  readOnly?: boolean;
  onChange: (next: EditorSection) => void;
}) {
  const translating = writing.lang !== writing.main;
  const style = section.listStyle ?? "NUMBERED";
  const { box, focusNext } = useRowFocus();
  const [paragraph, setParagraph] = useState(false);
  const [detailed, setDetailed] = useState<Set<string>>(new Set());

  const intro = readText(section, "description", writing);
  const showIntro = translating
    ? Boolean(section.description)
    : Boolean(section.description) || paragraph || (style === "PLAIN" && section.lines.length === 0);

  const setLine = (i: number, next: EditorLine) =>
    onChange({ ...section, lines: section.lines.map((l, j) => (j === i ? next : l)) });

  function insert(at: number, items: EditorLine[]) {
    const lines = [...section.lines];
    lines.splice(at, 0, ...items);
    onChange({ ...section, lines });
    focusNext(items[items.length - 1]!.key);
  }
  function remove(i: number) {
    const before = section.lines[i - 1] ?? section.lines[i + 1];
    onChange({ ...section, lines: section.lines.filter((_, j) => j !== i) });
    if (before) focusNext(before.key);
  }
  /** A pasted list fills this row and adds the rest below it. */
  function paste(e: React.ClipboardEvent<HTMLTextAreaElement>, i: number) {
    const rows = parsePasted(e.clipboardData.getData("text"));
    if (translating || rows.length < 2) return;
    e.preventDefault();
    const items = rows.map((r) => ({ ...blankItem(), description: r.description }));
    const lines = [...section.lines];
    const replace = !lines[i]!.description.trim();
    lines.splice(replace ? i : i + 1, replace ? 1 : 0, ...items);
    onChange({ ...section, lines });
    focusNext(items[items.length - 1]!.key);
  }

  return (
    <div ref={box}>
      {showIntro ? (
        <AutoTextarea
          aria-label="Paragraph"
          value={intro}
          placeholder={translating ? `${LANGUAGE_NAMES_EN[writing.main]}: ${section.description}` : "Write a paragraph"}
          onChange={(e) => onChange(writeText(section, "description", e.target.value, writing))}
          className={cn("mb-2", section.lines.length === 0 && "min-h-20")}
        />
      ) : null}

      <Droppable droppableId={section.key} type="TEXT" isDropDisabled={readOnly || translating}>
        {(drop) => (
          <div ref={drop.innerRef} {...drop.droppableProps}>
            {section.lines.map((line, i) => {
              const showDetails = translating
                ? Boolean(line.details)
                : Boolean(line.details) || detailed.has(line.key);
              return (
                <Draggable key={line.key} draggableId={line.key} index={i} isDragDisabled={readOnly || translating}>
                  {(drag, snapshot) => (
                    <div
                      ref={drag.innerRef}
                      {...drag.draggableProps}
                      className={cn(
                        "flex items-start gap-1",
                        showDetails ? "pb-4" : "pb-1.5",
                        snapshot.isDragging && "rounded-md bg-surface-raised",
                      )}
                    >
                      {readOnly || translating ? null : (
                        <DragHandle handle={drag.dragHandleProps} label="Move item" className="mt-1" />
                      )}
                      {style === "LABELS" ? (
                        <AutoTextarea
                          aria-label="Label"
                          value={readText(line, "periodText", writing)}
                          placeholder={translating && line.periodText ? line.periodText : "Week 1"}
                          onChange={(e) => setLine(i, writeText(line, "periodText", e.target.value, writing))}
                          className="w-28 shrink-0 sm:w-36"
                        />
                      ) : (
                        <Sign style={style} index={i} />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <AutoTextarea
                          data-row={line.key}
                          aria-label={`Item ${i + 1}`}
                          value={readText(line, "description", writing)}
                          placeholder={translating ? `${LANGUAGE_NAMES_EN[writing.main]}: ${line.description}` : "Write an item"}
                          maxLength={500}
                          onChange={(e) =>
                            setLine(i, writeText(line, "description", e.target.value.replace(/\n/g, " "), writing))
                          }
                          onPaste={(e) => paste(e, i)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              if (!translating) insert(i + 1, [blankItem()]);
                            }
                            if (e.key === "Backspace" && !translating && !line.description && !line.details) {
                              e.preventDefault();
                              remove(i);
                            }
                          }}
                        />
                        {showDetails ? (
                          <AutoTextarea
                            aria-label={`Details of item ${i + 1}`}
                            value={readText(line, "details", writing)}
                            placeholder={translating ? `${LANGUAGE_NAMES_EN[writing.main]}: ${line.details}` : "Details"}
                            onChange={(e) => setLine(i, writeText(line, "details", e.target.value, writing))}
                            className="text-ink-secondary"
                          />
                        ) : null}
                      </div>
                      {readOnly || translating ? null : (
                        <div className="flex shrink-0 items-center">
                          {showDetails ? null : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="px-2 text-ink-subtle"
                              onClick={() => setDetailed((s) => new Set(s).add(line.key))}
                            >
                              Details
                            </Button>
                          )}
                          <Button variant="ghost" size="iconSm" aria-label={`Remove item ${i + 1}`} onClick={() => remove(i)}>
                            <X aria-hidden />
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </Draggable>
              );
            })}
            {drop.placeholder}
          </div>
        )}
      </Droppable>

      {readOnly || translating ? null : (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => insert(section.lines.length, [blankItem()])}>
            <Plus aria-hidden />
            Add item
          </Button>
          {showIntro ? null : (
            <Button variant="ghost" size="sm" onClick={() => setParagraph(true)}>
              <Plus aria-hidden />
              Paragraph
            </Button>
          )}
          {section.lines.length ? (
            <>
              <Select
                value={style}
                onValueChange={(v) => onChange({ ...section, listStyle: v as ListStyle })}
              >
                <SelectTrigger aria-label="List style" className="ms-auto h-8 w-36 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LIST_STYLES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {LIST_STYLE_NAMES[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
