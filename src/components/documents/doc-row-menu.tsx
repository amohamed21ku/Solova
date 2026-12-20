"use client";

import { Copy, Download, MoreHorizontal } from "lucide-react";

import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";

/** What most rows of a document list are opened for: the PDF, or a copy to start from. */
export function DocRowMenu({
  kind,
  id,
  number,
  language,
  onDuplicate,
}: {
  kind: "quotation" | "invoice";
  id: string;
  number: string;
  language: string;
  onDuplicate: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="iconSm" aria-label={`Actions for ${number}`} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem asChild>
          <a href={`/api/documents/${kind}/${id}?lang=${language}&download=1`} download>
            <Download aria-hidden className="size-4" />
            Download PDF
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDuplicate}>
          <Copy aria-hidden className="size-4" />
          Duplicate
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
