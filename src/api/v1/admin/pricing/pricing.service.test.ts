import { beforeEach, describe, expect, it, vi } from "vitest";
import { pricingService } from "./pricing.service";
import { prisma } from "../../../../infrastructure/prisma/client";
import { emailQueue } from "../../../../infrastructure/queues";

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

vi.mock("../../../../infrastructure/queues", () => ({
  emailQueue: { add: vi.fn().mockResolvedValue({}) },
}));

vi.mock("../../../../infrastructure/prisma/client", () => {
  const tx = {
    experiencePriceLevel: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    platformSetting: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    therapistProfile: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    therapistPriceChangeLog: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn((cb: any) => cb(tx)),
    },
  };
});

describe("admin pricingService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.experiencePriceLevel.findMany as any).mockResolvedValue(LEVELS);
    (prisma.platformSetting.findUnique as any).mockResolvedValue({
      key: "min_session_price",
      value: "499",
    });
  });

  it("raises cap and notifies therapist without changing price when moving up a level", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue({
      id: "t-1",
      sessionFee: "750",
      verifiedYearsOfExperience: "2",
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
      user: { id: "u-1", firstName: "Asha", lastName: "Rao", email: "asha@example.com" },
    });
    (prisma.therapistProfile.update as any).mockResolvedValue({
      id: "t-1",
      sessionFee: "750",
      verifiedYearsOfExperience: "4",
      experienceVerifiedAt: new Date(),
      experienceVerifiedById: "admin-1",
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
    });

    const result = await pricingService.updateTherapistExperience(
      "t-1",
      { verifiedYearsOfExperience: 4 },
      "admin-1"
    );

    expect(result.priceAutoLowered).toBe(false);
    expect(result.newPrice).toBe(750);
    expect(result.pricing.level?.name).toBe("Mid");
    expect(result.pricing.maxPrice).toBe(999);
    expect(prisma.therapistPriceChangeLog.create).not.toHaveBeenCalled();
    expect(emailQueue.add).toHaveBeenCalledWith(
      "therapistPriceLevelChange",
      expect.objectContaining({
        to: "asha@example.com",
        subject: expect.stringContaining("Increased"),
      })
    );
  });

  it("lowers price to new cap, logs change, and notifies when moving down a level", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue({
      id: "t-2",
      sessionFee: "1500",
      verifiedYearsOfExperience: "8",
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
      priceCapExemptReason: null,
      user: { id: "u-2", firstName: "Vikram", lastName: "Sen", email: "vikram@example.com" },
    });
    (prisma.experiencePriceLevel.findUnique as any).mockResolvedValue(LEVELS[1]);
    (prisma.therapistProfile.update as any).mockResolvedValue({
      id: "t-2",
      sessionFee: "999",
      verifiedYearsOfExperience: "8",
      experienceVerifiedAt: new Date(),
      experienceVerifiedById: "admin-1",
      experienceLevelOverrideId: "lvl-mid",
      experienceLevelOverride: LEVELS[1],
      isPriceCapExempt: false,
      priceCapExemptReason: null,
    });

    const result = await pricingService.updateTherapistExperience(
      "t-2",
      { experienceLevelOverrideId: "lvl-mid" },
      "admin-1"
    );

    expect(result.priceAutoLowered).toBe(true);
    expect(result.oldPrice).toBe(1500);
    expect(result.newPrice).toBe(999);
    expect(prisma.therapistPriceChangeLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          therapistId: "t-2",
          oldPrice: 1500,
          newPrice: 999,
          changedById: "admin-1",
          changedByRole: "ADMIN",
          reason: "admin_level_change_cap",
        }),
      })
    );
    expect(emailQueue.add).toHaveBeenCalledWith(
      "therapistPriceLevelChange",
      expect.objectContaining({ to: "vikram@example.com" })
    );
  });

  it("rejects admin price updates above cap", async () => {
    (prisma.therapistProfile.findUnique as any).mockResolvedValue({
      id: "t-1",
      sessionFee: "700",
      verifiedYearsOfExperience: "2",
      experienceLevelOverrideId: null,
      experienceLevelOverride: null,
      isPriceCapExempt: false,
    });

    await expect(
      pricingService.updateTherapistPrice(
        "t-1",
        { sessionFee: 800, reason: "admin_update" },
        "admin-1"
      )
    ).rejects.toThrow("The maximum price for your experience level is ₹799.");
    expect(prisma.therapistProfile.update).not.toHaveBeenCalled();
  });

  it("handles bulk price import per row with server-side validation and logging", async () => {
    (prisma.therapistProfile.findUnique as any)
      .mockResolvedValueOnce({
        id: "t-ok",
        sessionFee: "600",
        verifiedYearsOfExperience: "5",
        experienceLevelOverrideId: null,
        experienceLevelOverride: null,
        isPriceCapExempt: false,
      })
      .mockResolvedValueOnce({
        id: "t-cap",
        sessionFee: "700",
        verifiedYearsOfExperience: "2",
        experienceLevelOverrideId: null,
        experienceLevelOverride: null,
        isPriceCapExempt: false,
      });
    (prisma.therapistProfile.update as any).mockResolvedValue({});

    const summary = await pricingService.bulkUpdateTherapistPrices(
      {
        reason: "bulk_import",
        items: [
          { therapistId: "t-ok", sessionFee: 999 },
          { therapistId: "t-cap", sessionFee: 850 },
        ],
      },
      "admin-1"
    );

    expect(summary.acceptedCount).toBe(1);
    expect(summary.rejectedCount).toBe(1);
    expect(summary.rejected[0]).toMatchObject({
      therapistId: "t-cap",
      code: "ABOVE_CAP",
      message: "The maximum price for your experience level is ₹799.",
    });
    expect(prisma.therapistPriceChangeLog.create).toHaveBeenCalledTimes(1);
  });

  it("rejects overlapping level ranges on createLevel", async () => {
    await expect(
      pricingService.createLevel({
        name: "Overlap",
        slug: "overlap",
        minYears: 2,
        maxYears: 5,
        maxPrice: 900,
        isActive: true,
        sortOrder: 5,
      })
    ).rejects.toThrow(/overlaps/i);
  });
});
