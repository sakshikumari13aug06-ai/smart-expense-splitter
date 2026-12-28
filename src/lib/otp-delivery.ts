import "server-only";
import nodemailer from "nodemailer";

export type OtpChannel = "EMAIL" | "SMS";
export type OtpPurpose = "REGISTER" | "LOGIN" | "RESET_PASSWORD";
export type OtpGatewayMode = "auto" | "gmail" | "resend";
export type ActiveEmailProvider = "GMAIL_SMTP" | "RESEND" | null;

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

function getGatewayMode(): OtpGatewayMode {
  const raw = cleanEnvValue(process.env.OTP_GATEWAY_PROVIDER).toLowerCase();
  if (raw === "gmail" || raw === "smtp") return "gmail";
  if (raw === "resend") return "resend";
  return "auto";
}

function getResendConfig() {
  const apiKey = cleanEnvValue(process.env.RESEND_API_KEY);
  const from =
    cleanEnvValue(process.env.RESEND_FROM_EMAIL) ||
    cleanEnvValue(process.env.EMAIL_FROM);
  return {
    configured: Boolean(apiKey && from),
    apiKey,
    from,
  };
}

function getSmtpConfig() {
  const host = cleanEnvValue(process.env.SMTP_HOST);
  const user = cleanEnvValue(process.env.SMTP_USER);
  const rawPass = cleanEnvValue(process.env.SMTP_PASS);
  const isGmail = host.toLowerCase().includes("gmail");
  const pass = isGmail ? rawPass.replace(/\s+/g, "") : rawPass;

  const rawPort = cleanEnvValue(process.env.SMTP_PORT);
  const defaultPort = isGmail ? 465 : 587;
  const port = rawPort ? Number.parseInt(rawPort, 10) : defaultPort;
  const secureFlag = cleanEnvValue(process.env.SMTP_SECURE).toLowerCase();
  const secure =
    port === 465 || (secureFlag !== "false" && secureFlag === "true");
  const from =
    cleanEnvValue(process.env.SMTP_FROM) ||
    cleanEnvValue(process.env.EMAIL_FROM) ||
    (user ? `SettleFlow <${user}>` : "");

  return {
    configured: Boolean(host && user && pass),
    host,
    port,
    rawPort,
    secure,
    user,
    pass,
    from,
    isGmail,
  };
}

function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return trimmed ? "***" : "";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return `${local.slice(0, 2)}***@${domain}`;
}

export function getOtpChannelAvailability(): {
  emailConfigured: boolean;
  smsConfigured: boolean;
} {
  const mode = getGatewayMode();
  const resend = getResendConfig();
  const smtp = getSmtpConfig();

  const hasEmail =
    mode === "gmail"
      ? smtp.configured
      : mode === "resend"
        ? resend.configured
        : smtp.configured || resend.configured;

  const hasTwilio = Boolean(
    cleanEnvValue(process.env.TWILIO_ACCOUNT_SID) &&
      cleanEnvValue(process.env.TWILIO_AUTH_TOKEN) &&
      (cleanEnvValue(process.env.TWILIO_FROM_NUMBER) ||
        cleanEnvValue(process.env.TWILIO_MESSAGING_SERVICE_SID)),
  );

  return {
    emailConfigured: hasEmail,
    smsConfigured: hasTwilio,
  };
}

export function getOtpGatewayPublicStatus(): {
  emailConfigured: boolean;
  smsConfigured: boolean;
  gatewayMode: OtpGatewayMode;
  activeEmailProvider: ActiveEmailProvider;
  gmailConfigured: boolean;
  resendConfigured: boolean;
} {
  const availability = getOtpChannelAvailability();
  const mode = getGatewayMode();
  const smtp = getSmtpConfig();
  const resend = getResendConfig();

  let activeEmailProvider: ActiveEmailProvider = null;
  if (mode === "gmail") {
    activeEmailProvider = smtp.configured ? "GMAIL_SMTP" : null;
  } else if (mode === "resend") {
    activeEmailProvider = resend.configured ? "RESEND" : null;
  } else if (smtp.configured) {
    activeEmailProvider = "GMAIL_SMTP";
  } else if (resend.configured) {
    activeEmailProvider = "RESEND";
  }

  return {
    ...availability,
    gatewayMode: mode,
    activeEmailProvider,
    gmailConfigured: smtp.configured,
    resendConfigured: resend.configured,
  };
}

export function getOtpGatewayDiagnostics() {
  const pub = getOtpGatewayPublicStatus();
  const smtp = getSmtpConfig();
  return {
    ...pub,
    smtpHost: smtp.host || "smtp.gmail.com",
    smtpPort: Number.isFinite(smtp.port) ? smtp.port : 465,
    smtpSecure: smtp.secure,
    maskedSenderEmail: smtp.user ? maskEmailAddress(smtp.user) : null,
  };
}

export async function verifyGmailSmtpGateway(): Promise<{
  ok: boolean;
  host: string;
  port: number;
  secure: boolean;
  maskedSenderEmail: string | null;
  message: string;
}> {
  const smtp = getSmtpConfig();
  if (!smtp.configured) {
    return {
      ok: false,
      host: smtp.host || "smtp.gmail.com",
      port: Number.isFinite(smtp.port) ? smtp.port : 465,
      secure: smtp.secure,
      maskedSenderEmail: null,
      message:
        "Gmail SMTP credentials are incomplete. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.",
    };
  }
  if (!Number.isFinite(smtp.port) || smtp.port <= 0) {
    return {
      ok: false,
      host: smtp.host,
      port: 0,
      secure: smtp.secure,
      maskedSenderEmail: maskEmailAddress(smtp.user),
      message: `Invalid SMTP_PORT ("${smtp.rawPort}"). Use 465 (TLS) or 587 (STARTTLS).`,
    };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
  });

  try {
    await transporter.verify();
    return {
      ok: true,
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      maskedSenderEmail: maskEmailAddress(smtp.user),
      message: `Gmail SMTP connected cleanly via ${smtp.host}:${smtp.port} (${smtp.secure ? "TLS" : "STARTTLS"}). Ready to dispatch OTPs directly from your Gmail.`,
    };
  } catch (err) {
    const smtpErr = err as { code?: string; responseCode?: number; message?: string };
    const code = smtpErr?.code;
    const msg =
      code === "EAUTH" || smtpErr?.responseCode === 535
        ? "Gmail rejected SMTP login (535 EAUTH). Verify SMTP_USER matches the Gmail account that generated your 16-character Google App Password (SMTP_PASS)."
        : `Gmail SMTP verification failed${code ? ` (${code})` : ""}: ${smtpErr?.message ?? "Unknown error"}`;
    return {
      ok: false,
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      maskedSenderEmail: maskEmailAddress(smtp.user),
      message: msg,
    };
  }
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

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildNotificationEmailHtml(input: {
  title: string;
  message: string;
  categoryLabel: string;
}): string {
  const safeTitle = escapeHtml(input.title);
  const safeCategory = escapeHtml(input.categoryLabel);
  const safeMessage = escapeHtml(input.message).replace(/\r?\n/g, "<br />");
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0b1411; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px;">
      <p style="margin: 0 0 8px; font-size: 11px; font-weight: 700; color: #047857; letter-spacing: 0.08em; text-transform: uppercase;">SettleFlow · ${safeCategory}</p>
      <h2 style="margin: 0 0 12px; font-size: 19px; color: #0b1411;">${safeTitle}</h2>
      <div style="padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 14px; line-height: 1.6; color: #334155;">
        ${safeMessage}
      </div>
      <p style="margin: 18px 0 0; font-size: 12px; color: #64748b;">
        Sent from your SettleFlow workspace notification gateway.
      </p>
    </div>
  `.trim();
}

interface RawEmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

async function sendRawEmailViaResend(msg: RawEmailMessage): Promise<void> {
  const { configured, apiKey, from } = getResendConfig();
  if (!configured) {
    throw new OtpConfigError(
      "Resend email credentials are missing. Configure RESEND_API_KEY and RESEND_FROM_EMAIL.",
    );
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [msg.to],
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    }),
  });

  if (!res.ok) {
    throw new OtpDeliveryError(
      `Email delivery failed via Resend (HTTP ${res.status}).`,
    );
  }
}

async function sendRawEmailViaSmtp(msg: RawEmailMessage): Promise<void> {
  const { configured, host, port, rawPort, secure, user, pass, from } =
    getSmtpConfig();

  if (!configured) {
    throw new OtpConfigError(
      "Email OTP delivery is not configured on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY + RESEND_FROM_EMAIL).",
    );
  }
  if (!Number.isFinite(port) || port <= 0) {
    throw new OtpConfigError(
      `Invalid SMTP_PORT configuration ("${rawPort}"). Use 465 (SSL/TLS) or 587 (STARTTLS).`,
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  try {
    await transporter.sendMail({
      from,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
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
      `Failed to deliver email via SMTP${code ? ` (${code})` : ""}. Check SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.`,
    );
  }
}

export async function deliverTransactionalEmailWithMeta(
  msg: RawEmailMessage,
): Promise<{
  dispatchedVia: "GMAIL_SMTP" | "RESEND";
  fallbackUsed: boolean;
}> {
  const mode = getGatewayMode();
  const smtp = getSmtpConfig();
  const resend = getResendConfig();

  if (mode === "resend") {
    if (!resend.configured) {
      throw new OtpConfigError(
        "Resend email credentials are missing. Configure RESEND_API_KEY and RESEND_FROM_EMAIL.",
      );
    }
    await sendRawEmailViaResend(msg);
    return { dispatchedVia: "RESEND", fallbackUsed: false };
  }

  if (mode === "gmail") {
    if (!smtp.configured) {
      throw new OtpConfigError(
        "Gmail SMTP gateway credentials are incomplete. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.",
      );
    }
    await sendRawEmailViaSmtp(msg);
    return { dispatchedVia: "GMAIL_SMTP", fallbackUsed: false };
  }

  if (smtp.configured) {
    try {
      await sendRawEmailViaSmtp(msg);
      return { dispatchedVia: "GMAIL_SMTP", fallbackUsed: false };
    } catch (gmailErr) {
      if (resend.configured) {
        console.warn(
          "[otp-gateway] Gmail SMTP dispatch failed, falling back to Resend:",
          (gmailErr as Error).message,
        );
        await sendRawEmailViaResend(msg);
        return { dispatchedVia: "RESEND", fallbackUsed: true };
      }
      throw gmailErr;
    }
  }

  if (resend.configured) {
    await sendRawEmailViaResend(msg);
    return { dispatchedVia: "RESEND", fallbackUsed: false };
  }

  throw new OtpConfigError(
    "Email OTP delivery is not configured on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (or RESEND_API_KEY + RESEND_FROM_EMAIL).",
  );
}

export async function deliverNotificationEmailWithMeta(input: {
  to: string;
  title: string;
  message: string;
  categoryLabel: string;
}) {
  return deliverTransactionalEmailWithMeta({
    to: input.to,
    subject: `SettleFlow: ${input.title}`,
    text: `[${input.categoryLabel}] ${input.title}\n\n${input.message}\n\nSent from SettleFlow.`,
    html: buildNotificationEmailHtml(input),
  });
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

export async function deliverOtpWithMeta(payload: SendOtpPayload): Promise<{
  dispatchedVia: "GMAIL_SMTP" | "RESEND" | "TWILIO_SMS";
  fallbackUsed: boolean;
}> {
  if (payload.channel === "EMAIL") {
    const subject = getPurposeTitle(payload.purpose);
    return deliverTransactionalEmailWithMeta({
      to: payload.target,
      subject,
      text: `${subject}: ${payload.otp} (expires in ${payload.expiresInMinutes} minutes).`,
      html: buildEmailHtml(
        payload.purpose,
        payload.otp,
        payload.expiresInMinutes,
      ),
    });
  }

  await sendSmsViaTwilio(payload);
  return { dispatchedVia: "TWILIO_SMS", fallbackUsed: false };
}

export async function deliverOtp(payload: SendOtpPayload): Promise<void> {
  await deliverOtpWithMeta(payload);
}
