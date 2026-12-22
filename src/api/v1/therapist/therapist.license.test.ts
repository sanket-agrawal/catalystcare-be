import { beforeEach, describe, expect, it, vi } from "vitest";
import { TherapistRegisterBody } from "./therapist.dto";
import { therapistService } from "./therapist.service";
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

const baseRegisterPayload = {
  professionalTitle: "Counselling Psychologist",
  highestQualification: "MSc Psychology",
  graduationYear: "2020",
  licensingAuthority: "RCI",
  yearOfExperience: "4",
  languageSpoken: ["English"],
  currentWorkspace: "Private Practice",
  practiceType: "Online",
  currency: "INR",
  categories: [],
  subCategories: [],
  registrationCert: "https://example.com/reg.pdf",
  degreeCert: "https://example.com/deg.pdf",
  governmentId: "https://example.com/id.pdf",
  addressProof: "https://example.com/addr.pdf",
  geniuneDocumentConsent: true,
  ethicalAndConfidentialityConsent: true,
  serviceAndPrivacyPolicyConsent: true,
  profilePhoto: "https://example.com/photo.jpg",
};

describe("optional licenseNumber", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.experiencePriceLevel.findMany as any).mockResolvedValue(LEVELS);
    (prisma.platformSetting.findUnique as any).mockResolvedValue({
      key: "min_session_price",
      value: "499",
    });
  });

  describe("TherapistRegisterBody Zod schema", () => {
    it("accepts omitted licenseNumber and normalizes to null", () => {
      const parsed = TherapistRegisterBody.parse(baseRegisterPayload);
      expect(parsed.licenseNumber).toBeNull();
    });

    it("normalizes null, empty string, and whitespace-only string to null", () => {
      expect(
        TherapistRegisterBody.parse({ ...baseRegisterPayload, licenseNumber: null }).licenseNumber
      ).toBeNull();
      expect(
        TherapistRegisterBody.parse({ ...baseRegisterPayload, licenseNumber: "" }).licenseNumber
      ).toBeNull();
      expect(
        TherapistRegisterBody.parse({ ...baseRegisterPayload, licenseNumber: "   " }).licenseNumber
      ).toBeNull();
    });

    it("trims non-empty licenseNumber", () => {
      const parsed = TherapistRegisterBody.parse({
        ...baseRegisterPayload,
        licenseNumber: "  RCI-12345  ",
      });
      expect(parsed.licenseNumber).toBe("RCI-12345");
    });

    it("rejects non-string non-null licenseNumber", () => {
      expect(() =>
        TherapistRegisterBody.parse({ ...baseRegisterPayload, licenseNumber: 12345 })
      ).toThrow();
    });
  });

  describe("therapistService.register", () => {
    it("saves null when licenseNumber is omitted", async () => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);
      (prisma.therapistProfile.create as any).mockResolvedValue({ id: "t-1", licenseNumber: null });

      await therapistService.register("user-1", baseRegisterPayload, "t1@example.com", "A", "B");

      expect(prisma.therapistProfile.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ licenseNumber: null }),
        })
      );
    });

    it.each([
      ["empty string", ""],
      ["whitespace-only string", "   "],
      ["null", null],
    ])("normalizes %s licenseNumber to null", async (_label, inputValue) => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);
      (prisma.therapistProfile.create as any).mockResolvedValue({ id: "t-1", licenseNumber: null });

      await therapistService.register(
        "user-1",
        { ...baseRegisterPayload, licenseNumber: inputValue },
        "t1@example.com",
        "A",
        "B"
      );

      expect(prisma.therapistProfile.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ licenseNumber: null }),
        })
      );
    });

    it("allows registering two therapists without licenseNumber", async () => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);
      (prisma.therapistProfile.create as any)
        .mockResolvedValueOnce({ id: "t-1", licenseNumber: null })
        .mockResolvedValueOnce({ id: "t-2", licenseNumber: null });

      const first = await therapistService.register(
        "user-1",
        baseRegisterPayload,
        "t1@example.com",
        "First",
        "Therapist"
      );
      const second = await therapistService.register(
        "user-2",
        { ...baseRegisterPayload, licenseNumber: "" },
        "t2@example.com",
        "Second",
        "Therapist"
      );

      expect(first.licenseNumber).toBeNull();
      expect(second.licenseNumber).toBeNull();
      expect(prisma.therapistProfile.create).toHaveBeenCalledTimes(2);
    });

    it("saves trimmed non-empty licenseNumber", async () => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(null);
      (prisma.therapistProfile.create as any).mockResolvedValue({
        id: "t-3",
        licenseNumber: "A12345",
      });

      await therapistService.register(
        "user-3",
        { ...baseRegisterPayload, licenseNumber: "  A12345  " },
        "t3@example.com",
        "Third",
        "Therapist"
      );

      expect(prisma.therapistProfile.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ licenseNumber: "A12345" }),
        })
      );
    });
  });

  describe("therapistService.updateTherapistProfile", () => {
    const existingProfile = {
      id: "t-1",
      userId: "u-1",
      status: "APPROVED",
      licenseNumber: "OLD-LIC-1",
      sessionFee: "700",
      verifiedYearsOfExperience: null,
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
    };

    const returnedProfile = {
      ...existingProfile,
      categories: [],
      subCategories: [],
      user: { firstName: "A", lastName: "B", email: "t@example.com", profilePhoto: null },
    };

    it("preserves existing licenseNumber when omitted from payload", async () => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(existingProfile);
      (prisma.therapistProfile.update as any).mockResolvedValue(returnedProfile);

      await therapistService.updateTherapistProfile("t-1", { about: "Updated bio" });

      expect(prisma.therapistProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ licenseNumber: undefined }),
        })
      );
    });

    it.each([
      ["empty string", ""],
      ["whitespace-only string", "   "],
      ["null", null],
    ])("clears licenseNumber to null when updated with %s", async (_label, inputValue) => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(existingProfile);
      (prisma.therapistProfile.update as any).mockResolvedValue({
        ...returnedProfile,
        licenseNumber: null,
      });

      await therapistService.updateTherapistProfile("t-1", { licenseNumber: inputValue });

      expect(prisma.therapistProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ licenseNumber: null }),
        })
      );
    });

    it("trims and updates non-empty licenseNumber", async () => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue(existingProfile);
      (prisma.therapistProfile.update as any).mockResolvedValue({
        ...returnedProfile,
        licenseNumber: "NEW-LIC-2",
      });

      await therapistService.updateTherapistProfile("t-1", { licenseNumber: "  NEW-LIC-2  " });

      expect(prisma.therapistProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ licenseNumber: "NEW-LIC-2" }),
        })
      );
    });
  });

  describe("therapistService.profile", () => {
    it("returns profile cleanly when licenseNumber is null", async () => {
      (prisma.therapistProfile.findUnique as any).mockResolvedValue({
        id: "t-1",
        licenseNumber: null,
        sessionFee: null,
        verifiedYearsOfExperience: null,
        experienceLevelOverrideId: null,
        experienceLevelOverride: null,
        isPriceCapExempt: false,
        priceCapExemptReason: null,
        categories: [],
        subCategories: [],
        user: { profilePhoto: null },
      });

      const result = await therapistService.profile("t-1");
      expect(result.licenseNumber).toBeNull();
    });
  });
});
