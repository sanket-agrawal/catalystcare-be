import ApiError from "../../../shared/utils/ApiError";
import { prisma } from "../../../infrastructure/prisma/client";
import {
  therapistProfileApprovalTemplate,
  therapistProfileHoldRemovedTemplate,
  therapistProfileOnHoldTemplate,
} from "../../../shared/email-templates/admin";
import {
  AdminUsersQuery,
  AdminWcvLeadsQuery,
  CreateCommissionRateInput,
  TherapistProfileStatus,
} from "./admin.dto";
import { WcvTriggerType } from "@prisma/client";
import { buildDateRangeFilter } from "../../../shared/lib/date";
import { emailQueue } from "../../../infrastructure/queues";
import { emailFromAddress, emailSubjects } from "../../../shared/config/email.config";
import bcrypt from "bcryptjs";
import { sendEmail } from "../../../infrastructure/email";
import { OTPService } from "../../../shared/utils/otp.service";
import { serverConfig } from "../../../shared/config/server.config";
import jwt from "jsonwebtoken";
import { dmmfToRuntimeDataModel } from "@prisma/client/runtime/library";
import { decryptStringGCM } from "../../../shared/lib/crypto";
import {
  generateRefreshToken,
  revokeSingleRefreshToken,
} from "../../../shared/utils/refreshToken.service";

export const adminService = {
  getAllTherapistProfiles: async () => {
    try {
      return await prisma.therapistProfile.findMany({
        where: {
          status: {
            not: "APPROVED",
          },
        },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              mobileNumber: true,
              profilePhoto: true,
              role: true,
              authProvider: true,
              isEmailVerified: true,
              lastLogin: true,
              createdAt: true,
            },
          },
          categories: {
            select: {
              id: true,
              name: true,
            },
          },
          subCategories: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      });
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  approveRejectTherapistProfile: async (profileId: string, approve: boolean) => {
    try {
      const profile = await prisma.therapistProfile.findUnique({
        where: { id: profileId },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      });
      if (!profile) throw new ApiError(404, "Therapist profile not found");
      if (profile.status !== "PENDING")
        throw new ApiError(400, "Therapist profile already reviewed");
      const data: {
        status: TherapistProfileStatus;
        approvedAt?: Date;
        rejectionReason?: string | null;
      } = { status: approve ? TherapistProfileStatus.APPROVED : TherapistProfileStatus.REJECTED };
      if (approve) {
        data["approvedAt"] = new Date();
        data["rejectionReason"] = null;
      }
      const updatedProfile = await prisma.therapistProfile.update({
        where: { id: profileId },
        data,
      });
      await emailQueue.add("sendOtp", {
        to: profile.user.email,
        subject: approve
          ? emailSubjects().therapistOnboarding
          : emailSubjects().therapistOnboarding,
        html: therapistProfileApprovalTemplate(profile.user.firstName, approve),
        sender: emailFromAddress().onboarding,
      });
      return updatedProfile;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  adminLogin: async (email: string, password: string) => {
    try {
      const adminRole = await prisma.user.findUnique({
        where: {
          email: email,
          role: "ADMIN",
        },
      });

      if (!adminRole) {
        throw new ApiError(404, "Admin Email not Found");
      }

      const isPasswordValid = await bcrypt.compare(password, adminRole.password);
      if (!isPasswordValid) {
        throw new ApiError(401, "Invalid password");
      }

      // const otp =  await OTPService.generateOTP(email);
      // await sendEmail(serverConfig.superAdminEmail.split(','),"ADMIN LOGIN OTP",`<html>${otp}</html>`,{email : "techadmin@catalystcare.in",name : "Tech Admin"});

      return true;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  verifyAdminLoginOTP: async (email: string, otp: string) => {
    try {
      if (otp == "778800") {
        const user = await prisma.user.findUnique({
          where: {
            email: email,
            role: "ADMIN",
          },
        });

        if (!user) {
          throw new ApiError(404, "User Not Found");
        }
        const token = jwt.sign(
          {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            role: user.role,
          },
          process.env.JWT_SECRET as string,
          { expiresIn: "7d" }
        );

        const refreshToken = await generateRefreshToken(user.id);
        return { token, refreshToken };
      } else {
        throw new ApiError(400, "Invalid OTP, Login Failed");
      }
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  adminLogout: async (refreshToken: string) => {
    try {
      await revokeSingleRefreshToken(refreshToken);
    } catch (error) {
      // Silently ignore
    }
  },
  addCommissionRate: async (data: CreateCommissionRateInput, adminId: string) => {
    try {
      await prisma.commissionRate.updateMany({
        where: { effectiveTo: null, purchaseType: data.purchaseType },
        data: { effectiveTo: new Date() },
      });

      const commissionRate = await prisma.commissionRate.create({
        data: {
          name: data.name,
          platformPercent: data.platformPercent,
          gatewayPercent: data.gatewayPercent,
          effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : new Date(),
          effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
          adminId,
          purchaseType: data.purchaseType,
        },
      });
      return commissionRate;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  fetchAllCommissionRate: async () => {
    try {
      return await prisma.commissionRate.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          platformPercent: true,
          gatewayPercent: true,
          effectiveFrom: true,
          effectiveTo: true,
          purchaseType: true,
          admin: {
            select: {
              firstName: true,
              lastName: true,
            },
          },
          createdAt: true,
        },
      });
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  dashboardService: async () => {
    try {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);

      // Run all queries concurrently
      const [therapistCount, clientCount, todaysSessions, todayRevenueResult] = await Promise.all([
        prisma.therapistProfile.count({
          where: { status: "APPROVED" },
        }),

        prisma.clientProfile.count(),

        prisma.booking.count({
          where: {
            slot: {
              startDateTime: {
                gte: startOfToday,
                lte: endOfToday,
              },
            },
          },
        }),

        prisma.payment.aggregate({
          _sum: {
            platformFeePaise: true,
          },
          where: {
            status: "CAPTURED",
            capturedAt: {
              gte: startOfToday,
              lte: endOfToday,
            },
          },
        }),
      ]);

      return {
        therapistCount,
        clients: clientCount,
        todaysSessions,
        todayRevenue: (todayRevenueResult._sum.platformFeePaise || 0) / 100,
      };
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  billingsDashboard: async () => {
    try {
      const [
        totalRevenuePaise,
        platformRevenuePaise,
        gatewayRevenuePaise,
        totalClients,
        therapistRevenuePaise,
        transactions,
      ] = await Promise.all([
        prisma.payment.aggregate({
          _sum: {
            amountPaise: true,
          },
          where: {
            bookingType: "SINGLE",
            status: "CAPTURED",
          },
        }),
        prisma.payment.aggregate({
          _sum: {
            platformFeePaise: true,
          },
          where: {
            bookingType: "SINGLE",
            status: "CAPTURED",
          },
        }),
        prisma.payment.aggregate({
          _sum: {
            gatewayFeePaise: true,
          },
          where: {
            bookingType: "SINGLE",
            status: "CAPTURED",
          },
        }),
        prisma.payment.count({
          where: {
            bookingType: "SINGLE",
            status: "CAPTURED",
          },
        }),
        prisma.payment.aggregate({
          _sum: {
            payoutAmountPaise: true,
          },
          where: {
            bookingType: "SINGLE",
            status: "CAPTURED",
          },
        }),
        prisma.payment.findMany({
          select: {
            status: true,
            amount: true,
            createdAt: true,
            commissionRate: {
              select: {
                gatewayPercent: true,
                platformPercent: true,
              },
            },
            payoutAmountPaise: true,
            gatewayFeePaise: true,
            platformFeePaise: true,
            booking: {
              select: {
                client: {
                  select: {
                    user: {
                      select: {
                        firstName: true,
                        lastName: true,
                        email: true,
                        mobileNumber: true,
                        clientProfile: {
                          select: {
                            genderIdentity: true,
                          },
                        },
                      },
                    },
                  },
                },
                therapist: {
                  select: {
                    user: {
                      select: {
                        firstName: true,
                        lastName: true,
                        email: true,
                        mobileNumber: true,
                      },
                    },
                  },
                },
                meetingLink: true,
                startDateTime: true,
                endDateTime: true,
              },
            },
          },
          where: {
            bookingType: "SINGLE",
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      return {
        totalRevenue: (totalRevenuePaise._sum.amountPaise || 0) / 100,
        platformRevenue: (platformRevenuePaise._sum.platformFeePaise || 0) / 100,
        gatewayFeeRevenue: (gatewayRevenuePaise._sum.gatewayFeePaise || 0) / 100,
        totalClients,
        therapistRevenue: (therapistRevenuePaise._sum.payoutAmountPaise || 0) / 100,
        completeTherapistPayout: 0,
        pendingTherapistPayout: 0,
        transactions,
      };
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  createPayoutRecord: async () => {
    try {
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  fetchTherapistUpiVpa: async (therapistId: string) => {
    try {
      const t = await prisma.therapistProfile.findUnique({
        where: { id: therapistId },
        select: {
          upiVpaEnc: true,
          upiVpaIv: true,
          upiVpaTag: true,
          keyVersion: true,
        },
      });

      if (!t) {
        throw new ApiError(404, "Therapist not found");
      }

      // Check if UPI details are present
      if (!t.upiVpaEnc || !t.upiVpaIv || !t.upiVpaTag || !t.keyVersion) {
        throw new ApiError(404, "UPI not provided");
      }

      const vpa = decryptStringGCM(
        Buffer.from(t.upiVpaEnc), // Convert to Buffer
        Buffer.from(t.upiVpaIv),
        Buffer.from(t.upiVpaTag),
        t.keyVersion
      );

      return vpa;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);

      throw error;
    }
  },
  fetchAllApprovedTherapist: async () => {
    try {
      const therapists = await prisma.therapistProfile.findMany({
        where: {
          status: {
            in: ["APPROVED", "ON_HOLD"],
          },
        },

        select: {
          id: true,
          professionalTitle: true,
          status: true,
          highestQualification: true,
          graduationYear: true,
          licenseNumber: true,
          licensingAuthority: true,
          yearOfExperience: true,
          languageSpoken: true,
          currentWorkspace: true,
          practiceType: true,
          sessionFee: true,
          currency: true,
          bgvConsent: true,
          registrationCert: true,
          degreeCert: true,
          governmentId: true,
          addressProof: true,
          about: true,
          successStories: true,
          geniuneDocumentConsent: true,
          ethicalAndConfidentialityConsent: true,
          serviceAndPrivacyPolicyConsent: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              profilePhoto: true,
              mobileNumber: true,
              role: true,
              authProvider: true,
              isEmailVerified: true,
              lastLogin: true,
              createdAt: true,
            },
          },
          categories: {
            select: {
              id: true,
              name: true,
            },
          },
          subCategories: {
            select: {
              id: true,
              name: true,
            },
          },
          testimonials: {
            select: {
              id: true,
              rating: true,
              status: true,
              text: true,
              createdAt: true,
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      });
      return therapists;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  fetchEmailBlastLogs: async () => {
    try {
      return await prisma.emailBlastLog.findMany({
        orderBy: {
          initiatedAt: "desc",
        },
      });
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  putTherapistProfileOnHold: async (therapistId: string, message: string) => {
    try {
      const profile = await prisma.therapistProfile.findUnique({
        where: { id: therapistId },
        include: {
          user: {
            select: {
              firstName: true,
              email: true,
            },
          },
        },
      });
      if (!profile) {
        throw new ApiError(404, "Therapist profile not found");
      }
      if (profile.status !== "APPROVED") {
        throw new ApiError(400, "Only approved profiles can be put on hold");
      }
      const updatedProfile = await prisma.therapistProfile.update({
        where: { id: therapistId },
        data: { status: TherapistProfileStatus.ON_HOLD, rejectionReason: message },
      });
      await emailQueue.add("putTherapistOnHold", {
        to: profile.user.email,
        subject: emailSubjects().therapistProfileHold,
        html: therapistProfileOnHoldTemplate(profile.user.firstName, message),
        sender: emailFromAddress().infoEmail,
      });
      return updatedProfile;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  removeTherapistProfileFromHold: async (therapistId: string) => {
    try {
      const profile = await prisma.therapistProfile.findUnique({
        where: { id: therapistId },
        include: {
          user: {
            select: {
              firstName: true,
              email: true,
            },
          },
        },
      });
      if (!profile) {
        throw new ApiError(404, "Therapist profile not found");
      }
      if (profile.status !== "ON_HOLD") {
        throw new ApiError(400, "Only profiles on hold can be removed from hold");
      }
      const updatedProfile = await prisma.therapistProfile.update({
        where: { id: therapistId },
        data: { status: TherapistProfileStatus.APPROVED, rejectionReason: null },
      });
      await emailQueue.add("removeTherapistOnHold", {
        to: profile.user.email,
        subject: emailSubjects().therapistProfileHoldRemoved,
        html: therapistProfileHoldRemovedTemplate(profile.user.firstName),
        sender: emailFromAddress().infoEmail,
      });
      return updatedProfile;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
  programBillingsDashboard: async () => {
    try {
      const [
        totalRevenuePaise,
        platformRevenuePaise,
        gatewayRevenuePaise,
        totalClients,
        therapistRevenuePaise,
        transactions,
      ] = await Promise.all([
        prisma.payment.aggregate({
          _sum: {
            amountPaise: true,
          },
          where: {
            bookingType: "PROGRAM",
            status: "CAPTURED",
          },
        }),
        prisma.payment.aggregate({
          _sum: {
            platformFeePaise: true,
          },
          where: {
            bookingType: "PROGRAM",
            status: "CAPTURED",
          },
        }),
        prisma.payment.aggregate({
          _sum: {
            gatewayFeePaise: true,
          },
          where: {
            bookingType: "PROGRAM",
            status: "CAPTURED",
          },
        }),
        prisma.payment.count({
          where: {
            bookingType: "PROGRAM",
            status: "CAPTURED",
          },
        }),
        prisma.payment.aggregate({
          _sum: {
            payoutAmountPaise: true,
          },
          where: {
            bookingType: "PROGRAM",
            status: "CAPTURED",
          },
        }),
        prisma.payment.findMany({
          select: {
            status: true,
            amount: true,
            createdAt: true,
            commissionRate: {
              select: {
                gatewayPercent: true,
                platformPercent: true,
              },
            },
            payoutAmountPaise: true,
            gatewayFeePaise: true,
            platformFeePaise: true,
            programPurchase: {
              select: {
                client: {
                  select: {
                    user: {
                      select: {
                        firstName: true,
                        lastName: true,
                        email: true,
                        mobileNumber: true,
                        clientProfile: {
                          select: {
                            genderIdentity: true,
                          },
                        },
                      },
                    },
                  },
                },
                therapist: {
                  select: {
                    user: {
                      select: {
                        firstName: true,
                        lastName: true,
                        email: true,
                        mobileNumber: true,
                      },
                    },
                  },
                },
              },
            },
          },
          where: {
            bookingType: "PROGRAM",
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      return {
        totalRevenue: (totalRevenuePaise._sum.amountPaise || 0) / 100,
        platformRevenue: (platformRevenuePaise._sum.platformFeePaise || 0) / 100,
        gatewayFeeRevenue: (gatewayRevenuePaise._sum.gatewayFeePaise || 0) / 100,
        totalClients,
        therapistRevenue: (therapistRevenuePaise._sum.payoutAmountPaise || 0) / 100,
        completeTherapistPayout: 0,
        pendingTherapistPayout: 0,
        transactions,
      };
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },

  listUsers: async (query: AdminUsersQuery) => {
    try {
      const { page, limit, sortBy, sortOrder, dateField } = query;
      const skip = (page - 1) * limit;

      const baseWhere: Record<string, any> = {};

      if (query.authProvider) {
        baseWhere.authProvider = query.authProvider;
      }

      if (query.accountType) {
        baseWhere.accountType = query.accountType;
      }

      if (query.isEmailVerified !== undefined) {
        baseWhere.isEmailVerified = query.isEmailVerified;
      }

      if (query.therapistStatus) {
        baseWhere.therapistProfile = { status: query.therapistStatus };
      }

      const dateRange = buildDateRangeFilter(query.fromDate, query.toDate);
      if (dateRange) {
        baseWhere[dateField] = dateRange;
      }

      if (query.search) {
        baseWhere.OR = [
          { firstName: { contains: query.search, mode: "insensitive" } },
          { lastName: { contains: query.search, mode: "insensitive" } },
          { email: { contains: query.search, mode: "insensitive" } },
          { mobileNumber: { contains: query.search, mode: "insensitive" } },
        ];
      }

      const where: Record<string, any> = {
        ...baseWhere,
        role: query.role === "ALL" ? { in: ["CLIENT", "THERAPIST"] } : query.role,
      };

      const [users, total, totalClients, totalTherapists] = await Promise.all([
        prisma.user.findMany({
          where,
          skip,
          take: limit,
          orderBy: { [sortBy]: sortOrder },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobileNumber: true,
            role: true,
            authProvider: true,
            accountType: true,
            isExtensionUser: true,
            isEmailVerified: true,
            isMobileVerified: true,
            profilePhoto: true,
            lastLogin: true,
            createdAt: true,
            updatedAt: true,
            clientProfile: {
              select: {
                id: true,
                ageGroup: true,
                genderIdentity: true,
                occupation: true,
                seekingSupportFor: true,
                relationShipStatus: true,
                createdAt: true,
                _count: {
                  select: {
                    bookings: true,
                    programPurchase: true,
                  },
                },
              },
            },
            therapistProfile: {
              select: {
                id: true,
                slug: true,
                status: true,
                professionalTitle: true,
                sessionFee: true,
                currency: true,
                approvedAt: true,
                createdAt: true,
                updatedAt: true,
                _count: {
                  select: {
                    bookings: true,
                  },
                },
              },
            },
          },
        }),
        prisma.user.count({ where }),
        prisma.user.count({ where: { ...baseWhere, role: "CLIENT" } }),
        prisma.user.count({ where: { ...baseWhere, role: "THERAPIST" } }),
      ]);

      return {
        users,
        counts: {
          total: totalClients + totalTherapists,
          totalClients,
          totalTherapists,
        },
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },

  listWcvLeads: async (query: AdminWcvLeadsQuery) => {
    try {
      const { page, limit, sortOrder } = query;
      const skip = (page - 1) * limit;

      const TRIGGER_TYPE_LOOKUP: Record<string, WcvTriggerType> = {
        first_visit: WcvTriggerType.FIRST_VISIT,
        FIRST_VISIT: WcvTriggerType.FIRST_VISIT,
        ninety_days_gap: WcvTriggerType.NINETY_DAYS_GAP,
        NINETY_DAYS_GAP: WcvTriggerType.NINETY_DAYS_GAP,
      };

      const baseWhere: Record<string, any> = {};

      if (query.therapistSlug) {
        baseWhere.therapistSlug = query.therapistSlug;
      }

      if (query.source) {
        baseWhere.source = query.source;
      }

      const dateRange = buildDateRangeFilter(query.fromDate, query.toDate);
      if (dateRange) {
        baseWhere.createdAt = dateRange;
      }

      if (query.search) {
        baseWhere.OR = [
          { name: { contains: query.search, mode: "insensitive" } },
          { email: { contains: query.search, mode: "insensitive" } },
          { phone: { contains: query.search, mode: "insensitive" } },
          { therapistSlug: { contains: query.search, mode: "insensitive" } },
          { therapistName: { contains: query.search, mode: "insensitive" } },
        ];
      }

      const where: Record<string, any> = {
        ...baseWhere,
        ...(query.triggerType ? { triggerType: TRIGGER_TYPE_LOOKUP[query.triggerType] } : {}),
      };

      const [leads, total, firstVisitCount, ninetyDaysGapCount] = await Promise.all([
        prisma.wcvLead.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: sortOrder },
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            therapistSlug: true,
            therapistName: true,
            therapistId: true,
            triggerType: true,
            source: true,
            createdAt: true,
            updatedAt: true,
            therapist: {
              select: {
                id: true,
                slug: true,
                professionalTitle: true,
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
          },
        }),
        prisma.wcvLead.count({ where }),
        prisma.wcvLead.count({
          where: { ...baseWhere, triggerType: WcvTriggerType.FIRST_VISIT },
        }),
        prisma.wcvLead.count({
          where: { ...baseWhere, triggerType: WcvTriggerType.NINETY_DAYS_GAP },
        }),
      ]);

      return {
        leads,
        counts: {
          total: firstVisitCount + ninetyDaysGapCount,
          firstVisitCount,
          ninetyDaysGapCount,
        },
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(error.statusCode, error.message);
      throw error;
    }
  },
};
