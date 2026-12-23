import { useEffect, useRef, useState } from 'react';

export interface RealtimeEvent {
  event: string;
  payload: unknown;
  timestamp: string;
}

type EventHandler = (event: RealtimeEvent) => void;
type ConnectionListener = (connected: boolean) => void;

const eventHandlers = new Set<EventHandler>();
const connectionListeners = new Set<ConnectionListener>();

let socket: WebSocket | null = null;
let reconnectTimer: number | undefined;
let attempts = 0;
let active = false;
let connected = false;

function resolveWsUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL;
  if (explicit) {
    return explicit;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function setConnected(value: boolean): void {
  if (connected === value) {
    return;
  }
  connected = value;
  connectionListeners.forEach((listener) => listener(value));
}

function scheduleReconnect(): void {
  attempts += 1;
  const delay = Math.min(1000 * 2 ** Math.min(attempts, 4), 15000);
  reconnectTimer = window.setTimeout(openSocket, delay);
}

function openSocket(): void {
  if (!active) {
    return;
  }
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
      eventHandlers.forEach((handler) => handler(parsed));
    } catch {
      // Некорректное сообщение игнорируется.
    }
  };

  socket.onclose = () => {
    socket = null;
    setConnected(false);
    if (active) {
      scheduleReconnect();
    }
  };

  socket.onerror = () => {
    socket?.close();
  };
}

function startConnection(): void {
  if (active) {
    return;
  }
  active = true;
  openSocket();
}

function stopConnection(): void {
  active = false;
  if (reconnectTimer) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
  attempts = 0;
  if (socket) {
    const current = socket;
    socket = null;
    current.onopen = null;
    current.onmessage = null;
    current.onclose = null;
    current.onerror = null;
    current.close();
  }
  setConnected(false);
}

export function useRealtime(onEvent?: (event: RealtimeEvent) => void): {
  connected: boolean;
} {
  const [connectedState, setConnectedState] = useState(connected);
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    const handler: EventHandler = (event) => handlerRef.current?.(event);
    const listener: ConnectionListener = (value) => setConnectedState(value);

    eventHandlers.add(handler);
    connectionListeners.add(listener);
    setConnectedState(connected);
    startConnection();

    return () => {
      eventHandlers.delete(handler);
      connectionListeners.delete(listener);
      if (eventHandlers.size === 0 && connectionListeners.size === 0) {
        stopConnection();
      }
    };
  }, []);

  return { connected: connectedState };
}
