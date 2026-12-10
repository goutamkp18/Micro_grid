import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeWsPayload } from '../services/api';
import type { LiveFrameState, WsConnectionState } from '../types/microgrid';

interface UseWebSocketOptions {
  onMessage: (state: LiveFrameState) => void;
  onReconnectResync: () => void;
  onErrorNotice: (title: string, message: string) => void;
}

export function useWebSocket({
  onMessage,
  onReconnectResync,
  onErrorNotice,
}: UseWebSocketOptions) {
  const [wsState, setWsState] = useState<WsConnectionState>('connecting');
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const onMessageRef = useRef(onMessage);
  const onResyncRef = useRef(onReconnectResync);
  const onErrorRef = useRef(onErrorNotice);
  onMessageRef.current = onMessage;
  onResyncRef.current = onReconnectResync;
  onErrorRef.current = onErrorNotice;

  const hasConnectedOnceRef = useRef(false);

  const connect = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/live`;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let disposed = false;
    let attempt = 0;

    const scheduleReconnect = () => {
      if (disposed) return;
      attempt += 1;
      setReconnectAttempt(attempt);
      setWsState('reconnecting');
      const delayMs = Math.min(15000, 1000 * Math.pow(1.6, Math.min(attempt - 1, 6)));
      retryTimer = window.setTimeout(openSocket, delayMs);
    };

    const openSocket = () => {
      if (disposed) return;
      setWsState(attempt === 0 ? 'connecting' : 'reconnecting');
      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (disposed) return;
        const wasReconnect = hasConnectedOnceRef.current;
        hasConnectedOnceRef.current = true;
        attempt = 0;
        setReconnectAttempt(0);
        setWsState('live');

        if (wasReconnect) {
          onResyncRef.current();
        }

        heartbeatTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send('ping');
            } catch {
              // ignore send error; onclose handles reconnect
            }
          }
        }, 20000);
      };

      ws.onmessage = (event: MessageEvent<string>) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(event.data) as Record<string, unknown>;
          const normalized = normalizeWsPayload(parsed);
          if (normalized) {
            onMessageRef.current(normalized);
          }
        } catch {
          onErrorRef.current('Invalid WebSocket Frame', 'Received malformed JSON payload from /ws/live.');
        }
      };

      ws.onerror = () => {
        if (disposed) return;
        setWsState('reconnecting');
      };

      ws.onclose = () => {
        if (heartbeatTimer !== null) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (!disposed) {
          setWsState('disconnected');
          scheduleReconnect();
        }
      };
    };

    openSocket();

    return () => {
      disposed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, []);

  useEffect(() => {
    const cleanup = connect();
    return cleanup;
  }, [connect]);

  return { wsState, reconnectAttempt };
}
