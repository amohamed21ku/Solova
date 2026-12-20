"use client";

import { Draggable, Droppable } from "@hello-pangea/dnd";
import { Copy, MoreHorizontal, Package, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { isRate } from "~/lib/documents/calc";
import { cycleLabel, LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";
import { type BillingCycle, type OptionRule } from "~/lib/documents/types";
import { minorUnitFactor } from "~/lib/money";
import { cn } from "~/lib/utils";

import { DragHandle, useRowFocus } from "./block-card";
import { AutoTextarea, BareInput, BareNumber, InlineField } from "./fields";
import {
  blankLine,
  type EditorLine,
  type EditorSection,
  lineAmount,
  looksLikeText,
  newKey,
  parsePasted,
  readText,
  type SalesKind,
  toTextBlock,
  withLines,
  writeText,
  type Writing,
} from "./model";

export interface CatalogueItem {
  id: string;
  name: string;
  description: string | null;
  unitPriceMinor: number;
  taxRatePct: number;
  currencyCode: string | null;
}

/**
 * How a line is charged, most used first. "Per use" is a price per unit used
 * ("0.10 / transaction"): the quantity is only known when the client is billed.
 */
const PRICING: { value: string; cycle: BillingCycle; perUse?: boolean; label: string }[] = [
  { value: "ONE_TIME", cycle: "ONE_TIME", label: "One-time" },
  { value: "MONTHLY", cycle: "MONTHLY", label: "Monthly" },
  { value: "YEARLY", cycle: "YEARLY", label: "Yearly" },
  { value: "USE_MONTHLY", cycle: "MONTHLY", perUse: true, label: "Per use, monthly" },
  { value: "ON_DEMAND", cycle: "ON_DEMAND", label: "Per use, on demand" },
  { value: "QUARTERLY", cycle: "QUARTERLY", label: "Every 3 months" },
  { value: "SEMI_ANNUAL", cycle: "SEMI_ANNUAL", label: "Every 6 months" },
  { value: "EVERY_N_MONTHS", cycle: "EVERY_N_MONTHS", label: "Every … months" },
  { value: "WEEKLY", cycle: "WEEKLY", label: "Weekly" },
  { value: "DAILY", cycle: "DAILY", label: "Daily" },
  { value: "USE_WEEKLY", cycle: "WEEKLY", perUse: true, label: "Per use, weekly" },
  { value: "USE_YEARLY", cycle: "YEARLY", perUse: true, label: "Per use, yearly" },
];

const thisMonth = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/** Inside of a price table: one row per line, written and priced in place. */
export function PriceBlock({
  kind,
  section,
  writing,
  currency,
  branchCount,
  taxEnabled,
  taxRatePct,
  catalogue,
  readOnly,
  onChange,
}: {
  kind: SalesKind;
  section: EditorSection;
  writing: Writing;
  currency: string;
  branchCount: number | null;
  taxEnabled: boolean;
  /** KDV rate new lines start with. */
  taxRatePct: number;
  catalogue: CatalogueItem[];
  readOnly?: boolean;
  onChange: (next: EditorSection) => void;
}) {
  const translating = writing.lang !== writing.main;
  const { box, focusNext } = useRowFocus();
  const setLines = (lines: EditorLine[]) => onChange(withLines(kind, section, lines));
  const setLine = (i: number, next: EditorLine) =>
    setLines(section.lines.map((l, j) => (j === i ? next : l)));

  function insert(at: number, lines: EditorLine[], replace = 0) {
    const next = [...section.lines];
    next.splice(at, replace, ...lines);
    setLines(next);
    focusNext(lines[lines.length - 1]!.key);
  }
  function remove(i: number) {
    const before = section.lines[i - 1] ?? section.lines[i + 1];
    setLines(section.lines.filter((_, j) => j !== i));
    if (before) focusNext(before.key);
  }
  /** Rows copied from a spreadsheet or a list become lines. */
  function paste(e: React.ClipboardEvent<HTMLTextAreaElement>, i: number) {
    const rows = parsePasted(e.clipboardData.getData("text"));
    if (translating || (rows.length < 2 && rows[0]?.price === undefined)) return;
    e.preventDefault();
    const factor = minorUnitFactor(currency);
    const lines = rows.map((r) => ({
      ...blankLine(taxRatePct),
      description: r.description,
      quantity: r.quantity ?? 1,
      unitPriceMinor: Math.round((r.price ?? 0) * factor),
    }));
    const replace = !section.lines[i]!.description.trim();
    insert(replace ? i : i + 1, lines, replace ? 1 : 0);
  }
  function addFromCatalogue(p: CatalogueItem) {
    const line: EditorLine = {
      ...blankLine(taxRatePct),
      productId: p.id,
      description: p.name,
      details: p.description ?? "",
      unitPriceMinor: p.unitPriceMinor,
      taxEnabled: p.taxRatePct > 0,
      taxRatePct: p.taxRatePct,
    };
    const last = section.lines.length - 1;
    const replace = last >= 0 && !section.lines[last]!.description.trim() && !section.lines[last]!.unitPriceMinor;
    insert(replace ? last : last + 1, [line], replace ? 1 : 0);
  }

  return (
    <div ref={box}>
      {section.description ? (
        <AutoTextarea
          aria-label="Text above the table"
          value={readText(section, "description", writing)}
          onChange={(e) => onChange(writeText(section, "description", e.target.value, writing))}
          className="mb-2"
        />
      ) : null}

      {section.kind === "OPTIONAL" && !translating ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-md text-ink-secondary">
          The client may choose
          <Select
            value={section.optionRule}
            onValueChange={(v) => onChange({ ...section, optionRule: v as OptionRule })}
          >
            <SelectTrigger aria-label="How many options may be chosen" className="h-8 w-40 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ANY">any of these</SelectItem>
              <SelectItem value="ONE">one of these</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {kind === "INVOICE" && section.kind === "RECURRING" && !readOnly ? (
        <Notice
          text="These lines are printed but not charged on this invoice."
          action="Charge them"
          onAction={() => onChange({ ...section, kind: "STANDARD", title: section.title ?? "" })}
        />
      ) : null}
      {looksLikeText(section) && !readOnly && !translating ? (
        <Notice
          text="None of these lines has a price. A text block prints them as a clean list."
          action="Turn into text"
          onAction={() => onChange(toTextBlock(section))}
        />
      ) : null}

      <Droppable droppableId={section.key} type="PRICED" isDropDisabled={readOnly || translating}>
        {(drop) => (
          <div ref={drop.innerRef} {...drop.droppableProps}>
            {section.lines.map((line, i) => (
              <Draggable key={line.key} draggableId={line.key} index={i} isDragDisabled={readOnly || translating}>
                {(drag, snapshot) => (
                  <div
                    ref={drag.innerRef}
                    {...drag.draggableProps}
                    className={cn(
                      "flex items-start gap-1 border-t border-line py-3 first:border-t-0 first:pt-1",
                      snapshot.isDragging && "rounded-md border-t-0 bg-surface-raised shadow-[var(--shadow-float)]",
                    )}
                  >
                    {readOnly || translating ? null : (
                      <DragHandle handle={drag.dragHandleProps} label="Move line" className="mt-1" />
                    )}
                    <PriceLine
                      kind={kind}
                      line={line}
                      index={i}
                      writing={writing}
                      currency={currency}
                      branchCount={branchCount}
                      taxEnabled={taxEnabled}
                      readOnly={readOnly}
                      onChange={(next) => setLine(i, next)}
                      onEnter={() => insert(i + 1, [blankLine(taxRatePct)])}
                      onRemove={() => remove(i)}
                      onDuplicate={() => insert(i + 1, [{ ...line, key: newKey() }])}
                      onPaste={(e) => paste(e, i)}
                    />
                  </div>
                )}
              </Draggable>
            ))}
            {drop.placeholder}
          </div>
        )}
      </Droppable>

      {readOnly || translating ? null : (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="secondary" size="sm" onClick={() => insert(section.lines.length, [blankLine(taxRatePct)])}>
            <Plus aria-hidden />
            Add line
          </Button>
          {catalogue.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Package aria-hidden />
                  From catalogue
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="max-h-72 overflow-y-auto">
                {catalogue.map((p) => (
                  <DropdownMenuItem key={p.id} onSelect={() => addFromCatalogue(p)}>
                    <span className="flex-1">{p.name}</span>
                    <span className="text-sm tabular-nums text-ink-subtle">
                      {(p.unitPriceMinor / minorUnitFactor(p.currencyCode ?? currency)).toLocaleString("en-US")}{" "}
                      {p.currencyCode ?? currency}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function Notice({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md bg-status-info px-3 py-2 text-md text-ink">
      <span className="min-w-0 flex-1 basis-60">{text}</span>
      <Button variant="secondary" size="sm" className="bg-surface-raised" onClick={onAction}>
        {action}
      </Button>
    </div>
  );
}

function PriceLine({
  kind,
  line,
  index,
  writing,
  currency,
  branchCount,
  taxEnabled,
  readOnly,
  onChange,
  onEnter,
  onRemove,
  onDuplicate,
  onPaste,
}: {
  kind: SalesKind;
  line: EditorLine;
  index: number;
  writing: Writing;
  currency: string;
  branchCount: number | null;
  taxEnabled: boolean;
  readOnly?: boolean;
  onChange: (next: EditorLine) => void;
  onEnter: () => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
}) {
  const translating = writing.lang !== writing.main;
  const [details, setDetails] = useState(false);
  const factor = minorUnitFactor(currency);
  const decimals = factor === 1 ? 0 : 2;
  const set = (patch: Partial<EditorLine>) => onChange({ ...line, ...patch });
  const text = (field: "description" | "details" | "unit" | "periodText", value: string) =>
    onChange(writeText(line, field, value, writing));
  const base = (value: string | null | undefined, fallback: string) =>
    translating ? `${LANGUAGE_NAMES_EN[writing.main]}: ${value ?? ""}` : fallback;
  const name = line.description || `line ${index + 1}`;
  const amount = lineAmount(line, branchCount) / factor;
  // An invoice counts what was used, so there it is a quantity like any other.
  const perUse = kind === "QUOTATION" && isRate(line);
  const pricing = line.perUse ? `USE_${line.cycle}` : line.cycle;
  function setPricing(value: string) {
    const { cycle, perUse = false } = PRICING.find((p) => p.value === value)!;
    const next = { ...line, cycle, perUse, ...(perUse || cycle === "ON_DEMAND" ? { quantity: 1 } : {}) };
    // Writing the unit again picks up its ready-made translations.
    onChange(line.unit ? writeText(writeText(next, "unit", "", writing), "unit", line.unit, writing) : next);
  }
  const showDetails = translating ? Boolean(line.details) : Boolean(line.details) || details;
  const extras = [
    line.discountPct > 0 ? `${line.discountPct}% discount` : null,
    line.perBranch ? (branchCount ? `× ${branchCount} branches` : "per branch") : null,
    taxEnabled && !line.isIncluded && !(line.taxEnabled && line.taxRatePct > 0) ? "no VAT" : null,
    line.startDate ? `from ${line.startDate}` : null,
  ].filter(Boolean);

  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-start gap-2">
        <AutoTextarea
          data-row={line.key}
          aria-label={`Description of line ${index + 1}`}
          value={readText(line, "description", writing)}
          placeholder={base(line.description, "What you are charging for")}
          maxLength={500}
          onChange={(e) => text("description", e.target.value.replace(/\n/g, " "))}
          onPaste={onPaste}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!translating) onEnter();
            }
            if (e.key === "Backspace" && !translating && !line.description && !line.unitPriceMinor) {
              e.preventDefault();
              onRemove();
            }
          }}
          className="flex-1 font-medium"
        />
        <output
          aria-label={`Amount of ${name}`}
          className={cn(
            "flex h-9 min-w-8 shrink-0 items-center justify-end text-md tabular-nums sm:min-w-20",
            line.isIncluded || !line.unitPriceMinor ? "text-ink-subtle" : "font-semibold text-ink",
          )}
        >
          {line.isIncluded
            ? "Included"
            : amount.toLocaleString("en-US", { minimumFractionDigits: amount % 1 ? decimals : 0, maximumFractionDigits: 2 })}
        </output>
        {readOnly || translating ? null : (
          <LineOptions
            kind={kind}
            line={line}
            name={name}
            taxEnabled={taxEnabled}
            writing={writing}
            onChange={onChange}
            onRemove={onRemove}
            onDuplicate={onDuplicate}
          />
        )}
      </div>

      {showDetails ? (
        <AutoTextarea
          aria-label={`Details of ${name}`}
          value={readText(line, "details", writing)}
          placeholder={base(line.details, "Details printed under the line")}
          onChange={(e) => text("details", e.target.value)}
          className="mt-1.5 text-ink-secondary"
          autoFocus={details && !line.details}
        />
      ) : null}

      {translating ? (
        line.unit || line.periodText ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {line.unit ? (
              <InlineField label="Unit" className="w-40">
                <BareInput value={readText(line, "unit", writing)} placeholder={line.unit} onChange={(e) => text("unit", e.target.value)} />
              </InlineField>
            ) : null}
            {line.periodText ? (
              <InlineField label="Period" className="w-60">
                <BareInput
                  value={readText(line, "periodText", writing)}
                  placeholder={line.periodText}
                  onChange={(e) => text("periodText", e.target.value)}
                />
              </InlineField>
            ) : null}
          </div>
        ) : null
      ) : line.isIncluded ? null : (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {perUse ? null : (
            <InlineField label="Qty" className="w-24">
              <BareNumber
                aria-label={`Quantity of ${name}`}
                value={line.quantity}
                onValueChange={(v) => set({ quantity: v })}
                decimals={4}
                max={1_000_000}
              />
            </InlineField>
          )}
          <InlineField label="Price" suffix={currency} className={perUse ? "w-36" : "w-44"}>
            <BareNumber
              aria-label={`Price of ${name}`}
              value={line.unitPriceMinor / factor}
              onValueChange={(v) => set({ unitPriceMinor: Math.round(v * factor) })}
              decimals={decimals}
              emptyWhenZero
              placeholder="0"
            />
          </InlineField>
          {kind === "QUOTATION" ? (
            <Select value={pricing} onValueChange={setPricing}>
              <SelectTrigger aria-label={`How ${name} is charged`} className={perUse ? "w-44" : "w-40"}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRICING.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <InlineField label="Period" className="w-44">
              <BareInput
                aria-label={`Period of ${name}`}
                value={line.periodText ?? ""}
                placeholder={line.cycle === "ONE_TIME" ? thisMonth : cycleLabel(line.cycle, line.intervalCount, writing.main)}
                onChange={(e) => text("periodText", e.target.value)}
              />
            </InlineField>
          )}
          {kind === "QUOTATION" && line.cycle === "EVERY_N_MONTHS" ? (
            <InlineField label="Every" suffix="months" className="w-36">
              <BareNumber
                aria-label="Months between payments"
                value={line.intervalCount}
                onValueChange={(v) => set({ intervalCount: v })}
                decimals={0}
                min={1}
                max={120}
              />
            </InlineField>
          ) : null}
          {perUse || line.unit ? (
            <InlineField label={perUse ? "Per" : "Unit"} className="w-36">
              <BareInput
                aria-label={`Unit of ${name}`}
                value={line.unit ?? ""}
                placeholder={line.perUse ? "transaction" : "hour"}
                maxLength={40}
                onChange={(e) => text("unit", e.target.value)}
              />
            </InlineField>
          ) : null}
          {showDetails || readOnly ? null : (
            <Button variant="ghost" size="sm" className="px-2 text-ink-subtle" onClick={() => setDetails(true)}>
              <Plus aria-hidden />
              Details
            </Button>
          )}
          {extras.length ? <span className="text-sm text-ink-subtle">{extras.join(", ")}</span> : null}
        </div>
      )}
    </div>
  );
}

/** Everything a line can have but most lines don't. */
function LineOptions({
  kind,
  line,
  name,
  taxEnabled,
  writing,
  onChange,
  onRemove,
  onDuplicate,
}: {
  kind: SalesKind;
  line: EditorLine;
  name: string;
  taxEnabled: boolean;
  writing: Writing;
  onChange: (next: EditorLine) => void;
  onRemove: () => void;
  onDuplicate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<EditorLine>) => onChange({ ...line, ...patch });
  const id = (field: string) => `${field}-${line.key}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="iconSm" className="mt-0.5" aria-label={`More options for ${name}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-4">
        <div className="grid grid-cols-2 gap-x-3 gap-y-3">
          <label className="col-span-2 flex items-center justify-between gap-3 text-md text-ink">
            Included free of charge
            <Switch checked={line.isIncluded} onCheckedChange={(v) => set({ isIncluded: v })} />
          </label>
          {line.isIncluded ? null : (
            <>
              <label className="col-span-2 flex items-center justify-between gap-3 text-md text-ink">
                Price is per branch
                <Switch checked={line.perBranch ?? false} onCheckedChange={(v) => set({ perBranch: v })} />
              </label>
              <div>
                <Label htmlFor={id("unit")}>Unit</Label>
                <Input
                  id={id("unit")}
                  dir="auto"
                  maxLength={40}
                  placeholder="hour, piece"
                  value={line.unit ?? ""}
                  onChange={(e) => onChange(writeText(line, "unit", e.target.value, writing))}
                />
              </div>
              <div>
                <Label htmlFor={id("discount")}>Discount</Label>
                <InlineField label="%">
                  <BareNumber
                    id={id("discount")}
                    value={line.discountPct}
                    onValueChange={(v) => set({ discountPct: v })}
                    max={100}
                    emptyWhenZero
                    placeholder="0"
                  />
                </InlineField>
              </div>
              {taxEnabled ? (
                <div>
                  <Label htmlFor={id("vat")}>VAT for this line</Label>
                  <InlineField label="%">
                    <BareNumber
                      id={id("vat")}
                      value={line.taxEnabled ? line.taxRatePct : 0}
                      onValueChange={(v) => set({ taxRatePct: v, taxEnabled: v > 0 })}
                      max={100}
                    />
                  </InlineField>
                </div>
              ) : null}
            </>
          )}
          {kind === "QUOTATION" ? (
            <div className={cn((line.isIncluded || !taxEnabled) && "col-span-2")}>
              <Label htmlFor={id("period")}>Period text</Label>
              <Input
                id={id("period")}
                dir="auto"
                maxLength={200}
                placeholder="First year"
                value={line.periodText ?? ""}
                onChange={(e) => onChange(writeText(line, "periodText", e.target.value, writing))}
              />
            </div>
          ) : null}
          <div>
            <Label htmlFor={id("start")}>Starts</Label>
            <Input id={id("start")} type="date" value={line.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </div>
          <div>
            <Label htmlFor={id("end")}>Ends</Label>
            <Input id={id("end")} type="date" value={line.endDate} onChange={(e) => set({ endDate: e.target.value })} />
          </div>
        </div>
        <div className="mt-4 flex gap-2 border-t border-line pt-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setOpen(false);
              onDuplicate();
            }}
          >
            <Copy aria-hidden />
            Duplicate
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-ink-danger hover:text-ink-danger"
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
          >
            <Trash2 aria-hidden />
            Remove line
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
