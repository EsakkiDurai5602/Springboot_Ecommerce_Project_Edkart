const LIVE_SYNC_CHANNEL = 'edkart_live_sync';
const LIVE_SYNC_EVENT = 'edkart:live-sync';
const LIVE_SYNC_STORAGE_KEY = 'edkart_live_sync_ping';

export const SYNC_TOPICS = {
  CART: 'CART',
  WISHLIST: 'WISHLIST',
  ORDERS: 'ORDERS',
  PRODUCTS: 'PRODUCTS',
  DISCOUNTS: 'DISCOUNTS',
  COUPONS: 'COUPONS',
  ALL: 'ALL',
};

const normalizeTopics = (topics) => {
  if (!topics) return [SYNC_TOPICS.ALL];
  return Array.isArray(topics) && topics.length > 0 ? topics : [String(topics)];
};

const topicsIntersect = (incoming, watched) => {
  if (!watched || watched.includes(SYNC_TOPICS.ALL)) return true;
  if (!incoming || incoming.includes(SYNC_TOPICS.ALL)) return true;
  return incoming.some((t) => watched.includes(t));
};

export function emitLiveSync(topics = [SYNC_TOPICS.ALL]) {
  const normalized = normalizeTopics(topics);
  const payload = { topics: normalized, timestamp: Date.now() };

  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LIVE_SYNC_EVENT, { detail: payload }));
    }
  } catch {
    // Ignore CustomEvent failure in restricted contexts
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(LIVE_SYNC_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel unavailability
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LIVE_SYNC_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // Ignore localStorage quota/restrictions
  }
}

export function subscribeLiveSync(targetTopics, onSync, options = {}) {
  const { syncOnFocus = false, intervalMs = 0 } = options;
  const watched = normalizeTopics(targetTopics);

  const invoke = (incomingTopics) => {
    if (topicsIntersect(incomingTopics, watched)) {
      onSync(incomingTopics);
    }
  };

  const handleWindowEvent = (e) => {
    invoke(e?.detail?.topics || [SYNC_TOPICS.ALL]);
  };

  const handleStorage = (e) => {
    if (e.key !== LIVE_SYNC_STORAGE_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue);
      invoke(parsed?.topics || [SYNC_TOPICS.ALL]);
    } catch {
      invoke([SYNC_TOPICS.ALL]);
    }
  };

  let channel = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(LIVE_SYNC_CHANNEL);
      channel.onmessage = (e) => {
        invoke(e?.data?.topics || [SYNC_TOPICS.ALL]);
      };
    } catch {
      channel = null;
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener(LIVE_SYNC_EVENT, handleWindowEvent);
    window.addEventListener('storage', handleStorage);
  }

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      onSync([SYNC_TOPICS.ALL]);
    }
  };

  if (syncOnFocus && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  let timer = null;
  if (intervalMs > 0 && typeof window !== 'undefined') {
    timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        onSync([SYNC_TOPICS.ALL]);
      }
    }, intervalMs);
  }

  return () => {
    if (channel) channel.close();
    if (typeof window !== 'undefined') {
      window.removeEventListener(LIVE_SYNC_EVENT, handleWindowEvent);
      window.removeEventListener('storage', handleStorage);
    }
    if (syncOnFocus && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    if (timer !== null && typeof window !== 'undefined') {
      window.clearInterval(timer);
    }
  };
}
