"use client";

import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import { type DocLang } from "~/lib/documents/types";
import { cn } from "~/lib/utils";

import { DocPreview, DocumentActions, type DocumentKindPath, LanguageSwitch } from "./doc-preview";

/**
 * Editor page frame. The header with the actions stays in view; the live A4
 * preview stands beside the form from 1280px up, and is one tab away below.
 */
export function DocWorkspace({
  backHref,
  backLabel,
  title,
  badges,
  actions,
  children,
  previewHtml,
  previewError,
  previewLang,
  onPreviewLang,
  previewTools,
  saved,
  onSave,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  badges?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  previewHtml: string;
  previewError?: string | null;
  previewLang: DocLang;
  onPreviewLang: (lang: DocLang) => void;
  /** Beside the language switch. */
  previewTools?: React.ReactNode;
  /** What the PDF is made from. `prepare` saves pending changes first. */
  saved?: {
    kind: DocumentKindPath;
    id: string | null;
    number: string;
    dirty: boolean;
    prepare?: () => Promise<{ id: string; number: string } | null>;
  } | null;
  /** Ctrl/Cmd + S. */
  onSave?: () => void;
}) {
  const [showPreview, setShowPreview] = useState(true);
  const [tab, setTab] = useState<"edit" | "preview">("edit");

  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "s" && saveRef.current) {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div>
      <header className="z-30 -mx-4 -mt-4 mb-4 border-b border-line bg-canvas px-4 py-3 md:sticky md:top-14 md:-mx-6 md:-mt-6 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="ghost" size="iconSm" asChild>
              <Link href={backHref} aria-label={`Back to ${backLabel}`} title={backLabel}>
                <ArrowLeft aria-hidden />
              </Link>
            </Button>
            <h1 className="truncate text-xl font-semibold tracking-[-0.01em] text-ink">{title}</h1>
            <span className="flex shrink-0 items-center gap-1.5">{badges}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {saved ? <DocumentActions {...saved} lang={previewLang} /> : null}
          </div>
        </div>
        <div role="tablist" aria-label="View" className="mt-3 grid grid-cols-2 gap-0.5 rounded-md bg-secondary p-0.5 xl:hidden">
          {(["edit", "preview"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "h-8 cursor-pointer rounded-sm text-md font-medium",
                tab === t ? "bg-surface-raised text-ink" : "text-ink-secondary hover:text-ink",
              )}
            >
              {t === "edit" ? "Edit" : "Preview"}
            </button>
          ))}
        </div>
      </header>

      <div className={cn("grid gap-5", showPreview && "xl:grid-cols-[minmax(0,1fr)_minmax(0,0.82fr)]")}>
        <div className={cn("min-w-0", tab === "preview" && "hidden xl:block", !showPreview && "mx-auto w-full max-w-4xl")}>
          {children}
        </div>
        <aside
          aria-label="Preview"
          className={cn(
            "min-w-0 xl:sticky xl:top-32 xl:max-h-[calc(100dvh-9rem)] xl:self-start xl:overflow-y-auto",
            tab === "edit" && "hidden xl:block",
            !showPreview && "xl:hidden",
          )}
        >
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <LanguageSwitch value={previewLang} onChange={onPreviewLang} label="Language of the document shown" />
            {previewTools}
            <Button variant="ghost" size="sm" className="ms-auto hidden xl:inline-flex" onClick={() => setShowPreview(false)}>
              <EyeOff aria-hidden />
              Hide preview
            </Button>
          </div>
          {previewError ? (
            <p role="alert" className="mb-2 text-sm text-ink-danger">
              {previewError}
            </p>
          ) : null}
          {previewHtml ? <DocPreview html={previewHtml} /> : null}
        </aside>
      </div>
      {showPreview ? null : (
        <Button
          variant="secondary"
          className="fixed end-6 bottom-6 z-30 hidden border border-line bg-surface-raised xl:inline-flex"
          onClick={() => setShowPreview(true)}
        >
          <Eye aria-hidden />
          Show preview
        </Button>
      )}
    </div>
  );
}
