import { z } from "zod";

import {
  BILLING_CYCLES,
  DOC_LANGUAGES,
  DOCUMENT_KINDS,
  LIST_STYLES,
  OPTION_RULES,
  SECTION_KINDS,
} from "~/lib/documents/types";

import { isoDate, moneyMinor, uuid } from "./common";

const text = (max: number) => z.string().max(max).optional().nullable();

const translationsOf = <F extends readonly [string, ...string[]]>(fields: F) =>
  z
    .record(
      z.enum(["en", "tr", "ar"]),
      z.record(z.enum(fields), z.string().max(10_000)).optional(),
    )
    .optional()
    .nullable();

export const docLanguage = z.enum(DOC_LANGUAGES);

export const docLineInput = z.object({
  productId: uuid.optional().nullable(),
  description: z.string().trim().min(1, "Each line needs a description").max(500),
  details: text(4000),
  unit: text(40),
  quantity: z.number().min(0).max(1_000_000),
  unitPriceMinor: moneyMinor,
  discountPct: z.number().min(0).max(100).default(0),
  cycle: z.enum(BILLING_CYCLES).default("ONE_TIME"),
  intervalCount: z.number().int().min(1).max(120).default(1),
  startDate: isoDate.optional().nullable(),
  endDate: isoDate.optional().nullable(),
  periodText: text(200),
  isIncluded: z.boolean().default(false),
  taxEnabled: z.boolean().default(true),
  taxRatePct: z.number().min(0).max(100).default(20),
  perBranch: z.boolean().default(false),
  perUse: z.boolean().default(false),
  translations: translationsOf(["description", "details", "unit", "periodText"] as const),
});

export const docSectionInput = z.object({
  kind: z.enum(SECTION_KINDS).default("STANDARD"),
  title: text(300),
  description: text(2000),
  optionRule: z.enum(OPTION_RULES).default("ANY"),
  /** Text sections only. */
  listStyle: z.enum(LIST_STYLES).optional().nullable(),
  translations: translationsOf(["title", "description"] as const),
  lines: z.array(docLineInput).max(200),
});

export const docOptionsInput = z
  .object({
    signature: z.boolean().optional(),
    bankDetails: z.boolean().optional(),
    total: z.boolean().optional(),
    machine: z.array(z.string().max(20)).max(5000).optional(),
  })
  .optional()
  .nullable();

const docTextInput = {
  title: text(200),
  subtitle: text(300),
  subject: text(500),
  notes: text(5000),
  terms: text(10000),
  footerNote: text(500),
  internalNotes: text(5000),
  translations: translationsOf([
    "title",
    "subtitle",
    "subject",
    "notes",
    "terms",
    "footerNote",
  ] as const),
};

const salesDocBase = {
  companyId: uuid,
  contactId: uuid.optional().nullable(),
  projectId: uuid.optional().nullable(),
  issueDate: isoDate,
  currencyCode: z.string().length(3).transform((v) => v.toUpperCase()),
  language: docLanguage.default("EN"),
  taxEnabled: z.boolean().default(true),
  /** Branches covered; empty keeps per-branch prices "per branch". */
  branchCount: z.number().int().min(1).max(100_000).optional().nullable(),
  templateId: uuid.optional().nullable(),
  options: docOptionsInput,
  sections: z.array(docSectionInput).min(1).max(30),
  ...docTextInput,
};

export const quotationInput = z.object({
  ...salesDocBase,
  validUntil: isoDate.optional().nullable(),
});
export type QuotationInput = z.infer<typeof quotationInput>;

export const invoiceDocInput = z.object({
  ...salesDocBase,
  contractId: uuid.optional().nullable(),
  dueDate: isoDate.optional().nullable(),
  /** Payment split for this invoice (else the contract's / default). */
  splitTemplateId: uuid.optional().nullable(),
});
export type InvoiceDocInput = z.infer<typeof invoiceDocInput>;

/** Texts of one document, to put into other languages. */
export const translateInput = z.object({
  from: docLanguage,
  to: docLanguage,
  texts: z
    .array(z.object({ role: z.string().max(60), text: z.string().trim().min(1).max(10_000) }))
    .min(1)
    .max(1000)
    .refine((t) => t.reduce((n, x) => n + x.text.length, 0) <= 60_000, "This document is too long to translate at once."),
});

export const acceptQuotationInput = z.object({
  id: uuid,
  /** Lines (by their index path "section.line") the client accepted. */
  lineKeys: z.array(z.string().regex(/^\d+\.\d+$/)).min(1, "Pick at least one line"),
  createInvoice: z.boolean().default(true),
  createContract: z.boolean().default(false),
  issueDate: isoDate,
  dueDate: isoDate.optional().nullable(),
  note: text(2000),
  /** Branches the client takes; billed for per-branch lines. */
  branchCount: z.number().int().min(1).max(100_000).optional().nullable(),
  /** With a contract: recurring lines go on its billing schedule instead of the first invoice. */
  scheduleRecurring: z.boolean().default(true),
  /** Make the new contract ACTIVE so its schedule starts billing. */
  activateContract: z.boolean().default(true),
});

export const documentKind = z.enum(DOCUMENT_KINDS);

/** A document's content without its client, dates and number: what a saved template holds. */
export const documentPresetPayload = z.object({
  language: docLanguage,
  currencyCode: z.string().length(3).optional().nullable(),
  taxEnabled: z.boolean(),
  templateId: uuid.optional().nullable(),
  options: docOptionsInput,
  sections: z.array(docSectionInput).max(30),
  ...docTextInput,
});
export type DocumentPresetPayload = z.infer<typeof documentPresetPayload>;

const presetName = z.string().trim().min(1, "Give it a name").max(120);

export const presetInput = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("DOCUMENT"),
    /** Replaces this template instead of adding one. */
    id: uuid.optional(),
    name: presetName,
    kind: z.enum(["QUOTATION", "INVOICE"]),
    isDefault: z.boolean().default(false),
    payload: documentPresetPayload,
  }),
  z.object({
    type: z.literal("SECTION"),
    id: uuid.optional(),
    name: presetName,
    payload: docSectionInput,
  }),
]);

export const templateInput = z.object({
  name: z.string().trim().min(1).max(120),
  kind: documentKind,
  html: z.string().max(500_000),
  css: z.string().max(200_000),
});

export const contractDocumentInput = z.object({
  id: uuid,
  number: text(60),
  title: z.string().trim().min(1).max(200),
  language: docLanguage,
  body: text(100_000),
  translations: z
    .record(
      z.enum(["en", "tr", "ar"]),
      z.record(z.enum(["title", "body"]), z.string().max(100_000)).optional(),
    )
    .optional()
    .nullable(),
  quotationId: uuid.optional().nullable(),
  templateId: uuid.optional().nullable(),
  signedAt: isoDate.optional().nullable(),
});
