import { Prisma } from "@prisma/client";
import { prisma } from "../../../../infrastructure/prisma/client";
import { emailQueue } from "../../../../infrastructure/queues";
import { emailFromAddress, emailSubjects } from "../../../../shared/config/email.config";
import {
  therapistLevelDecreasedPriceAdjustedTemplate,
  therapistLevelIncreasedTemplate,
} from "../../../../shared/email-templates/therapist";
import {
  ExperiencePriceLevelConfig,
  MIN_SESSION_PRICE_SETTING_KEY,
  buildTherapistPricingInfo,
  formatRupees,
  isPriceValidationFailure,
  levelForTherapist,
  toNullableNumber,
  validatePrice,
} from "../../../../shared/lib/pricing";
import ApiError from "../../../../shared/utils/ApiError";
import {
  AdminUpdateTherapistPriceDTO,
  BulkPriceImportDTO,
  CreateExperienceLevelDTO,
  UpdateExperienceLevelDTO,
  UpdateTherapistExperienceDTO,
} from "./pricing.dto";

type DbClient = Prisma.TransactionClient | typeof prisma;

export function mapLevelRow(row: {
  id: string;
  name: string;
  slug: string;
  minYears: number;
  maxYears: number | null;
  suggestedMin: unknown;
  maxPrice: unknown;
  isActive: boolean;
  sortOrder: number;
}): ExperiencePriceLevelConfig {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    minYears: row.minYears,
    maxYears: row.maxYears,
    suggestedMin: toNullableNumber(row.suggestedMin),
    maxPrice: Number(row.maxPrice),
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  };
}

function rangesOverlap(
  aMin: number,
  aMax: number | null,
  bMin: number,
  bMax: number | null
): boolean {
  const aUpper = aMax ?? Infinity;
  const bUpper = bMax ?? Infinity;
  return aMin < bUpper && bMin < aUpper;
}

export async function getActivePricingConfig(db: DbClient = prisma): Promise<{
  levels: ExperiencePriceLevelConfig[];
  minSessionPrice: number;
}> {
  const [levelRows, minSetting] = await Promise.all([
    db.experiencePriceLevel.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { minYears: "asc" }],
    }),
    db.platformSetting.findUnique({
      where: { key: MIN_SESSION_PRICE_SETTING_KEY },
    }),
  ]);

  const minSessionPrice = Number(minSetting?.value);
  if (!Number.isFinite(minSessionPrice) || minSessionPrice <= 0) {
    throw new ApiError(500, "Platform setting min_session_price is missing or invalid");
  }

  return {
    levels: levelRows.map(mapLevelRow),
    minSessionPrice,
  };
}

export const pricingService = {
  async listLevels() {
    const rows = await prisma.experiencePriceLevel.findMany({
      orderBy: [{ sortOrder: "asc" }, { minYears: "asc" }],
    });
    return rows.map(mapLevelRow);
  },

  async createLevel(data: CreateExperienceLevelDTO) {
    if (data.isActive !== false) {
      const existing = await prisma.experiencePriceLevel.findMany({
        where: { isActive: true },
      });
      const overlapping = existing.find((l) =>
        rangesOverlap(data.minYears, data.maxYears ?? null, l.minYears, l.maxYears)
      );
      if (overlapping) {
        throw new ApiError(
          409,
          `Experience range overlaps with existing active level "${overlapping.name}"`
        );
      }
    }

    const created = await prisma.experiencePriceLevel.create({
      data: {
        name: data.name,
        slug: data.slug,
        minYears: data.minYears,
        maxYears: data.maxYears ?? null,
        suggestedMin: data.suggestedMin ?? null,
        maxPrice: data.maxPrice,
        isActive: data.isActive ?? true,
        sortOrder: data.sortOrder ?? 0,
      },
    });
    return mapLevelRow(created);
  },

  async updateLevel(id: string, data: UpdateExperienceLevelDTO) {
    const existing = await prisma.experiencePriceLevel.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiError(404, "Experience price level not found");
    }

    const nextMinYears = data.minYears ?? existing.minYears;
    const nextMaxYears = data.maxYears !== undefined ? data.maxYears : existing.maxYears;
    const nextMaxPrice = data.maxPrice ?? Number(existing.maxPrice);
    const nextSuggestedMin =
      data.suggestedMin !== undefined ? data.suggestedMin : toNullableNumber(existing.suggestedMin);
    const nextIsActive = data.isActive ?? existing.isActive;

    if (nextMaxYears !== null && nextMaxYears <= nextMinYears) {
      throw new ApiError(400, "maxYears must be greater than minYears");
    }
    if (nextSuggestedMin !== null && nextSuggestedMin > nextMaxPrice) {
      throw new ApiError(400, "suggestedMin cannot exceed maxPrice");
    }

    if (nextIsActive) {
      const others = await prisma.experiencePriceLevel.findMany({
        where: { isActive: true, id: { not: id } },
      });
      const overlapping = others.find((l) =>
        rangesOverlap(nextMinYears, nextMaxYears, l.minYears, l.maxYears)
      );
      if (overlapping) {
        throw new ApiError(
          409,
          `Experience range overlaps with existing active level "${overlapping.name}"`
        );
      }
    }

    const updated = await prisma.experiencePriceLevel.update({
      where: { id },
      data: {
        name: data.name,
        slug: data.slug,
        minYears: data.minYears,
        maxYears: data.maxYears,
        suggestedMin: data.suggestedMin,
        maxPrice: data.maxPrice,
        isActive: data.isActive,
        sortOrder: data.sortOrder,
      },
    });
    return mapLevelRow(updated);
  },

  async getSettings() {
    const minSetting = await prisma.platformSetting.findUnique({
      where: { key: MIN_SESSION_PRICE_SETTING_KEY },
    });
    const levels = await this.listLevels();
    return {
      minSessionPrice: minSetting ? Number(minSetting.value) : null,
      description: minSetting?.description ?? null,
      updatedAt: minSetting?.updatedAt ?? null,
      levels,
    };
  },

  async updateMinSessionPrice(minSessionPrice: number, adminId: string, description?: string) {
    const saved = await prisma.platformSetting.upsert({
      where: { key: MIN_SESSION_PRICE_SETTING_KEY },
      create: {
        key: MIN_SESSION_PRICE_SETTING_KEY,
        value: String(minSessionPrice),
        description:
          description || "Minimum allowed price (INR) for standard individual therapy sessions",
        updatedById: adminId,
      },
      update: {
        value: String(minSessionPrice),
        ...(description ? { description } : {}),
        updatedById: adminId,
      },
    });

    return {
      key: saved.key,
      minSessionPrice: Number(saved.value),
      description: saved.description,
      updatedAt: saved.updatedAt,
    };
  },

  async updateTherapistExperience(
    therapistId: string,
    data: UpdateTherapistExperienceDTO,
    adminId: string
  ) {
    let pendingEmail: { to: string; subject: string; html: string } | null = null;

    const result = await prisma.$transaction(async (tx) => {
      const therapist = await tx.therapistProfile.findUnique({
        where: { id: therapistId },
        include: {
          experienceLevelOverride: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      });

      if (!therapist) {
        throw new ApiError(404, "Therapist profile not found");
      }

      const { levels, minSessionPrice } = await getActivePricingConfig(tx);

      if (data.experienceLevelOverrideId) {
        const overrideLevel = await tx.experiencePriceLevel.findUnique({
          where: { id: data.experienceLevelOverrideId },
        });
        if (!overrideLevel) {
          throw new ApiError(404, "Override experience level not found");
        }
      }

      const oldResolved = levelForTherapist(
        {
          verifiedYearsOfExperience: therapist.verifiedYearsOfExperience,
          experienceLevelOverride: therapist.experienceLevelOverride
            ? mapLevelRow(therapist.experienceLevelOverride)
            : null,
          experienceLevelOverrideId: therapist.experienceLevelOverrideId,
        },
        levels
      );

      const nextVerifiedYears =
        data.verifiedYearsOfExperience !== undefined
          ? data.verifiedYearsOfExperience
          : toNullableNumber(therapist.verifiedYearsOfExperience);

      const nextOverrideId =
        data.experienceLevelOverrideId !== undefined
          ? data.experienceLevelOverrideId
          : therapist.experienceLevelOverrideId;

      const nextIsExempt =
        data.isPriceCapExempt !== undefined ? data.isPriceCapExempt : therapist.isPriceCapExempt;

      const nextExemptReason =
        data.priceCapExemptReason !== undefined
          ? data.priceCapExemptReason
          : therapist.priceCapExemptReason;

      const newResolved = levelForTherapist(
        {
          verifiedYearsOfExperience: nextVerifiedYears,
          experienceLevelOverrideId: nextOverrideId,
        },
        levels
      );

      const oldPrice = toNullableNumber(therapist.sessionFee);
      let nextPrice = oldPrice;
      let priceAutoLowered = false;

      // Handle level change side effects (skip when exempt)
      if (!nextIsExempt && oldResolved && newResolved) {
        const oldCap = oldResolved.level.maxPrice;
        const newCap = newResolved.level.maxPrice;
        const therapistName =
          `${therapist.user.firstName} ${therapist.user.lastName}`.trim() || "Therapist";

        if (newCap > oldCap) {
          // Moving up: raise cap, do NOT change price, notify therapist
          pendingEmail = {
            to: therapist.user.email,
            subject: emailSubjects().therapistPriceLevelUp,
            html: therapistLevelIncreasedTemplate(
              therapistName,
              newResolved.level.name,
              formatRupees(newCap),
              oldPrice !== null ? formatRupees(oldPrice) : null
            ),
          };
        } else if (newCap < oldCap && oldPrice !== null && oldPrice > newCap) {
          // Moving down and current price is above new cap: lower to new cap and notify
          nextPrice = newCap;
          priceAutoLowered = true;
          pendingEmail = {
            to: therapist.user.email,
            subject: emailSubjects().therapistPriceLevelDown,
            html: therapistLevelDecreasedPriceAdjustedTemplate(
              therapistName,
              newResolved.level.name,
              formatRupees(oldPrice),
              formatRupees(newCap)
            ),
          };
        }
      }

      const updateData: Prisma.TherapistProfileUpdateInput = {};

      if (data.verifiedYearsOfExperience !== undefined) {
        updateData.verifiedYearsOfExperience = data.verifiedYearsOfExperience;
        updateData.experienceVerifiedAt =
          data.verifiedYearsOfExperience !== null ? new Date() : null;
        updateData.experienceVerifiedById =
          data.verifiedYearsOfExperience !== null ? adminId : null;
      }

      if (data.experienceLevelOverrideId !== undefined) {
        updateData.experienceLevelOverride =
          data.experienceLevelOverrideId === null
            ? { disconnect: true }
            : { connect: { id: data.experienceLevelOverrideId } };
      }

      if (data.isPriceCapExempt !== undefined) {
        updateData.isPriceCapExempt = data.isPriceCapExempt;
      }

      if (data.priceCapExemptReason !== undefined) {
        updateData.priceCapExemptReason = data.priceCapExemptReason;
      }

      if (priceAutoLowered && nextPrice !== null) {
        updateData.sessionFee = nextPrice;
      }

      const updated = await tx.therapistProfile.update({
        where: { id: therapistId },
        data: updateData,
        select: {
          id: true,
          sessionFee: true,
          verifiedYearsOfExperience: true,
          experienceVerifiedAt: true,
          experienceVerifiedById: true,
          experienceLevelOverrideId: true,
          experienceLevelOverride: true,
          isPriceCapExempt: true,
          priceCapExemptReason: true,
        },
      });

      if (priceAutoLowered && nextPrice !== null) {
        await tx.therapistPriceChangeLog.create({
          data: {
            therapistId,
            oldPrice: oldPrice,
            newPrice: nextPrice,
            changedById: adminId,
            changedByRole: "ADMIN",
            reason: data.reason || "admin_level_change_cap",
            metadata: {
              oldLevel: oldResolved?.level.name ?? null,
              oldCap: oldResolved?.level.maxPrice ?? null,
              newLevel: newResolved?.level.name ?? null,
              newCap: newResolved?.level.maxPrice ?? null,
              verifiedYearsOfExperience: nextVerifiedYears,
              isAdminOverride: newResolved?.isAdminOverride ?? false,
            },
          },
        });
      }

      const pricing = buildTherapistPricingInfo(
        {
          id: updated.id,
          verifiedYearsOfExperience: updated.verifiedYearsOfExperience,
          experienceLevelOverride: updated.experienceLevelOverride
            ? mapLevelRow(updated.experienceLevelOverride)
            : null,
          experienceLevelOverrideId: updated.experienceLevelOverrideId,
          sessionFee: updated.sessionFee,
          isPriceCapExempt: updated.isPriceCapExempt,
          priceCapExemptReason: updated.priceCapExemptReason,
        },
        levels,
        minSessionPrice
      );

      return {
        therapist: {
          id: updated.id,
          sessionFee: toNullableNumber(updated.sessionFee),
          verifiedYearsOfExperience: toNullableNumber(updated.verifiedYearsOfExperience),
          experienceVerifiedAt: updated.experienceVerifiedAt,
          experienceLevelOverrideId: updated.experienceLevelOverrideId,
          isPriceCapExempt: updated.isPriceCapExempt,
          priceCapExemptReason: updated.priceCapExemptReason,
        },
        priceAutoLowered,
        oldPrice,
        newPrice: toNullableNumber(updated.sessionFee),
        pricing,
      };
    });

    if (pendingEmail) {
      await emailQueue.add("therapistPriceLevelChange", {
        to: pendingEmail.to,
        subject: pendingEmail.subject,
        html: pendingEmail.html,
        sender: emailFromAddress().infoEmail,
      });
    }

    return result;
  },

  async updateTherapistPrice(
    therapistId: string,
    data: AdminUpdateTherapistPriceDTO,
    adminId: string
  ) {
    return prisma.$transaction(async (tx) => {
      const therapist = await tx.therapistProfile.findUnique({
        where: { id: therapistId },
        include: { experienceLevelOverride: true },
      });

      if (!therapist) {
        throw new ApiError(404, "Therapist profile not found");
      }

      const { levels, minSessionPrice } = await getActivePricingConfig(tx);

      let validatedPrice: number;
      let note: string | null = null;
      let levelName: string | null = null;
      let cap: number | null = null;

      if (therapist.isPriceCapExempt) {
        const parsed = toNullableNumber(data.sessionFee);
        if (parsed === null || parsed < 0) {
          throw new ApiError(400, "Please enter a valid session price.");
        }
        validatedPrice = parsed;
      } else {
        const validation = validatePrice({
          therapist: {
            id: therapist.id,
            verifiedYearsOfExperience: therapist.verifiedYearsOfExperience,
            experienceLevelOverride: therapist.experienceLevelOverride
              ? mapLevelRow(therapist.experienceLevelOverride)
              : null,
            experienceLevelOverrideId: therapist.experienceLevelOverrideId,
            isPriceCapExempt: therapist.isPriceCapExempt,
          },
          price: data.sessionFee,
          levels,
          minSessionPrice,
        });

        if (isPriceValidationFailure(validation)) {
          throw new ApiError(400, validation.message);
        }

        validatedPrice = validation.price;
        note = validation.note;
        levelName = validation.level.name;
        cap = validation.level.maxPrice;
      }

      const oldPrice = toNullableNumber(therapist.sessionFee);

      const updated = await tx.therapistProfile.update({
        where: { id: therapistId },
        data: { sessionFee: validatedPrice },
        select: {
          id: true,
          sessionFee: true,
          verifiedYearsOfExperience: true,
          experienceLevelOverrideId: true,
          experienceLevelOverride: true,
          isPriceCapExempt: true,
          priceCapExemptReason: true,
        },
      });

      if (oldPrice !== validatedPrice) {
        await tx.therapistPriceChangeLog.create({
          data: {
            therapistId,
            oldPrice,
            newPrice: validatedPrice,
            changedById: adminId,
            changedByRole: "ADMIN",
            reason: data.reason || "admin_update",
            metadata: {
              level: levelName,
              cap,
              verifiedYearsOfExperience: toNullableNumber(therapist.verifiedYearsOfExperience),
              isPriceCapExempt: therapist.isPriceCapExempt,
            },
          },
        });
      }

      const pricing = buildTherapistPricingInfo(
        {
          id: updated.id,
          verifiedYearsOfExperience: updated.verifiedYearsOfExperience,
          experienceLevelOverride: updated.experienceLevelOverride
            ? mapLevelRow(updated.experienceLevelOverride)
            : null,
          experienceLevelOverrideId: updated.experienceLevelOverrideId,
          sessionFee: updated.sessionFee,
          isPriceCapExempt: updated.isPriceCapExempt,
          priceCapExemptReason: updated.priceCapExemptReason,
        },
        levels,
        minSessionPrice
      );

      return {
        therapistId: updated.id,
        oldPrice,
        newPrice: validatedPrice,
        note,
        pricing,
      };
    });
  },

  async bulkUpdateTherapistPrices(data: BulkPriceImportDTO, adminId: string) {
    const accepted: Array<{
      therapistId: string;
      oldPrice: number | null;
      newPrice: number;
      note: string | null;
    }> = [];
    const rejected: Array<{
      therapistId: string;
      sessionFee: unknown;
      code: string;
      message: string;
    }> = [];

    const { levels, minSessionPrice } = await getActivePricingConfig();

    for (const item of data.items) {
      try {
        const res = await prisma.$transaction(async (tx) => {
          const therapist = await tx.therapistProfile.findUnique({
            where: { id: item.therapistId },
            include: { experienceLevelOverride: true },
          });

          if (!therapist) {
            return {
              rejected: {
                therapistId: item.therapistId,
                sessionFee: item.sessionFee,
                code: "NOT_FOUND",
                message: "Therapist profile not found",
              },
            };
          }

          let nextPrice: number;
          let note: string | null = null;
          let levelName: string | null = null;
          let cap: number | null = null;

          if (therapist.isPriceCapExempt) {
            const parsed = toNullableNumber(item.sessionFee);
            if (parsed === null || parsed < 0) {
              return {
                rejected: {
                  therapistId: item.therapistId,
                  sessionFee: item.sessionFee,
                  code: "INVALID_PRICE",
                  message: "Please enter a valid session price.",
                },
              };
            }
            nextPrice = parsed;
          } else {
            const validation = validatePrice({
              therapist: {
                id: therapist.id,
                verifiedYearsOfExperience: therapist.verifiedYearsOfExperience,
                experienceLevelOverride: therapist.experienceLevelOverride
                  ? mapLevelRow(therapist.experienceLevelOverride)
                  : null,
                experienceLevelOverrideId: therapist.experienceLevelOverrideId,
                isPriceCapExempt: therapist.isPriceCapExempt,
              },
              price: item.sessionFee,
              levels,
              minSessionPrice,
            });

            if (isPriceValidationFailure(validation)) {
              return {
                rejected: {
                  therapistId: item.therapistId,
                  sessionFee: item.sessionFee,
                  code: validation.code,
                  message: validation.message,
                },
              };
            }

            nextPrice = validation.price;
            note = validation.note;
            levelName = validation.level.name;
            cap = validation.level.maxPrice;
          }

          const oldPrice = toNullableNumber(therapist.sessionFee);

          await tx.therapistProfile.update({
            where: { id: item.therapistId },
            data: { sessionFee: nextPrice },
          });

          if (oldPrice !== nextPrice) {
            await tx.therapistPriceChangeLog.create({
              data: {
                therapistId: item.therapistId,
                oldPrice,
                newPrice: nextPrice,
                changedById: adminId,
                changedByRole: "ADMIN",
                reason: item.reason || data.reason || "bulk_import",
                metadata: {
                  level: levelName,
                  cap,
                  verifiedYearsOfExperience: toNullableNumber(therapist.verifiedYearsOfExperience),
                  isPriceCapExempt: therapist.isPriceCapExempt,
                },
              },
            });
          }

          return {
            accepted: {
              therapistId: item.therapistId,
              oldPrice,
              newPrice: nextPrice,
              note,
            },
          };
        });

        if ("accepted" in res && res.accepted) {
          accepted.push(res.accepted);
        } else if ("rejected" in res && res.rejected) {
          rejected.push(res.rejected);
        }
      } catch (err: any) {
        rejected.push({
          therapistId: item.therapistId,
          sessionFee: item.sessionFee,
          code: "ERROR",
          message: err?.message || "Failed to update therapist price",
        });
      }
    }

    return {
      total: data.items.length,
      acceptedCount: accepted.length,
      rejectedCount: rejected.length,
      accepted,
      rejected,
    };
  },

  async getTherapistPriceLogs(therapistId: string, page = 1, limit = 20) {
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      prisma.therapistPriceChangeLog.findMany({
        where: { therapistId },
        orderBy: { createdAt: "desc" },
        skip,
        take: safeLimit,
      }),
      prisma.therapistPriceChangeLog.count({ where: { therapistId } }),
    ]);

    return {
      items: items.map((row) => ({
        id: row.id,
        therapistId: row.therapistId,
        oldPrice: toNullableNumber(row.oldPrice),
        newPrice: Number(row.newPrice),
        changedById: row.changedById,
        changedByRole: row.changedByRole,
        reason: row.reason,
        metadata: row.metadata,
        createdAt: row.createdAt,
      })),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  },
};
