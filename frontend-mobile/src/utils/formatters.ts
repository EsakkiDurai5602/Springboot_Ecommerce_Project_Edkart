import { getMediaOrigin } from '../config/env';
import { CurrencyCode, Product } from '../types';

export function formatCurrency(amount: number | undefined | null, currency: CurrencyCode = 'INR'): string {
  const numeric = Number(amount || 0);
  if (currency === 'USD') {
    const usd = numeric / 84;
    return `$${usd.toFixed(2)}`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(numeric);
}

export function resolveImageUrl(product?: Partial<Product> | string | null): string | null {
  if (!product) return null;
  let raw: string | null = null;
  if (typeof product === 'string') {
    raw = product;
  } else {
    raw =
      product.imageUrl ||
      (Array.isArray(product.images) && product.images.length > 0 ? product.images[0]?.url : null) ||
      null;
  }
  if (!raw) return null;
  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) {
    return raw;
  }
  return `${getMediaOrigin()}${raw.startsWith('/') ? '' : '/'}${raw}`;
}
