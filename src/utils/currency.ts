import type { LocalizationSettings } from "../types/domain";

const fallbackLocale: LocalizationSettings = {
  locale: "en-US",
  currencyCode: "USD",
  currencySymbol: "$",
};

export function formatCurrency(
  amount: number,
  localization?: LocalizationSettings,
): string {
  const config = localization ?? fallbackLocale;
  try {
    return new Intl.NumberFormat(config.locale, {
      style: "currency",
      currency: config.currencyCode,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${config.currencySymbol}${amount.toFixed(2)}`;
  }
}
