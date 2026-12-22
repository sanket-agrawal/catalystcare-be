import { describe, expect, it } from "vitest";
import {
  ExperiencePriceLevelConfig,
  buildTherapistPricingInfo,
  levelForTherapist,
  planPriceCapMigration,
  validatePrice,
} from "./pricing";

const LEVELS: ExperiencePriceLevelConfig[] = [
  {
    id: "lvl-early",
    name: "Early",
    slug: "early",
    minYears: 0,
    maxYears: 3,
    suggestedMin: 499,
    maxPrice: 799,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: "lvl-mid",
    name: "Mid",
    slug: "mid",
    minYears: 3,
    maxYears: 7,
    suggestedMin: 699,
    maxPrice: 999,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: "lvl-senior",
    name: "Senior",
    slug: "senior",
    minYears: 7,
    maxYears: 12,
    suggestedMin: 799,
    maxPrice: 1999,
    isActive: true,
    sortOrder: 3,
  },
  {
    id: "lvl-expert",
    name: "Expert",
    slug: "expert",
    minYears: 12,
    maxYears: null,
    suggestedMin: null,
    maxPrice: 3000,
    isActive: true,
    sortOrder: 4,
  },
];

const MIN_SESSION_PRICE = 499;

describe("pricing domain rules", () => {
  describe("levelForTherapist", () => {
    it("places 0, 2, and 2.99 years in Early", () => {
      expect(levelForTherapist({ verifiedYearsOfExperience: 0 }, LEVELS)?.level.name).toBe("Early");
      expect(levelForTherapist({ verifiedYearsOfExperience: 2 }, LEVELS)?.level.name).toBe("Early");
      expect(levelForTherapist({ verifiedYearsOfExperience: 2.99 }, LEVELS)?.level.name).toBe(
        "Early"
      );
    });

    it("places exact boundary years 3, 7, and 12 in the higher level", () => {
      expect(levelForTherapist({ verifiedYearsOfExperience: 3 }, LEVELS)?.level.name).toBe("Mid");
      expect(levelForTherapist({ verifiedYearsOfExperience: 7 }, LEVELS)?.level.name).toBe(
        "Senior"
      );
      expect(levelForTherapist({ verifiedYearsOfExperience: 12 }, LEVELS)?.level.name).toBe(
        "Expert"
      );
    });

    it("prioritizes admin level override over verified years", () => {
      const resolved = levelForTherapist(
        {
          verifiedYearsOfExperience: 2,
          experienceLevelOverrideId: "lvl-senior",
        },
        LEVELS
      );
      expect(resolved?.level.name).toBe("Senior");
      expect(resolved?.isAdminOverride).toBe(true);
    });

    it("returns null when verified years are missing and no override exists", () => {
      expect(levelForTherapist({ verifiedYearsOfExperience: null }, LEVELS)).toBeNull();
    });
  });

  describe("validatePrice — acceptance tests", () => {
    it("2 years, ₹799 -> accepted", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 2 },
        price: 799,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.level.name).toBe("Early");
        expect(res.price).toBe(799);
        expect(res.belowSuggestedRange).toBe(false);
      }
    });

    it("2 years, ₹800 -> rejected, above cap", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 2 },
        price: 800,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res).toMatchObject({
        ok: false,
        code: "ABOVE_CAP",
        message: "The maximum price for your experience level is ₹799.",
      });
    });

    it("3 years, ₹999 -> accepted as Mid", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 3 },
        price: 999,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.level.name).toBe("Mid");
        expect(res.price).toBe(999);
      }
    });

    it("5 years, ₹550 -> accepted, below suggested range with non-blocking note", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 5 },
        price: 550,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.level.name).toBe("Mid");
        expect(res.belowSuggestedRange).toBe(true);
        expect(res.note).toContain("below the suggested range");
      }
    });

    it("7 years, ₹1,999 -> accepted as Senior (inclusive cap)", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 7 },
        price: 1999,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.level.name).toBe("Senior");
        expect(res.price).toBe(1999);
      }
    });

    it("8 years, ₹2,000 -> rejected, above cap", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 8 },
        price: 2000,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res).toMatchObject({
        ok: false,
        code: "ABOVE_CAP",
        message: "The maximum price for your experience level is ₹1,999.",
      });
    });

    it("12 years, ₹3,000 -> accepted as Expert", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 12 },
        price: 3000,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.level.name).toBe("Expert");
        expect(res.price).toBe(3000);
        expect(res.belowSuggestedRange).toBe(false);
      }
    });

    it("15 years, ₹3,001 -> rejected, above cap", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 15 },
        price: 3001,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res).toMatchObject({
        ok: false,
        code: "ABOVE_CAP",
        message: "The maximum price for your experience level is ₹3,000.",
      });
    });

    it("any verified experience, ₹498 -> rejected, below minimum", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 10 },
        price: 498,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res).toMatchObject({
        ok: false,
        code: "BELOW_MINIMUM",
        message: "The minimum session price is ₹499.",
      });
    });

    it("not verified, ₹700 -> rejected, experience not verified", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: null },
        price: 700,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res).toMatchObject({
        ok: false,
        code: "EXPERIENCE_NOT_VERIFIED",
        message: "Your experience must be verified before you can change your price.",
      });
    });

    it("respects custom admin-configured levels and platform minimum", () => {
      const customLevels = LEVELS.map((l) => (l.slug === "early" ? { ...l, maxPrice: 850 } : l));
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 1 },
        price: 820,
        levels: customLevels,
        minSessionPrice: 550,
      });
      expect(res.ok).toBe(true);

      const belowCustomMin = validatePrice({
        therapist: { verifiedYearsOfExperience: 1 },
        price: 520,
        levels: customLevels,
        minSessionPrice: 550,
      });
      expect(belowCustomMin).toMatchObject({
        ok: false,
        code: "BELOW_MINIMUM",
        message: "The minimum session price is ₹550.",
      });
    });

    it("allows Senior therapist to charge ₹600 (below suggested range)", () => {
      const res = validatePrice({
        therapist: { verifiedYearsOfExperience: 9 },
        price: 600,
        levels: LEVELS,
        minSessionPrice: MIN_SESSION_PRICE,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.belowSuggestedRange).toBe(true);
      }
    });
  });

  describe("planPriceCapMigration — acceptance tests", () => {
    it("produces exact expected migration actions and reports", () => {
      const therapists = [
        {
          id: "t1",
          name: "Early High",
          email: "t1@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 2,
          sessionFee: 1000,
          professionalTitle: "Counselling Psychologist",
        },
        {
          id: "t2",
          name: "Mid High",
          email: "t2@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 5,
          sessionFee: 1414,
          professionalTitle: "Clinical Psychologist",
        },
        {
          id: "t3",
          name: "Senior High",
          email: "t3@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 8,
          sessionFee: 2500,
          professionalTitle: "Psychotherapist",
        },
        {
          id: "t4",
          name: "Senior Ok",
          email: "t4@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 8,
          sessionFee: 1200,
          professionalTitle: "Psychotherapist",
        },
        {
          id: "t5",
          name: "Expert Ok",
          email: "t5@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 14,
          sessionFee: 3000,
          professionalTitle: "Senior Psychologist",
        },
        {
          id: "t6",
          name: "Unverified",
          email: "t6@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: null,
          sessionFee: 1500,
          professionalTitle: "Counsellor",
        },
        {
          id: "t7",
          name: "Below Min",
          email: "t7@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 4,
          sessionFee: 400,
          professionalTitle: "Counsellor",
        },
        {
          id: "t8",
          name: "Psychiatrist",
          email: "t8@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 4,
          sessionFee: 2500,
          professionalTitle: "Consultant Psychiatrist",
        },
        {
          id: "t9",
          name: "Exempt",
          email: "t9@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 4,
          sessionFee: 2500,
          professionalTitle: "Counsellor",
          isPriceCapExempt: true,
          priceCapExemptReason: "Specialisation surcharge",
        },
        {
          id: "t10",
          name: "Couples Cat",
          email: "t10@x.com",
          status: "APPROVED",
          verifiedYearsOfExperience: 2,
          sessionFee: 1200,
          professionalTitle: "Couples Therapist",
          categories: [
            { slug: "couples-therapy-marriage-counselling-online", name: "Couples Therapy" },
          ],
        },
      ];

      const plan = planPriceCapMigration(therapists, LEVELS, MIN_SESSION_PRICE);

      expect(plan.toUpdate.map((u) => [u.therapistId, u.oldPrice, u.newPrice, u.level])).toEqual([
        ["t1", 1000, 799, "Early"],
        ["t2", 1414, 999, "Mid"],
        ["t3", 2500, 1999, "Senior"],
        ["t10", 1200, 799, "Early"],
      ]);

      expect(plan.unchanged.map((u) => [u.therapistId, u.currentPrice])).toEqual([
        ["t4", 1200],
        ["t5", 3000],
      ]);

      expect(plan.reportForAdmin.map((r) => [r.therapistId, r.reason])).toEqual([
        ["t6", "EXPERIENCE_NOT_VERIFIED"],
        ["t7", "BELOW_MINIMUM"],
        ["t8", "EXCLUDED_SCOPE"],
        ["t9", "EXCLUDED_SCOPE"],
      ]);

      expect(plan.couplesFamilyReviewNotes.map((n) => n.therapistId)).toEqual(["t10"]);

      // Idempotency: re-running after applying updates produces zero toUpdate items
      const afterApply = therapists.map((t) => {
        const hit = plan.toUpdate.find((u) => u.therapistId === t.id);
        return hit ? { ...t, sessionFee: hit.newPrice } : t;
      });
      const secondPlan = planPriceCapMigration(afterApply, LEVELS, MIN_SESSION_PRICE);
      expect(secondPlan.toUpdate).toHaveLength(0);
    });
  });

  describe("buildTherapistPricingInfo", () => {
    it("blocks price changes when unverified", () => {
      const info = buildTherapistPricingInfo(
        { verifiedYearsOfExperience: null, sessionFee: 1000 },
        LEVELS,
        MIN_SESSION_PRICE
      );
      expect(info.canChangePrice).toBe(false);
      expect(info.blockReason).toBe(
        "Your experience must be verified before you can change your price."
      );
    });

    it("returns level, suggested range, cap, and below-range note for verified therapist", () => {
      const info = buildTherapistPricingInfo(
        { verifiedYearsOfExperience: 5, sessionFee: 550 },
        LEVELS,
        MIN_SESSION_PRICE
      );
      expect(info.canChangePrice).toBe(true);
      expect(info.level?.name).toBe("Mid");
      expect(info.suggestedMin).toBe(699);
      expect(info.suggestedMax).toBe(999);
      expect(info.maxPrice).toBe(999);
      expect(info.isBelowSuggestedRange).toBe(true);
      expect(info.note).toContain("below the suggested range");
    });
  });
});
