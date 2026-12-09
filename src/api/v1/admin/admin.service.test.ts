import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminService } from "./admin.service";
import { prisma } from "../../../infrastructure/prisma/client";
import ApiError from "../../../shared/utils/ApiError";
import { WcvTriggerType } from "@prisma/client";

vi.mock("../../../infrastructure/prisma/client", () => ({
  prisma: {
    therapistProfile: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    wcvLead: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

vi.mock("../../../infrastructure/queues");
vi.mock("../../../infrastructure/email");
vi.mock("../../../shared/utils/otp.service");
vi.mock("bcryptjs");
vi.mock("jsonwebtoken");

describe("Admin Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("getAllTherapistProfiles", () => {
    it("should fetch all non-approved therapist profiles", async () => {
      const mockProfiles = [
        {
          id: "profile-1",
          status: "PENDING",
          user: {
            firstName: "John",
            lastName: "Doe",
            email: "john@example.com",
            mobileNumber: "1234567890",
            profilePhoto: null,
          },
          categories: [],
          subCategories: [],
          updatedAt: new Date(),
        },
      ];

      (prisma.therapistProfile.findMany as any).mockResolvedValue(mockProfiles);

      const result = await adminService.getAllTherapistProfiles();

      expect(prisma.therapistProfile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: { not: "APPROVED" } },
          orderBy: { updatedAt: "desc" },
        })
      );
      expect(result).toBeDefined();
    });

    it("should return empty array when no pending profiles exist", async () => {
      (prisma.therapistProfile.findMany as any).mockResolvedValue([]);

      const result = await adminService.getAllTherapistProfiles();

      expect(result).toEqual([]);
    });

    it("should exclude approved profiles", async () => {
      (prisma.therapistProfile.findMany as any).mockResolvedValue([]);

      await adminService.getAllTherapistProfiles();

      expect(prisma.therapistProfile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: { not: "APPROVED" } },
        })
      );
    });

    it("should order results by updatedAt descending", async () => {
      (prisma.therapistProfile.findMany as any).mockResolvedValue([]);

      await adminService.getAllTherapistProfiles();

      expect(prisma.therapistProfile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { updatedAt: "desc" },
        })
      );
    });

    it("should throw error when database query fails", async () => {
      (prisma.therapistProfile.findMany as any).mockRejectedValue(
        new Error("Database connection error")
      );

      await expect(adminService.getAllTherapistProfiles()).rejects.toThrow();
    });
  });

  describe("approveRejectTherapistProfile", () => {
    it("should call findUnique with correct profileId", async () => {
      const mockProfile = {
        id: "profile-1",
        status: "PENDING",
        user: {
          firstName: "John",
          lastName: "Doe",
          email: "john@example.com",
        },
      };

      (prisma.therapistProfile.findUnique as any).mockResolvedValue(mockProfile);
      (prisma.therapistProfile.update as any).mockResolvedValue({
        ...mockProfile,
        status: "APPROVED",
      });

      await adminService.approveRejectTherapistProfile("profile-1", true);

      expect(prisma.therapistProfile.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "profile-1" },
        })
      );
    });

    it("should throw error when profile not found", async () => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);

      await expect(adminService.approveRejectTherapistProfile("invalid-id", true)).rejects.toThrow(
        "Therapist profile not found"
      );
    });

    it("should throw error when profile already reviewed", async () => {
      const mockProfile = {
        id: "profile-1",
        status: "APPROVED", // Already reviewed
        user: {
          firstName: "John",
          lastName: "Doe",
          email: "john@example.com",
        },
      };

      (prisma.therapistProfile.findUnique as any).mockResolvedValue(mockProfile);

      await expect(adminService.approveRejectTherapistProfile("profile-1", true)).rejects.toThrow(
        "Therapist profile already reviewed"
      );
    });

    it("should call update with APPROVED status when approve=true", async () => {
      const mockProfile = {
        id: "profile-1",
        status: "PENDING",
        user: {
          firstName: "John",
          lastName: "Doe",
          email: "john@example.com",
        },
      };

      (prisma.therapistProfile.findUnique as any).mockResolvedValue(mockProfile);
      (prisma.therapistProfile.update as any).mockResolvedValue({
        ...mockProfile,
        status: "APPROVED",
      });

      await adminService.approveRejectTherapistProfile("profile-1", true);

      expect(prisma.therapistProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "profile-1" },
          data: expect.objectContaining({
            status: "APPROVED",
          }),
        })
      );
    });

    it("should call update with REJECTED status when approve=false", async () => {
      const mockProfile = {
        id: "profile-1",
        status: "PENDING",
        user: {
          firstName: "John",
          lastName: "Doe",
          email: "john@example.com",
        },
      };

      (prisma.therapistProfile.findUnique as any).mockResolvedValue(mockProfile);
      (prisma.therapistProfile.update as any).mockResolvedValue({
        ...mockProfile,
        status: "REJECTED",
      });

      await adminService.approveRejectTherapistProfile("profile-1", false);

      expect(prisma.therapistProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "profile-1" },
          data: expect.objectContaining({
            status: "REJECTED",
          }),
        })
      );
    });

    it("should handle database errors gracefully", async () => {
      const mockProfile = {
        id: "profile-1",
        status: "PENDING",
        user: {
          firstName: "John",
          lastName: "Doe",
          email: "john@example.com",
        },
      };

      (prisma.therapistProfile.findUnique as any).mockResolvedValue(mockProfile);
      (prisma.therapistProfile.update as any).mockRejectedValue(new Error("Database error"));

      await expect(adminService.approveRejectTherapistProfile("profile-1", true)).rejects.toThrow();
    });
  });

  describe("listUsers", () => {
    it("should list CLIENT and THERAPIST users when role=ALL without exposing sensitive fields", async () => {
      const mockUsers = [
        {
          id: "u-1",
          firstName: "Asha",
          lastName: "Rao",
          email: "asha@example.com",
          role: "CLIENT",
          authProvider: "GOOGLE",
          lastLogin: new Date(),
        },
      ];
      (prisma.user.findMany as any).mockResolvedValue(mockUsers);
      (prisma.user.count as any)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(0);

      const result = await adminService.listUsers({
        role: "ALL",
        page: 1,
        limit: 20,
        sortBy: "lastLogin",
        sortOrder: "desc",
        dateField: "lastLogin",
      });

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ role: { in: ["CLIENT", "THERAPIST"] } }),
          skip: 0,
          take: 20,
          orderBy: { lastLogin: "desc" },
        })
      );
      const findManyArg = (prisma.user.findMany as any).mock.calls[0][0];
      expect(findManyArg.select.password).toBeUndefined();
      expect(findManyArg.select.googleAuthId).toBeUndefined();
      expect(result).toEqual({
        users: mockUsers,
        counts: { total: 1, totalClients: 1, totalTherapists: 0 },
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });
    });

    it("should apply search, therapistStatus, and date range filters", async () => {
      (prisma.user.findMany as any).mockResolvedValue([]);
      (prisma.user.count as any).mockResolvedValue(0);

      await adminService.listUsers({
        role: "THERAPIST",
        search: "meera",
        therapistStatus: "APPROVED" as any,
        fromDate: "2026-12-01",
        toDate: "2026-12-06",
        dateField: "lastLogin",
        sortBy: "createdAt",
        sortOrder: "asc",
        page: 2,
        limit: 10,
      });

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            role: "THERAPIST",
            therapistProfile: { status: "APPROVED" },
            lastLogin: { gte: expect.any(Date), lte: expect.any(Date) },
            OR: expect.arrayContaining([{ email: { contains: "meera", mode: "insensitive" } }]),
          }),
          skip: 10,
          take: 10,
          orderBy: { createdAt: "asc" },
        })
      );
    });
  });

  describe("listWcvLeads", () => {
    it("should map triggerType and return paginated leads with trigger counts", async () => {
      const mockLeads = [
        {
          id: "lead-1",
          name: "Ananya",
          email: "ananya@example.com",
          phone: "9876543210",
          therapistSlug: "dr-meera",
          triggerType: WcvTriggerType.FIRST_VISIT,
        },
      ];
      (prisma.wcvLead.findMany as any).mockResolvedValue(mockLeads);
      (prisma.wcvLead.count as any)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(2);

      const result = await adminService.listWcvLeads({
        triggerType: "first_visit",
        search: "ananya",
        page: 1,
        limit: 20,
        sortOrder: "desc",
      });

      expect(prisma.wcvLead.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            triggerType: WcvTriggerType.FIRST_VISIT,
            OR: expect.arrayContaining([{ email: { contains: "ananya", mode: "insensitive" } }]),
          }),
        })
      );
      expect(result).toEqual({
        leads: mockLeads,
        counts: { total: 3, firstVisitCount: 1, ninetyDaysGapCount: 2 },
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });
    });
  });
});
