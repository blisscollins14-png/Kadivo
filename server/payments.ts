import Stripe from 'stripe';

let stripeClient: Stripe | null = null;
let lastKey = '';

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function isStripeWebhookConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

export function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!key) return null;
  if (!stripeClient || lastKey !== key) {
    stripeClient = new Stripe(key);
    lastKey = key;
  }
  return stripeClient;
}

const ZERO_DECIMAL_CURRENCIES = new Set(['jpy', 'krw', 'rwf', 'ugx', 'clp']);

export function toMinorUnits(amount: number, currency: string): number {
  const code = currency.toLowerCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return Math.round(amount);
  }
  return Math.round(amount * 100);
}

export function fromMinorUnits(minorAmount: number, currency: string): number {
  const code = currency.toLowerCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return minorAmount;
  }
  return minorAmount / 100;
}

export function getPaymentProviderSummary() {
  return {
    stripeConfigured: isStripeConfigured(),
    stripeWebhookConfigured: isStripeWebhookConfigured(),
  };
}
