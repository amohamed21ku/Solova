"use client";

import { Languages } from "lucide-react";

import { Button } from "~/components/ui/button";
import { LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";

import { type Translating } from "./use-translate";

/** Beside the language switch: makes every language that is still missing. */
export function TranslateButton({ translating }: { translating: Translating | null }) {
  if (!translating || (!translating.open.length && !translating.busy)) return null;
  const { open, busy, run } = translating;
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      disabled={busy}
      title={`ChatGPT translates what is still missing into ${open.map((l) => LANGUAGE_NAMES_EN[l]).join(" and ")}`}
      onClick={() => void run(open)}
    >
      {busy ? null : <Languages aria-hidden />}
      {busy ? "Translating" : "Translate"}
      {busy ? null : <span className="text-ink-subtle">{open.join(", ")}</span>}
    </Button>
  );
}
