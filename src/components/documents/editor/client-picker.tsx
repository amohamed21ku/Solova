"use client";

import { Check, ChevronDown, Pencil, Plus, Search } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { Field } from "~/components/shared/field";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Textarea } from "~/components/ui/textarea";
import { toast } from "~/components/ui/toast";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";

type Company = RouterOutputs["company"]["list"][number];

/** Search-and-pick for the client, with a short form to add one or fix its printed details. */
export function ClientPicker({
  id,
  companyId,
  onPick,
}: {
  id: string;
  companyId: string;
  onPick: (company: { id: string; currencyCode: string | null }) => void;
}) {
  const { data: companies } = api.company.list.useQuery({});
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [form, setForm] = useState<{ company: Company | null; name: string } | null>(null);
  const listId = useId();

  const selected = companies?.find((c) => c.id === companyId);
  const q = query.trim().toLocaleLowerCase();
  const found = (companies ?? []).filter(
    (c) => !q || c.name.toLocaleLowerCase().includes(q) || c.legalName?.toLocaleLowerCase().includes(q),
  );
  // The last entry adds a new client.
  const count = found.length + 1;

  function choose(index: number) {
    const company = found[index];
    setOpen(false);
    if (company) onPick(company);
    else setForm({ company: null, name: query.trim() });
    setQuery("");
  }

  const missing = selected
    ? [!selected.address && "address", !selected.taxId && "tax number"].filter(Boolean).join(" or ")
    : "";
  const printed = selected
    ? [
        selected.legalName && selected.legalName !== selected.name ? selected.legalName : null,
        selected.address,
        [selected.city, selected.country].filter(Boolean).join(", ") || null,
        selected.taxId ? `Tax ID ${selected.taxId}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          setActive(0);
        }}
      >
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            className="flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-line bg-surface-raised px-3 text-md text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className={cn("truncate", !selected && "text-ink-subtle")}>{selected?.name ?? "Choose a client"}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-icon-subtle" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 p-1.5">
          <div className="mb-1 flex items-center gap-2 border-b border-line px-2 pb-1.5">
            <Search aria-hidden className="size-4 text-icon-subtle" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={`${listId}-${active}`}
              aria-label="Search clients"
              placeholder="Search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => (a + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  choose(active);
                }
              }}
              className="h-8 min-w-0 flex-1 bg-transparent text-md text-ink outline-none placeholder:text-ink-subtle focus-visible:shadow-none"
            />
          </div>
          <ul id={listId} role="listbox" aria-label="Clients" className="max-h-64 overflow-y-auto">
            {found.map((c, i) => (
              <li
                key={c.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={c.id === companyId}
                onMouseMove={() => setActive(i)}
                onClick={() => choose(i)}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-md",
                  active === i && "bg-subtle-hover",
                )}
              >
                <span className="truncate">{c.name}</span>
                {c.id === companyId ? <Check aria-hidden className="size-4 text-icon-brand" /> : null}
              </li>
            ))}
            <li
              id={`${listId}-${found.length}`}
              role="option"
              aria-selected={false}
              onMouseMove={() => setActive(found.length)}
              onClick={() => choose(found.length)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-md",
                active === found.length && "bg-subtle-hover",
              )}
            >
              <Plus aria-hidden className="size-4 text-icon-subtle" />
              {query.trim() ? `Add “${query.trim()}”` : "Add a client"}
            </li>
          </ul>
        </PopoverContent>
      </Popover>

      {selected ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-ink-subtle">
          <span className="min-w-0 truncate">{printed || "Only the name is printed."}</span>
          <button
            type="button"
            onClick={() => setForm({ company: selected, name: selected.name })}
            className="inline-flex cursor-pointer items-center gap-1 text-ink-link hover:underline"
          >
            <Pencil aria-hidden className="size-3" />
            {missing ? `Add ${missing}` : "Edit"}
          </button>
        </p>
      ) : null}

      {form ? (
        <ClientDialog
          company={form.company}
          initialName={form.name}
          onClose={() => setForm(null)}
          onSaved={(c) => {
            if (!form.company) onPick(c);
          }}
        />
      ) : null}
    </>
  );
}

const FIELDS = [
  "name",
  "legalName",
  "address",
  "city",
  "country",
  "taxOffice",
  "taxId",
  "phone",
  "email",
] as const;

/** Only what a document prints about a client; the rest is on the company page. */
function ClientDialog({
  company,
  initialName,
  onClose,
  onSaved,
}: {
  company: Company | null;
  initialName: string;
  onClose: () => void;
  onSaved: (company: { id: string; currencyCode: string | null }) => void;
}) {
  const utils = api.useUtils();
  const create = api.company.create.useMutation();
  const update = api.company.update.useMutation();
  const [values, setValues] = useState<Record<(typeof FIELDS)[number], string>>(
    () =>
      Object.fromEntries(FIELDS.map((f) => [f, (company?.[f] as string | null | undefined) ?? ""])) as Record<
        (typeof FIELDS)[number],
        string
      >,
  );
  useEffect(() => {
    if (!company && initialName) setValues((v) => ({ ...v, name: initialName }));
  }, [company, initialName]);

  const input = (field: (typeof FIELDS)[number], props?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <Input
      id={`client-${field}`}
      value={values[field]}
      onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
      {...props}
    />
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const data = {
      ...(Object.fromEntries(FIELDS.map((f) => [f, values[f].trim() || null])) as Record<string, string | null>),
      name: values.name.trim(),
    };
    try {
      const saved = company
        ? await update.mutateAsync({ id: company.id, data })
        : await create.mutateAsync({ ...data, billingModel: "MONTHLY_RETAINER", status: "ACTIVE" });
      await utils.company.invalidate();
      toast.success(company ? "Client details saved" : `Client ${saved.name} added`);
      onSaved({ id: saved.id, currencyCode: saved.currencyCode });
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the client");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={company ? "Client details" : "New client"}
        description="These details are printed on quotations and invoices."
      >
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field id="client-name" label="Name" required>
            {input("name", { required: true, autoFocus: !company })}
          </Field>
          <Field id="client-legalName" label="Registered name">
            {input("legalName", { placeholder: "If different" })}
          </Field>
          <div className="sm:col-span-2">
            <Field id="client-address" label="Address">
              <Textarea
                id="client-address"
                rows={2}
                className="min-h-0"
                value={values.address}
                onChange={(e) => setValues((v) => ({ ...v, address: e.target.value }))}
              />
            </Field>
          </div>
          <Field id="client-city" label="City">
            {input("city")}
          </Field>
          <Field id="client-country" label="Country">
            {input("country")}
          </Field>
          <Field id="client-taxOffice" label="Tax office">
            {input("taxOffice")}
          </Field>
          <Field id="client-taxId" label="Tax number">
            {input("taxId")}
          </Field>
          <Field id="client-phone" label="Phone">
            {input("phone", { type: "tel" })}
          </Field>
          <Field id="client-email" label="Email">
            {input("email", { type: "email" })}
          </Field>
          <DialogFooter className="mt-2 sm:col-span-2">
            <Button variant="subtle" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending || update.isPending}>
              {company ? "Save details" : "Add client"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
