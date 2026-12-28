/**
 * EDZIA Event-Driven Emotion Engine (Mobile).
 * Maps verified application events to EDZIA character states & gestures.
 * Never fabricates analytics or celebrates negative/sensitive incidents.
 */

import { EdziaState } from '../components/EdziaMascot';

export type EdziaEmotion =
  | 'neutral'
  | 'happy'
  | 'excited'
  | 'curious'
  | 'thinking'
  | 'listening'
  | 'confident'
  | 'surprised'
  | 'sad'
  | 'encouraging'
  | 'concerned'
  | 'celebrating';

export const EDZIA_EVENTS = {
  APP_OPENED: 'APP_OPENED',
  PRODUCT_SEARCH_STARTED: 'PRODUCT_SEARCH_STARTED',
  PRODUCT_SEARCH_COMPLETED: 'PRODUCT_SEARCH_COMPLETED',
  DEAL_FOUND: 'DEAL_FOUND',
  NO_RESULTS_FOUND: 'NO_RESULTS_FOUND',
  PRODUCT_ADDED_TO_CART: 'PRODUCT_ADDED_TO_CART',
  PRODUCT_PURCHASED: 'PRODUCT_PURCHASED',
  ORDER_CONFIRMED: 'ORDER_CONFIRMED',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  REFUND_RECEIVED: 'REFUND_RECEIVED',
  REPORT_SUBMITTED: 'REPORT_SUBMITTED',
  SELLER_PROFIT_INCREASED: 'SELLER_PROFIT_INCREASED',
  SELLER_PROFIT_DECREASED: 'SELLER_PROFIT_DECREASED',
  SELLER_LOW_STOCK: 'SELLER_LOW_STOCK',
  ADMIN_REPORT_RESOLVED: 'ADMIN_REPORT_RESOLVED',
  SUSPICIOUS_ACTIVITY_DETECTED: 'SUSPICIOUS_ACTIVITY_DETECTED',
  SYSTEM_ERROR_DETECTED: 'SYSTEM_ERROR_DETECTED',
} as const;

export interface EdziaReaction {
  state: EdziaState;
  emotion: EdziaEmotion;
  durationMs: number;
}

const EVENT_STATE_MAP: Record<string, EdziaReaction> = {
  APP_OPENED: { state: 'idle', emotion: 'happy', durationMs: 3500 },
  PRODUCT_SEARCH_STARTED: { state: 'searching', emotion: 'curious', durationMs: 0 },
  PRODUCT_SEARCH_COMPLETED: { state: 'responding', emotion: 'confident', durationMs: 3000 },
  DEAL_FOUND: { state: 'success', emotion: 'excited', durationMs: 4500 },
  NO_RESULTS_FOUND: { state: 'thinking', emotion: 'encouraging', durationMs: 4000 },
  PRODUCT_ADDED_TO_CART: { state: 'success', emotion: 'happy', durationMs: 3000 },
  PRODUCT_PURCHASED: { state: 'success', emotion: 'celebrating', durationMs: 5000 },
  ORDER_CONFIRMED: { state: 'success', emotion: 'confident', durationMs: 4000 },
  PAYMENT_FAILED: { state: 'error', emotion: 'concerned', durationMs: 5000 },
  REFUND_RECEIVED: { state: 'success', emotion: 'encouraging', durationMs: 4000 },
  REPORT_SUBMITTED: { state: 'listening', emotion: 'concerned', durationMs: 4000 },
  SELLER_PROFIT_INCREASED: { state: 'success', emotion: 'celebrating', durationMs: 5000 },
  SELLER_PROFIT_DECREASED: { state: 'thinking', emotion: 'encouraging', durationMs: 5000 },
  SELLER_LOW_STOCK: { state: 'working', emotion: 'concerned', durationMs: 4500 },
  ADMIN_REPORT_RESOLVED: { state: 'success', emotion: 'encouraging', durationMs: 4000 },
  SUSPICIOUS_ACTIVITY_DETECTED: { state: 'error', emotion: 'concerned', durationMs: 5000 },
  SYSTEM_ERROR_DETECTED: { state: 'error', emotion: 'concerned', durationMs: 5000 },
};

export function resolveEdziaReaction(eventName: string): EdziaReaction {
  return EVENT_STATE_MAP[eventName] || { state: 'idle', emotion: 'neutral', durationMs: 0 };
}
