import { useCallback, useEffect, useState } from 'react';
import {
  fetchHardwareLatest,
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
  HardwareStatus,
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
  cumulative_cost_inr: null,
  baseline_cost_inr: null,
  savings_pct: null,
  compliance_pct: null,
  violations: 0,
  interventions: 0,
  avg_latency_ms: null,
  last_latency_ms: null,
  latest_soc_percent: null,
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

const INITIAL_HARDWARE: HardwareStatus = {
  online: false,
  status: 'AWAITING_TELEMETRY',
  latest: null,
  relay_events: [],
  safety_events: [],
};

export function useMicrogridStore() {
  const [telemetry, setTelemetry] = useState<Telemetry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [metrics, setMetrics] = useState<Metrics>(INITIAL_METRICS);
  const [config, setConfig] = useState<ControllerConfig>(INITIAL_CONFIG);
  const [dbStatus, setDbStatus] = useState<DbStatus>(INITIAL_DB);
  const [hardwareStatus, setHardwareStatus] = useState<HardwareStatus>(INITIAL_HARDWARE);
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
      const [hist, met, hw, tLive, tHist] = await Promise.all([
        fetchHistory(MAX_TELEMETRY_WINDOW),
        fetchMetrics(),
        fetchHardwareLatest(),
        fetchTariffLive(),
        fetchTariffHistory(48),
      ]);

      setBackendError(null);
      setMetrics(met.metrics);
      setConfig(met.config);
      setDbStatus(met.db_status);
      setHardwareStatus(hw);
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
      setDbStatus((prev) => ({ ...prev, connected: false, status_label: 'DB OFFLINE' }));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const applyLiveState = useCallback((live: LiveFrameState, resetWindow = false) => {
    setBackendError(null);
    setConfig(live.config);
    setMetrics(live.metrics);
    setDbStatus(live.db_status);
    if (live.hardware) {
      setHardwareStatus(live.hardware);
    }
    setLatestFrame(live.frame);

    if (resetWindow) {
      setTelemetry(live.frame && live.frame.time ? [live.frame] : []);
    } else if (live.type === 'tick' && live.frame && live.frame.time) {
      const frame = live.frame;
      setTelemetry((prev) => {
        const idx = prev.findIndex((p) => p.time === frame.time);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = frame;
          return copy;
        }
        return [...prev, frame].slice(-MAX_TELEMETRY_WINDOW);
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
  }, []);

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
    const pollTimer = window.setInterval(() => {
      void syncFromBackend(false);
    }, 10000);
    return () => window.clearInterval(pollTimer);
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

  const isStale = wsState !== 'live' || backendError !== null || !dbStatus.connected;

  return {
    telemetry,
    auditLogs,
    metrics,
    config,
    dbStatus,
    hardwareStatus,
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
    handleRefreshTariff,
  };
}
