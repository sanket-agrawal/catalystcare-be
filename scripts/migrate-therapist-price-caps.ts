/**
 * One-time, idempotent, reversible migration: Therapist Price Caps by Experience
 *
 * Usage:
 *   1. Dry run (default, writes backup + report JSON when --out is provided):
 *        npx ts-node scripts/migrate-therapist-price-caps.ts --dry-run --out=./price-cap-report.json
 *
 *   2. Apply (requires explicit PO sign-off flag):
 *        npx ts-node scripts/migrate-therapist-price-caps.ts --apply --confirm-po-approved [--no-notify] [--out=./price-cap-backup.json]
 *
 *   3. Rollback a previous migration batch using TherapistPriceChangeLog:
 *        npx ts-node scripts/migrate-therapist-price-caps.ts --restore --batch=<batchId>
 *
 * Safe to run multiple times: therapists already at or below their cap are skipped.
 * Existing bookings and purchased bundles keep their original snapshotted prices.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

import { prisma } from "../src/infrastructure/prisma/client";
import { emailQueue } from "../src/infrastructure/queues";
import { emailFromAddress, emailSubjects } from "../src/shared/config/email.config";
import { therapistPriceCapMigrationTemplate } from "../src/shared/email-templates/therapist";
import { getActivePricingConfig, mapLevelRow } from "../src/api/v1/admin/pricing/pricing.service";
import {
  formatRupees,
  isLikelyPsychiatrist,
  levelForTherapist,
  planPriceCapMigration,
  toNullableNumber,
} from "../src/shared/lib/pricing";

function getArgValue(flag: string): string | undefined {
  const prefix = `${flag}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

async function fetchListedTherapists() {
  const rows = await prisma.therapistProfile.findMany({
    where: {
      status: { in: ["APPROVED", "ON_HOLD"] },
      sessionFee: { not: null },
    },
    select: {
      id: true,
      professionalTitle: true,
      status: true,
      yearOfExperience: true,
      verifiedYearsOfExperience: true,
      experienceLevelOverrideId: true,
      experienceLevelOverride: true,
      isPriceCapExempt: true,
      priceCapExemptReason: true,
      sessionFee: true,
      user: {
        select: {
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      categories: {
        select: {
          slug: true,
          name: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return rows.map((r) => ({
    id: r.id,
    name: `${r.user.firstName} ${r.user.lastName}`.trim() || r.user.email,
    email: r.user.email,
    status: r.status,
    professionalTitle: r.professionalTitle,
    yearOfExperience: r.yearOfExperience,
    verifiedYearsOfExperience: r.verifiedYearsOfExperience,
    experienceLevelOverrideId: r.experienceLevelOverrideId,
    experienceLevelOverride: r.experienceLevelOverride
      ? mapLevelRow(r.experienceLevelOverride)
      : null,
    isPriceCapExempt: r.isPriceCapExempt,
    priceCapExemptReason: r.priceCapExemptReason,
    sessionFee: r.sessionFee,
    categories: r.categories,
  }));
}

async function verifyNoViolations(
  levels: Awaited<ReturnType<typeof getActivePricingConfig>>["levels"],
  minSessionPrice: number
) {
  const therapists = await fetchListedTherapists();
  const violations = therapists.filter((t) => {
    const price = toNullableNumber(t.sessionFee);
    const verifiedYears = toNullableNumber(t.verifiedYearsOfExperience);
    if (price === null || verifiedYears === null) return false;
    if (price < minSessionPrice) return false;
    if (t.isPriceCapExempt || isLikelyPsychiatrist(t.professionalTitle)) return false;
    const resolved = levelForTherapist(t, levels);
    if (!resolved) return false;
    return price > resolved.level.maxPrice;
  });

  return violations.map((v) => ({
    therapistId: v.id,
    name: v.name,
    currentPrice: toNullableNumber(v.sessionFee),
    verifiedYearsOfExperience: toNullableNumber(v.verifiedYearsOfExperience),
  }));
}

async function runRestore(batchId: string) {
  const logs = await prisma.therapistPriceChangeLog.findMany({
    where: { reason: "cap_migration" },
    orderBy: { createdAt: "desc" },
  });

  const batchLogs = logs.filter((log) => {
    const meta = log.metadata as Record<string, unknown> | null;
    return meta && meta.batchId === batchId;
  });

  if (batchLogs.length === 0) {
    console.log(`No cap_migration logs found for batchId=${batchId}`);
    return;
  }

  let restored = 0;
  for (const log of batchLogs) {
    const oldPrice = toNullableNumber(log.oldPrice);
    if (oldPrice === null) continue;

    await prisma.$transaction(async (tx) => {
      const current = await tx.therapistProfile.findUnique({
        where: { id: log.therapistId },
        select: { sessionFee: true },
      });
      if (!current) return;

      await tx.therapistProfile.update({
        where: { id: log.therapistId },
        data: { sessionFee: oldPrice },
      });

      await tx.therapistPriceChangeLog.create({
        data: {
          therapistId: log.therapistId,
          oldPrice: toNullableNumber(current.sessionFee),
          newPrice: oldPrice,
          changedById: null,
          changedByRole: "SYSTEM",
          reason: "cap_migration_rollback",
          metadata: { restoredFromLogId: log.id, batchId },
        },
      });
    });
    restored++;
  }

  console.log(`Restored ${restored} therapist price(s) from batchId=${batchId}.`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const isRestore = args.has("--restore");

  if (isRestore) {
    const batchId = getArgValue("--batch");
    if (!batchId) {
      throw new Error("--restore requires --batch=<batchId>");
    }
    await runRestore(batchId);
    return;
  }

  const isApply = args.has("--apply");
  const poConfirmed = args.has("--confirm-po-approved");
  const noNotify = args.has("--no-notify");
  const outPath = getArgValue("--out");

  if (isApply && !poConfirmed) {
    throw new Error(
      "Refusing to apply migration without --confirm-po-approved. Run --dry-run first and obtain product owner approval."
    );
  }

  const batchId = `cap-mig-${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomBytes(3).toString("hex")}`;
  const { levels, minSessionPrice } = await getActivePricingConfig();
  const therapists = await fetchListedTherapists();

  // Step 1: Backup snapshot of all current prices
  const backup = therapists.map((t) => ({
    therapistId: t.id,
    name: t.name,
    email: t.email,
    status: t.status,
    professionalTitle: t.professionalTitle,
    yearOfExperience: t.yearOfExperience,
    verifiedYearsOfExperience: toNullableNumber(t.verifiedYearsOfExperience),
    sessionFee: toNullableNumber(t.sessionFee),
    isPriceCapExempt: t.isPriceCapExempt,
  }));

  // Step 2: Plan changes
  const plan = planPriceCapMigration(therapists, levels, minSessionPrice);

  const report = {
    batchId,
    mode: isApply ? "APPLY" : "DRY_RUN",
    generatedAt: new Date().toISOString(),
    minSessionPrice,
    summary: {
      totalEvaluated: therapists.length,
      toUpdateCount: plan.toUpdate.length,
      unchangedCount: plan.unchanged.length,
      adminReportCount: plan.reportForAdmin.length,
      couplesFamilyNotesCount: plan.couplesFamilyReviewNotes.length,
    },
    toUpdate: plan.toUpdate,
    reportForAdmin: plan.reportForAdmin,
    couplesFamilyReviewNotes: plan.couplesFamilyReviewNotes,
    backup,
  };

  if (outPath) {
    const resolvedPath = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    fs.writeFileSync(resolvedPath, JSON.stringify(report, null, 2), "utf8");
    console.log(`Saved ${isApply ? "backup & report" : "dry-run report"} to ${resolvedPath}`);
  } else if (isApply) {
    const defaultBackup = path.resolve(`./backups/${batchId}.json`);
    fs.mkdirSync(path.dirname(defaultBackup), { recursive: true });
    fs.writeFileSync(defaultBackup, JSON.stringify(report, null, 2), "utf8");
    console.log(`Saved mandatory pre-migration backup to ${defaultBackup}`);
  }

  console.log(`\n=== Therapist Price Cap Migration (${report.mode}) ===`);
  console.log(`Batch ID: ${batchId}`);
  console.log(`Min session price: ₹${formatRupees(minSessionPrice)}`);
  console.log(`Evaluated: ${report.summary.totalEvaluated}`);
  console.log(`To lower to cap: ${report.summary.toUpdateCount}`);
  console.log(`Unchanged (<= cap): ${report.summary.unchangedCount}`);
  console.log(`Admin follow-up report: ${report.summary.adminReportCount}`);
  console.log(`Couples/family review notes: ${report.summary.couplesFamilyNotesCount}\n`);

  if (plan.toUpdate.length > 0) {
    console.log("Affected therapists:");
    console.table(
      plan.toUpdate.map((item) => ({
        name: item.name,
        verifiedYears: item.verifiedYearsOfExperience,
        level: item.level,
        oldPrice: `₹${formatRupees(item.oldPrice)}`,
        newPrice: `₹${formatRupees(item.newPrice)}`,
        couplesFamilyNote: item.hasCouplesOrFamilyCategory ? "CHECK" : "",
      }))
    );
  }

  if (plan.reportForAdmin.length > 0) {
    console.log("\nReport for admin follow-up (left unchanged):");
    console.table(
      plan.reportForAdmin.map((item) => ({
        name: item.name,
        verifiedYears: item.verifiedYearsOfExperience ?? "UNVERIFIED",
        currentPrice: `₹${formatRupees(item.currentPrice)}`,
        reason: item.reason,
        detail: item.detail,
      }))
    );
  }

  if (!isApply) {
    console.log("\nDry run complete. No database records were modified.");
    return;
  }

  // Step 4: Apply updates idempotently inside per-therapist transactions
  let appliedCount = 0;
  for (const item of plan.toUpdate) {
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.therapistProfile.findUnique({
        where: { id: item.therapistId },
        select: { sessionFee: true },
      });
      const currentPrice = toNullableNumber(current?.sessionFee);
      if (currentPrice === null || currentPrice <= item.newPrice) {
        return false; // Already updated (idempotent)
      }

      await tx.therapistProfile.update({
        where: { id: item.therapistId },
        data: { sessionFee: item.newPrice },
      });

      await tx.therapistPriceChangeLog.create({
        data: {
          therapistId: item.therapistId,
          oldPrice: currentPrice,
          newPrice: item.newPrice,
          changedById: null,
          changedByRole: "SYSTEM",
          reason: "cap_migration",
          metadata: {
            batchId,
            level: item.level,
            levelId: item.levelId,
            cap: item.newPrice,
            verifiedYearsOfExperience: item.verifiedYearsOfExperience,
            oldPrice: currentPrice,
          },
        },
      });

      return true;
    });

    if (updated) {
      appliedCount++;
      // Step 5: Notify affected therapist
      if (!noNotify) {
        await emailQueue.add("therapistPriceCapMigration", {
          to: item.email,
          subject: emailSubjects().therapistPriceCapMigration,
          html: therapistPriceCapMigrationTemplate(
            item.name,
            item.level,
            formatRupees(item.oldPrice),
            formatRupees(item.newPrice)
          ),
          sender: emailFromAddress().infoEmail,
        });
      }
    }
  }

  // Step 6: Post-migration check — confirm no verified non-exempt therapist exceeds cap
  const violations = await verifyNoViolations(levels, minSessionPrice);
  console.log(`\nApplied updates: ${appliedCount}`);
  if (violations.length > 0) {
    console.error("VERIFICATION FAILED — therapists still above cap:", violations);
    process.exitCode = 1;
  } else {
    console.log("VERIFICATION PASSED — 0 verified non-exempt therapists listed above their cap.");
  }
}

main()
  .catch((err) => {
    console.error("Price cap migration failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
