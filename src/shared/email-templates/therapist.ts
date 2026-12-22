import { serverConfig } from "../../shared/config/server.config";

export const registrationTemplate = (therapistName: string) => {
  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Therapist Registration Submitted</title>
  </head>
  <body style="margin:0; padding:0; font-family: Roboto, Arial, sans-serif; background-color:#f7f7f7;">

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f7f7f7; padding:30px 0;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
          <tr>
                <td align="center" style="padding: 20px;">
                  <img src="${serverConfig.baseFrontendUrl}/assets/favicon.ico" alt="Catalyst Care" width="120" style="display:block;">
                </td>
              </tr>
            <tr>
              <td align="center" style="background-color:#4f46e5; padding:20px 0;">
                <h2 style="color:#ffffff; margin:0;">Therapist Registration Received</h2>
              </td>
            </tr>

            <tr>
              <td style="padding:30px;">
                <p style="font-size:16px; color:#333333; margin-bottom:16px;">
                  Dear <strong>${therapistName}</strong>,
                </p>

                <p style="font-size:15px; color:#444444; line-height:1.6; margin-bottom:20px;">
                  Thank you for submitting your registration details as a therapist on our platform.
                  We have successfully received your profile and documents. Our verification team will
                  review your submission and get back to you within a few business days.
                </p>

                <table cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid #e5e7eb; border-radius:6px; margin-bottom:25px;">
                  <tr style="background-color:#f9fafb;">
                    <td style="padding:12px 16px; font-size:14px; color:#555555; width:35%; border-bottom:1px solid #e5e7eb;">
                      <strong>Submission Date</strong>
                    </td>
                    <td style="padding:12px 16px; font-size:14px; color:#333333; border-bottom:1px solid #e5e7eb;">
                      ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px; font-size:14px; color:#555555; width:35%;">
                      <strong>Status</strong>
                    </td>
                    <td style="padding:12px 16px; font-size:14px; color:#333333;">
                      Pending Review
                    </td>
                  </tr>
                </table>

                <p style="font-size:15px; color:#444444; line-height:1.6;">
                  You’ll receive an update by email once your profile has been reviewed and approved.
                  In the meantime, please ensure your documents are valid and readable.
                </p>

                <p style="font-size:15px; color:#444444; line-height:1.6; margin-top:20px;">
                  Thank you for your patience and for choosing to be part of our therapist community.
                </p>

                <p style="font-size:15px; color:#444444; margin-top:25px;">
                  Warm regards,<br />
                  <strong>Catalystcare Support Team</strong><br/>
                  <span style="color:#6b7280;">Catalystcare</span>
                </p>
              </td>
            </tr>

                        <tr>
                <td align="center" style="background-color: #f3f4f6; padding: 12px; font-size: 13px; color: #555;">
                  © Catalyst Care | <a href="${serverConfig.baseFrontendUrl}" style="color: #007bff; text-decoration: none;">${serverConfig.baseFrontendUrl}</a>
                </td>
              </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
};

export const therapistResubmissionTemplate = (therapistName: string) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Profile Resubmitted</title>
</head>
<body style="margin:0; padding:0; font-family: Roboto, Arial, sans-serif; background-color:#f7f7f7;">

<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f7f7; padding:30px 0;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.05);">

        <tr>
          <td align="center" style="padding:20px;">
            <img src="${serverConfig.baseFrontendUrl}/assets/favicon.ico" alt="Catalyst Care" width="120" />
          </td>
        </tr>

        <tr>
          <td align="center" style="background-color:#16b7c2; padding:20px;">
            <h2 style="color:#ffffff; margin:0;">Profile Resubmitted Successfully</h2>
          </td>
        </tr>

        <tr>
          <td style="padding:30px;">
            <p style="font-size:16px; color:#333;">
              Dear <strong>${therapistName}</strong>,
            </p>

            <p style="font-size:15px; color:#444; line-height:1.6;">
              Thank you for updating and resubmitting your therapist profile on CatalystCare.
              We have successfully received your revised information and documents.
            </p>

            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; margin:24px 0;">
              <tr style="background:#f9fafb;">
                <td style="padding:12px 16px; font-size:14px; width:35%;">
                  <strong>Status</strong>
                </td>
                <td style="padding:12px 16px; font-size:14px;">
                  Pending Review
                </td>
              </tr>
              <tr>
                <td style="padding:12px 16px; font-size:14px;">
                  <strong>Resubmission Date</strong>
                </td>
                <td style="padding:12px 16px; font-size:14px;">
                  ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}
                </td>
              </tr>
            </table>

            <p style="font-size:15px; color:#444; line-height:1.6;">
              Our verification team will review your profile again. You will be notified by email
              once the review is completed.
            </p>

            <p style="font-size:15px; color:#444; margin-top:24px;">
              Warm regards,<br />
              <strong>CatalystCare Support Team</strong>
            </p>
          </td>
        </tr>

        <tr>
          <td align="center" style="background:#f3f4f6; padding:12px; font-size:13px; color:#555;">
            © CatalystCare |
            <a href="${serverConfig.baseFrontendUrl}" style="color:#007bff; text-decoration:none;">
              ${serverConfig.baseFrontendUrl}
            </a>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>

</body>
</html>
`;
};

export const therapistRescheduleRequestSubmittedTemplate = (
  therapistName: string,
  clientName: string,
  startDateTimeIST: string,
  reason: string
) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reschedule Request Submitted</title>
</head>

<body style="margin:0; padding:0; font-family: Roboto, Arial, sans-serif; background-color:#f7f7f7;">

<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f7f7; padding:30px 0;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.05);">

        <!-- Logo -->
        <tr>
          <td align="center" style="padding:20px;">
            <img src="\${serverConfig.baseFrontendUrl}/assets/favicon.ico" alt="CatalystCare" width="120" />
          </td>
        </tr>

        <!-- Header -->
        <tr>
          <td align="center" style="background-color:#4f46e5; padding:20px;">
            <h2 style="color:#ffffff; margin:0;">
              Reschedule Request Submitted
            </h2>
          </td>
        </tr>

        <!-- Content -->
        <tr>
          <td style="padding:30px;">

            <p style="font-size:15px; color:#444; margin-bottom:20px;">
              Hi ${therapistName},
            </p>

            <p style="font-size:15px; color:#444; margin-bottom:20px;">
              Your request to reschedule the therapy session has been successfully submitted.
              The request is currently pending review and confirmation.
            </p>

            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; margin:24px 0;">
              
              <tr style="background:#f9fafb;">
                <td style="padding:12px 16px; font-size:14px; width:35%;">
                  <strong>Client</strong>
                </td>
                <td style="padding:12px 16px; font-size:14px;">
                  ${clientName}
                </td>
              </tr>

              <tr>
                <td style="padding:12px 16px; font-size:14px;">
                  <strong>Original Session Date & Time</strong>
                </td>
                <td style="padding:12px 16px; font-size:14px;">
                  ${startDateTimeIST}
                </td>
              </tr>

              <tr style="background:#f9fafb;">
                <td style="padding:12px 16px; font-size:14px;">
                  <strong>Reason Provided</strong>
                </td>
                <td style="padding:12px 16px; font-size:14px; color:#374151;">
                  ${reason || "Not specified"}
                </td>
              </tr>

            </table>

            <p style="font-size:15px; color:#444; margin-top:24px;">
              You will be notified once the reschedule request is approved or if further action is required.
            </p>

            <p style="font-size:15px; color:#444; margin-top:24px;">
              CatalystCare Team
            </p>

          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td align="center" style="background:#f3f4f6; padding:12px; font-size:13px; color:#555;">
            © CatalystCare
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>

</body>
</html>
`;
};

export const therapistLevelIncreasedTemplate = (
  therapistName: string,
  newLevelName: string,
  newCapFormatted: string,
  currentPriceFormatted: string | null
) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Experience Level Updated</title>
</head>
<body style="margin:0; padding:0; font-family: Roboto, Arial, sans-serif; background-color:#f7f7f7;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f7f7; padding:30px 0;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
        <tr>
          <td align="center" style="background-color:#4f46e5; padding:20px;">
            <h2 style="color:#ffffff; margin:0;">Your Session Price Cap Has Increased</h2>
          </td>
        </tr>
        <tr>
          <td style="padding:30px;">
            <p style="font-size:15px; color:#444;">Hi <strong>${therapistName}</strong>,</p>
            <p style="font-size:15px; color:#444; line-height:1.6;">
              Congratulations! Your verified experience level on CatalystCare is now <strong>${newLevelName}</strong>.
              Your maximum price for standard individual sessions has been raised to <strong>₹${newCapFormatted}</strong>.
            </p>
            ${
              currentPriceFormatted
                ? `<p style="font-size:15px; color:#444; line-height:1.6;">Your current session price remains unchanged at <strong>₹${currentPriceFormatted}</strong>. You may update it anytime from your profile settings.</p>`
                : `<p style="font-size:15px; color:#444; line-height:1.6;">You may now set your session price anytime from your profile settings.</p>`
            }
            <p style="font-size:15px; color:#444; margin-top:24px;">Warm regards,<br /><strong>CatalystCare Team</strong></p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>
`;
};

export const therapistLevelDecreasedPriceAdjustedTemplate = (
  therapistName: string,
  newLevelName: string,
  oldPriceFormatted: string,
  newPriceFormatted: string
) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Session Price Adjusted</title>
</head>
<body style="margin:0; padding:0; font-family: Roboto, Arial, sans-serif; background-color:#f7f7f7;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f7f7; padding:30px 0;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
        <tr>
          <td align="center" style="background-color:#4f46e5; padding:20px;">
            <h2 style="color:#ffffff; margin:0;">Update to Your Experience Level & Price</h2>
          </td>
        </tr>
        <tr>
          <td style="padding:30px;">
            <p style="font-size:15px; color:#444;">Hi <strong>${therapistName}</strong>,</p>
            <p style="font-size:15px; color:#444; line-height:1.6;">
              Following an admin review, your experience level is now <strong>${newLevelName}</strong>.
              Because your previous session price was above the new cap, your listed price for new standard individual bookings has been adjusted:
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; margin:20px 0;">
              <tr style="background:#f9fafb;">
                <td style="padding:10px 14px; font-size:14px;"><strong>Previous Price</strong></td>
                <td style="padding:10px 14px; font-size:14px;">₹${oldPriceFormatted}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px; font-size:14px;"><strong>New Price (Level Cap)</strong></td>
                <td style="padding:10px 14px; font-size:14px;">₹${newPriceFormatted}</td>
              </tr>
            </table>
            <p style="font-size:14px; color:#555; line-height:1.6;">
              Existing bookings and purchased bundles keep their original price. If you believe this is an error, please reach out to our support team.
            </p>
            <p style="font-size:15px; color:#444; margin-top:24px;">Warm regards,<br /><strong>CatalystCare Team</strong></p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>
`;
};

export const therapistPriceCapMigrationTemplate = (
  therapistName: string,
  levelName: string,
  oldPriceFormatted: string,
  newPriceFormatted: string
) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Session Price Updated</title>
</head>
<body style="margin:0; padding:0; font-family: Roboto, Arial, sans-serif; background-color:#f7f7f7;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f7f7; padding:30px 0;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
        <tr>
          <td align="center" style="background-color:#4f46e5; padding:20px;">
            <h2 style="color:#ffffff; margin:0;">Update to Your Standard Session Price</h2>
          </td>
        </tr>
        <tr>
          <td style="padding:30px;">
            <p style="font-size:15px; color:#444;">Hi <strong>${therapistName}</strong>,</p>
            <p style="font-size:15px; color:#444; line-height:1.6;">
              We've introduced experience-based price caps for standard individual therapy sessions on CatalystCare.
              Based on your verified experience level (<strong>${levelName}</strong>), your listed price has been updated to the level cap:
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb; border-radius:6px; margin:20px 0;">
              <tr style="background:#f9fafb;">
                <td style="padding:10px 14px; font-size:14px;"><strong>Experience Level</strong></td>
                <td style="padding:10px 14px; font-size:14px;">${levelName}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px; font-size:14px;"><strong>Old Price</strong></td>
                <td style="padding:10px 14px; font-size:14px;">₹${oldPriceFormatted}</td>
              </tr>
              <tr style="background:#f9fafb;">
                <td style="padding:10px 14px; font-size:14px;"><strong>New Price</strong></td>
                <td style="padding:10px 14px; font-size:14px;">₹${newPriceFormatted}</td>
              </tr>
            </table>
            <p style="font-size:14px; color:#555; line-height:1.6;">
              All existing bookings and purchased bundles retain their original price. The new price applies only to new bookings.
              Please contact our support team if you have any questions about your experience level.
            </p>
            <p style="font-size:15px; color:#444; margin-top:24px;">Warm regards,<br /><strong>CatalystCare Team</strong></p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>
`;
};
