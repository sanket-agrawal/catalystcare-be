export const MIN_SESSION_PRICE_SETTING_KEY = "min_session_price";

export type PriceValidationErrorCode =
  | "EXPERIENCE_NOT_VERIFIED"
  | "LEVEL_NOT_CONFIGURED"
  | "INVALID_PRICE"
  | "BELOW_MINIMUM"
  | "ABOVE_CAP";

export interface ExperiencePriceLevelConfig {
  id: string;
  name: string;
  slug: string;
  minYears: number;
  maxYears: number | null;
  suggestedMin: number | null;
  maxPrice: number;
  isActive?: boolean;
  sortOrder?: number;
}

export interface TherapistPricingSubject {
  id?: string;
  verifiedYearsOfExperience: unknown;
  experienceLevelOverride?: ExperiencePriceLevelConfig | null;
  experienceLevelOverrideId?: string | null;
  sessionFee?: unknown;
  isPriceCapExempt?: boolean | null;
  priceCapExemptReason?: string | null;
  professionalTitle?: string | null;
  categories?: Array<{ slug?: string | null; name?: string | null }> | null;
}

export interface ValidatePriceSuccess {
  ok: true;
  price: number;
  level: ExperiencePriceLevelConfig;
  minSessionPrice: number;
  belowSuggestedRange: boolean;
  note: string | null;
}

export interface ValidatePriceFailure {
  ok: false;
  code: PriceValidationErrorCode;
  message: string;
  cap?: number;
  minSessionPrice?: number;
  level?: ExperiencePriceLevelConfig | null;
}

export type ValidatePriceResult = ValidatePriceSuccess | ValidatePriceFailure;

export function isPriceValidationFailure(
  result: ValidatePriceResult
): result is ValidatePriceFailure {
  return result.ok === false;
}

export interface TherapistPricingInfo {
  isVerified: boolean;
  verifiedYearsOfExperience: number | null;
  isPriceCapExempt: boolean;
  priceCapExemptReason: string | null;
  currentPrice: number | null;
  minSessionPrice: number;
  level: {
    id: string;
    name: string;
    slug: string;
    minYears: number;
    maxYears: number | null;
    isAdminOverride: boolean;
  } | null;
  suggestedMin: number | null;
  suggestedMax: number | null;
  maxPrice: number | null;
  isBelowSuggestedRange: boolean;
  note: string | null;
  canChangePrice: boolean;
  blockReason: string | null;
}

export function formatRupees(amount: number): string {
  return Number.isInteger(amount)
    ? amount.toLocaleString("en-IN")
    : amount.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const num = Number(typeof value === "object" && "toString" in value ? value.toString() : value);
  return Number.isFinite(num) ? num : null;
}

export function parsePriceInput(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const num = Number(typeof value === "object" && "toString" in value ? value.toString() : value);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Determine a therapist's pricing level.
 * Precedence: admin level override first, then verified years of experience.
 * Ranges are [minYears, maxYears) — inclusive lower bound, exclusive upper bound.
 */
export function levelForTherapist(
  therapist: Pick<
    TherapistPricingSubject,
    "verifiedYearsOfExperience" | "experienceLevelOverride" | "experienceLevelOverrideId"
  >,
  levels: ExperiencePriceLevelConfig[]
): { level: ExperiencePriceLevelConfig; isAdminOverride: boolean } | null {
  if (therapist.experienceLevelOverride) {
    return { level: therapist.experienceLevelOverride, isAdminOverride: true };
  }

  if (therapist.experienceLevelOverrideId) {
    const matchedOverride = levels.find((l) => l.id === therapist.experienceLevelOverrideId);
    if (matchedOverride) {
      return { level: matchedOverride, isAdminOverride: true };
    }
  }

  const verifiedYears = toNullableNumber(therapist.verifiedYearsOfExperience);
  if (verifiedYears === null || verifiedYears < 0) {
    return null;
  }

  const activeLevels = levels
    .filter((l) => l.isActive !== false)
    .sort((a, b) => a.minYears - b.minYears);

  const matched = activeLevels.find(
    (l) => verifiedYears >= l.minYears && (l.maxYears === null || verifiedYears < l.maxYears)
  );

  return matched ? { level: matched, isAdminOverride: false } : null;
}

/**
 * Validate a standard individual therapy session price against experience level caps
 * and the platform minimum session price.
 */
export function validatePrice(params: {
  therapist: TherapistPricingSubject;
  price: unknown;
  levels: ExperiencePriceLevelConfig[];
  minSessionPrice: number;
}): ValidatePriceResult {
  const { therapist, levels, minSessionPrice } = params;
  const numericPrice = parsePriceInput(params.price);

  if (numericPrice === null || numericPrice < 0) {
    return {
      ok: false,
      code: "INVALID_PRICE",
      message: "Please enter a valid session price.",
      minSessionPrice,
    };
  }

  const verifiedYears = toNullableNumber(therapist.verifiedYearsOfExperience);
  if (verifiedYears === null) {
    return {
      ok: false,
      code: "EXPERIENCE_NOT_VERIFIED",
      message: "Your experience must be verified before you can change your price.",
      minSessionPrice,
    };
  }

  const resolved = levelForTherapist(therapist, levels);
  if (!resolved) {
    return {
      ok: false,
      code: "LEVEL_NOT_CONFIGURED",
      message: "No experience price level is configured for your experience.",
      minSessionPrice,
    };
  }

  const { level } = resolved;

  if (numericPrice < minSessionPrice) {
    return {
      ok: false,
      code: "BELOW_MINIMUM",
      message: `The minimum session price is ₹${formatRupees(minSessionPrice)}.`,
      minSessionPrice,
      cap: level.maxPrice,
      level,
    };
  }

  if (numericPrice > level.maxPrice) {
    return {
      ok: false,
      code: "ABOVE_CAP",
      message: `The maximum price for your experience level is ₹${formatRupees(level.maxPrice)}.`,
      minSessionPrice,
      cap: level.maxPrice,
      level,
    };
  }

  const belowSuggestedRange = level.suggestedMin !== null && numericPrice < level.suggestedMin;

  const note = belowSuggestedRange
    ? `This price is below the suggested range (₹${formatRupees(level.suggestedMin!)}–₹${formatRupees(level.maxPrice)}) for the ${level.name} level.`
    : null;

  return {
    ok: true,
    price: numericPrice,
    level,
    minSessionPrice,
    belowSuggestedRange,
    note,
  };
}

/**
 * Build pricing metadata for the therapist price form and admin screens.
 */
export function buildTherapistPricingInfo(
  therapist: TherapistPricingSubject,
  levels: ExperiencePriceLevelConfig[],
  minSessionPrice: number
): TherapistPricingInfo {
  const verifiedYears = toNullableNumber(therapist.verifiedYearsOfExperience);
  const currentPrice = toNullableNumber(therapist.sessionFee);
  const isExempt = Boolean(therapist.isPriceCapExempt);
  const isVerified = verifiedYears !== null;
  const resolved = levelForTherapist(therapist, levels);

  if (isExempt) {
    return {
      isVerified,
      verifiedYearsOfExperience: verifiedYears,
      isPriceCapExempt: true,
      priceCapExemptReason: therapist.priceCapExemptReason ?? null,
      currentPrice,
      minSessionPrice,
      level: resolved
        ? {
            id: resolved.level.id,
            name: resolved.level.name,
            slug: resolved.level.slug,
            minYears: resolved.level.minYears,
            maxYears: resolved.level.maxYears,
            isAdminOverride: resolved.isAdminOverride,
          }
        : null,
      suggestedMin: null,
      suggestedMax: null,
      maxPrice: null,
      isBelowSuggestedRange: false,
      note: null,
      canChangePrice: true,
      blockReason: null,
    };
  }

  if (!isVerified) {
    return {
      isVerified: false,
      verifiedYearsOfExperience: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
      currentPrice,
      minSessionPrice,
      level: null,
      suggestedMin: null,
      suggestedMax: null,
      maxPrice: null,
      isBelowSuggestedRange: false,
      note: null,
      canChangePrice: false,
      blockReason: "Your experience must be verified before you can change your price.",
    };
  }

  if (!resolved) {
    return {
      isVerified: true,
      verifiedYearsOfExperience: verifiedYears,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
      currentPrice,
      minSessionPrice,
      level: null,
      suggestedMin: null,
      suggestedMax: null,
      maxPrice: null,
      isBelowSuggestedRange: false,
      note: null,
      canChangePrice: false,
      blockReason: "No experience price level is configured for your experience.",
    };
  }

  const { level, isAdminOverride } = resolved;
  const isBelowSuggestedRange =
    currentPrice !== null && level.suggestedMin !== null && currentPrice < level.suggestedMin;
  const note = isBelowSuggestedRange
    ? `Your current price is below the suggested range (₹${formatRupees(level.suggestedMin!)}–₹${formatRupees(level.maxPrice)}) for the ${level.name} level.`
    : null;

  return {
    isVerified: true,
    verifiedYearsOfExperience: verifiedYears,
    isPriceCapExempt: false,
    priceCapExemptReason: null,
    currentPrice,
    minSessionPrice,
    level: {
      id: level.id,
      name: level.name,
      slug: level.slug,
      minYears: level.minYears,
      maxYears: level.maxYears,
      isAdminOverride,
    },
    suggestedMin: level.suggestedMin,
    suggestedMax: level.suggestedMin !== null ? level.maxPrice : null,
    maxPrice: level.maxPrice,
    isBelowSuggestedRange,
    note,
    canChangePrice: true,
    blockReason: null,
  };
}

export function isLikelyPsychiatrist(professionalTitle?: string | null): boolean {
  if (!professionalTitle) return false;
  return /\bpsychiatrist\b/i.test(professionalTitle);
}

export function isCouplesOrFamilyCategory(
  categories?: Array<{ slug?: string | null; name?: string | null }> | null
): boolean {
  if (!categories?.length) return false;
  return categories.some(
    (c) =>
      c.slug === "couples-therapy-marriage-counselling-online" ||
      /\b(couple|couples|marriage|family)\b/i.test(`${c.slug ?? ""} ${c.name ?? ""}`)
  );
}

export interface MigrationTherapistRow extends TherapistPricingSubject {
  id: string;
  name: string;
  email: string;
  status: string;
  yearOfExperience?: string | null;
}

export interface MigrationUpdateItem {
  therapistId: string;
  name: string;
  email: string;
  verifiedYearsOfExperience: number;
  level: string;
  levelId: string;
  oldPrice: number;
  newPrice: number;
  hasCouplesOrFamilyCategory: boolean;
}

export interface MigrationReportItem {
  therapistId: string;
  name: string;
  email: string;
  verifiedYearsOfExperience: number | null;
  currentPrice: number;
  reason: "EXPERIENCE_NOT_VERIFIED" | "BELOW_MINIMUM" | "LEVEL_NOT_CONFIGURED" | "EXCLUDED_SCOPE";
  detail: string;
}

export interface MigrationPlan {
  toUpdate: MigrationUpdateItem[];
  unchanged: Array<{
    therapistId: string;
    name: string;
    verifiedYearsOfExperience: number;
    level: string;
    currentPrice: number;
    cap: number;
  }>;
  reportForAdmin: MigrationReportItem[];
  couplesFamilyReviewNotes: Array<{
    therapistId: string;
    name: string;
    currentPrice: number;
    level: string | null;
    note: string;
  }>;
}

/**
 * Pure, deterministic planner for the one-time therapist price-cap migration.
 * Safe to run repeatedly (idempotent): therapists already at or below their cap
 * are placed in `unchanged`.
 */
export function planPriceCapMigration(
  therapists: MigrationTherapistRow[],
  levels: ExperiencePriceLevelConfig[],
  minSessionPrice: number
): MigrationPlan {
  const toUpdate: MigrationUpdateItem[] = [];
  const unchanged: MigrationPlan["unchanged"] = [];
  const reportForAdmin: MigrationReportItem[] = [];
  const couplesFamilyReviewNotes: MigrationPlan["couplesFamilyReviewNotes"] = [];

  for (const t of therapists) {
    const currentPrice = toNullableNumber(t.sessionFee);
    if (currentPrice === null) {
      continue;
    }

    const verifiedYears = toNullableNumber(t.verifiedYearsOfExperience);

    if (t.isPriceCapExempt) {
      reportForAdmin.push({
        therapistId: t.id,
        name: t.name,
        email: t.email,
        verifiedYearsOfExperience: verifiedYears,
        currentPrice,
        reason: "EXCLUDED_SCOPE",
        detail: t.priceCapExemptReason || "Marked price-cap exempt",
      });
      continue;
    }

    if (isLikelyPsychiatrist(t.professionalTitle)) {
      reportForAdmin.push({
        therapistId: t.id,
        name: t.name,
        email: t.email,
        verifiedYearsOfExperience: verifiedYears,
        currentPrice,
        reason: "EXCLUDED_SCOPE",
        detail: `Excluded based on professional title: "${t.professionalTitle}"`,
      });
      continue;
    }

    if (verifiedYears === null) {
      reportForAdmin.push({
        therapistId: t.id,
        name: t.name,
        email: t.email,
        verifiedYearsOfExperience: null,
        currentPrice,
        reason: "EXPERIENCE_NOT_VERIFIED",
        detail: "Verified years of experience missing or unverified",
      });
      continue;
    }

    if (currentPrice < minSessionPrice) {
      reportForAdmin.push({
        therapistId: t.id,
        name: t.name,
        email: t.email,
        verifiedYearsOfExperience: verifiedYears,
        currentPrice,
        reason: "BELOW_MINIMUM",
        detail: `Current price ₹${formatRupees(currentPrice)} is below platform minimum ₹${formatRupees(minSessionPrice)}`,
      });
      continue;
    }

    const resolved = levelForTherapist(t, levels);
    if (!resolved) {
      reportForAdmin.push({
        therapistId: t.id,
        name: t.name,
        email: t.email,
        verifiedYearsOfExperience: verifiedYears,
        currentPrice,
        reason: "LEVEL_NOT_CONFIGURED",
        detail: `No active level matches ${verifiedYears} verified years`,
      });
      continue;
    }

    const { level } = resolved;
    const hasCouplesOrFamilyCategory = isCouplesOrFamilyCategory(t.categories);

    if (hasCouplesOrFamilyCategory) {
      couplesFamilyReviewNotes.push({
        therapistId: t.id,
        name: t.name,
        currentPrice,
        level: level.name,
        note: "Listed under couples/family category — verify standard individual session price before applying",
      });
    }

    if (currentPrice > level.maxPrice) {
      toUpdate.push({
        therapistId: t.id,
        name: t.name,
        email: t.email,
        verifiedYearsOfExperience: verifiedYears,
        level: level.name,
        levelId: level.id,
        oldPrice: currentPrice,
        newPrice: level.maxPrice,
        hasCouplesOrFamilyCategory,
      });
    } else {
      unchanged.push({
        therapistId: t.id,
        name: t.name,
        verifiedYearsOfExperience: verifiedYears,
        level: level.name,
        currentPrice,
        cap: level.maxPrice,
      });
    }
  }

  return { toUpdate, unchanged, reportForAdmin, couplesFamilyReviewNotes };
}
