import { z } from "zod";

export type PaymentMethodType = "card" | "paypal";

export const PaymentReceiptSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("card"),
    brand: z.string().trim().min(2).max(24),
    last4: z.string().regex(/^\d{4}$/, "Valid 4-digit card suffix required."),
    expMonth: z.string().regex(/^(0[1-9]|1[0-2])$/, "Valid expiry month required."),
    expYear: z.string().regex(/^\d{2}$/, "Valid expiry year required."),
    holderName: z.string().trim().min(2, "Enter cardholder name.").max(80),
    billingEmail: z.string().trim().email("Enter a valid billing email.").max(120),
  }),
  z.object({
    method: z.literal("paypal"),
    billingEmail: z.string().trim().email("Enter your PayPal email.").max(120),
  }),
]);

export type PaymentReceiptInput = z.infer<typeof PaymentReceiptSchema>;

export function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function detectCardBrand(rawNumber: string): string {
  const digits = digitsOnly(rawNumber);
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^6(?:011|5)/.test(digits)) return "Discover";
  return "Card";
}

export function formatCardNumberInput(raw: string): string {
  const digits = digitsOnly(raw).slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function formatExpiryInput(raw: string): string {
  const digits = digitsOnly(raw).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/**
 * Standard Luhn mod-10 validation for payment card numbers.
 */
export function isValidLuhn(rawNumber: string): boolean {
  const digits = digitsOnly(rawNumber);
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number.parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function parseAndValidateExpiry(
  rawExpiry: string,
  referenceDate = new Date(),
): { valid: boolean; expMonth: string; expYear: string } {
  const match = rawExpiry.trim().match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  if (!match) {
    return { valid: false, expMonth: "", expYear: "" };
  }
  const month = Number.parseInt(match[1], 10);
  const year = 2000 + Number.parseInt(match[2], 10);
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth() + 1;

  if (year < currentYear || (year === currentYear && month < currentMonth)) {
    return { valid: false, expMonth: match[1], expYear: match[2] };
  }
  return { valid: true, expMonth: match[1], expYear: match[2] };
}

export function formatPaymentSummary(payment?: PaymentReceiptInput): string {
  if (!payment) return "";
  if (payment.method === "paypal") {
    return `PayPal (${payment.billingEmail})`;
  }
  return `${payment.brand} •••• ${payment.last4}`;
}
