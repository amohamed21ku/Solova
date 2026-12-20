"use client";

import { Draggable, type DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { GripVertical, MoreHorizontal } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "~/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { cn } from "~/lib/utils";

/**
 * One block of the document in the editor: a drag handle, its heading written
 * in place, and a menu. What is inside depends on the kind of block.
 */
export function BlockCard({
  id,
  index,
  readOnly,
  title,
  titlePlaceholder,
  onTitle,
  note,
  menu,
  children,
}: {
  id: string;
  index: number;
  readOnly?: boolean;
  title: string;
  titlePlaceholder: string;
  onTitle: (value: string) => void;
  /** Short status beside the heading ("Not in the total"). */
  note?: string;
  menu: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Draggable draggableId={id} index={index} isDragDisabled={readOnly}>
      {(provided, snapshot) => (
        <section
          ref={provided.innerRef}
          {...provided.draggableProps}
          id={`block-${id}`}
          aria-label={title || titlePlaceholder}
          className={cn(
            "glass-card mb-3 scroll-mt-32 p-3 sm:p-4",
            snapshot.isDragging && "shadow-[var(--shadow-float)]",
          )}
        >
          <div className="mb-2 flex items-center gap-1">
            {readOnly ? null : <DragHandle handle={provided.dragHandleProps} label="Move block" />}
            <input
              dir="auto"
              aria-label="Block heading"
              value={title}
              placeholder={titlePlaceholder}
              onChange={(e) => onTitle(e.target.value)}
              className="h-9 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 text-lg font-semibold text-ink placeholder:font-normal placeholder:text-ink-subtle hover:border-line focus:border-line-focus"
            />
            {note ? <span className="shrink-0 px-2 text-sm text-ink-subtle">{note}</span> : null}
            {readOnly ? null : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="iconSm" aria-label="Block actions">
                    <MoreHorizontal aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">{menu}</DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          {children}
        </section>
      )}
    </Draggable>
  );
}

export function DragHandle({
  handle,
  label,
  className,
}: {
  handle: DraggableProvidedDragHandleProps | null;
  label: string;
  className?: string;
}) {
  return (
    <div
      {...(handle ?? {})}
      aria-label={label}
      title="Drag to move"
      className={cn(
        "flex size-7 shrink-0 cursor-grab items-center justify-center rounded-sm text-icon-subtle hover:bg-subtle-hover hover:text-icon active:cursor-grabbing",
        className,
      )}
    >
      <GripVertical aria-hidden className="size-4" />
    </div>
  );
}

/**
 * Moves the cursor to a row that the next render creates: `focusNext(key)`,
 * and the row's main field carries `data-row={key}`.
 */
export function useRowFocus() {
  const box = useRef<HTMLDivElement>(null);
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted.current) return;
    const el = box.current?.querySelector<HTMLTextAreaElement>(`[data-row="${wanted.current}"]`);
    if (!el) return;
    wanted.current = null;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  });
  return { box, focusNext: (key: string) => (wanted.current = key) };
}
