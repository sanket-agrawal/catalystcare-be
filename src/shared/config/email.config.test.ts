import { describe, expect, it } from "vitest";
import {
  emailFromAddress,
  emailSubjects,
  organizationOnboardingSubjects,
  programSlotBookingSubjects,
  therapistSessionSubjects,
  webinarEmailSubjects,
} from "./email.config";

describe("emailSubjects", () => {
  it("interpolates names into assessment and reschedule subjects", () => {
    const s = emailSubjects("Dr. A", "Client B", "Burnout Check");
    expect(s.assessmentResults).toContain("Burnout Check");
    expect(s.rescheduleSessionConfirmationClient).toContain("Dr. A");
    expect(s.rescheduleSessionConfirmationTherapist).toContain("Client B");
  });
});

describe("webinarEmailSubjects", () => {
  it("includes webinar title in each subject", () => {
    const s = webinarEmailSubjects("Sleep & Stress");
    expect(s.clinetRegistrationConfirmation).toContain("Sleep & Stress");
    expect(s.reminder).toContain("Sleep & Stress");
  });
});

describe("organizationOnboardingSubjects", () => {
  it("embeds organization name", () => {
    const s = organizationOnboardingSubjects("Acme Clinic");
    expect(s.onboardingInitiated).toContain("Acme Clinic");
    expect(s.adminInvite).toContain("Acme Clinic");
  });
});

describe("emailFromAddress", () => {
  it("returns fixed sender profiles", () => {
    const from = emailFromAddress();
    expect(from.otpSending.email).toMatch(/@/);
    expect(from.onboarding.name).toContain("CatalystCare");
  });

  it("overrides OTP sender addresses when EMAIL_OTP_FROM_ADDRESS is set", () => {
    const original = process.env.EMAIL_OTP_FROM_ADDRESS;
    try {
      process.env.EMAIL_OTP_FROM_ADDRESS = "onboarding@resend.dev";
      const from = emailFromAddress();
      expect(from.otpSending.email).toBe("onboarding@resend.dev");
      expect(from.otpVerification.email).toBe("onboarding@resend.dev");
    } finally {
      if (original === undefined) {
        delete process.env.EMAIL_OTP_FROM_ADDRESS;
      } else {
        process.env.EMAIL_OTP_FROM_ADDRESS = original;
      }
    }
  });

  it("falls back to noreply@catalystcare.in when EMAIL_OTP_FROM_ADDRESS is unset", () => {
    const original = process.env.EMAIL_OTP_FROM_ADDRESS;
    try {
      delete process.env.EMAIL_OTP_FROM_ADDRESS;
      const from = emailFromAddress();
      expect(from.otpSending.email).toBe("noreply@catalystcare.in");
      expect(from.otpVerification.email).toBe("noreply@catalystcare.in");
    } finally {
      if (original !== undefined) {
        process.env.EMAIL_OTP_FROM_ADDRESS = original;
      }
    }
  });
});

describe("programSlotBookingSubjects", () => {
  it("includes session number and names", () => {
    const s = programSlotBookingSubjects("Gold", 3, "Anxiety Program", "Chris", "Dr. Lee");
    expect(s.clientSlotBookingConfirmation).toContain("Session 3");
    expect(s.clientSlotBookingConfirmation).toContain("Anxiety Program");
    expect(s.therapistSlotBookingConfirmation).toContain("Chris");
  });
});

describe("therapistSessionSubjects", () => {
  it("returns reschedule-related subjects", () => {
    const s = therapistSessionSubjects();
    expect(s.adminNotification).toContain("Reschedule");
    expect(s.therapistNotification).toContain("Reschedule");
  });
});
