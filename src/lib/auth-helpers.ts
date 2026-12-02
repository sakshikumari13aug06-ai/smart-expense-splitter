const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  "gmmail.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmai.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "hotmal.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "iclod.com": "icloud.com",
  "icoud.com": "icloud.com",
};

const EMAIL_CHECK_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function detectEmailTypo(rawEmail: string): string | null {
  const trimmed = rawEmail.trim();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0) return null;
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1).toLowerCase();
  const correctedDomain = COMMON_DOMAIN_TYPOS[domain];
  if (!correctedDomain) return null;
  return `${local}@${correctedDomain}`;
}

export function normalizeMobileNumber(raw: string): string {
  const compact = raw.trim().replace(/[\s()-]+/g, "");
  if (!compact) {
    throw new Error("Mobile number is required.");
  }

  let candidate = compact;
  if (candidate.startsWith("00")) {
    candidate = `+${candidate.slice(2)}`;
  }

  if (!candidate.startsWith("+")) {
    const digitsOnly = candidate.replace(/^0+/, "");
    if (/^\d{10}$/.test(digitsOnly)) {
      const defaultCode = process.env.DEFAULT_PHONE_COUNTRY_CODE || "+91";
      candidate = `${defaultCode.startsWith("+") ? defaultCode : `+${defaultCode}`}${digitsOnly}`;
    } else if (/^91\d{10}$/.test(digitsOnly)) {
      candidate = `+${digitsOnly}`;
    } else {
      throw new Error(
        "Enter a valid 10-digit mobile number or international number with country code (e.g. +919876543210).",
      );
    }
  }

  if (!/^\+[1-9]\d{7,14}$/.test(candidate)) {
    throw new Error(
      "Enter a valid mobile number (e.g. +919876543210 or 9876543210).",
    );
  }
  return candidate;
}

export function parseAuthIdentifier(raw: string): {
  type: "EMAIL" | "MOBILE";
  normalized: string;
} {
  const trimmed = raw.trim();
  if (trimmed.includes("@")) {
    const normalized = trimmed.toLowerCase();
    if (!EMAIL_CHECK_RE.test(normalized)) {
      throw new Error("Enter a valid email address.");
    }
    return { type: "EMAIL", normalized };
  }
  if (/[a-z]/i.test(trimmed)) {
    throw new Error(
      "Enter a valid email address (e.g. name@gmail.com) or mobile number.",
    );
  }
  return {
    type: "MOBILE",
    normalized: normalizeMobileNumber(trimmed),
  };
}

export function maskTarget(channel: "EMAIL" | "SMS", target: string): string {
  if (channel === "EMAIL") {
    const [local, domain] = target.split("@");
    if (!local || !domain) return target;
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }
  if (target.length <= 6) return target;
  return `${target.slice(0, 3)}******${target.slice(-4)}`;
}

export function computePasswordStrength(password: string): {
  score: number;
  label: string;
  barClass: string;
} {
  if (!password) return { score: 0, label: "", barClass: "bg-slate-200" };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 10) score += 1;

  if (score <= 1) {
    return { score: 1, label: "Weak — use 6+ chars", barClass: "bg-rose-500" };
  }
  if (score === 2) {
    return { score: 2, label: "Fair", barClass: "bg-amber-500" };
  }
  if (score === 3) {
    return { score: 3, label: "Good", barClass: "bg-emerald-500" };
  }
  return { score: 4, label: "Strong", barClass: "bg-emerald-600" };
}
