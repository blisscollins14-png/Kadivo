export interface SeedCountry {
  iso_code: string;
  name: string;
  currency_code: string;
  currency_symbol: string;
  region: string;
  enabled: number;
}

/**
 * International supported countries list.
 * IMPORTANT: Nigeria (NG) is explicitly excluded from supported country selection
 * and customer purchasing availability across KARDIVO.
 */
export const EXCLUDED_COUNTRY_CODES = new Set(['NG']);
export const EXCLUDED_COUNTRY_NAMES = new Set(['nigeria']);

export function isExcludedCountry(input?: string | null): boolean {
  if (!input) return false;
  const normalized = input.trim().toLowerCase();
  if (normalized === 'ng' || normalized === 'nga') return true;
  if (normalized === 'nigeria' || normalized.includes('nigeria')) return true;
  return false;
}

export const INITIAL_COUNTRIES: SeedCountry[] = [
  { iso_code: 'US', name: 'United States', currency_code: 'USD', currency_symbol: '$', region: 'North America', enabled: 1 },
  { iso_code: 'GB', name: 'United Kingdom', currency_code: 'GBP', currency_symbol: '£', region: 'Europe', enabled: 1 },
  { iso_code: 'CA', name: 'Canada', currency_code: 'CAD', currency_symbol: 'CA$', region: 'North America', enabled: 1 },
  { iso_code: 'AU', name: 'Australia', currency_code: 'AUD', currency_symbol: 'A$', region: 'Oceania', enabled: 1 },
  { iso_code: 'DE', name: 'Germany', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'FR', name: 'France', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'NL', name: 'Netherlands', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'ES', name: 'Spain', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'IT', name: 'Italy', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'IE', name: 'Ireland', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'BE', name: 'Belgium', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'PT', name: 'Portugal', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'AT', name: 'Austria', currency_code: 'EUR', currency_symbol: '€', region: 'Europe', enabled: 1 },
  { iso_code: 'SE', name: 'Sweden', currency_code: 'SEK', currency_symbol: 'kr', region: 'Europe', enabled: 1 },
  { iso_code: 'NO', name: 'Norway', currency_code: 'NOK', currency_symbol: 'kr', region: 'Europe', enabled: 1 },
  { iso_code: 'DK', name: 'Denmark', currency_code: 'DKK', currency_symbol: 'kr', region: 'Europe', enabled: 1 },
  { iso_code: 'CH', name: 'Switzerland', currency_code: 'CHF', currency_symbol: 'CHF', region: 'Europe', enabled: 1 },
  { iso_code: 'PL', name: 'Poland', currency_code: 'PLN', currency_symbol: 'zł', region: 'Europe', enabled: 1 },
  { iso_code: 'GH', name: 'Ghana', currency_code: 'GHS', currency_symbol: 'GH₵', region: 'Africa', enabled: 1 },
  { iso_code: 'KE', name: 'Kenya', currency_code: 'KES', currency_symbol: 'KSh', region: 'Africa', enabled: 1 },
  { iso_code: 'ZA', name: 'South Africa', currency_code: 'ZAR', currency_symbol: 'R', region: 'Africa', enabled: 1 },
  { iso_code: 'EG', name: 'Egypt', currency_code: 'EGP', currency_symbol: 'E£', region: 'Africa', enabled: 1 },
  { iso_code: 'MA', name: 'Morocco', currency_code: 'MAD', currency_symbol: 'MAD', region: 'Africa', enabled: 1 },
  { iso_code: 'RW', name: 'Rwanda', currency_code: 'RWF', currency_symbol: 'RF', region: 'Africa', enabled: 1 },
  { iso_code: 'UG', name: 'Uganda', currency_code: 'UGX', currency_symbol: 'USh', region: 'Africa', enabled: 1 },
  { iso_code: 'TZ', name: 'Tanzania', currency_code: 'TZS', currency_symbol: 'TSh', region: 'Africa', enabled: 1 },
  { iso_code: 'SN', name: 'Senegal', currency_code: 'XOF', currency_symbol: 'CFA', region: 'Africa', enabled: 1 },
  { iso_code: 'CI', name: "Côte d'Ivoire", currency_code: 'XOF', currency_symbol: 'CFA', region: 'Africa', enabled: 1 },
  { iso_code: 'AE', name: 'United Arab Emirates', currency_code: 'AED', currency_symbol: 'AED', region: 'Middle East', enabled: 1 },
  { iso_code: 'SA', name: 'Saudi Arabia', currency_code: 'SAR', currency_symbol: 'SAR', region: 'Middle East', enabled: 1 },
  { iso_code: 'QA', name: 'Qatar', currency_code: 'QAR', currency_symbol: 'QAR', region: 'Middle East', enabled: 1 },
  { iso_code: 'TR', name: 'Turkey', currency_code: 'TRY', currency_symbol: '₺', region: 'Middle East', enabled: 1 },
  { iso_code: 'IN', name: 'India', currency_code: 'INR', currency_symbol: '₹', region: 'Asia', enabled: 1 },
  { iso_code: 'SG', name: 'Singapore', currency_code: 'SGD', currency_symbol: 'S$', region: 'Asia', enabled: 1 },
  { iso_code: 'MY', name: 'Malaysia', currency_code: 'MYR', currency_symbol: 'RM', region: 'Asia', enabled: 1 },
  { iso_code: 'PH', name: 'Philippines', currency_code: 'PHP', currency_symbol: '₱', region: 'Asia', enabled: 1 },
  { iso_code: 'ID', name: 'Indonesia', currency_code: 'IDR', currency_symbol: 'Rp', region: 'Asia', enabled: 1 },
  { iso_code: 'JP', name: 'Japan', currency_code: 'JPY', currency_symbol: '¥', region: 'Asia', enabled: 1 },
  { iso_code: 'KR', name: 'South Korea', currency_code: 'KRW', currency_symbol: '₩', region: 'Asia', enabled: 1 },
  { iso_code: 'NZ', name: 'New Zealand', currency_code: 'NZD', currency_symbol: 'NZ$', region: 'Oceania', enabled: 1 },
  { iso_code: 'BR', name: 'Brazil', currency_code: 'BRL', currency_symbol: 'R$', region: 'South America', enabled: 1 },
  { iso_code: 'MX', name: 'Mexico', currency_code: 'MXN', currency_symbol: 'MX$', region: 'North America', enabled: 1 },
  { iso_code: 'CO', name: 'Colombia', currency_code: 'COP', currency_symbol: 'COL$', region: 'South America', enabled: 1 },
  { iso_code: 'CL', name: 'Chile', currency_code: 'CLP', currency_symbol: 'CLP$', region: 'South America', enabled: 1 },
  { iso_code: 'AR', name: 'Argentina', currency_code: 'ARS', currency_symbol: 'ARS$', region: 'South America', enabled: 1 },
  { iso_code: 'JM', name: 'Jamaica', currency_code: 'JMD', currency_symbol: 'J$', region: 'Caribbean', enabled: 1 },
  { iso_code: 'TT', name: 'Trinidad and Tobago', currency_code: 'TTD', currency_symbol: 'TT$', region: 'Caribbean', enabled: 1 },
];

export const CURRENCY_META: Record<string, { symbol: string; name: string; decimals: number }> = {
  NGN: { symbol: '₦', name: 'Nigerian Naira (Configured Base)', decimals: 2 },
  USD: { symbol: '$', name: 'US Dollar', decimals: 2 },
  GBP: { symbol: '£', name: 'British Pound', decimals: 2 },
  EUR: { symbol: '€', name: 'Euro', decimals: 2 },
  CAD: { symbol: 'CA$', name: 'Canadian Dollar', decimals: 2 },
  AUD: { symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  GHS: { symbol: 'GH₵', name: 'Ghanaian Cedi', decimals: 2 },
  KES: { symbol: 'KSh', name: 'Kenyan Shilling', decimals: 2 },
  ZAR: { symbol: 'R', name: 'South African Rand', decimals: 2 },
  AED: { symbol: 'AED', name: 'UAE Dirham', decimals: 2 },
  SAR: { symbol: 'SAR', name: 'Saudi Riyal', decimals: 2 },
  SGD: { symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  INR: { symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  JPY: { symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  KRW: { symbol: '₩', name: 'South Korean Won', decimals: 0 },
  CHF: { symbol: 'CHF', name: 'Swiss Franc', decimals: 2 },
  SEK: { symbol: 'kr', name: 'Swedish Krona', decimals: 2 },
  NOK: { symbol: 'kr', name: 'Norwegian Krone', decimals: 2 },
  DKK: { symbol: 'kr', name: 'Danish Krone', decimals: 2 },
  PLN: { symbol: 'zł', name: 'Polish Zloty', decimals: 2 },
  BRL: { symbol: 'R$', name: 'Brazilian Real', decimals: 2 },
  MXN: { symbol: 'MX$', name: 'Mexican Peso', decimals: 2 },
};

export function formatMoney(amount: number, currency: string): string {
  const code = (currency || 'NGN').toUpperCase();
  const meta = CURRENCY_META[code];
  const symbol = meta?.symbol || `${code} `;
  const decimals = meta?.decimals ?? 2;
  const formatted = Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${symbol}${formatted}`;
}
