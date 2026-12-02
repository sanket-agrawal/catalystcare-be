-- CreateEnum
CREATE TYPE "WcvTriggerType" AS ENUM ('first_visit', 'ninety_days_gap');

-- CreateTable
CREATE TABLE "wcv_leads" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "therapist_slug" TEXT NOT NULL,
    "therapist_name" TEXT,
    "therapist_id" TEXT,
    "trigger_type" "WcvTriggerType" NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'therapist_profile_wcv',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wcv_leads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wcv_leads_therapist_slug_idx" ON "wcv_leads"("therapist_slug");

-- CreateIndex
CREATE INDEX "wcv_leads_therapist_id_idx" ON "wcv_leads"("therapist_id");

-- CreateIndex
CREATE INDEX "wcv_leads_email_idx" ON "wcv_leads"("email");

-- CreateIndex
CREATE INDEX "wcv_leads_created_at_idx" ON "wcv_leads"("created_at");

-- AddForeignKey
ALTER TABLE "wcv_leads" ADD CONSTRAINT "wcv_leads_therapist_id_fkey" FOREIGN KEY ("therapist_id") REFERENCES "therapist_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
