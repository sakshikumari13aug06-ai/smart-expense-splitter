/**
 * Pure runtime helpers for administrator authorization.
 * Reads ADMIN_EMAIL / ADMIN_EMAILS from environment variables dynamically.
 */
export function getConfiguredAdminEmails(): string[] {
  const raw = [process.env.ADMIN_EMAIL, process.env.ADMIN_EMAILS]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .join(",");

  const unique = new Set<string>();
  for (const part of raw.split(/[,;\s]+/)) {
    const normalized = part.trim().toLowerCase();
    if (normalized.includes("@")) {
      unique.add(normalized);
    }
  }
  return Array.from(unique);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getConfiguredAdminEmails().includes(normalized);
}
