import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const prismaMocks = vi.hoisted(() => ({
  userFindMany: vi.fn(),
  therapistProfileFindMany: vi.fn(),
  emailBlastLogCreate: vi.fn(),
}));

const emailMocks = vi.hoisted(() => ({
  sendEmailBatch: vi.fn(),
}));

vi.mock("../prisma/client", () => ({
  prisma: {
    user: { findMany: prismaMocks.userFindMany },
    therapistProfile: { findMany: prismaMocks.therapistProfileFindMany },
    emailBlastLog: { create: prismaMocks.emailBlastLogCreate },
  },
}));

vi.mock("../email/index", () => ({
  sendEmailBatch: emailMocks.sendEmailBatch,
}));

vi.mock("bullmq", () => ({
  Worker: vi.fn().mockImplementation(() => ({
    on: vi.fn(),
  })),
}));

import { processEmailBlastJob, type BlastData } from "./emailBlast.worker";
import { emailService } from "../../api/v1/email/email.service";

const createMockJob = (data: BlastData, overrides: Partial<Job<BlastData>> = {}): Job<BlastData> =>
  ({
    id: "job-1",
    data,
    attemptsMade: 0,
    opts: { attempts: 1 },
    ...overrides,
  }) as Job<BlastData>;

describe("emailBlast.worker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMocks.emailBlastLogCreate.mockResolvedValue({ id: "log-1" });
  });

  it("delivers to ALL_THERAPISTS and logs actual sent count", async () => {
    prismaMocks.therapistProfileFindMany.mockResolvedValue([
      { user: { email: "Therapist1@example.com" } },
      { user: { email: "therapist2@example.com" } },
      { user: { email: " therapist3@example.com " } },
      { user: { email: "therapist4@example.com" } },
    ]);
    emailMocks.sendEmailBatch.mockResolvedValue({
      sentCount: 4,
      failedCount: 0,
      failures: [],
    });

    const payload = await emailService.emailBlastService({
      target: "ALL_THERAPISTS",
      subject: "Therapist Notice",
      content: "Please check your schedule",
      reason: "schedule-update",
      adminId: "admin-1",
    });

    const result = await processEmailBlastJob(createMockJob(payload));

    expect(prismaMocks.therapistProfileFindMany).toHaveBeenCalledWith({
      where: { user: { isEmailVerified: true } },
      select: { user: { select: { email: true } } },
    });
    expect(emailMocks.sendEmailBatch).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ to: "therapist1@example.com", subject: "Therapist Notice" }),
        expect.objectContaining({ to: "therapist3@example.com" }),
      ])
    );
    expect(prismaMocks.emailBlastLogCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        carriedFor: "ALL_THERAPISTS",
        totalEmailSent: 4,
        adminId: "admin-1",
      }),
    });
    expect(result).toEqual({ sent: 4, failed: 0, failures: [] });
  });

  it("delivers to ALL_USERS and logs only accepted emails on partial failure", async () => {
    prismaMocks.userFindMany.mockResolvedValue([
      { email: "user1@example.com" },
      { email: "user2@example.com" },
      { email: "user3@example.com" },
    ]);
    emailMocks.sendEmailBatch.mockResolvedValue({
      sentCount: 2,
      failedCount: 1,
      failures: [{ email: "user2@example.com", error: "Mailbox unavailable" }],
    });

    const payload = await emailService.emailBlastService({
      target: "ALL_USERS",
      subject: "Platform Update",
      content: "<p>Hello users</p>",
      reason: "announcement",
      adminId: "admin-1",
    });

    const result = await processEmailBlastJob(createMockJob(payload));

    expect(prismaMocks.emailBlastLogCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        carriedFor: "ALL_USERS",
        totalEmailSent: 2,
      }),
    });
    expect(result.sent).toBe(2);
    expect(result.failed).toBe(1);
  });

  it("parses CUSTOM_CSV end-to-end with BOM/case-insensitive header and delivers to parsed recipients", async () => {
    const csvContent =
      "\uFEFF Email , Name \r\n Alice@Example.com ,Alice\r\nbad-email,Invalid\r\nbob@example.com,Bob\r\n";
    const payload = await emailService.emailBlastService({
      target: "CUSTOM_CSV",
      subject: "CSV Campaign",
      content: "Campaign body",
      reason: "campaign",
      adminId: "admin-2",
      csvFile: {
        fieldname: "file",
        originalname: "recipients.csv",
        encoding: "7bit",
        mimetype: "text/csv",
        size: Buffer.byteLength(csvContent),
        buffer: Buffer.from(csvContent, "utf8"),
      } as Express.Multer.File,
    });

    emailMocks.sendEmailBatch.mockResolvedValue({
      sentCount: 2,
      failedCount: 0,
      failures: [],
    });

    const result = await processEmailBlastJob(createMockJob(payload));

    expect(emailMocks.sendEmailBatch).toHaveBeenCalledWith([
      expect.objectContaining({ to: "alice@example.com", subject: "CSV Campaign" }),
      expect.objectContaining({ to: "bob@example.com", subject: "CSV Campaign" }),
    ]);
    expect(prismaMocks.emailBlastLogCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        carriedFor: "CUSTOM_CSV",
        totalEmailSent: 2,
      }),
    });
    expect(result).toEqual({ sent: 2, failed: 0, failures: [] });
  });

  it("logs 0 sent and throws when all emails fail on final attempt", async () => {
    prismaMocks.therapistProfileFindMany.mockResolvedValue([
      { user: { email: "t1@example.com" } },
      { user: { email: "t2@example.com" } },
    ]);
    emailMocks.sendEmailBatch.mockResolvedValue({
      sentCount: 0,
      failedCount: 2,
      failures: [
        {
          email: "t1@example.com",
          error: "Resend batch failed (invalid_from_address): Domain not verified",
        },
        {
          email: "t2@example.com",
          error: "Resend batch failed (invalid_from_address): Domain not verified",
        },
      ],
    });

    await expect(
      processEmailBlastJob(
        createMockJob({
          target: "ALL_THERAPISTS",
          subject: "Hello",
          content: "Body",
          reason: "test",
          adminId: "admin-1",
        })
      )
    ).rejects.toThrow("Email blast delivery failed for all 2 recipient(s)");

    expect(prismaMocks.emailBlastLogCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        carriedFor: "ALL_THERAPISTS",
        totalEmailSent: 0,
      }),
    });
  });
});
