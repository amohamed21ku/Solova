"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { type ClientProfile, type DocLang, type DocOptions, type DocSection } from "~/lib/documents/types";
import { api } from "~/trpc/react";

import { blankPriceSection, type SalesEditorState, withContent } from "./editor/model";
import { useRenderedDocument } from "./use-rendered-document";

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const toInput = (v: Date | string | null | undefined) =>
  !v ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : v.slice(0, 10);

export interface SavedSalesDoc {
  companyId: string;
  contactId: string | null;
  projectId: string | null;
  contractId?: string | null;
  issueDate: Date | string;
  validUntil?: Date | string | null;
  dueDate?: Date | string | null;
  currencyCode: string;
  language: string;
  taxEnabled: boolean;
  branchCount?: number | null;
  splitTemplateId?: string | null;
  templateId: string | null;
  title: string | null;
  subtitle: string | null;
  subject: string | null;
  notes: string | null;
  terms: string | null;
  footerNote: string | null;
  internalNotes: string | null;
  translations: unknown;
  options: DocOptions;
  sections: DocSection[];
}

const EMPTY: Omit<SalesEditorState, "issueDate" | "currencyCode" | "language" | "taxEnabled" | "sections"> = {
  companyId: "",
  contactId: null,
  projectId: null,
  contractId: null,
  validUntil: "",
  dueDate: "",
  branchCount: "",
  splitTemplateId: null,
  templateId: null,
  title: "",
  subtitle: "",
  subject: "",
  notes: "",
  terms: "",
  footerNote: "",
  internalNotes: "",
  translations: {},
  options: {},
};

export function stateFromSaved(doc: SavedSalesDoc): SalesEditorState {
  return withContent(
    {
      ...EMPTY,
      companyId: doc.companyId,
      contactId: doc.contactId,
      projectId: doc.projectId,
      contractId: doc.contractId ?? null,
      issueDate: toInput(doc.issueDate),
      validUntil: toInput(doc.validUntil),
      dueDate: toInput(doc.dueDate),
      currencyCode: doc.currencyCode,
      language: doc.language as DocLang,
      taxEnabled: doc.taxEnabled,
      branchCount: doc.branchCount ? String(doc.branchCount) : "",
      splitTemplateId: doc.splitTemplateId ?? null,
      sections: [],
    },
    doc,
  );
}

/**
 * Editor state for a quotation or invoice: starts from the saved document, or
 * for a new one from the workspace's default template (or an empty price
 * table), and tracks unsaved changes.
 */
export function useSalesDocState(
  kind: "QUOTATION" | "INVOICE",
  saved: SavedSalesDoc | null | undefined,
  isNew: boolean,
  presetCompanyId: string | null,
) {
  const { data: settings } = api.settings.get.useQuery();
  const { data: companies } = api.company.list.useQuery({});
  const { data: presets } = api.document.presets.useQuery(undefined, { enabled: isNew });
  const [startedFrom, setStartedFrom] = useState<string | null>(null);
  const [state, setState] = useState<SalesEditorState | null>(null);
  const baseline = useRef<string>("");

  useEffect(() => {
    if (!isNew && saved) {
      const s = stateFromSaved(saved);
      setState(s);
      baseline.current = JSON.stringify(s);
    }
  }, [saved, isNew]);

  useEffect(() => {
    if (!isNew || state || !settings || !presets || !companies) return;
    const company = companies.find((c) => c.id === presetCompanyId);
    const preset = presets.documents.find((p) => p.kind === kind && p.isDefault);
    const blank: SalesEditorState = {
      ...EMPTY,
      companyId: presetCompanyId ?? "",
      issueDate: today(),
      validUntil: kind === "QUOTATION" ? plusDays(settings.quotationValidityDays) : "",
      dueDate: kind === "INVOICE" ? plusDays(settings.invoiceDueDays) : "",
      currencyCode: company?.currencyCode ?? preset?.payload.currencyCode ?? settings.baseCurrency,
      language: settings.docDefaultLanguage as DocLang,
      taxEnabled: settings.taxEnabledByDefault,
      sections: [blankPriceSection("STANDARD", settings.defaultTaxRatePct)],
    };
    const s = preset ? withContent(blank, preset.payload) : blank;
    setStartedFrom(preset?.name ?? null);
    setState(s);
    baseline.current = JSON.stringify(s);
  }, [isNew, state, settings, companies, presets, presetCompanyId, kind]);

  const dirty = state ? JSON.stringify(state) !== baseline.current : false;
  const markSaved = (s: SalesEditorState) => {
    baseline.current = JSON.stringify(s);
  };

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  return { state, setState, dirty, markSaved, startedFrom };
}

/** The client block printed on the document, from the picked company/contact. */
export function useClientProfile(companyId: string, contactId: string | null): ClientProfile {
  const { data: companies } = api.company.list.useQuery({});
  const { data: contacts } = api.contact.listByCompany.useQuery(companyId, {
    enabled: Boolean(companyId),
  });
  return useMemo(() => {
    const c = companies?.find((x) => x.id === companyId);
    const contact = contacts?.find((x) => x.id === contactId);
    return {
      name: c?.name ?? "Client",
      legalName: c?.legalName ?? null,
      address: c?.address ?? null,
      city: c?.city ?? null,
      country: c?.country ?? null,
      phone: c?.phone ?? null,
      email: c?.email ?? null,
      taxId: c?.taxId ?? null,
      taxOffice: (c as { taxOffice?: string | null } | undefined)?.taxOffice ?? null,
      contactName: contact?.name ?? null,
      contactRole: contact?.role ?? null,
    };
  }, [companies, contacts, companyId, contactId]);
}

/** Live preview for the editor: render kit (template + business) + state. */
export function usePreview(
  kind: "QUOTATION" | "INVOICE",
  templateId: string | null,
  input: Parameters<typeof useRenderedDocument>[0],
  lang: DocLang,
) {
  const { data: kit } = api.document.kit.useQuery(
    { kind, id: null, templateId },
    { staleTime: 60_000 },
  );
  const { data: business } = api.document.business.useQuery(undefined, { staleTime: 60_000 });
  return useRenderedDocument(input, business, kit?.template, lang);
}
