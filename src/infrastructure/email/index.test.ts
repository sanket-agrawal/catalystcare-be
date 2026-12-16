import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resendMocks = vi.hoisted(() => ({
  emailsSend: vi.fn(),
  batchSend: vi.fn(),
}));

vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(() => ({
    emails: { send: resendMocks.emailsSend },
    batch: { send: resendMocks.batchSend },
  })),
}));

import { prepareEmailBody, sendEmail, sendEmailBatch } from "./index";

describe("infrastructure/email", () => {
  const originalApiKey = process.env.RESEND_API_KEY;
  const sender = { name: "CatalystCare", email: "info@catalystcare.in" };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = "re_test_key_123";
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalApiKey;
    }
  });

  describe("prepareEmailBody", () => {
    it("wraps plain text in HTML and keeps plain text fallback", () => {
      const result = prepareEmailBody("Hello Team & Co (2 < 5)\nLine 2");
      expect(result.html).toContain("Hello Team &amp; Co (2 &lt; 5)<br />Line 2");
      expect(result.text).toBe("Hello Team & Co (2 < 5)\nLine 2");
    });

    it("preserves HTML content, strips head/style/script and tags, and decodes entities for text fallback", () => {
      const result = prepareEmailBody(
        "<!DOCTYPE html><html><head><title>Ignored</title><style>body { color: red; }</style></head><body><p>Hello &amp; <strong>World</strong></p></body></html>"
      );
      expect(result.html).toContain("<style>body { color: red; }</style>");
      expect(result.text).toBe("Hello & World");
    });

    it("does not misclassify plain text with angle brackets as HTML", () => {
      const result = prepareEmailBody("Choose <option A> or verify x<y and y>z\nNext line");
      expect(result.html).toContain(
        "Choose &lt;option A&gt; or verify x&lt;y and y&gt;z<br />Next line"
      );
      expect(result.text).toBe("Choose <option A> or verify x<y and y>z\nNext line");
    });
  });

  describe("sendEmail", () => {
    it("throws when RESEND_API_KEY is missing", async () => {
      delete process.env.RESEND_API_KEY;
      await expect(sendEmail("user@example.com", "Subject", "Body", sender)).rejects.toThrow(
        "RESEND_API_KEY is not configured"
      );
    });

    it("throws when Resend returns an error object instead of silently resolving", async () => {
      resendMocks.emailsSend.mockResolvedValue({
        data: null,
        error: { name: "validation_error", message: "Domain not verified" },
      });

      await expect(sendEmail("user@example.com", "Subject", "<p>Body</p>", sender)).rejects.toThrow(
        "Resend email failed (validation_error): Domain not verified"
      );
    });

    it("returns Resend result when email is accepted", async () => {
      resendMocks.emailsSend.mockResolvedValue({
        data: { id: "email-id-1" },
        error: null,
      });

      const res = await sendEmail("user@example.com", "Subject", "<p>Body</p>", sender);
      expect(res.data?.id).toBe("email-id-1");
      expect(resendMocks.emailsSend).toHaveBeenCalledWith({
        from: "CatalystCare <info@catalystcare.in>",
        to: "user@example.com",
        subject: "Subject",
        html: "<p>Body</p>",
        text: "Body",
      });
    });
  });

  describe("sendEmailBatch", () => {
    it("uses batch.send with permissive validation and retries rate limits", async () => {
      const sleepFn = vi.fn().mockResolvedValue(undefined);
      resendMocks.batchSend
        .mockResolvedValueOnce({
          data: null,
          error: { name: "rate_limit_exceeded", message: "Too many requests" },
        })
        .mockResolvedValueOnce({
          data: {
            data: [{ id: "id-1" }, { id: "id-2" }],
            errors: [],
          },
          error: null,
        });

      const result = await sendEmailBatch(
        [
          { to: "a@example.com", subject: "Hi", body: "Hello", sender },
          { to: "b@example.com", subject: "Hi", body: "Hello", sender },
        ],
        { sleepFn, delayMs: 600, maxRetries: 2 }
      );

      expect(sleepFn).toHaveBeenCalledTimes(1);
      expect(resendMocks.batchSend).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ sentCount: 2, failedCount: 0, failures: [] });
    });

    it("counts only accepted emails and reports partial failures", async () => {
      const sleepFn = vi.fn().mockResolvedValue(undefined);
      resendMocks.batchSend.mockResolvedValue({
        data: {
          data: [{ id: "id-1" }, { id: "id-3" }],
          errors: [{ index: 1, message: "Invalid recipient" }],
        },
        error: null,
      });

      const result = await sendEmailBatch(
        [
          { to: "a@example.com", subject: "Hi", body: "Hello", sender },
          { to: "bad@example.com", subject: "Hi", body: "Hello", sender },
          { to: "c@example.com", subject: "Hi", body: "Hello", sender },
        ],
        { sleepFn, delayMs: 0 }
      );

      expect(result).toEqual({
        sentCount: 2,
        failedCount: 1,
        failures: [{ email: "bad@example.com", error: "Invalid recipient" }],
      });
    });

    it("chunks large recipient lists into batches of 100 and paces between chunks", async () => {
      const sleepFn = vi.fn().mockResolvedValue(undefined);
      resendMocks.batchSend.mockImplementation(async (payload: unknown[]) => ({
        data: {
          data: payload.map((_, i) => ({ id: `id-${i}` })),
          errors: [],
        },
        error: null,
      }));

      const messages = Array.from({ length: 105 }, (_, i) => ({
        to: `user${i}@example.com`,
        subject: "Update",
        body: "Hello",
        sender,
      }));

      const result = await sendEmailBatch(messages, { sleepFn, delayMs: 600 });

      expect(resendMocks.batchSend).toHaveBeenCalledTimes(2);
      expect(resendMocks.batchSend.mock.calls[0][0]).toHaveLength(100);
      expect(resendMocks.batchSend.mock.calls[1][0]).toHaveLength(5);
      expect(sleepFn).toHaveBeenCalledWith(600);
      expect(result).toEqual({ sentCount: 105, failedCount: 0, failures: [] });
    });

    it("accounts for missing accepted IDs when batch returns fewer IDs than non-error items", async () => {
      const sleepFn = vi.fn().mockResolvedValue(undefined);
      resendMocks.batchSend.mockResolvedValue({
        data: {
          data: [{ id: "id-1" }],
          errors: [],
        },
        error: null,
      });

      const result = await sendEmailBatch(
        [
          { to: "a@example.com", subject: "Hi", body: "Hello", sender },
          { to: "b@example.com", subject: "Hi", body: "Hello", sender },
          { to: "c@example.com", subject: "Hi", body: "Hello", sender },
        ],
        { sleepFn, delayMs: 0 }
      );

      expect(result).toEqual({
        sentCount: 1,
        failedCount: 2,
        failures: [
          { email: "b@example.com", error: "Resend batch did not return an accepted email ID" },
          { email: "c@example.com", error: "Resend batch did not return an accepted email ID" },
        ],
      });
    });

    it("returns failures instead of throwing when sender email is invalid in batch mode", async () => {
      const result = await sendEmailBatch([
        { to: "a@example.com", subject: "Hi", body: "Hello", sender: { name: "X", email: "" } },
        { to: "b@example.com", subject: "Hi", body: "Hello", sender: { name: "X", email: "" } },
      ]);

      expect(resendMocks.batchSend).not.toHaveBeenCalled();
      expect(result).toEqual({
        sentCount: 0,
        failedCount: 2,
        failures: [
          { email: "a@example.com", error: "Sender email address is required" },
          { email: "b@example.com", error: "Sender email address is required" },
        ],
      });
    });

    it("retries transient fetch/network errors in batch mode", async () => {
      const sleepFn = vi.fn().mockResolvedValue(undefined);
      resendMocks.batchSend.mockRejectedValueOnce(new Error("fetch failed")).mockResolvedValueOnce({
        data: { data: [{ id: "id-1" }, { id: "id-2" }], errors: [] },
        error: null,
      });

      const result = await sendEmailBatch(
        [
          { to: "a@example.com", subject: "Hi", body: "Hello", sender },
          { to: "b@example.com", subject: "Hi", body: "Hello", sender },
        ],
        { sleepFn, delayMs: 0, maxRetries: 1 }
      );

      expect(sleepFn).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ sentCount: 2, failedCount: 0, failures: [] });
    });
  });
});
