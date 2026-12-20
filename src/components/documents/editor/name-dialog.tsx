"use client";

import { useState } from "react";

import { Field } from "~/components/shared/field";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";

/** Asks for the name of a template or saved block; the switch is optional. */
export function NameDialog({
  title,
  description,
  initial,
  toggle,
  busy,
  onClose,
  onSave,
}: {
  title: string;
  description: string;
  initial: string;
  toggle?: string;
  busy?: boolean;
  onClose: () => void;
  onSave: (name: string, on: boolean) => void;
}) {
  const [name, setName] = useState(initial);
  const [on, setOn] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={title} description={description}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onSave(name.trim(), on);
          }}
        >
          <Field id="presetName" label="Name" required>
            <Input id="presetName" autoFocus maxLength={120} required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {toggle ? (
            <label className="mt-4 flex items-center gap-2.5 text-md text-ink">
              <Switch checked={on} onCheckedChange={setOn} />
              {toggle}
            </label>
          ) : null}
          <DialogFooter>
            <Button variant="subtle" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={!name.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
