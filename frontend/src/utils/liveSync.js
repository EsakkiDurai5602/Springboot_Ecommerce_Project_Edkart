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

let activeSocket = null;
let activeSocketToken = null;
let socketReconnectTimer = null;
let socketReconnectAttempt = 0;
let socketManuallyClosed = false;
const seenSocketEvents = new Set();

export function connectRealtimeSync(token) {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
  if (!token || token.split('.').length !== 3) return;
  if (activeSocketToken === token && activeSocket && activeSocket.readyState === WebSocket.OPEN) {
    return;
  }
  disconnectRealtimeSync();
  activeSocketToken = token;
  socketManuallyClosed = false;
  socketReconnectAttempt = 0;

  const open = () => {
    if (!activeSocketToken || socketManuallyClosed) return;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/sync?token=${encodeURIComponent(activeSocketToken)}`;
      const ws = new WebSocket(url);
      activeSocket = ws;

      ws.onopen = () => {
        socketReconnectAttempt = 0;
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (!payload || payload.type === 'pong' || !payload.topic) return;
          if (payload.eventId) {
            if (seenSocketEvents.has(payload.eventId)) return;
            seenSocketEvents.add(payload.eventId);
            if (seenSocketEvents.size > 200) {
              const first = seenSocketEvents.values().next().value;
              if (first) seenSocketEvents.delete(first);
            }
          }
          emitLiveSync([payload.topic]);
        } catch {
          // Ignore malformed event payloads
        }
      };

      ws.onclose = () => {
        if (socketManuallyClosed || !activeSocketToken) return;
        const delay = Math.min(1000 * Math.pow(2, socketReconnectAttempt), 30000);
        socketReconnectAttempt += 1;
        socketReconnectTimer = window.setTimeout(open, delay);
      };
    } catch {
      // Fall back quietly to existing BroadcastChannel/focus polling
    }
  };

  open();
}

export function disconnectRealtimeSync() {
  socketManuallyClosed = true;
  activeSocketToken = null;
  if (socketReconnectTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(socketReconnectTimer);
    socketReconnectTimer = null;
  }
  if (activeSocket) {
    try {
      activeSocket.close();
    } catch {
      // Ignore
    }
    activeSocket = null;
  }
}
