/**
 * EDZIA Event-Driven Emotion Engine (Web).
 * Maps verified application events to EDZIA character states & restrained contextual cues.
 * Never fabricates analytics or celebrates negative/sensitive incidents.
 */

export const EDZIA_EVENTS = {
  APP_OPENED: 'APP_OPENED',
  PRODUCT_SEARCH_STARTED: 'PRODUCT_SEARCH_STARTED',
  PRODUCT_SEARCH_COMPLETED: 'PRODUCT_SEARCH_COMPLETED',
  DEAL_FOUND: 'DEAL_FOUND',
  NO_RESULTS_FOUND: 'NO_RESULTS_FOUND',
  PRODUCT_ADDED_TO_CART: 'PRODUCT_ADDED_TO_CART',
  PRODUCT_PURCHASED: 'PRODUCT_PURCHASED',
  ORDER_CONFIRMED: 'ORDER_CONFIRMED',
  ORDER_TRACKING: 'ORDER_TRACKING',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  REFUND_RECEIVED: 'REFUND_RECEIVED',
  REPORT_SUBMITTED: 'REPORT_SUBMITTED',
  PRODUCT_COMPARED: 'PRODUCT_COMPARED',
  SELLER_PROFIT_INCREASED: 'SELLER_PROFIT_INCREASED',
  SELLER_PROFIT_DECREASED: 'SELLER_PROFIT_DECREASED',
  SELLER_SALES_TARGET_REACHED: 'SELLER_SALES_TARGET_REACHED',
  SELLER_LOW_STOCK: 'SELLER_LOW_STOCK',
  SELLER_RATING_DECLINED: 'SELLER_RATING_DECLINED',
  ADMIN_REVENUE_INCREASED: 'ADMIN_REVENUE_INCREASED',
  ADMIN_REPORT_RESOLVED: 'ADMIN_REPORT_RESOLVED',
  SUSPICIOUS_ACTIVITY_DETECTED: 'SUSPICIOUS_ACTIVITY_DETECTED',
  CRITICAL_CONFIRMATION_REQUIRED: 'CRITICAL_CONFIRMATION_REQUIRED',
  SYSTEM_ERROR_DETECTED: 'SYSTEM_ERROR_DETECTED',
};

const EVENT_STATE_MAP = {
  [EDZIA_EVENTS.APP_OPENED]: { state: 'idle', emotion: 'happy', durationMs: 3500 },
  [EDZIA_EVENTS.PRODUCT_SEARCH_STARTED]: { state: 'searching', emotion: 'curious', durationMs: 0 },
  [EDZIA_EVENTS.PRODUCT_SEARCH_COMPLETED]: { state: 'responding', emotion: 'confident', durationMs: 3000 },
  [EDZIA_EVENTS.DEAL_FOUND]: { state: 'success', emotion: 'excited', durationMs: 4500 },
  [EDZIA_EVENTS.NO_RESULTS_FOUND]: { state: 'thinking', emotion: 'encouraging', durationMs: 4000 },
  [EDZIA_EVENTS.PRODUCT_ADDED_TO_CART]: { state: 'success', emotion: 'happy', durationMs: 3000 },
  [EDZIA_EVENTS.PRODUCT_PURCHASED]: { state: 'success', emotion: 'celebrating', durationMs: 5000 },
  [EDZIA_EVENTS.ORDER_CONFIRMED]: { state: 'success', emotion: 'confident', durationMs: 4000 },
  [EDZIA_EVENTS.ORDER_TRACKING]: { state: 'listening', emotion: 'curious', durationMs: 3500 },
  [EDZIA_EVENTS.PAYMENT_FAILED]: { state: 'error', emotion: 'concerned', durationMs: 5000 },
  [EDZIA_EVENTS.REFUND_RECEIVED]: { state: 'success', emotion: 'encouraging', durationMs: 4000 },
  [EDZIA_EVENTS.REPORT_SUBMITTED]: { state: 'listening', emotion: 'concerned', durationMs: 4000 },
  [EDZIA_EVENTS.PRODUCT_COMPARED]: { state: 'thinking', emotion: 'confident', durationMs: 4000 },
  [EDZIA_EVENTS.SELLER_PROFIT_INCREASED]: { state: 'success', emotion: 'celebrating', durationMs: 5000 },
  [EDZIA_EVENTS.SELLER_PROFIT_DECREASED]: { state: 'thinking', emotion: 'encouraging', durationMs: 5000 },
  [EDZIA_EVENTS.SELLER_SALES_TARGET_REACHED]: { state: 'success', emotion: 'celebrating', durationMs: 5500 },
  [EDZIA_EVENTS.SELLER_LOW_STOCK]: { state: 'working', emotion: 'concerned', durationMs: 4500 },
  [EDZIA_EVENTS.SELLER_RATING_DECLINED]: { state: 'listening', emotion: 'sad', durationMs: 4500 },
  [EDZIA_EVENTS.ADMIN_REVENUE_INCREASED]: { state: 'success', emotion: 'confident', durationMs: 4000 },
  [EDZIA_EVENTS.ADMIN_REPORT_RESOLVED]: { state: 'success', emotion: 'encouraging', durationMs: 4000 },
  [EDZIA_EVENTS.SUSPICIOUS_ACTIVITY_DETECTED]: { state: 'error', emotion: 'concerned', durationMs: 5000 },
  [EDZIA_EVENTS.CRITICAL_CONFIRMATION_REQUIRED]: { state: 'working', emotion: 'concerned', durationMs: 5000 },
  [EDZIA_EVENTS.SYSTEM_ERROR_DETECTED]: { state: 'error', emotion: 'concerned', durationMs: 5000 },
};

export function resolveEdziaReaction(eventName) {
  return EVENT_STATE_MAP[eventName] || { state: 'idle', emotion: 'neutral', durationMs: 0 };
}

/**
 * Derive a truthful seller performance emotion strictly from verified numeric deltas.
 * Never celebrates revenue growth if actual profit declined.
 */
export function resolveSellerAnalyticsReaction({ revenueDeltaPct, profitDeltaPct, hasCostData }) {
  if (hasCostData && typeof profitDeltaPct === 'number' && Number.isFinite(profitDeltaPct)) {
    if (profitDeltaPct > 0) return resolveEdziaReaction(EDZIA_EVENTS.SELLER_PROFIT_INCREASED);
    if (profitDeltaPct < 0) return resolveEdziaReaction(EDZIA_EVENTS.SELLER_PROFIT_DECREASED);
  }
  if (typeof revenueDeltaPct === 'number' && Number.isFinite(revenueDeltaPct)) {
    if (revenueDeltaPct > 0 && !hasCostData) return { state: 'responding', emotion: 'confident', durationMs: 3500 };
    if (revenueDeltaPct < 0) return resolveEdziaReaction(EDZIA_EVENTS.SELLER_PROFIT_DECREASED);
  }
  return { state: 'idle', emotion: 'neutral', durationMs: 0 };
}

export function emitEdziaEvent(eventName, detail = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('edzia:event', { detail: { eventName, ...detail } }));
}
