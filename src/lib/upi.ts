const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;

/**
 * Normalizes and validates an Indian UPI Virtual Payment Address (VPA), returning null when blank.
 */
export function normalizeUpiId(raw: string | null | undefined): string | null {
  const cleaned = (raw ?? "").trim().toLowerCase();
  if (!cleaned) return null;
  if (!UPI_VPA_REGEX.test(cleaned)) {
    throw new Error("Enter a valid UPI ID (e.g., name@okaxis or 9876543210@ybl).");
  }
  return cleaned;
}

/**
 * Builds an NPCI-compliant upi://pay deep link for INR settlements.
 */
export function buildUpiPaymentUri(input: {
  upiId: string;
  payeeName: string;
  amountCents: number;
  note?: string;
}): string {
  const pa = input.upiId.trim();
  const pn = input.payeeName.trim().slice(0, 60) || "SettleFlow Member";
  const amount = Math.max(0, input.amountCents / 100).toFixed(2);
  const tn = (input.note ?? "SettleFlow Group Settlement").trim().slice(0, 80);

  const params = new URLSearchParams({
    pa,
    pn,
    am: amount,
    cu: "INR",
    tn,
  });
  return `upi://pay?${params.toString()}`;
}
