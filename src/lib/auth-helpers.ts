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
