import { Resend } from "resend";
import dotenv from "dotenv";
dotenv.config();

export type SenderObj = {
  name: string;
  email: string;
};

export interface BatchEmailMessage {
  to: string;
  subject: string;
  body: string;
  sender: SenderObj;
}

export interface BatchEmailFailure {
  email: string;
  error: string;
  code?: string;
}

export interface BatchEmailResult {
  sentCount: number;
  failedCount: number;
  failures: BatchEmailFailure[];
}

export interface BatchEmailOptions {
  chunkSize?: number;
  delayMs?: number;
  maxRetries?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

const RETRYABLE_RESEND_ERROR_NAMES = new Set([
  "rate_limit_exceeded",
  "application_error",
  "internal_server_error",
]);

let cachedClient: Resend | null = null;
let cachedApiKey: string | undefined;

const getResendClient = (): Resend => {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured");
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new Resend(apiKey);
    cachedApiKey = apiKey;
  }
  return cachedClient;
};

const formatFrom = (sender: SenderObj): string => {
  if (!sender?.email?.trim()) {
    throw new Error("Sender email address is required");
  }
  return sender.name?.trim()
    ? `${sender.name.trim()} <${sender.email.trim()}>`
    : sender.email.trim();
};

const escapeHtml = (input: string): string =>
  input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const HTML_TAG_REGEX =
  /<\/?(?:p|div|span|br|hr|h[1-6]|ul|ol|li|a|strong|b|em|i|u|s|del|mark|small|sup|sub|blockquote|code|pre|table|thead|tbody|tfoot|caption|tr|th|td|img|html|head|body|style|script|title|meta|link|section|article|header|footer|nav|main|aside|center|font|details|summary|figure|figcaption|dl|dt|dd|address|abbr|kbd)\b[^>]*>|<!DOCTYPE\b[^>]*>/i;

const decodeBasicEntities = (input: string): string =>
  input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");

export const prepareEmailBody = (body: string): { html: string; text?: string } => {
  const hasHtmlTags = HTML_TAG_REGEX.test(body);
  if (hasHtmlTags) {
    const stripped = body
      .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, "");

    const plainText = decodeBasicEntities(stripped)
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    return {
      html: body,
      ...(plainText ? { text: plainText } : {}),
    };
  }

  return {
    html: `<div style="font-family: Arial, sans-serif; line-height: 1.5;">${escapeHtml(body).replace(/\r?\n/g, "<br />")}</div>`,
    ...(body.trim() ? { text: body } : {}),
  };
};

const RETRYABLE_NETWORK_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "ENOTFOUND",
  "ECONNREFUSED",
]);

const isRetryableError = (name?: string, message?: string): boolean => {
  if (name && (RETRYABLE_RESEND_ERROR_NAMES.has(name) || RETRYABLE_NETWORK_CODES.has(name))) {
    return true;
  }
  if (
    message &&
    /\b(429|rate[_\s-]?limit|too many requests|timeout|timed out|temporarily|econnreset|etimedout|eai_again|fetch failed|socket hang up)\b/i.test(
      message
    )
  ) {
    return true;
  }
  return false;
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const sendEmail = async (
  to: string,
  subject: string,
  body: string,
  sender: SenderObj,
  cc?: string
) => {
  const resend = getResendClient();
  const { html, text } = prepareEmailBody(body);

  const result = await resend.emails.send({
    from: formatFrom(sender),
    to,
    subject,
    html,
    ...(text ? { text } : {}),
    ...(cc && { cc }),
  });

  if (result?.error) {
    const err = new Error(
      `Resend email failed (${result.error.name}): ${result.error.message}`
    ) as Error & { code?: string };
    err.code = result.error.name;
    throw err;
  }

  if (!result?.data?.id) {
    throw new Error("Resend email failed: missing email ID in response");
  }

  return result;
};

const sendSingleWithRetry = async (
  message: BatchEmailMessage,
  maxRetries: number,
  baseDelayMs: number,
  sleepFn: (ms: number) => Promise<void>
): Promise<BatchEmailResult> => {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await sendEmail(message.to, message.subject, message.body, message.sender);
      return { sentCount: 1, failedCount: 0, failures: [] };
    } catch (error) {
      const err = error as Error & { code?: string };
      if (attempt < maxRetries && isRetryableError(err.code, err.message)) {
        await sleepFn(Math.max(baseDelayMs, 500) * Math.pow(2, attempt));
        continue;
      }
      return {
        sentCount: 0,
        failedCount: 1,
        failures: [
          {
            email: message.to,
            error: err.message || "Unknown email error",
            ...(err.code ? { code: err.code } : {}),
          },
        ],
      };
    }
  }

  return {
    sentCount: 0,
    failedCount: 1,
    failures: [{ email: message.to, error: "Exhausted retries" }],
  };
};

export const sendEmailBatch = async (
  messages: BatchEmailMessage[],
  options: BatchEmailOptions = {}
): Promise<BatchEmailResult> => {
  if (messages.length === 0) {
    return { sentCount: 0, failedCount: 0, failures: [] };
  }

  const chunkSize = Math.min(Math.max(options.chunkSize ?? 100, 1), 100);
  const delayMs = options.delayMs ?? 600;
  const maxRetries = options.maxRetries ?? 3;
  const sleepFn = options.sleepFn ?? defaultSleep;

  if (messages.length === 1) {
    return sendSingleWithRetry(messages[0], maxRetries, delayMs, sleepFn);
  }

  let resend: Resend;
  try {
    resend = getResendClient();
  } catch (error) {
    const errMessage = (error as Error).message || "Email client initialization failed";
    return {
      sentCount: 0,
      failedCount: messages.length,
      failures: messages.map((m) => ({ email: m.to, error: errMessage })),
    };
  }

  let sentCount = 0;
  const failures: BatchEmailFailure[] = [];

  for (let offset = 0; offset < messages.length; offset += chunkSize) {
    if (offset > 0 && delayMs > 0) {
      await sleepFn(delayMs);
    }

    const chunk = messages.slice(offset, offset + chunkSize);

    let payload;
    try {
      payload = chunk.map((msg) => {
        const { html, text } = prepareEmailBody(msg.body);
        return {
          from: formatFrom(msg.sender),
          to: msg.to,
          subject: msg.subject,
          html,
          ...(text ? { text } : {}),
        };
      });
    } catch (error) {
      const errMessage = (error as Error).message || "Invalid email payload";
      for (const msg of chunk) {
        failures.push({ email: msg.to, error: errMessage });
      }
      continue;
    }

    let chunkHandled = false;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await resend.batch.send(payload, {
          batchValidation: "permissive",
        });

        if (result?.error) {
          if (attempt < maxRetries && isRetryableError(result.error.name, result.error.message)) {
            await sleepFn(Math.max(delayMs, 500) * Math.pow(2, attempt));
            continue;
          }

          for (const msg of chunk) {
            failures.push({
              email: msg.to,
              error: `Resend batch failed (${result.error.name}): ${result.error.message}`,
              code: result.error.name,
            });
          }
          chunkHandled = true;
          break;
        }

        const acceptedCount = Array.isArray(result?.data?.data)
          ? result.data.data.filter((item) => Boolean(item?.id)).length
          : 0;
        const batchErrors = Array.isArray(result?.data?.errors) ? result.data.errors : [];
        const failedIndices = new Set<number>();

        for (const batchErr of batchErrors) {
          if (typeof batchErr.index === "number") {
            failedIndices.add(batchErr.index);
          }
          const failedMsg = chunk[batchErr.index];
          failures.push({
            email: failedMsg?.to ?? `index:${batchErr.index}`,
            error: batchErr.message || "Batch validation error",
          });
        }

        const nonErrorIndices = chunk.map((_, idx) => idx).filter((idx) => !failedIndices.has(idx));
        const cappedAccepted = Math.min(acceptedCount, nonErrorIndices.length);
        sentCount += cappedAccepted;

        if (cappedAccepted < nonErrorIndices.length) {
          const fallbackError =
            cappedAccepted === 0 && batchErrors.length === 0
              ? "Resend batch returned no accepted email IDs"
              : "Resend batch did not return an accepted email ID";
          for (const idx of nonErrorIndices.slice(cappedAccepted)) {
            failures.push({
              email: chunk[idx].to,
              error: fallbackError,
            });
          }
        }

        chunkHandled = true;
        break;
      } catch (error) {
        const err = error as Error & { code?: string };
        if (attempt < maxRetries && isRetryableError(err.code, err.message)) {
          await sleepFn(Math.max(delayMs, 500) * Math.pow(2, attempt));
          continue;
        }

        for (const msg of chunk) {
          failures.push({
            email: msg.to,
            error: err.message || "Unexpected batch send error",
          });
        }
        chunkHandled = true;
        break;
      }
    }

    if (!chunkHandled) {
      for (const msg of chunk) {
        failures.push({ email: msg.to, error: "Exhausted retries" });
      }
    }
  }

  return {
    sentCount,
    failedCount: failures.length,
    failures,
  };
};
