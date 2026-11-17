export const CAFE_PAYMENT_MODES = [
  {
    key: 'ALL_EWALLETS',
    label: 'All E-Wallets',
    shortLabel: 'All E-Wallets',
    description: 'GCash, Maya, GrabPay, ShopeePay & QRPh',
  },
  {
    key: 'ALL_CARDS',
    label: 'All Cards',
    shortLabel: 'All Cards',
    description: 'Credit & debit cards (Visa, Mastercard, JCB)',
  },
  {
    key: 'OVER_THE_COUNTER',
    label: 'Over the Counter',
    shortLabel: 'Over the Counter',
    description: 'Cash & direct in-store counter payment',
  },
] as const;

export type CafePaymentModeKey = (typeof CAFE_PAYMENT_MODES)[number]['key'];

export const DEFAULT_CAFE_PAYMENT_MODES: CafePaymentModeKey[] = [
  'ALL_EWALLETS',
  'ALL_CARDS',
  'OVER_THE_COUNTER',
];

export function resolveCafePaymentModes(modes?: string[] | null) {
  const activeKeys = Array.isArray(modes) ? modes : DEFAULT_CAFE_PAYMENT_MODES;
  return CAFE_PAYMENT_MODES.filter((mode) => activeKeys.includes(mode.key));
}

export function getPaymentModeLabel(key: string): string {
  const found = CAFE_PAYMENT_MODES.find((m) => m.key === key);
  return found ? found.label : key;
}
