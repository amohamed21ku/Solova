-- CreateEnum
CREATE TYPE "doc_preset_type" AS ENUM ('DOCUMENT', 'SECTION');

-- AlterEnum
ALTER TYPE "doc_section_kind" ADD VALUE 'CONTENT';

-- AlterTable
ALTER TABLE "invoice_sections" ADD COLUMN     "list_style" TEXT;

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "options" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "quotation_sections" ADD COLUMN     "list_style" TEXT;

-- AlterTable
ALTER TABLE "quotations" ADD COLUMN     "options" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "doc_layout_version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "document_presets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "type" "doc_preset_type" NOT NULL,
    "kind" "document_kind",
    "payload" JSONB NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_presets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "document_presets_type_kind_idx" ON "document_presets"("type", "kind");

