import ApiError from "../../../../shared/utils/ApiError";
import ApiResponse from "../../../../shared/utils/ApiResponse";
import { Request, Response } from "express";
import { assessmentService } from "./assessment.service";
import { Parser } from "json2csv";
import { formatToIST } from "../../../../shared/lib/date";
import { parseWithSchema } from "../../../../shared/middlewares/validate";
import {
  adminAssessmentSubmissionsQuerySchema,
  assessmentIdParamSchema,
  assessmentSubmissionsByIdQuerySchema,
} from "./assessment.dto";

function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

export const assessmentController = {
  createAssessment: async (req: Request, res: Response) => {
    try {
      const assessment = await assessmentService.createAssessment(req.body);
      res
        .status(201)
        .json(new ApiResponse(true, 201, "Assessment Created Successfully", assessment));
    } catch (error) {
      console.log("Error Creating Assessment : ", error);
      if (error instanceof ApiError) {
        res.status(error.statusCode).json(new ApiResponse(false, error.statusCode, error.message));
      } else {
        res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
      }
    }
  },
  updateAssessment: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const assessment = await assessmentService.updateAssessment(id, req.body);
      res
        .status(200)
        .json(new ApiResponse(true, 200, "Assessment Updated Successfully", assessment));
    } catch (error) {
      console.log("Error Updating Assessment : ", error);
      if (error instanceof ApiError) {
        res.status(error.statusCode).json(new ApiResponse(false, error.statusCode, error.message));
      } else {
        res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
      }
    }
  },
  publishAssessment: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const assessment = await assessmentService.publishAssessment(id);
      res
        .status(200)
        .json(new ApiResponse(true, 200, "Assessment Published Successfully", assessment));
    } catch (error) {
      console.log("Error Publishing Assessment : ", error);
      if (error instanceof ApiError) {
        res.status(error.statusCode).json(new ApiResponse(false, error.statusCode, error.message));
      } else {
        res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
      }
    }
  },
  unPublishAssessment: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const assessment = await assessmentService.unpublishAssessment(id);
      res
        .status(200)
        .json(new ApiResponse(true, 200, "Assessment Unpublished Successfully", assessment));
    } catch (error) {
      console.log("Error unpublishing Assessment : ", error);
      if (error instanceof ApiError) {
        res.status(error.statusCode).json(new ApiResponse(false, error.statusCode, error.message));
      } else {
        res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
      }
    }
  },
  getAllAssessments: async (req: Request, res: Response) => {
    try {
      const assessments = await assessmentService.getAllAssessments();
      res
        .status(200)
        .json(new ApiResponse(true, 200, "Assessments Fetched Successfully", assessments));
    } catch (error) {
      console.log("Error Fetching All Assessment : ", error);
      if (error instanceof ApiError) {
        res.status(error.statusCode).json(new ApiResponse(false, error.statusCode, error.message));
      } else {
        res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
      }
    }
  },
  listSubmissions: async (req: Request, res: Response) => {
    try {
      const query = parseWithSchema(adminAssessmentSubmissionsQuerySchema, req.query);
      const data = await assessmentService.listSubmissions(query);
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Assessment submissions fetched successfully", data));
    } catch (error) {
      console.error("Error Listing Assessment Submissions:", error);
      if (error instanceof ApiError) {
        return res
          .status(error.statusCode)
          .json(new ApiResponse(false, error.statusCode, error.message));
      }
      return res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
    }
  },

  fetchSubmissionsById: async (req: Request, res: Response) => {
    try {
      const { assessmentId } = parseWithSchema(assessmentIdParamSchema, req.params);
      const query = parseWithSchema(assessmentSubmissionsByIdQuerySchema, req.query);

      if (query.format === "json") {
        const data = await assessmentService.listSubmissions({
          ...query,
          assessmentId,
        });
        return res
          .status(200)
          .json(new ApiResponse(true, 200, "Assessment submissions fetched successfully", data));
      }

      const submissions = await assessmentService.fetchSubmissionsById(assessmentId, {
        search: query.search,
        primaryZone: query.primaryZone,
        fromDate: query.fromDate,
        toDate: query.toDate,
        sortOrder: query.sortOrder,
        uniqueEmails: query.uniqueEmails,
      });

      type SubmissionRow = (typeof submissions)[number];

      const getZoneEntry = (row: SubmissionRow) => {
        if (
          !row.primaryZone ||
          !row.scores ||
          typeof row.scores !== "object" ||
          Array.isArray(row.scores) ||
          !Object.prototype.hasOwnProperty.call(row.scores, row.primaryZone)
        ) {
          return undefined;
        }
        return (row.scores as Record<string, { scaledScore?: number; label?: string }>)[
          row.primaryZone
        ];
      };

      const fields = [
        { label: "email", value: (row: SubmissionRow) => sanitizeCsvCell(row.email) },
        { label: "name", value: (row: SubmissionRow) => sanitizeCsvCell(row.name) },
        {
          label: "score",
          value: (row: SubmissionRow) =>
            getZoneEntry(row)?.scaledScore ?? row.assessmentIndex ?? "",
        },
        {
          label: "dominant area",
          value: (row: SubmissionRow) => sanitizeCsvCell(row.primaryZone ?? row.dominantArea),
        },
        {
          label: "severity label",
          value: (row: SubmissionRow) => sanitizeCsvCell(getZoneEntry(row)?.label),
        },
        {
          label: "Submitted At (IST)",
          value: (row: SubmissionRow) => formatToIST(row.createdAt),
        },
      ];

      const parser = new Parser({ fields });
      const csv = parser.parse(submissions);

      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="assessment-submissions.csv"`);

      return res.status(200).send(csv);
    } catch (error) {
      console.error("Error Fetching Submissions:", error);

      if (error instanceof ApiError) {
        return res
          .status(error.statusCode)
          .json(new ApiResponse(false, error.statusCode, error.message));
      }

      return res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
    }
  },
};
