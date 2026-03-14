import { buildDefaultDashboardVisibility } from "../dashboard/visibility";
import type { PricingProfile, SystemSettings } from "../types/domain";

export const defaultPricingProfiles: PricingProfile[] = [
  {
    id: "price-standard",
    name: "Standard",
    description: "Default walk-in pricing.",
    multiplier: 1,
    isActive: true,
  },
  {
    id: "price-insurance",
    name: "Insurance Contract",
    description: "Negotiated pricing for insured patients.",
    multiplier: 0.9,
    isActive: true,
  },
  {
    id: "price-private",
    name: "Private Premium",
    description: "Premium package pricing tier.",
    multiplier: 1.2,
    isActive: true,
  },
];

export const defaultSystemSettings: SystemSettings = {
  branding: {
    applicationName: "Doctor HIS",
    applicationTagline: "Patient flow, doctor workbench, and cashier in one workspace",
  },
  localization: {
    locale: "en-US",
    currencyCode: "USD",
    currencySymbol: "$",
  },
  pricing: {
    allowManualDiscount: true,
    allowedDiscountTypes: ["NONE", "PERCENT", "FIXED"],
    maxDiscountPercent: 20,
    maxDiscountFixed: 250,
    taxRatePercent: 0,
    activePricingProfileId: "price-standard",
  },
  features: {
    reception: true,
    clinical: true,
    cashier: true,
    audit: true,
  },
  dashboardVisibility: buildDefaultDashboardVisibility(),
};
