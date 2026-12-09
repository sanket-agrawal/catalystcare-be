import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { Request, Response } from "express";
import { adminController } from "./admin.controller";
import { adminService } from "./admin.service";
import ApiError from "../../../shared/utils/ApiError";

vi.mock("./admin.service");
vi.mock("../../../shared/utils/ApiResponse");

describe("Admin Controller", () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;

  beforeEach(() => {
    mockReq = {
      body: {},
      params: {},
    };
    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("fetchTherapistProfiles", () => {
    it("should fetch all therapist profiles successfully", async () => {
      const mockProfiles = [
        {
          id: "profile-1",
          userId: "user-1",
          status: "PENDING",
          user: {
            firstName: "John",
            lastName: "Doe",
            email: "john@example.com",
            mobileNumber: "1234567890",
            profilePhoto: "https://example.com/photo.jpg",
          },
          categories: [{ id: "cat-1", name: "Mental Health" }],
          subCategories: [],
        },
      ];

      (adminService.getAllTherapistProfiles as any).mockResolvedValue(mockProfiles);

      await adminController.fetchTherapistProfiles(mockReq as Request, mockRes as Response);

      expect(adminService.getAllTherapistProfiles).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should handle ApiError from service without falling through to 500", async () => {
      const apiError = new ApiError(404, "Profiles not found");
      (adminService.getAllTherapistProfiles as any).mockRejectedValue(apiError);

      await adminController.fetchTherapistProfiles(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledTimes(1);
      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it("should handle generic errors", async () => {
      (adminService.getAllTherapistProfiles as any).mockRejectedValue(
        new Error("Unexpected error")
      );

      await adminController.fetchTherapistProfiles(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(500);
    });
  });

  describe("approveRejectTherapistProfile", () => {
    it("should approve therapist profile successfully", async () => {
      const mockUpdatedProfile = {
        id: "profile-1",
        status: "APPROVED",
        userId: "user-1",
      };

      (adminService.approveRejectTherapistProfile as any).mockResolvedValue(mockUpdatedProfile);

      mockReq.params = { profileId: "profile-1" };
      mockReq.body = { approve: true };

      await adminController.approveRejectTherapistProfile(mockReq as Request, mockRes as Response);

      expect(adminService.approveRejectTherapistProfile).toHaveBeenCalledWith("profile-1", true);
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should reject therapist profile successfully", async () => {
      const mockUpdatedProfile = {
        id: "profile-1",
        status: "REJECTED",
        userId: "user-1",
      };

      (adminService.approveRejectTherapistProfile as any).mockResolvedValue(mockUpdatedProfile);

      mockReq.params = { profileId: "profile-1" };
      mockReq.body = { approve: false };

      await adminController.approveRejectTherapistProfile(mockReq as Request, mockRes as Response);

      expect(adminService.approveRejectTherapistProfile).toHaveBeenCalledWith("profile-1", false);
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 when approve is not a boolean", async () => {
      mockReq.params = { profileId: "profile-1" };
      mockReq.body = { approve: "true" }; // String instead of boolean

      await adminController.approveRejectTherapistProfile(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when approve is null", async () => {
      mockReq.params = { profileId: "profile-1" };
      mockReq.body = { approve: null };

      await adminController.approveRejectTherapistProfile(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should handle ApiError from service", async () => {
      const apiError = new ApiError(404, "Profile not found");
      (adminService.approveRejectTherapistProfile as any).mockRejectedValue(apiError);

      mockReq.params = { profileId: "invalid-id" };
      mockReq.body = { approve: true };

      await adminController.approveRejectTherapistProfile(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it("should handle generic errors", async () => {
      (adminService.approveRejectTherapistProfile as any).mockRejectedValue(
        new Error("Service error")
      );

      mockReq.params = { profileId: "profile-1" };
      mockReq.body = { approve: true };

      await adminController.approveRejectTherapistProfile(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(500);
    });
  });

  describe("listUsers", () => {
    it("should fetch users with default query params", async () => {
      const mockData = {
        users: [{ id: "u-1", email: "user@example.com", role: "CLIENT" }],
        counts: { total: 1, totalClients: 1, totalTherapists: 0 },
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      };
      (adminService.listUsers as any).mockResolvedValue(mockData);
      mockReq.query = {};

      await adminController.listUsers(mockReq as Request, mockRes as Response);

      expect(adminService.listUsers).toHaveBeenCalledWith({
        role: "ALL",
        page: 1,
        limit: 20,
        sortBy: "lastLogin",
        sortOrder: "desc",
        dateField: "lastLogin",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should pass validated filters and pagination to service", async () => {
      (adminService.listUsers as any).mockResolvedValue({
        users: [],
        counts: { total: 0, totalClients: 0, totalTherapists: 0 },
        meta: { total: 0, page: 2, limit: 10, totalPages: 0 },
      });
      mockReq.query = {
        role: "THERAPIST",
        search: "rahul",
        authProvider: "GOOGLE",
        isEmailVerified: "true",
        therapistStatus: "APPROVED",
        page: "2",
        limit: "10",
      };

      await adminController.listUsers(mockReq as Request, mockRes as Response);

      expect(adminService.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({
          role: "THERAPIST",
          search: "rahul",
          authProvider: "GOOGLE",
          isEmailVerified: true,
          therapistStatus: "APPROVED",
          page: 2,
          limit: 10,
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 for invalid role, date format, or date range", async () => {
      mockReq.query = { role: "SUPERADMIN" };
      await adminController.listUsers(mockReq as Request, mockRes as Response);
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(adminService.listUsers).not.toHaveBeenCalled();

      vi.clearAllMocks();
      mockReq.query = { fromDate: "2026-12-10", toDate: "2026-12-01" };
      await adminController.listUsers(mockReq as Request, mockRes as Response);
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(adminService.listUsers).not.toHaveBeenCalled();

      vi.clearAllMocks();
      mockReq.query = { fromDate: "2026-02-30" };
      await adminController.listUsers(mockReq as Request, mockRes as Response);
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(adminService.listUsers).not.toHaveBeenCalled();

      vi.clearAllMocks();
      mockReq.query = { fromDate: "2026" };
      await adminController.listUsers(mockReq as Request, mockRes as Response);
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(adminService.listUsers).not.toHaveBeenCalled();
    });

    it("should accept mixed IST date-only fromDate and ISO datetime toDate within same IST day", async () => {
      (adminService.listUsers as any).mockResolvedValue({
        users: [],
        counts: { total: 0, totalClients: 0, totalTherapists: 0 },
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      });
      mockReq.query = {
        fromDate: "2026-12-09",
        toDate: "2026-12-09T01:00:00+05:30",
      };

      await adminController.listUsers(mockReq as Request, mockRes as Response);

      expect(adminService.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({
          fromDate: "2026-12-09",
          toDate: "2026-12-09T01:00:00+05:30",
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("listWcvLeads", () => {
    it("should fetch WCV leads with default query params", async () => {
      const mockData = {
        leads: [{ id: "lead-1", name: "Ananya", email: "a@example.com" }],
        counts: { total: 1, firstVisitCount: 1, ninetyDaysGapCount: 0 },
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      };
      (adminService.listWcvLeads as any).mockResolvedValue(mockData);
      mockReq.query = {};

      await adminController.listWcvLeads(mockReq as Request, mockRes as Response);

      expect(adminService.listWcvLeads).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        sortOrder: "desc",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should pass triggerType and search filters to service", async () => {
      (adminService.listWcvLeads as any).mockResolvedValue({
        leads: [],
        counts: { total: 0, firstVisitCount: 0, ninetyDaysGapCount: 0 },
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      });
      mockReq.query = {
        triggerType: "first_visit",
        search: "ananya",
        therapistSlug: "dr-meera",
      };

      await adminController.listWcvLeads(mockReq as Request, mockRes as Response);

      expect(adminService.listWcvLeads).toHaveBeenCalledWith(
        expect.objectContaining({
          triggerType: "first_visit",
          search: "ananya",
          therapistSlug: "dr-meera",
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 when triggerType or limit is invalid", async () => {
      mockReq.query = { triggerType: "unknown_trigger" };
      await adminController.listWcvLeads(mockReq as Request, mockRes as Response);
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(adminService.listWcvLeads).not.toHaveBeenCalled();

      vi.clearAllMocks();
      mockReq.query = { limit: "500" };
      await adminController.listWcvLeads(mockReq as Request, mockRes as Response);
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(adminService.listWcvLeads).not.toHaveBeenCalled();
    });
  });
});
