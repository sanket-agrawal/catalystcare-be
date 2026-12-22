import { Request, Response } from "express";
import ApiError from "../../../../shared/utils/ApiError";
import ApiResponse from "../../../../shared/utils/ApiResponse";
import { pricingService } from "./pricing.service";

function handleError(res: Response, label: string, error: unknown) {
  console.error(label, error);
  if (error instanceof ApiError) {
    return res
      .status(error.statusCode)
      .json(new ApiResponse(false, error.statusCode, error.message));
  }
  return res.status(500).json(new ApiResponse(false, 500, "Internal Server Error"));
}

export const pricingController = {
  listLevels: async (_req: Request, res: Response) => {
    try {
      const levels = await pricingService.listLevels();
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Experience price levels fetched successfully", levels));
    } catch (error) {
      return handleError(res, "Error listing experience price levels:", error);
    }
  },

  createLevel: async (req: Request, res: Response) => {
    try {
      const created = await pricingService.createLevel(req.body);
      return res
        .status(201)
        .json(new ApiResponse(true, 201, "Experience price level created successfully", created));
    } catch (error) {
      return handleError(res, "Error creating experience price level:", error);
    }
  },

  updateLevel: async (req: Request, res: Response) => {
    try {
      const updated = await pricingService.updateLevel(req.params.id, req.body);
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Experience price level updated successfully", updated));
    } catch (error) {
      return handleError(res, "Error updating experience price level:", error);
    }
  },

  getSettings: async (_req: Request, res: Response) => {
    try {
      const settings = await pricingService.getSettings();
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Pricing settings fetched successfully", settings));
    } catch (error) {
      return handleError(res, "Error fetching pricing settings:", error);
    }
  },

  updateMinSessionPrice: async (req: Request, res: Response) => {
    try {
      const { minSessionPrice, description } = req.body;
      const saved = await pricingService.updateMinSessionPrice(
        minSessionPrice,
        req.user.id,
        description
      );
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Minimum session price updated successfully", saved));
    } catch (error) {
      return handleError(res, "Error updating minimum session price:", error);
    }
  },

  updateTherapistExperience: async (req: Request, res: Response) => {
    try {
      const result = await pricingService.updateTherapistExperience(
        req.params.therapistId,
        req.body,
        req.user.id
      );
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Therapist experience updated successfully", result));
    } catch (error) {
      return handleError(res, "Error updating therapist experience:", error);
    }
  },

  updateTherapistPrice: async (req: Request, res: Response) => {
    try {
      const result = await pricingService.updateTherapistPrice(
        req.params.therapistId,
        req.body,
        req.user.id
      );
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Therapist session price updated successfully", result));
    } catch (error) {
      return handleError(res, "Error updating therapist session price:", error);
    }
  },

  bulkUpdateTherapistPrices: async (req: Request, res: Response) => {
    try {
      const result = await pricingService.bulkUpdateTherapistPrices(req.body, req.user.id);
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Bulk therapist price update processed", result));
    } catch (error) {
      return handleError(res, "Error processing bulk therapist price update:", error);
    }
  },

  getTherapistPriceLogs: async (req: Request, res: Response) => {
    try {
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 20);
      const logs = await pricingService.getTherapistPriceLogs(
        req.params.therapistId,
        Number.isFinite(page) ? page : 1,
        Number.isFinite(limit) ? limit : 20
      );
      return res
        .status(200)
        .json(new ApiResponse(true, 200, "Therapist price change logs fetched successfully", logs));
    } catch (error) {
      return handleError(res, "Error fetching therapist price change logs:", error);
    }
  },
};
