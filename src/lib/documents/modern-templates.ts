/**
 * The "Modern" layouts for quotations, invoices and contracts.
 *
 * One accent colour does two jobs only: it tints the facts strip under the
 * heading and fills the band that holds the total. Everything else is ink on
 * white. Prices are printed net in the table; KDV is added once, in the totals
 * box, so no amount appears twice. Text blocks (scope of work, timeline…) are
 * printed as lists, never as price rows.
 *
 * The CSS uses logical properties (start/end) only, so it mirrors for Arabic.
 */

export const MODERN_CSS = `@page {
  size: A4;
  margin: 15mm 16mm 19mm;
  @bottom-left { content: var(--foot-left); font: 400 8.2pt "Doc Sans", sans-serif; color: #5b6270; white-space: pre; }
  @bottom-right { content: var(--foot-right); font: 400 8.2pt "Doc Sans", sans-serif; color: #5b6270; white-space: pre; }
}

html { background: #fff; }
body {
  margin: 0;
  font-family: var(--doc-font);
  font-size: 12.5px;
  line-height: 1.55;
  color: #15181e;
  --tint: color-mix(in srgb, var(--accent) 7%, #fff);
  --soft: #f5f6f8;
  --line: #e2e5ea;
  --grey: #5b6270;
}
@media screen {
  html { background: #e9ebef; }
  body { padding: 24px 0; }
  .page {
    width: 210mm;
    min-height: 297mm;
    margin: 0 auto;
    padding: 15mm 16mm 14mm;
    background: #fff;
    border: 1px solid #d9dce2;
  }
}
.page { display: flex; flex-direction: column; }
/* On paper the footer sits in the margin of every page (see @page). */
@media print { .spacer, .footer { display: none !important; } }

.ltr { direction: ltr; unicode-bidi: isolate; }
.grey { color: var(--grey); }

/* ── masthead ── */
.masthead { display: flex; align-items: flex-start; justify-content: space-between; gap: 32px; }
.logo { max-height: 48px; max-width: 230px; object-fit: contain; display: block; }
.wordmark { font-size: 23px; line-height: 1.2; font-weight: 700; color: var(--accent); letter-spacing: -.02em; }
.contact { text-align: end; font-size: 11.5px; line-height: 1.65; color: var(--grey); }

/* ── heading ── */
.heading { margin: 30px 0 18px; }
h1 { margin: 0; font-size: 34px; line-height: 1.12; font-weight: 700; letter-spacing: -.025em; }
.subject { margin: 8px 0 0; font-size: 16px; line-height: 1.4; font-weight: 500; max-width: 46em; }
.subtitle { margin: 4px 0 0; color: var(--grey); font-size: 13px; }

/* ── facts strip ── */
.facts {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 20px;
  margin: 0;
  padding: 12px 16px;
  background: var(--tint);
  border-radius: 4px;
}
.facts div { min-width: 0; }
.facts dt { font-size: 11px; color: var(--grey); }
.facts dd { margin: 1px 0 0; font-weight: 600; }

/* ── parties ── */
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin: 20px 0 2px; }
.parties .role { font-size: 11px; color: var(--grey); margin-bottom: 2px; }
.party-name { font-weight: 600; font-size: 14px; }
.party-line { font-size: 12px; color: var(--grey); }

/* ── sections ── */
.section { margin-top: 26px; }
h2 { margin: 0 0 8px; font-size: 16px; line-height: 1.3; font-weight: 600; letter-spacing: -.01em; break-after: avoid; }
.section-desc { margin: 0 0 10px; white-space: normal; }
.section-desc:last-child { margin-bottom: 0; }
.section-desc.lead { color: var(--grey); margin-top: -4px; }

/* price tables */
table.lines { width: 100%; border-collapse: collapse; }
table.lines tr { break-inside: avoid; }
table.lines th {
  padding: 0 0 7px;
  padding-inline-end: 16px;
  text-align: start;
  vertical-align: bottom;
  font-size: 11px;
  font-weight: 500;
  color: var(--grey);
  border-bottom: 1.5px solid #15181e;
}
table.lines td { padding: 11px 0; padding-inline-end: 16px; vertical-align: top; border-bottom: 1px solid var(--line); }
table.lines th:last-child, table.lines td:last-child { padding-inline-end: 0; }
table.lines .num { text-align: end; white-space: nowrap; width: 1%; font-variant-numeric: tabular-nums; }
table.lines .mark { width: 26px; padding-inline-end: 8px; color: var(--accent); font-weight: 600; }
table.lines .period { width: 21%; }
table.lines td.amount { font-weight: 600; }
table.lines td.included { font-weight: 400; color: var(--grey); }
.line-title { font-weight: 500; }
.line-details { margin-top: 2px; font-size: 12px; color: var(--grey); }

/* ── totals ── */
.totals { display: flex; justify-content: flex-end; gap: 20px; margin-top: 16px; break-inside: avoid; }
.totals .box { width: 48%; }
.totals.several { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.totals.several .box { width: auto; display: flex; flex-direction: column; }
.totals .box-title { font-weight: 600; padding: 0 14px 4px; }
.sum { display: flex; justify-content: space-between; gap: 16px; padding: 4px 14px; font-variant-numeric: tabular-nums; }
.sum span:first-child { color: var(--grey); }
.sum.strong { font-weight: 600; }
.sum.strong span:first-child { color: inherit; }
.band {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  margin-top: 8px;
  padding: 11px 14px;
  border-radius: 4px;
  background: var(--accent);
  color: var(--on-accent, #fff);
  font-weight: 600;
}
.totals.several .band { margin-top: auto; }
.totals.several .sum:has(+ .band) { margin-bottom: 8px; }
.band b { font-size: 18px; line-height: 1.2; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
.band b small { font-size: 12px; font-weight: 500; }
.totals-note { margin: 8px 0 0; text-align: end; font-size: 12px; color: var(--grey); }

/* ── text blocks ── */
.items { list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; }
.items li { display: grid; grid-template-columns: 22px 1fr; break-inside: avoid; }
.items.two { grid-template-columns: 1fr 1fr; gap: 7px 28px; }
.items .sign { color: var(--accent); font-weight: 600; font-variant-numeric: tabular-nums; }
.items svg { display: block; width: 12px; height: 12px; margin-top: 3.5px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.items .dot { width: 5px; height: 5px; border-radius: 50%; background: var(--accent); margin: 7px 0 0 1px; }
.items .cross { color: #8a909c; }
.items.detailed .item-title { font-weight: 600; }
.item-details { color: var(--grey); font-size: 12px; margin-top: 1px; }
.items.labels { gap: 0; border-top: 1px solid var(--line); }
.items.labels li { grid-template-columns: 24% 1fr; gap: 20px; padding: 9px 0; border-bottom: 1px solid var(--line); }
.items.labels .label { font-weight: 600; }
.items.plain li { display: block; }

/* ── closing ── */
.panels { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 16px; margin-top: 26px; }
.panel { background: var(--soft); border-radius: 4px; padding: 13px 16px; break-inside: avoid; }
.panel h3 { margin: 0 0 4px; font-size: 12.5px; font-weight: 600; }
.panel p { margin: 0; }
.panel p + p { margin-top: 4px; }
.pre { white-space: pre-line; }
.terms { margin: 0; padding-inline-start: 18px; font-size: 11.5px; line-height: 1.5; }
.terms li { margin-bottom: 5px; padding-inline-start: 4px; break-inside: avoid; }
.terms li::marker { color: var(--grey); font-variant-numeric: tabular-nums; }
.terms.long { columns: 2; column-gap: 30px; }
.terms-text { margin: 0; font-size: 11.5px; }

.signatures { margin-top: 28px; break-inside: avoid; }
.sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 12px; }
.sign-who { font-weight: 600; }
.sign-line { display: flex; gap: 10px; align-items: flex-end; margin-top: 20px; font-size: 12px; color: var(--grey); }
.sign-line span { min-width: 62px; white-space: nowrap; }
.sign-line i { flex: 1; border-bottom: 1px solid #a5abb6; }
.sign-line.tall { margin-top: 34px; }

.spacer { flex: 1; min-height: 22px; }
.footer { display: flex; justify-content: space-between; gap: 16px; font-size: 11px; color: var(--grey); }

[dir="rtl"] h1, [dir="rtl"] h2, [dir="rtl"] .wordmark { letter-spacing: 0; }
`;

const OPEN = `<div class="page" style="--on-accent: {{brand.onColor}}">
  <header class="masthead">
    <div>
      {{#if business.logoUrl}}<img class="logo" src="{{business.logoUrl}}" alt="{{business.name}}">{{else}}<div class="wordmark">{{business.name}}</div>{{/if}}
    </div>
    <div class="contact">
      {{#if business.website}}<div><span class="ltr">{{business.website}}</span></div>{{/if}}
      {{#if business.email}}<div><span class="ltr">{{business.email}}</span></div>{{/if}}
      {{#if business.phone}}<div><span class="ltr">{{business.phone}}</span></div>{{/if}}
    </div>
  </header>`;

const CLIENT = `<div class="party-name"><bdi>{{client.displayName}}</bdi></div>
      {{#if client.contactName}}<div class="party-line">{{t.attn}} <bdi>{{client.contactName}}</bdi></div>{{/if}}
      {{#each client.addressLines}}<div class="party-line"><bdi>{{this}}</bdi></div>{{/each}}
      {{#if client.contactLine}}<div class="party-line"><span class="ltr">{{client.contactLine}}</span></div>{{/if}}
      {{#if client.taxId}}<div class="party-line">{{#if client.taxOffice}}{{t.taxOffice}}: {{client.taxOffice}} · {{/if}}{{t.taxId}}: <span class="ltr">{{client.taxId}}</span></div>{{/if}}`;

const PROVIDER = `<div class="party-name"><bdi>{{business.displayName}}</bdi></div>
      {{#if business.address}}<div class="party-line"><bdi>{{nl2br business.address}}</bdi></div>{{/if}}
      {{#if business.taxId}}<div class="party-line">{{#if business.taxOffice}}{{t.taxOffice}}: {{business.taxOffice}} · {{/if}}{{t.taxId}}: <span class="ltr">{{business.taxId}}</span></div>{{/if}}`;

const CONTENT_ITEMS = `{{#if lines.length}}
    <ul class="items{{#if hasDetails}} detailed{{/if}}{{#if twoColumns}} two{{/if}}{{#if (eq listStyle "LABELS")}} labels detailed{{/if}}{{#if (eq listStyle "PLAIN")}} plain{{/if}}">
      {{#each lines}}
      <li>
        {{#if (eq ../listStyle "NUMBERED")}}<span class="sign">{{marker}}</span>{{/if}}
        {{#if (eq ../listStyle "BULLETS")}}<span class="dot"></span>{{/if}}
        {{#if (eq ../listStyle "CHECKS")}}<span class="sign"><svg viewBox="0 0 12 12"><path d="M1.8 6.6l2.7 2.7 5.7-6.2"/></svg></span>{{/if}}
        {{#if (eq ../listStyle "CROSSES")}}<span class="sign cross"><svg viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></span>{{/if}}
        {{#if (eq ../listStyle "LABELS")}}<span class="label">{{label}}</span>{{/if}}
        <div>
          <div class="item-title">{{description}}</div>
          {{#if details}}<div class="item-details">{{nl2br details}}</div>{{/if}}
        </div>
      </li>
      {{/each}}
    </ul>
    {{/if}}`;

const PRICE_TABLE = `<table class="lines">
      <thead>
        <tr>
          {{#if isOptional}}<th class="mark"></th>{{/if}}
          <th>{{@root.t.description}}</th>
          {{#if showPeriod}}<th class="period">{{@root.t.period}}</th>{{/if}}
          {{#if showQuantity}}<th class="num">{{@root.t.qty}}</th><th class="num">{{@root.t.unitPrice}}</th>{{/if}}
          {{#if showDiscount}}<th class="num">{{@root.t.discount}}</th>{{/if}}
          {{#if showTaxColumn}}<th class="num">{{@root.t.taxShort}}</th>{{/if}}
          <th class="num">{{@root.t.amount}} ({{@root.doc.currencyLabel}})</th>
        </tr>
      </thead>
      <tbody>
        {{#each lines}}
        <tr>
          {{#if ../isOptional}}<td class="mark">{{marker}}</td>{{/if}}
          <td>
            <div class="line-title">{{description}}</div>
            {{#if details}}<div class="line-details">{{nl2br details}}</div>{{/if}}
            {{#if branchNote}}<div class="line-details">{{branchNote}}</div>{{/if}}
          </td>
          {{#if ../showPeriod}}<td class="period">{{period}}</td>{{/if}}
          {{#if ../showQuantity}}<td class="num">{{quantity}}{{#if unit}} {{unit}}{{/if}}</td><td class="num">{{unitPrice}}</td>{{/if}}
          {{#if ../showDiscount}}<td class="num">{{discount}}</td>{{/if}}
          {{#if ../showTaxColumn}}<td class="num">{{taxRate}}</td>{{/if}}
          <td class="num amount{{#if isIncluded}} included{{/if}}">{{#if ../showPeriod}}{{netAmount}}{{else}}{{amount}}{{/if}}</td>
        </tr>
        {{/each}}
      </tbody>
    </table>`;

const TOTALS = `{{#if @root.totals.hasGroups}}
    <div class="totals{{#if @root.totals.severalGroups}} several{{/if}}">
      {{#each @root.totals.groups}}
      <div class="box">
        {{#if @root.totals.severalGroups}}<div class="box-title">{{title}}</div>{{/if}}
        {{#each rows}}<div class="sum"><span>{{label}}</span><span>{{amount}}</span></div>{{/each}}
        {{#if (and @root.totals.hasPayments (not isRecurring))}}
        <div class="sum strong"><span>{{totalLabel}}</span><span>{{total}}</span></div>
        <div class="sum"><span>{{@root.t.paid}}</span><span>−{{@root.totals.paid}}</span></div>
        <div class="band"><span>{{@root.t.balanceDue}}</span><b>{{@root.totals.balance}} <small>{{@root.doc.currencyLabel}}</small></b></div>
        {{else}}
        <div class="band"><span>{{totalLabel}}</span><b>{{total}} <small>{{@root.doc.currencyLabel}}</small></b></div>
        {{/if}}
      </div>
      {{/each}}
    </div>
    {{#if @root.totals.branchNote}}<p class="totals-note">{{@root.totals.branchNote}}</p>{{/if}}
    {{/if}}`;

const SECTIONS = `  {{#each sections}}
  <section class="section">
    {{#if title}}<h2>{{title}}</h2>{{/if}}
    {{#if description}}<p class="section-desc{{#unless isContent}} lead{{/unless}}">{{nl2br description}}</p>{{/if}}
    {{#if note}}<p class="section-desc lead">{{note}}</p>{{/if}}
    {{#if isContent}}
    ${CONTENT_ITEMS}
    {{else}}
    ${PRICE_TABLE}
    {{#if showGroupsAfter}}${TOTALS}{{/if}}
    {{/if}}
  </section>
  {{/each}}`;

const signBox = (role: string, who: string) => `<div>
        <div class="grey">{{t.${role}}}</div>
        <div class="sign-who"><bdi>{{${who}.displayName}}</bdi></div>
        <div class="sign-line"><span>{{t.signName}}</span><i></i></div>
        <div class="sign-line"><span>{{t.signDate}}</span><i></i></div>
        <div class="sign-line tall"><span>{{t.signature}}</span><i></i></div>
      </div>`;

const SIGN_GRID = `<div class="sign-grid">
      ${signBox("provider", "business")}
      ${signBox("client", "client")}
    </div>`;

const FOOTER = `  <div class="spacer"></div>
  <footer class="footer">
    <div>{{doc.footerNote}}</div>
    <div class="ltr">{{business.name}}{{#if business.website}} · {{business.website}}{{/if}}</div>
  </footer>
</div>
`;

export const MODERN_SALES_HTML = `${OPEN}

  <div class="heading">
    <h1>{{doc.heading}}</h1>
    {{#if doc.subject}}<p class="subject">{{doc.subject}}</p>{{/if}}
    {{#if doc.subtitle}}<p class="subtitle">{{doc.subtitle}}</p>{{/if}}
  </div>

  <dl class="facts">
    <div><dt>{{doc.numberLabel}}</dt><dd><span class="ltr">{{doc.number}}</span></dd></div>
    <div><dt>{{t.date}}</dt><dd>{{doc.issueDate}}</dd></div>
    {{#if doc.validUntil}}<div><dt>{{t.validUntil}}</dt><dd>{{doc.validUntil}}</dd></div>{{/if}}
    {{#if doc.dueDate}}<div><dt>{{t.dueDate}}</dt><dd>{{doc.dueDate}}</dd></div>{{/if}}
    {{#if doc.quotationNumber}}<div><dt>{{t.reference}}</dt><dd><span class="ltr">{{doc.quotationNumber}}</span></dd></div>{{/if}}
    {{#if doc.branches}}<div><dt>{{t.branchesLabel}}</dt><dd>{{doc.branches}}</dd></div>{{/if}}
  </dl>

  <section class="parties">
    <div>
      <div class="role">{{#if doc.isInvoice}}{{t.billTo}}{{else}}{{t.to}}{{/if}}</div>
      ${CLIENT}
    </div>
    <div>
      <div class="role">{{t.from}}</div>
      ${PROVIDER}
    </div>
  </section>

${SECTIONS}

  {{#if (or doc.notes doc.showBankDetails)}}
  <div class="panels">
    {{#if doc.showBankDetails}}<div class="panel"><h3>{{t.paymentDetails}}</h3><p class="pre ltr" style="text-align:start">{{business.bankDetails}}</p></div>{{/if}}
    {{#if doc.notes}}<div class="panel"><h3>{{t.notes}}</h3><p class="pre">{{doc.notes}}</p></div>{{/if}}
  </div>
  {{/if}}

  {{#if doc.terms}}
  <section class="section">
    <h2>{{t.terms}}</h2>
    {{#if severalTerms}}
    <ol class="terms{{#if longTerms}} long{{/if}}">{{#each termsItems}}<li>{{this}}</li>{{/each}}</ol>
    {{else}}<p class="terms-text pre">{{doc.terms}}</p>{{/if}}
  </section>
  {{/if}}

  {{#if doc.showSignature}}
  <section class="signatures">
    <h2>{{t.acceptance}}</h2>
    <p class="section-desc lead">{{t.acceptanceText}}</p>
    ${SIGN_GRID}
  </section>
  {{/if}}

${FOOTER}`;

export const MODERN_CONTRACT_CSS = `${MODERN_CSS}
/* ── contract clauses ── */
.clauses { margin-top: 28px; }
.clauses h1, .clauses h2, .clauses h3 { margin: 18px 0 4px; font-size: 13.5px; line-height: 1.35; letter-spacing: 0; }
.clauses > h2:first-child { margin: 0 0 8px; font-size: 16px; letter-spacing: -.01em; }
.clauses p { margin: 0 0 8px; }
.clauses ol, .clauses ul { margin: 0 0 8px; padding-inline-start: 20px; }
.clauses li { margin-bottom: 3px; }
.facts.plain { background: none; padding: 0; justify-content: start; grid-auto-columns: auto; gap: 36px; margin-bottom: 4px; }
`;

export const MODERN_CONTRACT_HTML = `${OPEN}

  <div class="heading">
    <h1>{{doc.heading}}</h1>
    {{#if doc.quotationNumber}}<p class="subtitle">{{t.basedOnQuotation}} <span class="ltr">{{doc.quotationNumber}}</span></p>{{/if}}
  </div>

  <dl class="facts">
    <div><dt>{{doc.numberLabel}}</dt><dd><span class="ltr">{{doc.number}}</span></dd></div>
    <div><dt>{{t.date}}</dt><dd>{{doc.issueDate}}</dd></div>
    {{#if doc.startDate}}<div><dt>{{t.effectiveDate}}</dt><dd>{{doc.startDate}}</dd></div>{{/if}}
    {{#if doc.endDate}}<div><dt>{{t.endDate}}</dt><dd>{{doc.endDate}}</dd></div>{{/if}}
  </dl>

  <section class="parties">
    <div>
      <div class="role">{{t.provider}}</div>
      ${PROVIDER}
      {{#if (or business.email business.phone)}}<div class="party-line"><span class="ltr">{{join (array business.phone business.email) " · "}}</span></div>{{/if}}
    </div>
    <div>
      <div class="role">{{t.client}}</div>
      ${CLIENT}
    </div>
  </section>

  {{#if (or doc.value doc.monthlyAmount)}}
  <section class="section">
    <h2>{{t.scopeAndFees}}</h2>
    <dl class="facts plain">
      {{#if doc.value}}<div><dt>{{t.contractValue}}</dt><dd>{{doc.value}} {{doc.currencyLabel}}</dd></div>{{/if}}
      {{#if doc.monthlyAmount}}<div><dt>{{t.monthlyFee}}</dt><dd>{{doc.monthlyAmount}} {{doc.currencyLabel}}</dd></div>{{/if}}
      {{#if doc.billing}}<div><dt>{{t.billing}}</dt><dd>{{doc.billing}}</dd></div>{{/if}}
    </dl>
  </section>
  {{/if}}

${SECTIONS}

  {{#if bodyHtml}}
  <section class="clauses">
    <h2>{{t.clauses}}</h2>
    {{{bodyHtml}}}
  </section>
  {{/if}}

  <section class="signatures">
    ${SIGN_GRID}
  </section>

${FOOTER}`;
