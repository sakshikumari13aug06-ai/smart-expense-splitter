import "server-only";
import nodemailer from "nodemailer";

export type OtpChannel = "EMAIL" | "SMS";
export type OtpPurpose = "REGISTER" | "LOGIN" | "RESET_PASSWORD";

export class OtpConfigError extends Error {
  status: number;
  constructor(message: string) {
    super(message);
    this.name = "OtpConfigError";
    this.status = 503;
  }
}

export class OtpDeliveryError extends Error {
  status: number;
  constructor(message: string) {
    super(message);
    this.name = "OtpDeliveryError";
    this.status = 502;
  }
}

export interface SendOtpPayload {
  channel: OtpChannel;
  target: string;
  otp: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
}

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function getOtpChannelAvailability(): {
  emailConfigured: boolean;
  smsConfigured: boolean;
} {
  const hasResend = Boolean(
    cleanEnvValue(process.env.RESEND_API_KEY) &&
      (cleanEnvValue(process.env.RESEND_FROM_EMAIL) ||
        cleanEnvValue(process.env.EMAIL_FROM)),
  );
  const hasSmtp = Boolean(
    cleanEnvValue(process.env.SMTP_HOST) &&
      cleanEnvValue(process.env.SMTP_USER) &&
      cleanEnvValue(process.env.SMTP_PASS),
  );
  const hasTwilio = Boolean(
    cleanEnvValue(process.env.TWILIO_ACCOUNT_SID) &&
      cleanEnvValue(process.env.TWILIO_AUTH_TOKEN) &&
      (cleanEnvValue(process.env.TWILIO_FROM_NUMBER) ||
        cleanEnvValue(process.env.TWILIO_MESSAGING_SERVICE_SID)),
  );

  return {
    emailConfigured: hasResend || hasSmtp,
    smsConfigured: hasTwilio,
  };
}

function getPurposeTitle(purpose: OtpPurpose): string {
  switch (purpose) {
    case "REGISTER":
      return "Verify your SettleFlow account";
    case "LOGIN":
      return "Your SettleFlow login code";
    case "RESET_PASSWORD":
      return "Reset your SettleFlow password";
  }
}

function buildEmailHtml(
  purpose: OtpPurpose,
  otp: string,
  expiresInMinutes: number,
): string {
  const heading = getPurposeTitle(purpose);
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
      <p style="margin: 0 0 8px; font-size: 13px; font-weight: 700; color: #059669; letter-spacing: 0.04em; text-transform: uppercase;">SettleFlow Security</p>
      <h2 style="margin: 0 0 12px; font-size: 20px;">${heading}</h2>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #475569;">
        Enter this 6-digit verification code to continue. It expires in ${expiresInMinutes} minutes.
      </p>
      <div style="padding: 16px; text-align: center; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; font-size: 28px; font-weight: 800; letter-spacing: 0.25em; color: #0f172a;">
        ${otp}
      </div>
      <p style="margin: 20px 0 0; font-size: 12px; color: #64748b;">
        If you did not request this code, you can safely ignore this message.
      </p>
    </div>
  `.trim();
}

async function sendEmailViaResend(payload: SendOtpPayload): Promise<void> {
  const apiKey = cleanEnvValue(process.env.RESEND_API_KEY);
  const from =
    cleanEnvValue(process.env.RESEND_FROM_EMAIL) ||
    cleanEnvValue(process.env.EMAIL_FROM);
  if (!apiKey || !from) {
    throw new OtpConfigError(
      "Resend email credentials are missing. Configure RESEND_API_KEY and RESEND_FROM_EMAIL.",
    );
  }

  const subject = getPurposeTitle(payload.purpose);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [payload.target],
      subject,
      text: `${subject}: ${payload.otp} (expires in ${payload.expiresInMinutes} minutes).`,
      html: buildEmailHtml(
        payload.purpose,
        payload.otp,
        payload.expiresInMinutes,
      ),
    }),
  });

  if (!res.ok) {
    throw new OtpDeliveryError(
      `Email OTP delivery failed via Resend (HTTP ${res.status}).`,
    );
  }
}

async function sendEmailViaSmtp(payload: SendOtpPayload): Promise<void> {
  const host = cleanEnvValue(process.env.SMTP_HOST);
  const user = cleanEnvValue(process.env.SMTP_USER);
  const rawPass = cleanEnvValue(process.env.SMTP_PASS);
  const isGmail = host.toLowerCase().includes("gmail");
  const pass = isGmail ? rawPass.replace(/\s+/g, "") : rawPass;

  const rawPort = cleanEnvValue(process.env.SMTP_PORT);
  const defaultPort = isGmail ? 465 : 587;
  const port = rawPort ? Number.parseInt(rawPort, 10) : defaultPort;

  if (!host || !user || !pass) {
    throw new OtpConfigError(
      "Email OTP delivery is not configured on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY + RESEND_FROM_EMAIL).",
    );
  }
  if (!Number.isFinite(port) || port <= 0) {
    throw new OtpConfigError(
      `Invalid SMTP_PORT configuration ("${rawPort}"). Use 465 (SSL/TLS) or 587 (STARTTLS).`,
    );
  }

  const secureFlag = cleanEnvValue(process.env.SMTP_SECURE).toLowerCase();
  const secure =
    port === 465 || (secureFlag !== "false" && secureFlag === "true");

  const from =
    cleanEnvValue(process.env.SMTP_FROM) ||
    cleanEnvValue(process.env.EMAIL_FROM) ||
    `SettleFlow <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const subject = getPurposeTitle(payload.purpose);
  try {
    await transporter.sendMail({
      from,
      to: payload.target,
      subject,
      text: `${subject}: ${payload.otp} (expires in ${payload.expiresInMinutes} minutes).`,
      html: buildEmailHtml(
        payload.purpose,
        payload.otp,
        payload.expiresInMinutes,
      ),
    });
  } catch (err) {
    const smtpErr = err as { code?: string; responseCode?: number };
    const code = smtpErr?.code;
    if (code === "EAUTH" || smtpErr?.responseCode === 535) {
      throw new OtpDeliveryError(
        "Gmail rejected SMTP login (535 EAUTH). Make sure SMTP_USER matches the exact Gmail account and SMTP_PASS is a newly generated 16-character Google App Password (not your regular Gmail password).",
      );
    }
    throw new OtpDeliveryError(
      `Failed to deliver verification email via SMTP${code ? ` (${code})` : ""}. Check SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.`,
    );
  }
}

async function sendSmsViaTwilio(payload: SendOtpPayload): Promise<void> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;

  if (
    !accountSid ||
    !authToken ||
    (!fromNumber && !messagingServiceSid)
  ) {
    throw new OtpConfigError(
      "SMS OTP provider is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in environment variables.",
    );
  }

  const bodyParams = new URLSearchParams({
    To: payload.target,
    Body: `SettleFlow verification code: ${payload.otp}. Valid for ${payload.expiresInMinutes} minutes. Never share this code.`,
  });
  if (messagingServiceSid) {
    bodyParams.set("MessagingServiceSid", messagingServiceSid);
  } else if (fromNumber) {
    bodyParams.set("From", fromNumber);
  }

  const credentials = Buffer.from(`${accountSid}:${authToken}`).toString(
    "base64",
  );
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: bodyParams.toString(),
    },
  );

  if (!res.ok) {
    throw new OtpDeliveryError(
      `SMS OTP delivery failed via Twilio (HTTP ${res.status}).`,
    );
  }
}

export async function deliverOtp(payload: SendOtpPayload): Promise<void> {
  if (payload.channel === "EMAIL") {
    if (
      cleanEnvValue(process.env.RESEND_API_KEY) &&
      (cleanEnvValue(process.env.RESEND_FROM_EMAIL) ||
        cleanEnvValue(process.env.EMAIL_FROM))
    ) {
      await sendEmailViaResend(payload);
      return;
    }
    if (
      cleanEnvValue(process.env.SMTP_HOST) &&
      cleanEnvValue(process.env.SMTP_USER) &&
      cleanEnvValue(process.env.SMTP_PASS)
    ) {
      await sendEmailViaSmtp(payload);
      return;
    }
    throw new OtpConfigError(
      "Email OTP delivery is not configured on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY + RESEND_FROM_EMAIL).",
    );
  }

  await sendSmsViaTwilio(payload);
}
