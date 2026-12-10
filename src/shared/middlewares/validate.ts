import { Request, Response, NextFunction } from "express";
import { ZodType, ZodError, infer as zInfer } from "zod";
import ApiError from "../utils/ApiError";

export const validateRequest =
  <T extends ZodType>(schema: T) =>
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = schema.parse(req.body);
      req.body = parsed as zInfer<T>;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((e) => e.message);
        return res.status(400).json({ message: "Validation failed", errors });
      }
      next(error);
    }
  };

/**
 * Parse and validate an object (e.g., req.query) with a Zod schema,
 * throwing a 400 ApiError with concatenated validation messages on failure.
 */
export function parseWithSchema<T extends ZodType>(schema: T, input: unknown): zInfer<T> {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    const message =
      result.error.issues
        .map((i) => (i.path.length > 0 ? `${i.path.join(".")}: ${i.message}` : i.message))
        .join("; ") || "Validation failed";
    throw new ApiError(400, message);
  }
  return result.data;
}
