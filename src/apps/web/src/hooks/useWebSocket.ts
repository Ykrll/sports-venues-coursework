import { useEffect, useRef, useState } from 'react';

export interface RealtimeEvent {
  event: string;
  payload: unknown;
  timestamp: string;
}

function resolveWsUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL;
  if (explicit) {
    return explicit;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function useRealtime(onEvent?: (event: RealtimeEvent) => void): {
  connected: boolean;
  lastEvent: RealtimeEvent | null;
} {
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let closedByUnmount = false;
    let attempts = 0;

    const connect = () => {
      try {
        socket = new WebSocket(resolveWsUrl());
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        attempts = 0;
        setConnected(true);
      };

      socket.onmessage = (message) => {
        try {
          const parsed = JSON.parse(String(message.data)) as RealtimeEvent;
          setLastEvent(parsed);
          handlerRef.current?.(parsed);
        } catch {
          // Некорректное сообщение игнорируется.
        }
      };

      socket.onclose = () => {
        setConnected(false);
        if (!closedByUnmount) {
          scheduleReconnect();
        }
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    const scheduleReconnect = () => {
      attempts += 1;
      const delay = Math.min(1000 * 2 ** Math.min(attempts, 4), 15000);
      reconnectTimer = window.setTimeout(connect, delay);
    };

    connect();

    return () => {
      closedByUnmount = true;
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
      }
      socket?.close();
    };
  }, []);

  return { connected, lastEvent };
}
