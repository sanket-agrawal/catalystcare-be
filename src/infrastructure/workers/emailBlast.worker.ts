import { Job, Worker } from "bullmq";
import { prisma } from "../prisma/client";
import { sendEmailBatch } from "../email/index";
import { redisConnection } from "../redis/index";
import { emailFromAddress } from "../../shared/config/email.config";
import { isValidEmail } from "../../shared/utils/email";

export interface BlastData {
  reason: string;
  adminId: string;
  target: string;
  subject: string;
  content: string;
  singleEmail?: string;
  csvEmails?: string[];
}

export const normalizeRecipients = (emails: Array<string | null | undefined>): string[] => {
  const validEmails: string[] = [];
  for (const raw of emails) {
    if (typeof raw !== "string") continue;
    const normalized = raw.trim().toLowerCase();
    if (normalized && isValidEmail(normalized)) {
      validEmails.push(normalized);
    }
  }
  return [...new Set(validEmails)];
};

export const resolveBlastRecipients = async (data: BlastData): Promise<string[]> => {
  const { target, csvEmails, singleEmail } = data;

  switch (target) {
    case "ALL_USERS": {
      const users = await prisma.user.findMany({
        where: { isEmailVerified: true },
        select: { email: true },
      });
      return normalizeRecipients(users.map((u: { email: string }) => u.email));
    }

    case "ALL_THERAPISTS": {
      const therapists = await prisma.therapistProfile.findMany({
        where: { user: { isEmailVerified: true } },
        select: { user: { select: { email: true } } },
      });
      return normalizeRecipients(therapists.map((t: { user: { email: string } }) => t.user.email));
    }

    case "INACTIVE_USERS": {
      const users = await prisma.user.findMany({
        where: {
          isEmailVerified: true,
          lastLogin: {
            lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          },
        },
        select: { email: true },
      });
      return normalizeRecipients(users.map((u: { email: string }) => u.email));
    }

    case "CUSTOM_CSV":
      return normalizeRecipients(Array.isArray(csvEmails) ? csvEmails : []);

    case "TEST_EMAILS":
      return ["mailsanketagrawal@gmail.com"];

    case "SINGLE_EMAIL":
      return normalizeRecipients([singleEmail]);

    default:
      throw new Error(`Unsupported email blast target: ${target}`);
  }
};

export const processEmailBlastJob = async (job: Job<BlastData>) => {
  const data = job.data;
  const { target, subject, content, reason, singleEmail, adminId } = data;

  const recipients = await resolveBlastRecipients(data);
  console.log(
    `[emailBlastWorker] Job ${job.id} (${target}): resolved ${recipients.length} valid recipient(s)`
  );

  const sender = emailFromAddress().infoEmail;
  const messages = recipients.map((email) => ({
    to: email,
    subject,
    body: content,
    sender,
  }));

  const { sentCount, failedCount, failures } = await sendEmailBatch(messages);

  if (failedCount > 0) {
    console.error(
      `[emailBlastWorker] Job ${job.id} (${target}): ${failedCount}/${recipients.length} recipient(s) failed`,
      failures
    );
  }

  const maxAttempts = job.opts?.attempts ?? 1;
  const isFinalAttempt = (job.attemptsMade ?? 0) + 1 >= maxAttempts;

  if (recipients.length > 0 && sentCount === 0) {
    if (isFinalAttempt) {
      await prisma.emailBlastLog.create({
        data: {
          reason,
          carriedFor: target,
          totalEmailSent: 0,
          subject,
          content,
          initiatedAt: new Date(),
          singleEmail: singleEmail ?? null,
          adminId,
        },
      });
    }

    const firstError = failures[0]?.error || "Unknown email delivery failure";
    throw new Error(
      `Email blast delivery failed for all ${recipients.length} recipient(s): ${firstError}`
    );
  }

  await prisma.emailBlastLog.create({
    data: {
      reason,
      carriedFor: target,
      totalEmailSent: sentCount,
      subject,
      content,
      initiatedAt: new Date(),
      singleEmail: singleEmail ?? null,
      adminId,
    },
  });

  return {
    sent: sentCount,
    failed: failedCount,
    failures,
  };
};

export const emailBlastWorker = new Worker<BlastData>("email-blast-queue", processEmailBlastJob, {
  connection: redisConnection,
  lockDuration: 5 * 60 * 1000,
});

emailBlastWorker.on("completed", (job, result) => {
  console.log(
    `✅ [emailBlastWorker] Job ${job.id} completed: sent=${result?.sent ?? 0}, failed=${result?.failed ?? 0}`
  );
});

emailBlastWorker.on("failed", (job, err) => {
  console.error(`❌ [emailBlastWorker] Job ${job ? job.id : "unknown"} failed:`, err.message);
});

emailBlastWorker.on("error", (err) => {
  console.error("❌ [emailBlastWorker] Worker error:", err);
});
