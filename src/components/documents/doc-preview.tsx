"use client";

import { ChevronDown, Download, ExternalLink, FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { toast } from "~/components/ui/toast";
import { LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";
import { DOC_LANGUAGES, type DocLang } from "~/lib/documents/types";
import { cn } from "~/lib/utils";

/** A4 at 96 dpi. */
const PAGE_WIDTH = 794;

/**
 * Shows a rendered document page scaled to the available width. The iframe
 * is sandboxed without scripts; same-origin is allowed only so the uploaded
 * logo (an authenticated URL) loads.
 */
export function DocPreview({ html, className }: { html: string; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState(1123);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? PAGE_WIDTH;
      setScale(Math.min(1, width / (PAGE_WIDTH + 48)));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  function measure() {
    const doc = frameRef.current?.contentDocument;
    if (doc?.documentElement) setHeight(Math.max(doc.documentElement.scrollHeight, 1123));
  }

  useEffect(() => {
    const t = setTimeout(measure, 120);
    return () => clearTimeout(t);
  }, [html]);

  return (
    <div ref={boxRef} className={cn("w-full overflow-hidden rounded-md", className)}>
      <div style={{ height: height * scale }} className="relative">
        <iframe
          ref={frameRef}
          title="Document preview"
          sandbox="allow-same-origin"
          srcDoc={html}
          onLoad={measure}
          className="absolute top-0 border-0 bg-transparent"
          style={{
            width: PAGE_WIDTH + 48,
            height,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            insetInlineStart: 0,
            left: 0,
          }}
        />
      </div>
    </div>
  );
}

export function LanguageSwitch({
  value,
  onChange,
  label = "Language",
  size = "sm",
}: {
  value: DocLang;
  onChange: (lang: DocLang) => void;
  label?: string;
  size?: "sm" | "xs";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="glass-chip inline-flex gap-0.5 !rounded-sm p-0.5">
      {DOC_LANGUAGES.map((lang) => (
        <button
          key={lang}
          type="button"
          role="radio"
          aria-checked={value === lang}
          title={LANGUAGE_NAMES_EN[lang]}
          onClick={() => onChange(lang)}
          className={cn(
            "cursor-pointer rounded-xs font-medium transition-[background-color,color]",
            size === "sm" ? "h-7 px-2.5 text-sm" : "h-6 px-2 text-xs",
            value === lang
              ? "bg-surface-raised text-ink shadow-card"
              : "text-ink-subtle hover:text-ink",
          )}
        >
          {lang}
        </button>
      ))}
    </div>
  );
}

export type DocumentKindPath = "quotation" | "invoice" | "contract";

/** PDF download, and the ways to open the document in a tab. Saves pending changes first. */
export function DocumentActions({
  kind,
  id,
  lang,
  number,
  dirty,
  prepare,
}: {
  kind: DocumentKindPath;
  id: string | null;
  lang: DocLang;
  number: string;
  dirty: boolean;
  prepare?: () => Promise<{ id: string; number: string } | null>;
}) {
  const [busy, setBusy] = useState(false);
  const blocked = (dirty || !id) && !prepare;
  const url = (docId: string) => `/api/documents/${kind}/${docId}?lang=${lang}`;
  const ready = async () => (dirty || !id ? ((await prepare?.()) ?? null) : { id, number });

  async function download() {
    setBusy(true);
    let doc: { id: string; number: string } | null = null;
    try {
      doc = await ready();
      if (!doc) return;
      const res = await fetch(`${url(doc.id)}&download=1`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Could not create the PDF");
      }
      const blob = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = blob;
      a.download = `${doc.number}-${lang.toLowerCase()}.pdf`;
      a.click();
      URL.revokeObjectURL(blob);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the PDF");
      if (doc) window.open(`${url(doc.id)}&format=html`, "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  }

  async function open(suffix: string) {
    // The tab has to open within the click, or the browser blocks it.
    const tab = window.open("", "_blank");
    const doc = await ready();
    if (!doc) return tab?.close();
    if (tab) tab.location.href = `${url(doc.id)}${suffix}`;
  }

  return (
    <div className="flex items-center">
      <Button
        variant="secondary"
        className="rounded-e-none pe-3"
        onClick={() => void download()}
        loading={busy}
        disabled={busy || blocked}
        title={blocked ? "Save first" : `Download the ${LANGUAGE_NAMES_EN[lang]} PDF`}
      >
        {busy ? null : <Download aria-hidden />}
        PDF <span className="text-ink-subtle">{lang}</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            className="w-8 rounded-s-none border-s border-line"
            disabled={busy || blocked}
            aria-label="Other ways to open the PDF"
          >
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void open("")}>
            <FileText aria-hidden className="size-4" />
            Open PDF in a tab
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void open("&format=html")}>
            <ExternalLink aria-hidden className="size-4" />
            Open printable page
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
