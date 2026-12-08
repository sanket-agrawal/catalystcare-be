import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { Request, Response } from "express";
import {
  fetchAllCategories,
  fetchCategoryDetailsBySlug,
  createWcvLead,
} from "./website.controller";
import * as websiteService from "./website.service";
import ApiError from "../../../shared/utils/ApiError";

vi.mock("./website.service", () => ({
  getAllCategories: vi.fn(),
  fetchCategoryBySlugService: vi.fn(),
  fetchTherapistProfileService: vi.fn(),
  fetchTherapistBySlugService: vi.fn(),
  createSlotNotificationRequestService: vi.fn(),
  createWcvLeadService: vi.fn(),
}));

describe("Website Controller - Category Endpoints", () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;

  beforeEach(() => {
    mockReq = {
      params: {},
      query: {},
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

  describe("fetchAllCategories", () => {
    it("should return categories with status 200", async () => {
      const mockCategories = [
        { slug: "anxiety-stress", name: "Anxiety & Stress", h1: "Therapy for Anxiety & Stress" },
      ];
      vi.mocked(websiteService.getAllCategories).mockResolvedValue(mockCategories as any);

      await fetchAllCategories(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          statusCode: 200,
          data: mockCategories,
        })
      );
    });
  });

  describe("fetchCategoryDetailsBySlug", () => {
    it("should return category details with status 200 when found", async () => {
      const mockCategory = {
        slug: "anxiety-stress",
        name: "Anxiety & Stress",
        h1: "Therapy for Anxiety & Stress, Online Across India",
        therapists: [],
      };
      mockReq.params = { slug: "anxiety-stress" };
      mockReq.query = { focus: "social-anxiety" };

      vi.mocked(websiteService.fetchCategoryBySlugService).mockResolvedValue(mockCategory as any);

      await fetchCategoryDetailsBySlug(mockReq as Request, mockRes as Response);

      expect(websiteService.fetchCategoryBySlugService).toHaveBeenCalledWith(
        "anxiety-stress",
        "social-anxiety"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          statusCode: 200,
          data: mockCategory,
        })
      );
    });

    it("should return 404 when category is not found", async () => {
      mockReq.params = { slug: "unknown-slug" };
      vi.mocked(websiteService.fetchCategoryBySlugService).mockResolvedValue(null);

      await fetchCategoryDetailsBySlug(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          statusCode: 404,
          message: "Category not found",
        })
      );
    });
  });

  describe("createWcvLead", () => {
    const validPayload = {
      name: "Rahul Sharma",
      email: "rahul@example.com",
      phone: "+91 98765 43210",
      therapistSlug: "yashu-tandon",
      therapistName: "Yashu Tandon",
      triggerType: "first_visit",
      source: "therapist_profile_wcv",
    };

    it("should return 201 and created lead id for a valid request", async () => {
      mockReq.body = { ...validPayload };
      vi.mocked(websiteService.createWcvLeadService).mockResolvedValue({ id: "lead-uuid-123" });

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(websiteService.createWcvLeadService).toHaveBeenCalledWith(validPayload);
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          statusCode: 201,
          message: "Lead submitted successfully",
          data: { id: "lead-uuid-123" },
        })
      );
    });

    it("should accept ninety_days_gap triggerType and omit optional therapistName/source", async () => {
      mockReq.body = {
        name: "Ananya",
        email: "ANANYA@EXAMPLE.COM",
        phone: "9876543210",
        therapistSlug: "dr-neha-verma",
        triggerType: "ninety_days_gap",
      };
      vi.mocked(websiteService.createWcvLeadService).mockResolvedValue({ id: "lead-uuid-456" });

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(websiteService.createWcvLeadService).toHaveBeenCalledWith({
        name: "Ananya",
        email: "ananya@example.com",
        phone: "9876543210",
        therapistSlug: "dr-neha-verma",
        triggerType: "ninety_days_gap",
        source: "therapist_profile_wcv",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it("should return 400 when name is shorter than 2 characters", async () => {
      mockReq.body = { ...validPayload, name: "A" };

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(websiteService.createWcvLeadService).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          statusCode: 400,
          message: expect.stringContaining("Name must be at least 2 characters"),
        })
      );
    });

    it("should return 400 when email is invalid", async () => {
      mockReq.body = { ...validPayload, email: "not-an-email" };

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(websiteService.createWcvLeadService).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          statusCode: 400,
        })
      );
    });

    it("should return 400 when phone has fewer than 10 digits or more than 15 digits or invalid chars", async () => {
      for (const badPhone of ["12345", "1234567890123456", "98765abcde"]) {
        vi.clearAllMocks();
        mockReq.body = { ...validPayload, phone: badPhone };

        await createWcvLead(mockReq as Request, mockRes as Response);

        expect(websiteService.createWcvLeadService).not.toHaveBeenCalled();
        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            success: false,
            statusCode: 400,
          })
        );
      }
    });

    it("should return 400 when therapistSlug is missing", async () => {
      mockReq.body = { ...validPayload, therapistSlug: "" };

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(websiteService.createWcvLeadService).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when triggerType is invalid", async () => {
      mockReq.body = { ...validPayload, triggerType: "second_visit" };

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(websiteService.createWcvLeadService).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should return service ApiError status and message on failure", async () => {
      mockReq.body = { ...validPayload };
      vi.mocked(websiteService.createWcvLeadService).mockRejectedValue(
        new ApiError(500, "Database failure")
      );

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          statusCode: 500,
          message: "Database failure",
        })
      );
    });

    it("should return 500 Internal Server Error on unexpected error", async () => {
      mockReq.body = { ...validPayload };
      vi.mocked(websiteService.createWcvLeadService).mockRejectedValue(new Error("Unexpected"));

      await createWcvLead(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          statusCode: 500,
          message: "Internal Server Error",
        })
      );
    });
  });
});
