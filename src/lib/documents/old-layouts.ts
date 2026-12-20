import type Handlebars from "handlebars";

import { type DocumentContext, type TotalsGroupView } from "./view-model";

/**
 * Layouts are saved copies, edited in the designer, so a workspace can be
 * printing with one written before text blocks (`isContent`) and totals per
 * billing cycle (`totals.groups`) existed. Printed as they are, such layouts
 * show a monthly price and a monthly total without the KDV between them, or no
 * total at all, and set a scope of work as a price table.
 *
 * Instead of rewriting people's layouts, what is missing is added while
 * rendering, inside the layout's own {{#each sections}} loop. A layout that
 * uses the newer fields itself is left alone.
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
type Hb = Pick<typeof Handlebars, "parse">;

interface Missing {
  /** The layout would print text blocks as price tables. */
  textBlocks: boolean;
  /** The layout doesn't know totals per billing cycle. */
  totals: boolean;
}

export function missingIn(html: string): Missing {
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
    const over = block.params[0] as hbs.AST.PathExpression | undefined;
    if (block.path.type === "PathExpression" && (block.path as hbs.AST.PathExpression).original === "each" && over?.parts?.join(".") === "sections") {
      found.push(block);
      continue;
    }
    sectionLoops(block.program, found);
    sectionLoops(block.inverse, found);
  }
  return found;
}

/** The layout with the missing parts added; null when there is nothing to add or nowhere to add it. */
export function completeLayout(hb: Hb, html: string): { program: Program; missing: Missing } | null {
  const missing = missingIn(html);
  if (!missing.textBlocks && !missing.totals) return null;
  const program = hb.parse(html);
  const loops = sectionLoops(program);
  if (!loops.length) return null;
  for (const loop of loops) {
    if (missing.textBlocks) {
      const choice = hb.parse(`{{#if isContent}}${TEXT_BLOCK}{{else}}{{/if}}`);
      (choice.body[0] as hbs.AST.BlockStatement).inverse = { ...loop.program, blockParams: [] };
      loop.program = { ...choice, blockParams: loop.program.blockParams };
    }
    if (missing.totals) loop.program.body.push(...hb.parse(`{{#if showGroupsAfter}}${TOTALS}{{/if}}`).body);
  }
  return { program, missing };
}

/**
 * The context for such a layout: totals it can't explain are taken out of the
 * fields it knows and handed to the added part, so nothing is printed twice.
 */
export function contextForOldLayout(context: DocumentContext, missing: Missing): DocumentContext {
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
