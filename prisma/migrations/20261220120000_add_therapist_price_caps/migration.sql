-- CreateTable: experience_price_levels
CREATE TABLE "experience_price_levels" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "min_years" INTEGER NOT NULL,
    "max_years" INTEGER,
    "suggested_min" DECIMAL(10,2),
    "max_price" DECIMAL(10,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "experience_price_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable: platform_settings
CREATE TABLE "platform_settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "description" TEXT,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable: therapist_price_change_logs
CREATE TABLE "therapist_price_change_logs" (
    "id" TEXT NOT NULL,
    "therapist_id" TEXT NOT NULL,
    "old_price" DECIMAL(10,2),
    "new_price" DECIMAL(10,2) NOT NULL,
    "changed_by_id" TEXT,
    "changed_by_role" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "therapist_price_change_logs_pkey" PRIMARY KEY ("id")
);

-- AlterTable: therapist_profiles
ALTER TABLE "therapist_profiles"
    ADD COLUMN "verified_years_of_experience" DECIMAL(5,2),
    ADD COLUMN "experience_verified_at" TIMESTAMP(3),
    ADD COLUMN "experience_verified_by_id" TEXT,
    ADD COLUMN "experience_level_override_id" TEXT,
    ADD COLUMN "is_price_cap_exempt" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "price_cap_exempt_reason" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "experience_price_levels_name_key" ON "experience_price_levels"("name");
CREATE UNIQUE INDEX "experience_price_levels_slug_key" ON "experience_price_levels"("slug");
CREATE INDEX "experience_price_levels_is_active_min_years_idx" ON "experience_price_levels"("is_active", "min_years");

CREATE INDEX "therapist_price_change_logs_therapist_id_created_at_idx" ON "therapist_price_change_logs"("therapist_id", "created_at");
CREATE INDEX "therapist_price_change_logs_reason_created_at_idx" ON "therapist_price_change_logs"("reason", "created_at");

-- AddForeignKey
ALTER TABLE "platform_settings"
    ADD CONSTRAINT "platform_settings_updated_by_id_fkey"
    FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "therapist_profiles"
    ADD CONSTRAINT "therapist_profiles_experience_level_override_id_fkey"
    FOREIGN KEY ("experience_level_override_id") REFERENCES "experience_price_levels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "therapist_price_change_logs"
    ADD CONSTRAINT "therapist_price_change_logs_therapist_id_fkey"
    FOREIGN KEY ("therapist_id") REFERENCES "therapist_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed default experience price levels (idempotent)
INSERT INTO "experience_price_levels" ("id", "name", "slug", "min_years", "max_years", "suggested_min", "max_price", "is_active", "sort_order", "created_at", "updated_at")
VALUES
    ('00000000-0000-4000-8000-000000000001', 'Early',  'early',  0,  3,    499.00,  799.00, true, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000002', 'Mid',    'mid',    3,  7,    699.00,  999.00, true, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000003', 'Senior', 'senior', 7,  12,   799.00, 1999.00, true, 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000004', 'Expert', 'expert', 12, NULL, NULL,   3000.00, true, 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

-- Seed default platform minimum session price (idempotent)
INSERT INTO "platform_settings" ("key", "value", "description", "updated_at")
VALUES
    ('min_session_price', '499', 'Minimum allowed price (INR) for standard individual therapy sessions', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
