"use client";

import { type Dispatch, type SetStateAction, useState } from "react";

import { toast } from "~/components/ui/toast";
import { LANGUAGE_NAMES_EN } from "~/lib/documents/i18n";
import { DOC_LANGUAGES, type DocLang } from "~/lib/documents/types";
import { api } from "~/trpc/react";

import { missingTexts, type SalesEditorState, withMachineTranslations } from "./editor/model";

export interface Translating {
  /** Languages with texts still to translate. */
  open: DocLang[];
  busy: boolean;
  run: (langs: DocLang[]) => Promise<void>;
}

/** Fills in the missing languages of a document with ChatGPT; null when that isn't possible. */
export function useTranslate(
  state: SalesEditorState | null,
  setState: Dispatch<SetStateAction<SalesEditorState | null>>,
  editable: boolean,
): Translating | null {
  const utils = api.useUtils();
  const { data: available } = api.document.canTranslate.useQuery(undefined, { staleTime: Infinity, enabled: editable });
  const [busy, setBusy] = useState(false);
  if (!state || !editable || !available) return null;

  async function run(langs: DocLang[]) {
    const from = state!.language;
    setBusy(true);
    let left = 0;
    const done = await Promise.allSettled(
      langs.map(async (to) => {
        const texts = missingTexts(state!, to);
        if (!texts.length) return to;
        const results = await utils.client.document.translate.mutate({
          from,
          to,
          texts: texts.map(({ role, text }) => ({ role, text })),
        });
        left += results.filter((r) => r === null).length;
        // The person may have gone on writing: add to what is there now.
        setState((now) => (now && now.language === from ? withMachineTranslations(now, to, texts, results) : now));
        return to;
      }),
    );
    setBusy(false);
    const ready = done.flatMap((d) => (d.status === "fulfilled" ? [LANGUAGE_NAMES_EN[d.value]] : []));
    const failed = done.find((d) => d.status === "rejected");
    if (ready.length) {
      const one = ready.length === 1;
      toast.success(`${ready.join(" and ")} ${one ? "is" : "are"} ready. Read ${one ? "it" : "them"} through before you send ${one ? "it" : "them"}.`);
    }
    if (left) {
      toast.error(
        `${left} ${left === 1 ? "text was" : "texts were"} left in ${LANGUAGE_NAMES_EN[from]}: the numbers or lines did not match. Please write ${left === 1 ? "it" : "them"} by hand.`,
      );
    }
    if (failed) toast.error(failed.reason instanceof Error ? failed.reason.message : "Could not translate. Try again.");
  }

  return { open: DOC_LANGUAGES.filter((l) => missingTexts(state, l).length > 0), busy, run };
}
