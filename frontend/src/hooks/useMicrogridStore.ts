import { useCallback, useEffect, useState } from 'react';
import {
  clearHistoryDb,
  fetchHistory,
  fetchMetrics,
  fetchTariffHistory,
  fetchTariffLive,
  refreshTariffLive,
} from '../services/api';
import type {
  AuditEntry,
  ControllerConfig,
  DbStatus,
  LiveFrameState,
  Metrics,
  TariffHistoryPoint,
  TariffQuote,
  Telemetry,
  ToastNotice,
} from '../types/microgrid';
import { useWebSocket } from './useWebSocket';

const MAX_TELEMETRY_WINDOW = 72;
const MAX_AUDIT_ROWS = 120;

const INITIAL_METRICS: Metrics = {
  telemetry_rows: 0,
  audit_rows: 0,
  total_rows: 0,
  cumulative_cost_inr: 0,
  baseline_cost_inr: 0,
  savings_pct: 0,
  compliance_pct: 100,
  violations: 0,
  interventions: 0,
  avg_latency_ms: 0,
  last_latency_ms: 0,
  latest_soc_percent: 0,
  tariff_mode: 'BESCOM_TOD',
  tariff_source: 'BESCOM_TOD_IST',
};

const INITIAL_CONFIG: ControllerConfig = {
  controller: 'SAC',
  shield_enabled: true,
  paused: false,
  speed: 1,
  stress_mode: 'none',
  tariff_mode: 'BESCOM_TOD',
  tariff_source: 'BESCOM_TOD_IST',
};

const INITIAL_DB: DbStatus = {
  connected: false,
  status_label: 'DB CHECKING',
  telemetry_rows: 0,
  audit_rows: 0,
  total_persisted_rows: 0,
};

export function useMicrogridStore() {
  const [telemetry, setTelemetry] = useState<Telemetry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [metrics, setMetrics] = useState<Metrics>(INITIAL_METRICS);
  const [config, setConfig] = useState<ControllerConfig>(INITIAL_CONFIG);
  const [dbStatus, setDbStatus] = useState<DbStatus>(INITIAL_DB);
  const [latestFrame, setLatestFrame] = useState<Telemetry | null>(null);
  const [latestAudit, setLatestAudit] = useState<AuditEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [tariffLive, setTariffLive] = useState<TariffQuote | null>(null);
  const [tariffHistory, setTariffHistory] = useState<TariffHistoryPoint[]>([]);

  const pushToast = useCallback(
    (severity: ToastNotice['severity'], title: string, message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, severity, title, message, timestamp: Date.now() }, ...prev].slice(0, 2));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const syncFromBackend = useCallback(async (replaceTelemetry = true) => {
    try {
      const [hist, met, tLive, tHist] = await Promise.all([
        fetchHistory(MAX_TELEMETRY_WINDOW),
        fetchMetrics(),
        fetchTariffLive(),
        fetchTariffHistory(48),
      ]);

      setBackendError(null);
      setMetrics(met.metrics);
      setConfig(met.config);
      setDbStatus(met.db_status);
      setTariffLive(tLive);
      setTariffHistory(tHist);

      if (replaceTelemetry) {
        if (hist.telemetry.length > 0) {
          const dedupMap = new Map<string, Telemetry>();
          for (const item of hist.telemetry) {
            if (item.time) dedupMap.set(item.time, item);
          }
          const sorted = Array.from(dedupMap.values()).slice(-MAX_TELEMETRY_WINDOW);
          setTelemetry(sorted);
          setLatestFrame(sorted[sorted.length - 1] ?? null);
        } else {
          setTelemetry([]);
          setLatestFrame(null);
        }
      }

      if (hist.audit_logs.length > 0) {
        const auditMap = new Map<string, AuditEntry>();
        for (const row of hist.audit_logs) {
          auditMap.set(row.id, row);
        }
        const dedupedAudit = Array.from(auditMap.values()).slice(0, MAX_AUDIT_ROWS);
        setAuditLogs(dedupedAudit);
        setLatestAudit(dedupedAudit[0] ?? null);
      } else {
        setAuditLogs([]);
        setLatestAudit(null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach FastAPI backend.';
      setBackendError(msg);
      setDbStatus((prev) => ({ ...prev, connected: false, status_label: 'DB UNVERIFIED' }));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const applyLiveState = useCallback(
    (live: LiveFrameState, resetWindow = false) => {
      setBackendError(null);
      setConfig(live.config);
      setMetrics(live.metrics);
      setDbStatus(live.db_status);
      setLatestFrame(live.frame);

      if (resetWindow) {
        setTelemetry(live.frame.time ? [live.frame] : []);
      } else if (live.type === 'tick' && live.frame.time) {
        setTelemetry((prev) => {
          const idx = prev.findIndex((p) => p.time === live.frame.time);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = live.frame;
            return copy;
          }
          return [...prev, live.frame].slice(-MAX_TELEMETRY_WINDOW);
        });
      }

      if (live.latest_audit && live.latest_audit.time) {
        const incoming = live.latest_audit;
        setLatestAudit(incoming);
        if (live.type === 'tick') {
          setAuditLogs((prev) => {
            if (prev.some((a) => a.id === incoming.id)) return prev;
            return [incoming, ...prev].slice(0, MAX_AUDIT_ROWS);
          });
        }
      }
    },
    [],
  );

  const handleWsMessage = useCallback(
    (live: LiveFrameState) => {
      applyLiveState(live, false);
    },
    [applyLiveState],
  );

  const { wsState, reconnectAttempt } = useWebSocket({
    onMessage: handleWsMessage,
    onReconnectResync: () => {
      void syncFromBackend(true);
    },
    onErrorNotice: (title, msg) => pushToast('error', title, msg),
  });

  useEffect(() => {
    void syncFromBackend(true);
    const pollAuditTimer = window.setInterval(() => {
      void syncFromBackend(false);
    }, 10000);
    return () => window.clearInterval(pollAuditTimer);
  }, [syncFromBackend]);

  const handleRefreshTariff = useCallback(async () => {
    try {
      const quote = await refreshTariffLive();
      setTariffLive(quote);
      const tHist = await fetchTariffHistory(48);
      setTariffHistory(tHist);
      pushToast('info', `Tariff Refreshed (${quote.status})`, `₹${quote.price_inr_kwh.toFixed(2)}/kWh • ${quote.provider}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to refresh tariff.';
      pushToast('error', 'Tariff Refresh Failed', msg);
    }
  }, [pushToast]);

  const handleClearHistory = useCallback(async () => {
    try {
      const res = await clearHistoryDb();
      setTelemetry([]);
      setAuditLogs([]);
      setLatestFrame(null);
      setLatestAudit(null);
      if (res) {
        setMetrics(res.metrics);
        setDbStatus(res.db_status);
      }
      await syncFromBackend(false);
      pushToast('success', 'TimescaleDB Cleared', 'Historical telemetry and audit logs reset to zero.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to clear TimescaleDB history.';
      pushToast('error', 'Clear DB Logs Failed', msg);
    }
  }, [pushToast, syncFromBackend]);

  const isStale = wsState !== 'live' || backendError !== null || !dbStatus.connected;

  return {
    telemetry,
    auditLogs,
    metrics,
    config,
    dbStatus,
    latestFrame,
    latestAudit,
    isLoading,
    backendError,
    isStale,
    wsState,
    reconnectAttempt,
    toasts,
    tariffLive,
    tariffHistory,
    pushToast,
    dismissToast,
    syncFromBackend,
    applyLiveState,
    handleClearHistory,
    handleRefreshTariff,
  };
}
