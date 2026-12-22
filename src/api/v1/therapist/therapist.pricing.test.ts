import { beforeEach, describe, expect, it, vi } from "vitest";
import { therapistService } from "./therapist.service";
import { therapistController } from "./therapist.controller";
import { prisma } from "../../../infrastructure/prisma/client";

const LEVELS = [
  {
    id: "lvl-early",
    name: "Early",
    slug: "early",
    minYears: 0,
    maxYears: 3,
    suggestedMin: "499",
    maxPrice: "799",
    isActive: true,
    sortOrder: 1,
  },
  {
    id: "lvl-mid",
    name: "Mid",
    slug: "mid",
    minYears: 3,
    maxYears: 7,
    suggestedMin: "699",
    maxPrice: "999",
    isActive: true,
    sortOrder: 2,
  },
  {
    id: "lvl-senior",
    name: "Senior",
    slug: "senior",
    minYears: 7,
    maxYears: 12,
    suggestedMin: "799",
    maxPrice: "1999",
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
    maxPrice: "3000",
    isActive: true,
    sortOrder: 4,
  },
];

vi.mock("../../../infrastructure/queues", () => ({
  emailQueue: { add: vi.fn().mockResolvedValue({}) },
}));

vi.mock("../../../infrastructure/prisma/client", () => {
  const tx = {
    experiencePriceLevel: { findMany: vi.fn() },
    platformSetting: { findUnique: vi.fn() },
    therapistProfile: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    therapistPriceChangeLog: {
      create: vi.fn(),
    },
    category: { findMany: vi.fn() },
    subCategory: { findMany: vi.fn() },
    user: { update: vi.fn() },
  };
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn((cb: any) => cb(tx)),
    },
  };
});

describe("therapist pricing enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.experiencePriceLevel.findMany as any).mockResolvedValue(LEVELS);
    (prisma.platformSetting.findUnique as any).mockResolvedValue({
      key: "min_session_price",
      value: "499",
    });
  });

  it("rejects sessionFee set during onboarding before experience is verified", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);

    await expect(
      therapistService.register(
        "user-1",
        {
          professionalTitle: "Counselling Psychologist",
          highestQualification: "MSc",
          graduationYear: "2020",
          licenseNumber: "LIC-1",
          licensingAuthority: "RCI",
          yearOfExperience: "4",
          languageSpoken: ["English"],
          currentWorkspace: "Private",
          practiceType: "Online",
          sessionFee: "700",
          currency: "INR",
          categories: [],
          subCategories: [],
          registrationCert: "cert",
          degreeCert: "deg",
          governmentId: "id",
          addressProof: "addr",
          geniuneDocumentConsent: true,
          ethicalAndConfidentialityConsent: true,
          serviceAndPrivacyPolicyConsent: true,
          profilePhoto: "photo",
        },
        "t@example.com",
        "Test",
        "Therapist"
      )
    ).rejects.toThrow("Your experience must be verified before you can change your price.");
  });

  it("blocks therapist from directly calling profile-update API with price above cap (HTTP 400)", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue({
      id: "t-1",
      userId: "u-1",
      status: "APPROVED",
      sessionFee: "700",
      verifiedYearsOfExperience: "2",
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
    });

    const req: any = {
      user: { therapistProfileId: "t-1" },
      body: { sessionFee: "800" },
    };
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    await therapistController.updateTherapistProfile(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 400,
        message: "The maximum price for your experience level is ₹799.",
      })
    );
    expect(prisma.therapistProfile.update).not.toHaveBeenCalled();
  });

  it("accepts valid price update immediately, logs it, and returns non-blocking note when below suggested range", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue({
      id: "t-1",
      userId: "u-1",
      status: "APPROVED",
      sessionFee: "800",
      verifiedYearsOfExperience: "5",
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
    });
    (prisma.therapistProfile.update as any).mockResolvedValue({
      id: "t-1",
      status: "APPROVED",
      sessionFee: "550",
      verifiedYearsOfExperience: "5",
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
      categories: [],
      subCategories: [],
      user: { firstName: "Test", lastName: "One", email: "t@example.com", profilePhoto: null },
    });

    const updated = await therapistService.updateTherapistProfile("t-1", { sessionFee: "550" });

    expect(prisma.therapistPriceChangeLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          therapistId: "t-1",
          oldPrice: 800,
          newPrice: 550,
          changedById: "u-1",
          changedByRole: "THERAPIST",
          reason: "therapist_update",
        }),
      })
    );
    expect(updated.priceNote).toContain("below the suggested range");
    expect(updated.pricing.level?.name).toBe("Mid");
  });

  it("allows unverified therapist to edit non-price profile fields", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue({
      id: "t-1",
      userId: "u-1",
      status: "APPROVED",
      sessionFee: "700",
      verifiedYearsOfExperience: null,
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
    });
    (prisma.therapistProfile.update as any).mockResolvedValue({
      id: "t-1",
      status: "APPROVED",
      sessionFee: "700",
      verifiedYearsOfExperience: null,
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
      categories: [],
      subCategories: [],
      user: { firstName: "Test", lastName: "One", email: "t@example.com", profilePhoto: null },
    });

    await therapistService.updateTherapistProfile("t-1", { about: "Updated bio" });

    expect(prisma.therapistProfile.update).toHaveBeenCalled();
    expect(prisma.therapistPriceChangeLog.create).not.toHaveBeenCalled();
  });

  it("forbids therapist from editing verifiedYearsOfExperience themselves (HTTP 403)", async () => {
    const req: any = {
      user: { therapistProfileId: "t-1" },
      body: { verifiedYearsOfExperience: 15 },
    };
    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    await therapistController.updateTherapistProfile(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 403,
        message: "Therapists cannot modify verifiedYearsOfExperience.",
      })
    );
  });

  it("deduplicates and resolves category and subcategory IDs or slugs during registration", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);
    (prisma.category.findMany as any).mockResolvedValue([{ id: "cat-1", slug: "self-identity" }]);
    (prisma.subCategory.findMany as any).mockResolvedValue([{ id: "sub-1", slug: "self-worth" }]);
    (prisma.therapistProfile.create as any).mockResolvedValue({
      id: "t-new",
      categories: [{ id: "cat-1" }],
      subCategories: [{ id: "sub-1" }],
    });

    await therapistService.register(
      "user-1",
      {
        professionalTitle: "Counselling Psychologist",
        highestQualification: "MSc",
        graduationYear: "2020",
        licenseNumber: "LIC-1",
        licensingAuthority: "RCI",
        yearOfExperience: "4",
        languageSpoken: ["English"],
        currentWorkspace: "Private",
        practiceType: "Online",
        currency: "INR",
        categories: ["cat-1", "cat-1", "self-identity"],
        subCategories: ["sub-1", "sub-1", "self-worth"],
        registrationCert: "cert",
        degreeCert: "deg",
        governmentId: "id",
        addressProof: "addr",
        geniuneDocumentConsent: true,
        ethicalAndConfidentialityConsent: true,
        serviceAndPrivacyPolicyConsent: true,
        profilePhoto: "photo",
      },
      "t@example.com",
      "Test",
      "Therapist"
    );

    expect(prisma.category.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { id: { in: ["cat-1", "self-identity"] } },
          { slug: { in: ["cat-1", "self-identity"] } },
        ],
      },
      select: { id: true, slug: true },
    });
    expect(prisma.therapistProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          categories: { connect: [{ id: "cat-1" }] },
          subCategories: { connect: [{ id: "sub-1" }] },
        }),
      })
    );
  });

  it("reports missing category IDs during registration", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);
    (prisma.category.findMany as any).mockResolvedValue([{ id: "cat-1" }]);

    await expect(
      therapistService.register(
        "user-1",
        {
          professionalTitle: "Counselling Psychologist",
          highestQualification: "MSc",
          graduationYear: "2020",
          licenseNumber: "LIC-1",
          licensingAuthority: "RCI",
          yearOfExperience: "4",
          languageSpoken: ["English"],
          currentWorkspace: "Private",
          practiceType: "Online",
          currency: "INR",
          categories: ["cat-1", "cat-missing"],
          subCategories: [],
          registrationCert: "cert",
          degreeCert: "deg",
          governmentId: "id",
          addressProof: "addr",
          geniuneDocumentConsent: true,
          ethicalAndConfidentialityConsent: true,
          serviceAndPrivacyPolicyConsent: true,
          profilePhoto: "photo",
        },
        "t@example.com",
        "Test",
        "Therapist"
      )
    ).rejects.toThrow("One or more categories not found: cat-missing");
  });
});
