import ApiError from "../../../shared/utils/ApiError";
import { TherapistProfileUpdatDTO, TherapistRegisterDTO } from "./therapist.dto";
import { prisma } from "../../../infrastructure/prisma/client";
import { Prisma } from "@prisma/client";
import {
  registrationTemplate,
  therapistResubmissionTemplate,
} from "../../../shared/email-templates/therapist";
import slugify from "slugify";
import { emailFromAddress, emailSubjects } from "../../../shared/config/email.config";
import { emailQueue } from "../../../infrastructure/queues";
import {
  decryptStringGCM,
  encryptStringGCM,
  normalizeVpa,
  sha256Hex,
} from "../../../shared/lib/crypto";
import { clientHomeworkAssignedTemplate } from "../../../shared/email-templates/booking";
import {
  adminTherapistProfileSubmissionTemplate,
  adminTherapistResubmissionTemplate,
} from "../../../shared/email-templates/admin";
import { aiService, formatAiSummaryAsBullets } from "../ai/ai.service";
import { getActivePricingConfig, mapLevelRow } from "../admin/pricing/pricing.service";
import {
  buildTherapistPricingInfo,
  isPriceValidationFailure,
  toNullableNumber,
  validatePrice,
} from "../../../shared/lib/pricing";

export const normalizeOptionalLicenseNumber = (value: string | null | undefined): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const therapistService = {
  async register(
    userId: string,
    data: TherapistRegisterDTO,
    userEmail: string,
    userName: string,
    lastName: string
  ) {
    try {
      const {
        professionalTitle,
        highestQualification,
        graduationYear,
        licenseNumber,
        licensingAuthority,
        yearOfExperience,
        languageSpoken,
        currentWorkspace,
        practiceType,
        sessionFee,
        currency,
        about,
        successStories,
        categories,
        subCategories,
        geniuneDocumentConsent,
        ethicalAndConfidentialityConsent,
        serviceAndPrivacyPolicyConsent,
        addressProof,
        degreeCert,
        governmentId,
        registrationCert,
        profilePhoto,
      } = data;

      // check if profile already exists
      const existing = await prisma.therapistProfile.findUnique({ where: { userId } });
      if (existing) throw new ApiError(409, "Therapist profile already exists for this user");

      // Server-side price validation on onboarding: experience is unverified at registration
      if (sessionFee !== undefined && sessionFee !== null && String(sessionFee).trim() !== "") {
        const { levels, minSessionPrice } = await getActivePricingConfig();
        const validation = validatePrice({
          therapist: { verifiedYearsOfExperience: null },
          price: sessionFee,
          levels,
          minSessionPrice,
        });
        if (isPriceValidationFailure(validation)) {
          throw new ApiError(400, validation.message);
        }
      }

      const created = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        // Validate categories and subCategories existence (accept DB UUIDs or curated slugs, deduplicated)
        const uniqueCategories = categories?.length ? Array.from(new Set(categories)) : [];
        const uniqueSubCategories = subCategories?.length ? Array.from(new Set(subCategories)) : [];

        let resolvedCategoryIds: string[] = [];
        if (uniqueCategories.length) {
          const existingCats = await tx.category.findMany({
            where: {
              OR: [{ id: { in: uniqueCategories } }, { slug: { in: uniqueCategories } }],
            },
            select: { id: true, slug: true },
          });
          const catMap = new Map<string, string>();
          for (const cat of existingCats) {
            catMap.set(cat.id, cat.id);
            if (cat.slug) catMap.set(cat.slug, cat.id);
          }
          const missingIds = uniqueCategories.filter((val) => !catMap.has(val));
          if (missingIds.length) {
            throw new ApiError(400, `One or more categories not found: ${missingIds.join(", ")}`);
          }
          resolvedCategoryIds = Array.from(
            new Set(uniqueCategories.map((val) => catMap.get(val)!))
          );
        }

        let resolvedSubCategoryIds: string[] = [];
        if (uniqueSubCategories.length) {
          const existingSubs = await tx.subCategory.findMany({
            where: {
              OR: [{ id: { in: uniqueSubCategories } }, { slug: { in: uniqueSubCategories } }],
            },
            select: { id: true, slug: true },
          });
          const subMap = new Map<string, string>();
          for (const sub of existingSubs) {
            subMap.set(sub.id, sub.id);
            if (sub.slug) subMap.set(sub.slug, sub.id);
          }
          const missingIds = uniqueSubCategories.filter((val) => !subMap.has(val));
          if (missingIds.length) {
            throw new ApiError(
              400,
              `One or more subcategories not found: ${missingIds.join(", ")}`
            );
          }
          resolvedSubCategoryIds = Array.from(
            new Set(uniqueSubCategories.map((val) => subMap.get(val)!))
          );
        }

        const baseSlug = slugify(`${userName}-${lastName}`, { lower: true });
        let slug = baseSlug;
        let counter = 1;

        // ensure uniqueness
        while (await prisma.therapistProfile.findUnique({ where: { slug } })) {
          slug = `${baseSlug}-${counter++}`;
        }

        // ✅ Create therapist profile
        const profile = await tx.therapistProfile.create({
          data: {
            userId,
            professionalTitle,
            highestQualification,
            graduationYear,
            licenseNumber: normalizeOptionalLicenseNumber(licenseNumber),
            licensingAuthority: normalizeOptionalLicenseNumber(licensingAuthority),
            yearOfExperience,
            languageSpoken,
            currentWorkspace,
            practiceType,
            sessionFee,
            currency,
            registrationCert,
            degreeCert,
            governmentId,
            addressProof,
            about,
            successStories,
            geniuneDocumentConsent,
            ethicalAndConfidentialityConsent,
            serviceAndPrivacyPolicyConsent,
            // relationships
            categories: resolvedCategoryIds.length
              ? { connect: resolvedCategoryIds.map((id) => ({ id })) }
              : undefined,
            subCategories: resolvedSubCategoryIds.length
              ? { connect: resolvedSubCategoryIds.map((id) => ({ id })) }
              : undefined,
            slug,
          },
          include: {
            categories: true,
            subCategories: true,
          },
        });

        if (profilePhoto) {
          await tx.user.update({
            where: { id: userId },
            data: { profilePhoto },
          });
        }
        await emailQueue.add("therapistRegistration", {
          to: userEmail,
          subject: emailSubjects().therapistRegisterationRecieved,
          html: registrationTemplate(userName),
          sender: emailFromAddress().onboarding,
        });

        await emailQueue.add("therapistRegistrationAdmin", {
          to: "admin@catalystcare.in",
          subject: emailSubjects().therapistProfileSubmissionAdmin,
          html: adminTherapistProfileSubmissionTemplate(userName, userEmail),
          sender: emailFromAddress().infoEmail,
        });

        return profile;
      });

      return created;
    } catch (error: any) {
      // Prisma unique constraint handling
      if (error?.code === "P2002") {
        throw new ApiError(409, "A therapist profile already exists (unique constraint)");
      }
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  async profile(therapistId: string) {
    try {
      const profile = await prisma.therapistProfile.findUnique({
        where: { id: therapistId },
        include: {
          categories: true,
          subCategories: true,
          experienceLevelOverride: true,
          user: {
            select: {
              profilePhoto: true,
            },
          },
        },
      });

      if (!profile) throw new ApiError(404, "Therapist Profile not found");

      const { levels, minSessionPrice } = await getActivePricingConfig();
      const pricing = buildTherapistPricingInfo(
        {
          id: profile.id,
          verifiedYearsOfExperience: profile.verifiedYearsOfExperience,
          experienceLevelOverride: profile.experienceLevelOverride
            ? mapLevelRow(profile.experienceLevelOverride)
            : null,
          experienceLevelOverrideId: profile.experienceLevelOverrideId,
          sessionFee: profile.sessionFee,
          isPriceCapExempt: profile.isPriceCapExempt,
          priceCapExemptReason: profile.priceCapExemptReason,
        },
        levels,
        minSessionPrice
      );

      return { ...profile, pricing };
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  async getPricingInfo(therapistId: string) {
    try {
      const profile = await prisma.therapistProfile.findUnique({
        where: { id: therapistId },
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

      if (!profile) throw new ApiError(404, "Therapist Profile not found");

      const { levels, minSessionPrice } = await getActivePricingConfig();
      return buildTherapistPricingInfo(
        {
          id: profile.id,
          verifiedYearsOfExperience: profile.verifiedYearsOfExperience,
          experienceLevelOverride: profile.experienceLevelOverride
            ? mapLevelRow(profile.experienceLevelOverride)
            : null,
          experienceLevelOverrideId: profile.experienceLevelOverrideId,
          sessionFee: profile.sessionFee,
          isPriceCapExempt: profile.isPriceCapExempt,
          priceCapExemptReason: profile.priceCapExemptReason,
        },
        levels,
        minSessionPrice
      );
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  async fetchBookings(therapistId: string) {
    try {
      const bookings = await prisma.booking.findMany({
        where: {
          therapistId: therapistId,
          paymentStatus: "CAPTURED",
          status: { in: ["CONFIRMED", "CANCELLED"] },
        },
        include: {
          client: {
            select: {
              id: true,
              userId: true,
              ageGroup: true,
              genderIdentity: true,
              occupation: true,
              seekingSupportFor: true,
              relationShipStatus: true,
              aiSummary: true,
              aiSummaryUpdatedAt: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                  email: true,
                  mobileNumber: true,
                },
              },
            },
          },
          sessionNote: true,
        },
        orderBy: {
          updatedAt: "desc",
        },
      });

      const userIds = [...new Set(bookings.map((b) => b.client.userId))];
      const assessments = await prisma.clientAssesment.findMany({
        where: { userId: { in: userIds } },
        orderBy: { createdAt: "desc" },
      });

      const latestAssessmentMap = new Map<string, any>();
      for (const assessment of assessments) {
        if (!latestAssessmentMap.has(assessment.userId)) {
          latestAssessmentMap.set(assessment.userId, assessment);
        }
      }

      return bookings.map((booking) => {
        const permission = therapistBookingPermission(
          booking.startDateTime,
          booking.endDateTime,
          booking.hasTherapistRescheduledEarlier,
          booking.rescheduleStatus
        );

        const today = new Date();
        const bookingDate = new Date(booking.startDateTime);

        const isSameDay =
          today.getFullYear() === bookingDate.getFullYear() &&
          today.getMonth() === bookingDate.getMonth() &&
          today.getDate() === bookingDate.getDate();

        const latestAssessment = latestAssessmentMap.get(booking.client.userId) || null;

        return {
          id: booking.id,
          status: booking.status,
          startDateTime: booking.startDateTime,
          endDateTime: booking.endDateTime,
          sessionNote: booking.sessionNote || null,
          clientMessage: booking.sessionNotes || null,
          message: booking.sessionNotes || null,
          homework: booking.homework || null,
          meetingLink: isSameDay && booking.status !== "CANCELLED" ? booking.meetingLink : null,
          canJoinSession: isSameDay && booking.status !== "CANCELLED",
          canReschedule: permission.canReschedule && booking.status !== "CANCELLED",
          rescheduleStatus: permission.rescheduleStatus,
          isCancelled: booking.status === "CANCELLED",
          cancellationReason: booking.cancellationReason,
          client: {
            id: booking.client.id,
            user: booking.client.user,
            ageGroup: booking.client.ageGroup,
            genderIdentity: booking.client.genderIdentity,
            occupation: booking.client.occupation,
            seekingSupportFor: booking.client.seekingSupportFor,
            relationShipStatus: booking.client.relationShipStatus,
            aiSummary: formatAiSummaryAsBullets(booking.client.aiSummary),
            aiSummaryUpdatedAt: booking.client.aiSummaryUpdatedAt,
            latestAssessment,
          },
        };
      });
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  async setTherapistUpiVpa(therapistId: string, vpaRaw: string) {
    try {
      const normalized = normalizeVpa(vpaRaw);
      const keyVersion = 1;
      const { ciphertext, iv, tag } = encryptStringGCM(normalized, keyVersion);
      const vpaHash = sha256Hex(normalized);

      const therapist = await prisma.therapistProfile.update({
        where: { id: therapistId },
        data: {
          upiVpaEnc: ciphertext,
          upiVpaIv: iv,
          upiVpaTag: tag,
          upiVpaHash: vpaHash,
          keyVersion,
        },
      });

      return therapist;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  async fetchTherapistMaskedVpa(therapistId: string) {
    try {
      const t = await prisma.therapistProfile.findUnique({
        where: { id: therapistId },
        select: { upiVpaEnc: true, upiVpaIv: true, upiVpaTag: true, keyVersion: true },
      });

      if (!t) return null;

      if (!t.upiVpaEnc || !t.upiVpaIv || !t.upiVpaTag || !t.keyVersion) {
        return null; // or: return "UPI not added"
      }

      const vpa = decryptStringGCM(
        Buffer.from(t.upiVpaEnc),
        Buffer.from(t.upiVpaIv),
        Buffer.from(t.upiVpaTag),
        t.keyVersion
      );

      const [user, handle] = vpa.split("@");
      const masked = `${user[0] ?? ""}${"*".repeat(Math.max(0, user.length - 1))}@${handle}`;

      return masked;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);

      throw error;
    }
  },
  async therapistBillingDashboard(therapistId: string) {
    try {
      // const { filterType, page = 1, limit = 10 } = params;

      // const dateRange = getDateRange(filterType);

      //  const dateFilter = dateRange
      //   ? { gte: dateRange.start, lte: dateRange.end }
      //   : undefined;

      const [aggregates, totalClients, patientWise] = await Promise.all([
        // Combined aggregate query (2 queries → 1 query)
        prisma.payment.aggregate({
          _sum: {
            payoutAmountPaise: true,
            amountPaise: true,
          },
          where: {
            status: "CAPTURED",
            bookingType: "SINGLE",
            booking: {
              therapistId,
              status: "CONFIRMED",
            },
          },
        }),

        // Count clients
        prisma.payment.count({
          where: {
            status: "CAPTURED",
            bookingType: "SINGLE",
            booking: {
              therapistId,
              status: "CONFIRMED",
            },
          },
        }),

        // Patient wise list
        prisma.booking.findMany({
          where: {
            therapistId,
            status: "CONFIRMED",
            bookingType: "SINGLE",
            payment: { status: "CAPTURED", bookingType: "SINGLE" },
          },
          select: {
            client: {
              select: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                    profilePhoto: true,
                  },
                },
              },
            },
            payment: {
              select: {
                amountPaise: true,
                payoutAmountPaise: true,
                gatewayFeePaise: true,
                platformFeePaise: true,
                gatewayPercent: true,
                platformPercent: true,
                updatedAt: true,
              },
            },
            slot: {
              select: {
                startDateTime: true,
                endDateTime: true,
              },
            },
          },
          orderBy: {
            payment: { updatedAt: "desc" },
          },
        }),
      ]);

      // Convert paise → rupees
      const format = (p: number | null | undefined) => (p ?? 0) / 100;

      const formattedPatientWise = patientWise.map((p: (typeof patientWise)[number]) => ({
        ...p,
        payment: {
          gatewayPercent: p.payment?.gatewayPercent,
          platformPercent: p.payment?.platformPercent,
          paymentDate: p.payment?.updatedAt,
          amount: format(p.payment?.amountPaise),
          payoutAmount: format(p.payment?.payoutAmountPaise),
          gatewayFee: format(p.payment?.gatewayFeePaise),
          platformFee: format(p.payment?.platformFeePaise),
        },
      }));

      return {
        netEarnings: format(aggregates._sum.payoutAmountPaise),
        totalRevenue: format(aggregates._sum.amountPaise),
        totalClients,
        totalSessionCompleted: 0, // you can compute later if needed
        patientWise: formattedPatientWise,
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw new ApiError(error.statusCode, error.message);
      }
      throw error;
    }
  },
  async updateTherapistProfile(therapistId: string, data: TherapistProfileUpdatDTO) {
    try {
      const profile = await prisma.therapistProfile.findUnique({
        where: { id: therapistId },
        select: {
          id: true,
          userId: true,
          status: true,
          sessionFee: true,
          verifiedYearsOfExperience: true,
          experienceLevelOverrideId: true,
          experienceLevelOverride: true,
          isPriceCapExempt: true,
          priceCapExemptReason: true,
        },
      });

      if (!profile) {
        throw new ApiError(404, "Therapist profile not found");
      }

      if (profile.status === "PENDING") {
        throw new ApiError(403, "Profile is under review and cannot be edited");
      }

      const oldPrice = toNullableNumber(profile.sessionFee);
      const feeProvided = data.sessionFee !== undefined;
      const incomingPrice = feeProvided ? toNullableNumber(data.sessionFee) : oldPrice;
      const isPriceChanging = feeProvided && incomingPrice !== oldPrice;

      let validatedPrice: number | null | undefined = undefined;
      let priceNote: string | null = null;
      let priceLogMeta: Prisma.InputJsonValue | undefined = undefined;

      const { levels, minSessionPrice } = await getActivePricingConfig();

      if (isPriceChanging) {
        if (data.sessionFee === null) {
          validatedPrice = null;
        } else if (profile.isPriceCapExempt) {
          if (incomingPrice === null || incomingPrice < 0) {
            throw new ApiError(400, "Please enter a valid session price.");
          }
          validatedPrice = incomingPrice;
          priceLogMeta = { isPriceCapExempt: true };
        } else {
          const validation = validatePrice({
            therapist: {
              id: profile.id,
              verifiedYearsOfExperience: profile.verifiedYearsOfExperience,
              experienceLevelOverride: profile.experienceLevelOverride
                ? mapLevelRow(profile.experienceLevelOverride)
                : null,
              experienceLevelOverrideId: profile.experienceLevelOverrideId,
              isPriceCapExempt: profile.isPriceCapExempt,
            },
            price: data.sessionFee,
            levels,
            minSessionPrice,
          });

          if (isPriceValidationFailure(validation)) {
            throw new ApiError(400, validation.message);
          }

          validatedPrice = validation.price;
          priceNote = validation.note;
          priceLogMeta = {
            level: validation.level.name,
            cap: validation.level.maxPrice,
            verifiedYearsOfExperience: toNullableNumber(profile.verifiedYearsOfExperience),
            belowSuggestedRange: validation.belowSuggestedRange,
          };
        }
      }

      let resubmissionUser: { firstName: string; lastName: string; email: string } | null = null;

      const updatedProfile = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const uniqueCategories = data.categories ? Array.from(new Set(data.categories)) : undefined;
        const uniqueSubCategories = data.subCategories
          ? Array.from(new Set(data.subCategories))
          : undefined;

        // Validate categories (accept DB UUIDs or curated slugs)
        let resolvedCategoryIds: string[] | undefined;
        if (uniqueCategories) {
          resolvedCategoryIds = [];
          if (uniqueCategories.length) {
            const existingCats = await tx.category.findMany({
              where: {
                OR: [{ id: { in: uniqueCategories } }, { slug: { in: uniqueCategories } }],
              },
              select: { id: true, slug: true },
            });
            const catMap = new Map<string, string>();
            for (const cat of existingCats) {
              catMap.set(cat.id, cat.id);
              if (cat.slug) catMap.set(cat.slug, cat.id);
            }
            const missingIds = uniqueCategories.filter((val) => !catMap.has(val));
            if (missingIds.length) {
              throw new ApiError(400, `Invalid categories provided: ${missingIds.join(", ")}`);
            }
            resolvedCategoryIds = Array.from(
              new Set(uniqueCategories.map((val) => catMap.get(val)!))
            );
          }
        }

        // Validate subcategories (accept DB UUIDs or curated slugs)
        let resolvedSubCategoryIds: string[] | undefined;
        if (uniqueSubCategories) {
          resolvedSubCategoryIds = [];
          if (uniqueSubCategories.length) {
            const existingSubs = await tx.subCategory.findMany({
              where: {
                OR: [{ id: { in: uniqueSubCategories } }, { slug: { in: uniqueSubCategories } }],
              },
              select: { id: true, slug: true },
            });
            const subMap = new Map<string, string>();
            for (const sub of existingSubs) {
              subMap.set(sub.id, sub.id);
              if (sub.slug) subMap.set(sub.slug, sub.id);
            }
            const missingIds = uniqueSubCategories.filter((val) => !subMap.has(val));
            if (missingIds.length) {
              throw new ApiError(400, `Invalid subcategories provided: ${missingIds.join(", ")}`);
            }
            resolvedSubCategoryIds = Array.from(
              new Set(uniqueSubCategories.map((val) => subMap.get(val)!))
            );
          }
        }

        const updated = await tx.therapistProfile.update({
          where: { id: therapistId },
          data: {
            professionalTitle: data.professionalTitle,
            highestQualification: data.highestQualification,
            graduationYear: data.graduationYear,
            licenseNumber:
              data.licenseNumber !== undefined
                ? normalizeOptionalLicenseNumber(data.licenseNumber)
                : undefined,
            licensingAuthority:
              data.licensingAuthority !== undefined
                ? normalizeOptionalLicenseNumber(data.licensingAuthority)
                : undefined,
            yearOfExperience: data.yearOfExperience,
            languageSpoken: data.languageSpoken,
            currentWorkspace: data.currentWorkspace,
            practiceType: data.practiceType,
            sessionFee: validatedPrice !== undefined ? validatedPrice : undefined,
            currency: data.currency,
            about: data.about,
            successStories: data.successStories,
            registrationCert: data.registrationCert,
            degreeCert: data.degreeCert,
            governmentId: data.governmentId,
            addressProof: data.addressProof,

            categories: resolvedCategoryIds
              ? { set: resolvedCategoryIds.map((id) => ({ id })) }
              : undefined,

            subCategories: resolvedSubCategoryIds
              ? { set: resolvedSubCategoryIds.map((id) => ({ id })) }
              : undefined,

            // 🔁 Important rule
            status: profile.status === "REJECTED" ? "PENDING" : profile.status,

            rejectionReason: profile.status === "REJECTED" ? null : undefined,
          },
          include: {
            categories: true,
            subCategories: true,
            experienceLevelOverride: true,
            user: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
                profilePhoto: true,
              },
            },
          },
        });

        if (isPriceChanging && validatedPrice !== undefined && validatedPrice !== null) {
          await tx.therapistPriceChangeLog.create({
            data: {
              therapistId,
              oldPrice,
              newPrice: validatedPrice,
              changedById: profile.userId,
              changedByRole: "THERAPIST",
              reason: "therapist_update",
              metadata: priceLogMeta,
            },
          });
        }

        if (updated.status === "PENDING") {
          resubmissionUser = updated.user;
        }

        return updated;
      });

      if (resubmissionUser) {
        await emailQueue.add("therapistProfileResubmission", {
          to: resubmissionUser.email,
          subject: emailSubjects().therapistProfileSubmissionAcknowledgement,
          html: therapistResubmissionTemplate(
            `${resubmissionUser.firstName} ${resubmissionUser.lastName}`
          ),
          sender: emailFromAddress().onboarding,
        });

        await emailQueue.add("therapistProfileResubmissionAdmin", {
          to: "admin@catalystcare.in",
          subject: emailSubjects().therapistProfileResubmissionAdmin,
          html: adminTherapistResubmissionTemplate(
            `${resubmissionUser.firstName} ${resubmissionUser.lastName}`,
            resubmissionUser.email
          ),
          sender: emailFromAddress().onboarding,
        });
      }

      const pricing = buildTherapistPricingInfo(
        {
          id: updatedProfile.id,
          verifiedYearsOfExperience: updatedProfile.verifiedYearsOfExperience,
          experienceLevelOverride: updatedProfile.experienceLevelOverride
            ? mapLevelRow(updatedProfile.experienceLevelOverride)
            : null,
          experienceLevelOverrideId: updatedProfile.experienceLevelOverrideId,
          sessionFee: updatedProfile.sessionFee,
          isPriceCapExempt: updatedProfile.isPriceCapExempt,
          priceCapExemptReason: updatedProfile.priceCapExemptReason,
        },
        levels,
        minSessionPrice
      );

      return { ...updatedProfile, pricing, priceNote };
    } catch (error) {
      if (error instanceof ApiError) {
        throw new ApiError(error.statusCode, error.message);
      }
      throw error;
    }
  },
  async pendingList(therapistId: string) {
    try {
      const now = new Date();
      const next15Min = new Date(now.getTime() + 15 * 60 * 1000);

      const pendingItems: any[] = [];

      /* ----------------------------------
       1. SINGLE SESSION (slot-based)
    ----------------------------------- */
      const singleBooking = await prisma.booking.findFirst({
        where: {
          therapistId,
          paymentStatus: "CAPTURED",
          status: "CONFIRMED",
          AND: [{ startDateTime: { lte: next15Min } }, { endDateTime: { gt: now } }],
        },
        include: {
          client: {
            select: {
              id: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
        },
        orderBy: { startDateTime: "asc" },
      });

      if (singleBooking) {
        const permission = therapistBookingPermission(
          singleBooking.startDateTime,
          singleBooking.endDateTime,
          singleBooking.hasTherapistRescheduledEarlier,
          singleBooking.rescheduleStatus
        );

        pendingItems.push({
          type: "SESSION",
          bookingType: "SINGLE",
          data: {
            bookingId: singleBooking.id,
            client: singleBooking.client,
            startDateTime: singleBooking.startDateTime,
            endDateTime: singleBooking.endDateTime,
            canJoinSession: permission.canJoinSession,
            canReschedule: permission.canReschedule,
            meetingLink: permission.canJoinSession ? singleBooking.meetingLink : null,
            isUpcoming: now < singleBooking.startDateTime,
          },
        });
      }

      /* ----------------------------------
       2. PROGRAM BOOKINGS (slot pending)
    ----------------------------------- */
      const programPurchases = await prisma.programPurchase.findMany({
        where: {
          therapistId,
          status: "ACTIVE",
          validTill: { gt: now },
        },
        include: {
          program: {
            select: { id: true, title: true },
          },
          programPlan: {
            select: {
              id: true,
              name: true,
              sessionsCount: true,
            },
          },
          client: {
            include: { user: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      for (const purchase of programPurchases) {
        const remainingSessions = purchase.totalSessions - purchase.usedSessions;

        if (remainingSessions <= 0) continue;

        pendingItems.push({
          type: "SESSION",
          bookingType: "PROGRAM",
          data: {
            programPurchaseId: purchase.id,

            program: {
              id: purchase.program.id,
              title: purchase.program.title,
            },

            plan: {
              id: purchase.programPlan.id,
              name: purchase.programPlan.name,
              totalSessions: purchase.totalSessions,
            },

            client: {
              id: purchase.client.id,
              name: purchase.client.user.firstName + " " + purchase.client.user.lastName,
            },

            usage: {
              totalSessions: purchase.totalSessions,
              usedSessions: purchase.usedSessions,
              remainingSessions,
            },

            validFrom: purchase.validFrom,
            validTill: purchase.validTill,

            canBookSlot: true,
            createdAt: purchase.createdAt,
          },
        });
      }

      return pendingItems;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  async therapistProgramBillingDashboard(therapistId: string) {
    try {
      // const { filterType, page = 1, limit = 10 } = params;

      // const dateRange = getDateRange(filterType);

      //  const dateFilter = dateRange
      //   ? { gte: dateRange.start, lte: dateRange.end }
      //   : undefined;

      const [aggregates, totalClients, patientWise] = await Promise.all([
        // Combined aggregate query (2 queries → 1 query)
        prisma.payment.aggregate({
          _sum: {
            payoutAmountPaise: true,
            amountPaise: true,
          },
          where: {
            status: "CAPTURED",
            bookingType: "PROGRAM",
            booking: {
              therapistId,
              status: "CONFIRMED",
            },
          },
        }),

        // Count clients
        prisma.payment.count({
          where: {
            status: "CAPTURED",
            bookingType: "PROGRAM",
            booking: {
              therapistId,
              status: "CONFIRMED",
            },
          },
        }),

        // Patient wise list
        prisma.programPurchase.findMany({
          where: {
            therapistId,
            payment: { status: "CAPTURED", bookingType: "PROGRAM" },
          },
          select: {
            totalSessions: true,
            validFrom: true,
            usedSessions: true,
            createdAt: true,
            client: {
              select: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                    profilePhoto: true,
                  },
                },
              },
            },
            payment: {
              select: {
                amountPaise: true,
                payoutAmountPaise: true,
                gatewayFeePaise: true,
                platformFeePaise: true,
                gatewayPercent: true,
                platformPercent: true,
                updatedAt: true,
              },
            },
          },
          orderBy: {
            payment: { updatedAt: "desc" },
          },
        }),
      ]);

      // Convert paise → rupees
      const format = (p: number | null | undefined) => (p ?? 0) / 100;

      const formattedPatientWise = patientWise.map((p: (typeof patientWise)[number]) => ({
        ...p,
        payment: {
          gatewayPercent: p.payment?.gatewayPercent,
          platformPercent: p.payment?.platformPercent,
          paymentDate: p.payment?.updatedAt,
          amount: format(p.payment?.amountPaise),
          payoutAmount: format(p.payment?.payoutAmountPaise),
          gatewayFee: format(p.payment?.gatewayFeePaise),
          platformFee: format(p.payment?.platformFeePaise),
        },
      }));

      return {
        netEarnings: format(aggregates._sum.payoutAmountPaise),
        totalRevenue: format(aggregates._sum.amountPaise),
        totalClients,
        totalSessionCompleted: 0, // you can compute later if needed
        patientWise: formattedPatientWise,
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw new ApiError(error.statusCode, error.message);
      }
      throw error;
    }
  },
  async assignHomework(therapistId: string, bookingId: string, homeworkDescription: string) {
    try {
      const booking = await prisma.booking.findFirst({
        where: {
          id: bookingId,
          therapistId,
          status: { in: ["CONFIRMED", "COMPLETED"] },
        },
        include: {
          client: {
            include: {
              user: true,
            },
          },
          therapist: {
            include: {
              user: true,
            },
          },
        },
      });

      if (!booking) {
        throw new ApiError(404, "Booking not found or not confirmed");
      }

      const updated = await prisma.booking.update({
        where: { id: bookingId },
        data: { homework: homeworkDescription },
      });

      const clientEmail = booking.client.user.email;
      const clientName = booking.client.user.firstName;
      const therapistName =
        `Dr. ${booking.therapist.user.firstName} ${booking.therapist.user.lastName}`.trim();

      await emailQueue.add("homeworkAssigned", {
        to: clientEmail,
        subject: emailSubjects(therapistName).homeworkAssigned,
        html: clientHomeworkAssignedTemplate(clientName, therapistName, homeworkDescription),
        sender: emailFromAddress().infoEmail,
      });

      return updated;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(500, (error as Error).message || "Failed to assign homework");
    }
  },
};

export const therapistBookingPermission = (
  startDateTime: Date,
  endDateTime: Date,
  hasTherapistRescheduledEarlier: boolean,
  rescheduleStatus: string
) => {
  const now = new Date();

  const start = new Date(startDateTime);
  const end = new Date(endDateTime);

  // 15 minutes before start
  const joinWindowStart = new Date(start.getTime() - 15 * 60 * 1000);

  const response = {
    canJoinSession: false,
    canReschedule: false,
    rescheduleStatus: bookingRescheduleStatus(rescheduleStatus),
  };

  // Can join only between (start - 15 mins) and end time
  if (now >= joinWindowStart && now <= end && rescheduleStatus !== "REQUESTED") {
    response.canJoinSession = true;
  }

  response.canReschedule = therapistReschedulePermission(
    startDateTime,
    hasTherapistRescheduledEarlier,
    rescheduleStatus
  );

  // Optional: reschedule allowed only BEFORE join window starts
  // if (now < joinWindowStart) {
  //   response.canReschedule = true;
  // }

  return response;
};

export const therapistReschedulePermission = (
  startDateTime: Date,
  hasTherapistRescheduledEarlier: boolean,
  rescheduleStatus: string
): boolean => {
  // Rule 1: only one reschedule allowed
  if (hasTherapistRescheduledEarlier) {
    return false;
  }

  const now = new Date();
  const diffInMs = startDateTime.getTime() - now.getTime();

  // Rule 2: must be more than 1 hour before session start
  const ONE_HOUR_IN_MS = 60 * 60 * 1000;

  return diffInMs > ONE_HOUR_IN_MS && rescheduleStatus !== "REQUESTED";
};

export const bookingRescheduleStatus = (rescheduleStatus: string) => {
  return {
    status: rescheduleStatus,
    message:
      rescheduleStatus === "REQUESTED"
        ? "Reschedule request is pending approval"
        : rescheduleStatus === "APPROVED"
          ? "Reschedule request has been approved by Admin"
          : rescheduleStatus === "REJECTED"
            ? "Reschedule request has been rejected by Admin"
            : "",
  };
};

export const getUpcoming7DaysTherapistBookings = async (therapistId: string) => {
  try {
    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const bookings = await prisma.booking.findMany({
      where: {
        therapistId,
        status: "CONFIRMED",
        isActive: true,
        startDateTime: {
          gte: now,
          lte: in7Days,
        },
      },
      include: {
        client: {
          select: {
            id: true,
            userId: true,
            ageGroup: true,
            genderIdentity: true,
            occupation: true,
            seekingSupportFor: true,
            relationShipStatus: true,
            aiSummary: true,
            aiSummaryUpdatedAt: true,
            user: {
              select: {
                firstName: true,
                lastName: true,
                profilePhoto: true,
                email: true,
                mobileNumber: true,
              },
            },
          },
        },
        slot: {
          select: {
            id: true,
            startDateTime: true,
            endDateTime: true,
          },
        },
        programPurchase: {
          select: {
            id: true,
            program: {
              select: {
                id: true,
                title: true,
              },
            },
            programPlan: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        sessionNote: true,
      },
      orderBy: {
        startDateTime: "asc",
      },
    });

    const userIds = [...new Set(bookings.map((b) => b.client.userId))];
    const assessments = await prisma.clientAssesment.findMany({
      where: { userId: { in: userIds } },
      orderBy: { createdAt: "desc" },
    });

    const latestAssessmentMap = new Map<string, any>();
    for (const assessment of assessments) {
      if (!latestAssessmentMap.has(assessment.userId)) {
        latestAssessmentMap.set(assessment.userId, assessment);
      }
    }

    return bookings.map((b) => {
      const permissions = therapistBookingPermission(
        b.startDateTime,
        b.endDateTime,
        b.hasTherapistRescheduledEarlier,
        b.rescheduleStatus || ""
      );

      const latestAssessment = latestAssessmentMap.get(b.client.userId) || null;

      return {
        id: b.id,
        bookingType: b.bookingType,
        startDateTime: b.startDateTime,
        endDateTime: b.endDateTime,
        sessionNote: b.sessionNote || null,
        clientMessage: b.sessionNotes || null,
        message: b.sessionNotes || null,
        meetingLink: permissions.canJoinSession ? b.meetingLink : null,
        actualMeetingLink: b.meetingLink,
        flags: {
          canJoin: permissions.canJoinSession,
          canReschedule: permissions.canReschedule,
          hasTherapistRescheduledEarlier: b.hasTherapistRescheduledEarlier,
          rescheduleStatus: permissions.rescheduleStatus,
        },
        client: {
          id: b.client.id,
          name: `${b.client.user.firstName} ${b.client.user.lastName}`.trim(),
          firstName: b.client.user.firstName,
          lastName: b.client.user.lastName,
          profilePhoto: b.client.user.profilePhoto,
          email: b.client.user.email,
          mobileNumber: b.client.user.mobileNumber,
          ageGroup: b.client.ageGroup,
          genderIdentity: b.client.genderIdentity,
          occupation: b.client.occupation,
          seekingSupportFor: b.client.seekingSupportFor,
          relationShipStatus: b.client.relationShipStatus,
          aiSummary: formatAiSummaryAsBullets(b.client.aiSummary),
          aiSummaryUpdatedAt: b.client.aiSummaryUpdatedAt,
          latestAssessment,
        },
        program: b.programPurchase
          ? {
              id: b.programPurchase.program.id,
              title: b.programPurchase.program.title,
              planName: b.programPurchase.programPlan.name,
            }
          : null,
        createdAt: b.createdAt,
        homework: b.homework || null,
      };
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      500,
      (error as Error).message || "Error fetching therapist upcoming bookings"
    );
  }
};

export const getBookingDetailsForTherapist = async (bookingId: string, therapistId: string) => {
  try {
    const booking = await prisma.booking.findFirst({
      where: {
        id: bookingId,
        therapistId,
        paymentStatus: "CAPTURED",
        isActive: true,
      },
      include: {
        client: {
          select: {
            id: true,
            userId: true,
            ageGroup: true,
            genderIdentity: true,
            occupation: true,
            seekingSupportFor: true,
            relationShipStatus: true,
            aiSummary: true,
            aiSummaryUpdatedAt: true,
            user: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
                mobileNumber: true,
                profilePhoto: true,
              },
            },
          },
        },
        slot: {
          select: {
            id: true,
            startDateTime: true,
            endDateTime: true,
          },
        },
        programPurchase: {
          select: {
            id: true,
            program: {
              select: {
                id: true,
                title: true,
              },
            },
            programPlan: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        sessionNote: true,
      },
    });

    if (!booking) {
      throw new ApiError(404, "Booking not found");
    }

    const latestAssessment = await prisma.clientAssesment.findFirst({
      where: { userId: booking.client.userId },
      orderBy: { createdAt: "desc" },
    });

    let aiSummary = booking.client.aiSummary;
    let aiSummaryUpdatedAt = booking.client.aiSummaryUpdatedAt;
    if (!aiSummary) {
      try {
        aiSummary = await aiService.refreshClientAiSummary(booking.client.id);
        aiSummaryUpdatedAt = new Date();
      } catch (err) {
        console.warn("Could not generate AI summary on the fly:", err);
      }
    }

    const permissions = therapistBookingPermission(
      booking.startDateTime,
      booking.endDateTime,
      booking.hasTherapistRescheduledEarlier,
      booking.rescheduleStatus || ""
    );

    return {
      id: booking.id,
      bookingType: booking.bookingType,
      status: booking.status,
      startDateTime: booking.startDateTime,
      endDateTime: booking.endDateTime,
      sessionNote: booking.sessionNote || null,
      clientMessage: booking.sessionNotes || null,
      message: booking.sessionNotes || null,
      meetingLink: permissions.canJoinSession ? booking.meetingLink : null,
      actualMeetingLink: booking.meetingLink,
      homework: booking.homework || null,
      flags: {
        canJoin: permissions.canJoinSession,
        canReschedule: permissions.canReschedule,
        hasTherapistRescheduledEarlier: booking.hasTherapistRescheduledEarlier,
        rescheduleStatus: permissions.rescheduleStatus,
      },
      client: {
        id: booking.client.id,
        name: `${booking.client.user.firstName} ${booking.client.user.lastName}`.trim(),
        firstName: booking.client.user.firstName,
        lastName: booking.client.user.lastName,
        email: booking.client.user.email,
        mobileNumber: booking.client.user.mobileNumber,
        profilePhoto: booking.client.user.profilePhoto,
        ageGroup: booking.client.ageGroup,
        genderIdentity: booking.client.genderIdentity,
        occupation: booking.client.occupation,
        seekingSupportFor: booking.client.seekingSupportFor,
        relationShipStatus: booking.client.relationShipStatus,
        aiSummary: formatAiSummaryAsBullets(aiSummary),
        aiSummaryUpdatedAt,
        latestAssessment,
      },
      program: booking.programPurchase
        ? {
            id: booking.programPurchase.program.id,
            title: booking.programPurchase.program.title,
            planName: booking.programPurchase.programPlan.name,
          }
        : null,
      createdAt: booking.createdAt,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500, (error as Error).message || "Error fetching booking details");
  }
};
