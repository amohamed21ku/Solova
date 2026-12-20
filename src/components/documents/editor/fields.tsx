"use client";

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";

import { parseAmount } from "./model";

/** One-line text that grows as it wraps. Enter is left to the caller. */
export const AutoTextarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }
>(({ className, value, ...props }, ref) => {
  const inner = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => inner.current!);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "0px";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    // Column widths change with the window and the preview.
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);
  return (
    <textarea
      ref={inner}
      rows={1}
      dir="auto"
      value={value}
      className={cn(
        "block min-h-9 w-full resize-none overflow-hidden rounded-md border border-line bg-surface-raised px-3 py-[7px] text-md leading-5 text-ink placeholder:text-ink-subtle",
        "transition-[border-color] duration-[var(--duration-fast)] focus:border-line-focus disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
});
AutoTextarea.displayName = "AutoTextarea";

/** A control with its label inside the box, for rows of short values. */
export function InlineField({
  label,
  suffix,
  className,
  children,
}: {
  label: string;
  suffix?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex h-9 items-center gap-2 rounded-md border border-line bg-surface-raised px-2.5 text-md",
        "transition-[border-color] duration-[var(--duration-fast)] focus-within:border-line-focus has-focus-visible:shadow-[var(--shadow-focus-ring)]",
        className,
      )}
    >
      <span className="shrink-0 text-sm text-ink-subtle">{label}</span>
      {children}
      {suffix ? <span className="shrink-0 text-sm text-ink-subtle">{suffix}</span> : null}
    </label>
  );
}

const bare =
  "h-full w-full min-w-0 bg-transparent text-ink outline-none focus-visible:shadow-none placeholder:text-ink-subtle disabled:cursor-not-allowed disabled:opacity-40";

/** Borderless text input for use inside an InlineField. */
export function BareInput({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input dir="auto" className={cn(bare, className)} {...props} />;
}

/**
 * Borderless number input for an InlineField. Takes "1.250,50" and "1,250.50"
 * alike, shows grouped digits when left, and selects everything when entered.
 */
export function BareNumber({
  value,
  onValueChange,
  decimals = 2,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  emptyWhenZero,
  className,
  onKeyDown,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "min" | "max"> & {
  value: number;
  onValueChange: (value: number) => void;
  decimals?: number;
  min?: number;
  max?: number;
  emptyWhenZero?: boolean;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  const shown =
    emptyWhenZero && value === 0
      ? ""
      : new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals }).format(value);
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={typing ?? shown}
      onFocus={(e) => {
        setTyping(emptyWhenZero && value === 0 ? "" : String(value));
        const el = e.currentTarget;
        requestAnimationFrame(() => el.select());
      }}
      onBlur={() => setTyping(null)}
      onChange={(e) => {
        setTyping(e.target.value);
        const n = parseAmount(e.target.value) ?? 0;
        const factor = 10 ** decimals;
        onValueChange(Math.min(max, Math.max(min, Math.round(n * factor) / factor)));
      }}
      onKeyDown={onKeyDown}
      className={cn(bare, "text-end tabular-nums", className)}
      {...props}
    />
  );
}
