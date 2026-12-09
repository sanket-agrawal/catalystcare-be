import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Request, Response } from "express";
import { assessmentController } from "./assessment.controller";
import { assessmentService } from "./assessment.service";
import { prisma } from "../../../../infrastructure/prisma/client";
import ApiError from "../../../../shared/utils/ApiError";

vi.mock("../../../../infrastructure/prisma/client", () => ({
  prisma: {
    assessment: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    assessmentSubmission: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

vi.mock("../../../../infrastructure/queues");

describe("Admin Assessments Controller & Service", () => {
  const validAssessmentId = "11111111-1111-4111-8111-111111111111";
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;

  beforeEach(() => {
    mockReq = {
      params: {},
      query: {},
      body: {},
    };
    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("assessmentService.listSubmissions", () => {
    it("should return paginated submissions and unique email count", async () => {
      const mockSubmissions = [
        {
          id: "sub-1",
          assessmentId: validAssessmentId,
          email: "user1@example.com",
          primaryZone: "ENERGY",
          createdAt: new Date("2026-12-01T10:00:00.000Z"),
          assessment: { id: validAssessmentId, title: "Burnout", slug: "burnout" },
        },
      ];
      (prisma.assessment.findUnique as any).mockResolvedValue({ id: validAssessmentId });
      (prisma.assessmentSubmission.findMany as any)
        .mockResolvedValueOnce(mockSubmissions)
        .mockResolvedValueOnce([{ email: "user1@example.com" }]);
      (prisma.assessmentSubmission.count as any).mockResolvedValue(2);

      const result = await assessmentService.listSubmissions({
        assessmentId: validAssessmentId,
        uniqueEmails: false,
        page: 1,
        limit: 20,
        sortOrder: "desc",
      });

      expect(result).toEqual({
        submissions: mockSubmissions,
        summary: { totalSubmissions: 2, uniqueEmailCount: 1 },
        meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
      });
    });

    it("should deduplicate by email when uniqueEmails=true", async () => {
      (prisma.assessmentSubmission.findMany as any)
        .mockResolvedValueOnce([{ id: "sub-1", email: "user1@example.com" }])
        .mockResolvedValueOnce([{ email: "user1@example.com" }]);
      (prisma.assessmentSubmission.count as any).mockResolvedValue(4);

      const result = await assessmentService.listSubmissions({
        uniqueEmails: true,
        page: 1,
        limit: 20,
        sortOrder: "desc",
      });

      expect(prisma.assessmentSubmission.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          distinct: ["email"],
        })
      );
      expect(result.summary).toEqual({ totalSubmissions: 4, uniqueEmailCount: 1 });
      expect(result.meta.total).toBe(1);
    });

    it("should throw 404 when assessmentId does not exist", async () => {
      (prisma.assessment.findUnique as any).mockResolvedValue(null);

      await expect(
        assessmentService.listSubmissions({
          assessmentId: validAssessmentId,
          uniqueEmails: false,
          page: 1,
          limit: 20,
          sortOrder: "desc",
        })
      ).rejects.toThrow(ApiError);
    });
  });

  describe("assessmentController.listSubmissions", () => {
    it("should return 200 JSON list on valid query", async () => {
      const spy = vi.spyOn(assessmentService, "listSubmissions").mockResolvedValue({
        submissions: [],
        summary: { totalSubmissions: 0, uniqueEmailCount: 0 },
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      });
      mockReq.query = { uniqueEmails: "true", search: "test@example.com" };

      await assessmentController.listSubmissions(mockReq as Request, mockRes as Response);

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          uniqueEmails: true,
          search: "test@example.com",
          page: 1,
          limit: 20,
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 on invalid assessmentId UUID", async () => {
      mockReq.query = { assessmentId: "not-a-uuid" };

      await assessmentController.listSubmissions(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("assessmentController.fetchSubmissionsById", () => {
    it("should export CSV with primaryZone and zone scaledScore and pass filters", async () => {
      const spy = vi.spyOn(assessmentService, "fetchSubmissionsById").mockResolvedValue([
        {
          id: "sub-1",
          assessmentId: validAssessmentId,
          email: "lead@example.com",
          name: "=cmd|' /C calc'!A0",
          assessmentIndex: null,
          dominantArea: null,
          primaryZone: "ENERGY",
          scores: {
            ENERGY: { scaledScore: 75, label: "Strong strain" },
          },
          createdAt: new Date("2026-12-01T10:00:00.000Z"),
        },
      ] as any);
      mockReq.params = { assessmentId: validAssessmentId };
      mockReq.query = {
        search: "lead",
        primaryZone: "ENERGY",
        fromDate: "2026-12-01",
        sortOrder: "asc",
        uniqueEmails: "true",
      };

      await assessmentController.fetchSubmissionsById(mockReq as Request, mockRes as Response);

      expect(spy).toHaveBeenCalledWith(validAssessmentId, {
        search: "lead",
        primaryZone: "ENERGY",
        fromDate: "2026-12-01",
        toDate: undefined,
        sortOrder: "asc",
        uniqueEmails: true,
      });
      expect(mockRes.setHeader).toHaveBeenCalledWith("Content-Type", "text/csv");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      const csvOutput = (mockRes.send as any).mock.calls[0][0] as string;
      expect(csvOutput).toContain("lead@example.com");
      expect(csvOutput).toContain("'=cmd|");
      expect(csvOutput).toContain("75");
      expect(csvOutput).toContain("ENERGY");
      expect(csvOutput).toContain("Strong strain");
    });

    it("should export header-only CSV when assessment exists with 0 matching submissions", async () => {
      vi.spyOn(assessmentService, "fetchSubmissionsById").mockResolvedValue([]);
      mockReq.params = { assessmentId: validAssessmentId };

      await assessmentController.fetchSubmissionsById(mockReq as Request, mockRes as Response);

      expect(mockRes.setHeader).toHaveBeenCalledWith("Content-Type", "text/csv");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      const csvOutput = (mockRes.send as any).mock.calls[0][0] as string;
      expect(csvOutput).toContain('"email"');
    });

    it("should return JSON when format=json is passed", async () => {
      const spy = vi.spyOn(assessmentService, "listSubmissions").mockResolvedValue({
        submissions: [],
        summary: { totalSubmissions: 0, uniqueEmailCount: 0 },
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      });
      mockReq.params = { assessmentId: validAssessmentId };
      mockReq.query = { format: "json" };

      await assessmentController.fetchSubmissionsById(mockReq as Request, mockRes as Response);

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          assessmentId: validAssessmentId,
          uniqueEmails: false,
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 when assessmentId param is invalid UUID", async () => {
      mockReq.params = { assessmentId: "bad-id" };

      await assessmentController.fetchSubmissionsById(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe("assessmentService.fetchSubmissionsById", () => {
    it("should throw 404 when assessment does not exist", async () => {
      (prisma.assessment.findUnique as any).mockResolvedValue(null);

      await expect(assessmentService.fetchSubmissionsById(validAssessmentId)).rejects.toThrow(
        ApiError
      );
      expect(prisma.assessmentSubmission.findMany).not.toHaveBeenCalled();
    });

    it("should apply filters and distinct emails when fetching submissions for CSV", async () => {
      (prisma.assessment.findUnique as any).mockResolvedValue({ id: validAssessmentId });
      (prisma.assessmentSubmission.findMany as any).mockResolvedValue([]);

      await assessmentService.fetchSubmissionsById(validAssessmentId, {
        search: "priya",
        primaryZone: "ENERGY",
        fromDate: "2026-12-01",
        sortOrder: "asc",
        uniqueEmails: true,
      });

      expect(prisma.assessmentSubmission.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            assessmentId: validAssessmentId,
            primaryZone: { equals: "ENERGY", mode: "insensitive" },
            createdAt: { gte: expect.any(Date) },
            OR: expect.arrayContaining([{ email: { contains: "priya", mode: "insensitive" } }]),
          }),
          distinct: ["email"],
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        })
      );
    });
  });
});
