export const CAFE_PAYMENT_MODE_KEYS = [
  'ALL_EWALLETS',
  'ALL_CARDS',
  'OVER_THE_COUNTER',
] as const;

export type CafePaymentMode = (typeof CAFE_PAYMENT_MODE_KEYS)[number];

export const DEFAULT_CAFE_PAYMENT_MODES: CafePaymentMode[] = [
  'ALL_EWALLETS',
  'ALL_CARDS',
  'OVER_THE_COUNTER',
];

const PAYMENT_MODE_ALIASES: Record<string, CafePaymentMode> = {
  ALL_EWALLETS: 'ALL_EWALLETS',
  ALL_EWALLET: 'ALL_EWALLETS',
  EWALLET: 'ALL_EWALLETS',
  EWALLETS: 'ALL_EWALLETS',
  'E-WALLET': 'ALL_EWALLETS',
  'E-WALLETS': 'ALL_EWALLETS',
  ALL_CARDS: 'ALL_CARDS',
  ALL_CARD: 'ALL_CARDS',
  CARD: 'ALL_CARDS',
  CARDS: 'ALL_CARDS',
  OVER_THE_COUNTER: 'OVER_THE_COUNTER',
  OTC: 'OVER_THE_COUNTER',
  CASH: 'OVER_THE_COUNTER',
};

export function normalizeAcceptedPayments(
  input: unknown,
  fallbackToDefault = false
): CafePaymentMode[] {
  if (!Array.isArray(input)) {
    if (typeof input === 'string' && input.trim().length > 0) {
      return normalizeAcceptedPayments(input.split(','), fallbackToDefault);
    }
    return fallbackToDefault ? [...DEFAULT_CAFE_PAYMENT_MODES] : [];
  }

  const normalized = new Set<CafePaymentMode>();
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim().toUpperCase().replace(/\s+/g, '_');
    const mapped = PAYMENT_MODE_ALIASES[key];
    if (mapped) {
      normalized.add(mapped);
    }
  }

  if (normalized.size === 0 && fallbackToDefault) {
    return [...DEFAULT_CAFE_PAYMENT_MODES];
  }

  return CAFE_PAYMENT_MODE_KEYS.filter((mode) => normalized.has(mode));
}
