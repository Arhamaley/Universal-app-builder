import { describe, expect, it } from "vitest";
import {
  detectCardBrand,
  formatCardNumberInput,
  formatPaymentSummary,
  isValidLuhn,
  parseAndValidateExpiry,
  PaymentReceiptSchema,
} from "./payment";

describe("payment method validation & masking", () => {
  it("validates Luhn card numbers and detects brands without storing raw PAN", () => {
    expect(isValidLuhn("4242 4242 4242 4242")).toBe(true);
    expect(isValidLuhn("4242 4242 4242 4241")).toBe(false);
    expect(detectCardBrand("4242424242424242")).toBe("Visa");
    expect(detectCardBrand("5555555555554444")).toBe("Mastercard");
    expect(detectCardBrand("378282246310005")).toBe("Amex");
    expect(formatCardNumberInput("4242424242424242")).toBe("4242 4242 4242 4242");
  });

  it("validates card expiry dates and safe masked receipt payloads", () => {
    const ref = new Date("2026-12-15T12:00:00Z");
    expect(parseAndValidateExpiry("12/28", ref).valid).toBe(true);
    expect(parseAndValidateExpiry("01/25", ref).valid).toBe(false);
    expect(parseAndValidateExpiry("13/28", ref).valid).toBe(false);

    const cardReceipt = PaymentReceiptSchema.parse({
      method: "card",
      brand: "Visa",
      last4: "4242",
      expMonth: "12",
      expYear: "28",
      holderName: "Alex Rivera",
      billingEmail: "alex@example.com",
    });
    expect(formatPaymentSummary(cardReceipt)).toBe("Visa •••• 4242");

    const paypalReceipt = PaymentReceiptSchema.parse({
      method: "paypal",
      billingEmail: "alex@paypal.com",
    });
    expect(formatPaymentSummary(paypalReceipt)).toBe("PayPal (alex@paypal.com)");
  });
});
