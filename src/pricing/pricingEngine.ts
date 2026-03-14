import type {
  DiscountType,
  InvoiceLine,
  PricingProfile,
  PricingRules,
  Service,
} from "../types/domain";

interface PricingLineInput {
  service: Service;
  qty: number;
}

interface PricingCalculationInput {
  lines: PricingLineInput[];
  discountType: DiscountType;
  discountValue: number;
  pricingProfile: PricingProfile;
  pricingRules: PricingRules;
}

interface PricingCalculationResult {
  lines: InvoiceLine[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  appliedDiscountType: DiscountType;
  appliedDiscountValue: number;
}

const roundMoney = (amount: number): number =>
  Number(Math.max(0, amount).toFixed(2));

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

function resolveAppliedDiscountType(
  requestedType: DiscountType,
  rules: PricingRules,
): DiscountType {
  if (!rules.allowManualDiscount) {
    return "NONE";
  }
  if (!rules.allowedDiscountTypes.includes(requestedType)) {
    return "NONE";
  }
  return requestedType;
}

function resolveDiscount(
  subtotal: number,
  requestedType: DiscountType,
  requestedValue: number,
  rules: PricingRules,
): { appliedDiscountType: DiscountType; appliedDiscountValue: number; discountAmount: number } {
  const appliedDiscountType = resolveAppliedDiscountType(requestedType, rules);
  if (appliedDiscountType === "NONE") {
    return {
      appliedDiscountType,
      appliedDiscountValue: 0,
      discountAmount: 0,
    };
  }

  if (appliedDiscountType === "PERCENT") {
    const appliedDiscountValue = clamp(requestedValue, 0, rules.maxDiscountPercent);
    const discountAmount = roundMoney((subtotal * appliedDiscountValue) / 100);
    return {
      appliedDiscountType,
      appliedDiscountValue,
      discountAmount,
    };
  }

  const cappedFixed = clamp(requestedValue, 0, rules.maxDiscountFixed);
  const discountAmount = roundMoney(Math.min(cappedFixed, subtotal));
  return {
    appliedDiscountType,
    appliedDiscountValue: cappedFixed,
    discountAmount,
  };
}

export function calculateInvoicePricing(
  input: PricingCalculationInput,
): PricingCalculationResult {
  const profileMultiplier = input.pricingProfile.isActive
    ? input.pricingProfile.multiplier
    : 1;

  const lines = input.lines.map((line) => {
    const qty = Math.max(1, Math.trunc(line.qty));
    const baseUnitPrice = roundMoney(line.service.basePrice);
    const unitPrice = roundMoney(baseUnitPrice * profileMultiplier);
    const total = roundMoney(unitPrice * qty);
    return {
      serviceId: line.service.id,
      serviceName: line.service.name,
      qty,
      baseUnitPrice,
      unitPrice,
      total,
    };
  });

  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.total, 0));
  const discount = resolveDiscount(
    subtotal,
    input.discountType,
    input.discountValue,
    input.pricingRules,
  );
  const taxableAmount = roundMoney(subtotal - discount.discountAmount);
  const taxAmount = roundMoney((taxableAmount * input.pricingRules.taxRatePercent) / 100);
  const total = roundMoney(taxableAmount + taxAmount);

  return {
    lines,
    subtotal,
    discountAmount: discount.discountAmount,
    taxAmount,
    total,
    appliedDiscountType: discount.appliedDiscountType,
    appliedDiscountValue: discount.appliedDiscountValue,
  };
}
