import express from "express";
import { validateRequest } from "../../../../shared/middlewares/validate";
import { pricingController } from "./pricing.controller";
import {
  adminUpdateTherapistPriceSchema,
  bulkPriceImportSchema,
  createExperienceLevelSchema,
  updateExperienceLevelSchema,
  updateMinSessionPriceSchema,
  updateTherapistExperienceSchema,
} from "./pricing.dto";

const router = express.Router();

router.get("/levels", pricingController.listLevels);
router.post("/levels", validateRequest(createExperienceLevelSchema), pricingController.createLevel);
router.patch(
  "/levels/:id",
  validateRequest(updateExperienceLevelSchema),
  pricingController.updateLevel
);

router.get("/settings", pricingController.getSettings);
router.put(
  "/settings/min-session-price",
  validateRequest(updateMinSessionPriceSchema),
  pricingController.updateMinSessionPrice
);

router.patch(
  "/therapists/:therapistId/experience",
  validateRequest(updateTherapistExperienceSchema),
  pricingController.updateTherapistExperience
);
router.put(
  "/therapists/:therapistId/price",
  validateRequest(adminUpdateTherapistPriceSchema),
  pricingController.updateTherapistPrice
);
router.post(
  "/therapists/bulk-price-update",
  validateRequest(bulkPriceImportSchema),
  pricingController.bulkUpdateTherapistPrices
);
router.get("/therapists/:therapistId/price-logs", pricingController.getTherapistPriceLogs);

export default router;
