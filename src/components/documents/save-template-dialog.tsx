"use client";

import { toast } from "~/components/ui/toast";
import { api } from "~/trpc/react";

import { type SalesEditorState, type SalesKind, toPreset } from "./editor/model";
import { NameDialog } from "./editor/name-dialog";

/** Keeps a document's content as a starting point for the next ones. */
export function SaveTemplateDialog({
  kind,
  state,
  onClose,
}: {
  kind: SalesKind;
  state: SalesEditorState;
  onClose: () => void;
}) {
  const utils = api.useUtils();
  const save = api.document.savePreset.useMutation();
  const word = kind === "QUOTATION" ? "quotation" : "invoice";
  return (
    <NameDialog
      title="Save as template"
      description="Keeps the blocks, prices, VAT and terms. The client and dates are left out."
      initial={state.subject}
      toggle={`Start every new ${word} from it`}
      busy={save.isPending}
      onClose={onClose}
      onSave={async (name, isDefault) => {
        try {
          await save.mutateAsync({ type: "DOCUMENT", name, kind, isDefault, payload: toPreset(state) });
          await utils.document.presets.invalidate();
          toast.success("Template saved");
          onClose();
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not save the template");
        }
      }}
    />
  );
}
