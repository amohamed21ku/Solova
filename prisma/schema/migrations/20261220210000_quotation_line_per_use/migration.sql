-- A price per unit used ("0.10 / transaction"), billed every cycle.
ALTER TABLE "quotation_lines" ADD COLUMN "per_use" BOOLEAN NOT NULL DEFAULT false;
