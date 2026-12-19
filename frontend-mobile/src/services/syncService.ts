import NetInfo from '@react-native-community/netinfo';
import { ENV } from '../config/env';
import { SyncEvent } from '../types';

type SyncListener = (event: SyncEvent) => void;

class RealtimeSyncClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private listeners = new Set<SyncListener>();
  private seenEvents = new Set<string>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempt = 0;
  private manuallyClosed = false;
  private netUnsub: (() => void) | null = null;

  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  connect(token: string) {
    if (this.token === token && this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }
    this.disconnect();
    this.token = token;
    this.manuallyClosed = false;
    this.reconnectAttempt = 0;
    this.openSocket();

    this.netUnsub = NetInfo.addEventListener((state) => {
      if (state.isConnected && !this.manuallyClosed && this.token && (!this.ws || this.ws.readyState !== WebSocket.OPEN)) {
        this.reconnectAttempt = 0;
        this.openSocket();
      }
    });
  }

  private openSocket() {
    if (!this.token || this.manuallyClosed) return;
    try {
      const separator = ENV.WS_URL.includes('?') ? '&' : '?';
      const url = `${ENV.WS_URL}${separator}token=${encodeURIComponent(this.token)}`;
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempt = 0;
        this.startHeartbeat();
      };

      socket.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data?.type === 'pong') return;
          if (!data?.topic) return;
          const eventId = data.eventId ? String(data.eventId) : null;
          if (eventId) {
            if (this.seenEvents.has(eventId)) return;
            this.seenEvents.add(eventId);
            if (this.seenEvents.size > 200) {
              const first = this.seenEvents.values().next().value;
              if (first) this.seenEvents.delete(first);
            }
          }
          const event: SyncEvent = {
            eventId: eventId || `${Date.now()}`,
            version: Number(data.version || 0),
            topic: data.topic,
            userId: data.userId,
            action: data.action || 'UPDATED',
            timestamp: data.timestamp || new Date().toISOString(),
          };
          this.listeners.forEach((fn) => fn(event));
        } catch {
          // Ignore malformed event payloads
        }
      };

      socket.onclose = () => {
        this.stopHeartbeat();
        if (!this.manuallyClosed && this.token) {
          this.scheduleReconnect();
        }
      };

      socket.onerror = () => {
        this.stopHeartbeat();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send('ping');
        } catch {
          // Will reconnect via onclose
        }
      }
    }, 25000);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempt), 30000);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  disconnect() {
    this.manuallyClosed = true;
    this.token = null;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.netUnsub) {
      this.netUnsub();
      this.netUnsub = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}

export const syncService = new RealtimeSyncClient();
