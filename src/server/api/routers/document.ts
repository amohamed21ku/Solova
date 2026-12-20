import { type Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { builtinFor } from "~/lib/documents/builtin-templates";
import { sampleFor } from "~/lib/documents/samples";
import { type DocLang } from "~/lib/documents/types";
import { uuid } from "~/schemas/common";
import {
  docSectionInput,
  documentKind,
  documentPresetPayload,
  presetInput,
  templateInput,
  translateInput,
} from "~/schemas/documents";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import {
  loadBusiness,
  loadDocument,
  resolveTemplate,
} from "~/server/services/documents/load";
import { canTranslate, translateTexts } from "~/server/services/documents/translate";

/**
 * Document templates (the designer) and the "render kit" — template, business
 * profile and document data — that the browser needs to preview a document
 * live while it is being edited.
 */
export const documentRouter = createTRPCRouter({
  templates: protectedProcedure
    .input(z.object({ kind: documentKind.optional() }).optional())
    .query(({ ctx, input }) =>
      ctx.db.documentTemplate.findMany({
        where: { kind: input?.kind },
        orderBy: [{ kind: "asc" }, { isDefault: "desc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          kind: true,
          isDefault: true,
          builtinKey: true,
          updatedAt: true,
        },
      }),
    ),

  template: protectedProcedure.input(uuid).query(async ({ ctx, input }) => {
    const t = await ctx.db.documentTemplate.findUnique({ where: { id: input } });
    if (!t) throw new TRPCError({ code: "NOT_FOUND" });
    return t;
  }),

  /** New template: a copy of another one, or of the built-in layout. */
  createTemplate: protectedProcedure
    .input(z.object({ kind: documentKind, name: z.string().trim().min(1).max(120), fromId: uuid.optional() }))
    .mutation(async ({ ctx, input }) => {
      const source = input.fromId
        ? await ctx.db.documentTemplate.findUnique({ where: { id: input.fromId } })
        : null;
      const builtin = builtinFor(input.kind);
      const hasAny = await ctx.db.documentTemplate.count({ where: { kind: input.kind } });
      const t = await ctx.db.documentTemplate.create({
        data: {
          name: input.name,
          kind: input.kind,
          html: source?.html ?? builtin.html,
          css: source?.css ?? builtin.css,
          builtinKey: source?.builtinKey ?? builtin.key,
          isDefault: hasAny === 0,
        },
      });
      return { id: t.id, name: t.name };
    }),

  updateTemplate: protectedProcedure
    .input(templateInput.omit({ kind: true }).extend({ id: uuid }))
    .mutation(async ({ ctx, input }) => {
      const t = await ctx.db.documentTemplate.update({
        where: { id: input.id },
        data: { name: input.name, html: input.html, css: input.css },
      });
      return { id: t.id, name: t.name };
    }),

  setDefaultTemplate: protectedProcedure.input(uuid).mutation(({ ctx, input }) =>
    ctx.db.$transaction(async (tx) => {
      const t = await tx.documentTemplate.findUnique({ where: { id: input } });
      if (!t) throw new TRPCError({ code: "NOT_FOUND" });
      await tx.documentTemplate.updateMany({ where: { kind: t.kind }, data: { isDefault: false } });
      await tx.documentTemplate.update({ where: { id: input }, data: { isDefault: true } });
      return { id: t.id, name: t.name };
    }),
  ),

  resetTemplate: protectedProcedure.input(uuid).mutation(async ({ ctx, input }) => {
    const t = await ctx.db.documentTemplate.findUnique({ where: { id: input } });
    if (!t) throw new TRPCError({ code: "NOT_FOUND" });
    const builtin = builtinFor(t.kind, t.builtinKey);
    await ctx.db.documentTemplate.update({
      where: { id: input },
      data: { html: builtin.html, css: builtin.css, builtinKey: builtin.key },
    });
    return { id: t.id, name: t.name };
  }),

  deleteTemplate: protectedProcedure.input(uuid).mutation(({ ctx, input }) =>
    ctx.db.$transaction(async (tx) => {
      const t = await tx.documentTemplate.findUnique({ where: { id: input } });
      if (!t) throw new TRPCError({ code: "NOT_FOUND" });
      await tx.documentTemplate.delete({ where: { id: input } });
      if (t.isDefault) {
        const next = await tx.documentTemplate.findFirst({
          where: { kind: t.kind },
          orderBy: { createdAt: "asc" },
        });
        if (next) await tx.documentTemplate.update({ where: { id: next.id }, data: { isDefault: true } });
      }
      return { id: t.id, name: t.name };
    }),
  ),

  // ── saved content: whole documents and single blocks to start from ──
  presets: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.documentPreset.findMany({ orderBy: { name: "asc" } });
    // Stored JSON is checked on the way out, so an old or damaged row is
    // skipped instead of breaking the editor.
    return {
      documents: rows.flatMap((p) => {
        const payload = p.type === "DOCUMENT" ? documentPresetPayload.safeParse(p.payload) : null;
        return payload?.success
          ? [{ id: p.id, name: p.name, kind: p.kind, isDefault: p.isDefault, payload: payload.data }]
          : [];
      }),
      sections: rows.flatMap((p) => {
        const payload = p.type === "SECTION" ? docSectionInput.safeParse(p.payload) : null;
        return payload?.success ? [{ id: p.id, name: p.name, payload: payload.data }] : [];
      }),
    };
  }),

  savePreset: protectedProcedure.input(presetInput).mutation(({ ctx, input }) =>
    ctx.db.$transaction(async (tx) => {
      const kind = input.type === "DOCUMENT" ? input.kind : null;
      const isDefault = input.type === "DOCUMENT" && input.isDefault;
      if (isDefault) {
        await tx.documentPreset.updateMany({ where: { type: "DOCUMENT", kind }, data: { isDefault: false } });
      }
      const data = {
        name: input.name,
        type: input.type,
        kind,
        isDefault,
        payload: input.payload as unknown as Prisma.InputJsonValue,
      };
      const p = input.id
        ? await tx.documentPreset.update({ where: { id: input.id }, data })
        : await tx.documentPreset.create({ data });
      return { id: p.id, name: p.name };
    }),
  ),

  /** The template new documents of its kind start from; null = none. */
  setDefaultPreset: protectedProcedure
    .input(z.object({ kind: z.enum(["QUOTATION", "INVOICE"]), id: uuid.nullable() }))
    .mutation(({ ctx, input }) =>
      ctx.db.$transaction(async (tx) => {
        await tx.documentPreset.updateMany({
          where: { type: "DOCUMENT", kind: input.kind },
          data: { isDefault: false },
        });
        if (!input.id) return { id: null, name: null };
        const p = await tx.documentPreset.update({ where: { id: input.id }, data: { isDefault: true } });
        return { id: p.id, name: p.name };
      }),
    ),

  deletePreset: protectedProcedure.input(uuid).mutation(async ({ ctx, input }) => {
    const p = await ctx.db.documentPreset.findUnique({ where: { id: input } });
    if (!p) throw new TRPCError({ code: "NOT_FOUND" });
    await ctx.db.documentPreset.delete({ where: { id: input } });
    return { id: p.id, name: p.name };
  }),

  /** Recent documents the designer can preview with. */
  previewSources: protectedProcedure
    .input(z.object({ kind: documentKind }))
    .query(async ({ ctx, input }) => {
      if (input.kind === "QUOTATION") {
        const rows = await ctx.db.quotation.findMany({
          orderBy: { createdAt: "desc" },
          take: 20,
          select: { id: true, number: true, company: { select: { name: true } } },
        });
        return rows.map((r) => ({ id: r.id, label: `${r.number} · ${r.company.name}` }));
      }
      if (input.kind === "INVOICE") {
        const rows = await ctx.db.invoice.findMany({
          orderBy: { createdAt: "desc" },
          take: 20,
          select: { id: true, invoiceNumber: true, company: { select: { name: true } } },
        });
        return rows.map((r) => ({ id: r.id, label: `${r.invoiceNumber} · ${r.company.name}` }));
      }
      const rows = await ctx.db.contract.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, number: true, title: true, company: { select: { name: true } } },
      });
      return rows.map((r) => ({ id: r.id, label: `${r.number ?? r.title} · ${r.company.name}` }));
    }),

  /**
   * Everything the browser needs to render a document: its data (or the
   * built-in sample), the business profile and the template it prints with.
   */
  kit: protectedProcedure
    .input(
      z.object({
        kind: documentKind,
        id: uuid.optional().nullable(),
        templateId: uuid.optional().nullable(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const business = await loadBusiness(ctx.db);
      if (input.id) {
        const doc = await loadDocument(ctx.db, input.kind, input.id);
        const template = await resolveTemplate(ctx.db, input.kind, input.templateId ?? doc.templateId);
        return {
          input: doc.input,
          language: doc.language,
          business,
          template,
          isSample: false,
        };
      }
      const settings = await ctx.db.settings.findUnique({ where: { id: 1 } });
      const template = await resolveTemplate(ctx.db, input.kind, input.templateId);
      return {
        input: sampleFor(input.kind),
        language: (settings?.docDefaultLanguage ?? "EN") as DocLang,
        business: {
          ...business,
          // Show what a filled-in profile looks like until it is filled in.
          address: business.address ?? "Your business address",
          phone: business.phone ?? "+90 000 000 00 00",
          email: business.email ?? "hello@example.com",
          website: business.website ?? "example.com",
        },
        template,
        isSample: true,
      };
    }),

  business: protectedProcedure.query(({ ctx }) => loadBusiness(ctx.db)),

  /** Whether this server has a key to translate with. */
  canTranslate: protectedProcedure.query(() => canTranslate()),

  /** Translations for the texts, in order; null where none could be trusted. Nothing is stored. */
  translate: protectedProcedure.input(translateInput).mutation(({ input }) => {
    if (!canTranslate()) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Translation is not set up on this server." });
    }
    return translateTexts(input.from, input.to, input.texts);
  }),
});
