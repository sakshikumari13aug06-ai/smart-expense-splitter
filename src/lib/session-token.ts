export const SESSION_COOKIE_NAME = "ses_splitter";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function hasWellFormedSessionToken(token: string | undefined): boolean {
  return typeof token === "string" && token.length >= 32;
}
