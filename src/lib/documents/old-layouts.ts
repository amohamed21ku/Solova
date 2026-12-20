import type Handlebars from "handlebars";

import { type DocumentContext, type SectionView, type TotalsGroupView } from "./view-model";

/**
 * Layouts are saved copies, edited in the designer, so a workspace can be
 * printing with one written before text blocks (`isContent`) and totals per
 * billing cycle (`totals.groups`) existed. Printed as they are, such layouts
 * show a monthly price and a monthly total without the KDV between them, or no
 * total at all, and set a scope of work as a price table.
 *
 * Instead of rewriting people's layouts, what is missing is added while
 * rendering, where the layout prints the section it belongs to. A layout may go
 * through the sections several times (tables first, totals in a second loop),
 * so each part is added on the pass that prints the section's lines, and only
 * once. A layout that uses the newer fields itself is left alone.
 */

const TEXT_BLOCK = `{{#if title}}<h2>{{title}}</h2>{{/if}}
  {{#if description}}<p class="section-desc">{{nl2br description}}</p>{{/if}}
  {{#if lines}}<ul class="added-list">{{#each lines}}<li>
    <span>{{#if label}}{{label}}{{else}}{{#if (eq ../listStyle "NUMBERED")}}{{marker}}{{else}}{{#if (eq ../listStyle "CROSSES")}}×{{else}}{{#if (eq ../listStyle "CHECKS")}}✓{{else}}{{#unless (eq ../listStyle "PLAIN")}}•{{/unless}}{{/if}}{{/if}}{{/if}}{{/if}}</span>
    <div><div{{#if ../hasDetails}} class="strong"{{/if}}>{{description}}</div>{{#if details}}<div class="details">{{nl2br details}}</div>{{/if}}</div>
  </li>{{/each}}</ul>{{/if}}`;

const TOTALS = `{{#each @root.addedTotals}}<div class="added-totals">
    {{#each rows}}<div><span>{{label}}</span><span>{{amount}}</span></div>{{/each}}
    <div class="total"><span>{{totalLabel}}</span><span>{{total}} {{@root.doc.currencyLabel}}</span></div>
  </div>{{/each}}`;

export const ADDED_CSS = `
.added-list { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
.added-list li { display: flex; gap: 10px; break-inside: avoid; }
.added-list li > span { flex: none; min-width: 16px; color: var(--accent); font-weight: 600; }
.added-list .strong { font-weight: 600; }
.added-list .details { color: #6b7280; font-size: 12px; margin-top: 1px; }
.added-totals { width: 48%; margin-block: 12px 4px; margin-inline: auto 0; break-inside: avoid; font-variant-numeric: tabular-nums; }
.added-totals > div { display: flex; justify-content: space-between; gap: 16px; padding: 4px 10px; }
.added-totals .total { margin-top: 4px; padding-block: 9px; border-top: 1px solid currentColor; font-size: 15px; font-weight: 700; }
table.lines:not(:has(th:nth-child(4))) .c-desc { width: auto; }
`;

type Program = hbs.AST.Program;
type Hb = Pick<typeof Handlebars, "parse" | "compile" | "registerHelper" | "escapeExpression">;

interface Missing {
  /** The layout would print text blocks as price tables. */
  textBlocks: boolean;
  /** The layout doesn't know totals per billing cycle. */
  totals: boolean;
}

function missingIn(html: string): Missing {
  return {
    textBlocks: !/\bisContent\b/.test(html),
    totals: !/\btotals\.groups\b/.test(html),
  };
}

/** The loops over the document's sections, wherever the layout has them. */
function sectionLoops(program: Program | undefined, found: hbs.AST.BlockStatement[] = []) {
  for (const s of program?.body ?? []) {
    if (s.type !== "BlockStatement") continue;
    const block = s as hbs.AST.BlockStatement;
    const path = block.path as hbs.AST.PathExpression;
    const over = block.params[0] as hbs.AST.PathExpression | undefined;
    if (path.original === "each" && /^(root\.)?sections$/.test(over?.parts?.join(".") ?? "")) {
      found.push(block);
      continue;
    }
    sectionLoops(block.program, found);
    sectionLoops(block.inverse, found);
  }
  return found;
}

/** What one printing of a document has added so far. */
interface Printing {
  missing: Missing;
  texts: Set<number>;
  totals: boolean;
  /** What the layout has no place of its own for: added at the first chance. */
  homeless: { texts: boolean; totals: boolean };
}

/**
 * Wraps the body of each sections loop in a helper that sees what the layout
 * printed for a section and adds the missing part. Returns how to print with
 * it, or null when there is nothing to add or nowhere to add it.
 */
export function completeLayout(hb: Hb, html: string): ((context: DocumentContext) => string) | null {
  const missing = missingIn(html);
  if (!missing.textBlocks && !missing.totals) return null;
  const program = hb.parse(html);
  const loops = sectionLoops(program);
  if (!loops.length) return null;

  const textBlock = hb.compile<SectionView>(TEXT_BLOCK);
  const totalsBlock = hb.compile<SectionView>(TOTALS);
  /** Whether the layout just printed this section's own content (not only, say, its total). */
  const isPrinted = (section: SectionView, out: string) => {
    const lines = section.lines.map((l) => l.description).filter(Boolean);
    const texts = lines.length ? lines : [section.description || section.title];
    return texts.some((t) => t && (out.includes(hb.escapeExpression(t)) || out.includes(t)));
  };
  hb.registerHelper("completeSection", function (this: SectionView, options: Handlebars.HelperOptions) {
    const printing = options.data.printing as Printing;
    const out = options.fn(this);
    if (this.isContent && printing.missing.textBlocks) {
      if (!printing.homeless.texts && !isPrinted(this, out)) return out;
      if (printing.texts.has(this.index)) return "";
      printing.texts.add(this.index);
      return textBlock(this, { data: options.data });
    }
    if (!this.showGroupsAfter || !printing.missing.totals || printing.totals) return out;
    if (!printing.homeless.totals && !isPrinted(this, out)) return out;
    printing.totals = true;
    return out + totalsBlock(this, { data: options.data });
  });

  for (const loop of loops) {
    const wrapper = hb.parse("{{#completeSection}}{{/completeSection}}");
    (wrapper.body[0] as hbs.AST.BlockStatement).program = { ...loop.program, blockParams: [] };
    loop.program = { ...wrapper, blockParams: loop.program.blockParams };
  }
  const template = hb.compile<DocumentContext>(program, { strict: false });

  return (full) => {
    const context = contextForOldLayout(full, missing);
    const print = (homeless: Printing["homeless"]) => {
      const printing: Printing = { missing, texts: new Set(), totals: false, homeless };
      const page = template(context, { data: { printing } });
      return { page, printing };
    };
    const { page, printing } = print({ texts: false, totals: false });
    const homeless = {
      texts: missing.textBlocks && context.sections.some((s) => s.isContent && !printing.texts.has(s.index)),
      totals: missing.totals && !printing.totals && context.sections.some((s) => s.showGroupsAfter),
    };
    return homeless.texts || homeless.totals ? print(homeless).page : page;
  };
}

/**
 * The context for such a layout: totals it can't explain are taken out of the
 * fields it knows and handed to the added part, so nothing is printed twice.
 */
function contextForOldLayout(context: DocumentContext, missing: Missing): DocumentContext {
  if (!missing.totals) return context;
  const { totals } = context;
  const oneTime = totals.groups.some((g) => !g.isRecurring);
  // Its own total rows belong to the one-time price tables.
  const printsOneTime = oneTime && totals.hasLines;
  const addedTotals: TotalsGroupView[] = totals.groups.filter((g) => g.isRecurring || !printsOneTime);
  return {
    ...context,
    sections: context.sections.map((s) => ({ ...s, showTotalsAfter: s.showTotalsAfter && printsOneTime })),
    totals: { ...totals, hasLines: printsOneTime, recurring: [], hasRecurring: false },
    addedTotals,
  };
}
