import type {
  AuditEntry,
  ControlPayload,
  ControllerConfig,
  ControllerType,
  DbStatus,
  HardwareStatus,
  LiveFrameState,
  Metrics,
  PlaybackSpeed,
  StressMode,
  TariffHistoryPoint,
  TariffMode,
  TariffQuote,
  Telemetry,
} from '../types/microgrid';
import { makeAuditId, parseKwFromAction } from '../utils/format';

function toController(): ControllerType {
  return 'SAC';
}

function toTariffMode(v: unknown): TariffMode {
  const s = String(v ?? 'DATASET_CSV').toUpperCase();
  if (s === 'BESCOM_TOD' || s === 'LIVE_IEX') return s;
  return 'DATASET_CSV';
}

function toStressMode(v: unknown): StressMode {
  const s = String(v ?? 'none').toLowerCase();
  if (s === 'cloud_drop' || s === 'tariff_spike' || s === 'load_surge') return s;
  return 'none';
}

function toSpeed(v: unknown): PlaybackSpeed {
  const n = Number(v);
  if (n === 0.25 || n === 5) return n;
  return 1;
}

export function normalizeTelemetryRow(raw: Record<string, unknown>): Telemetry {
  const solar = Number(raw.solar_generation_kw ?? raw.solar_kw ?? 0);
  const load = Number(raw.load_demand_kw ?? raw.load_kw ?? 0);
  const battery = Number(
    raw.battery_kw ?? raw.safe_batt_kw ?? parseKwFromAction(raw.executed_action as string | undefined),
  );
  const rawBatt = Number(
    raw.raw_batt_kw ?? parseKwFromAction(raw.rl_proposed_action as string | undefined),
  );
  const netGrid = Number(raw.net_grid_kw ?? raw.grid_kw ?? load - solar + battery);
  const soc = Number(raw.battery_soc_percent ?? raw.soc_pct ?? 50);
  const tariff = Number(raw.grid_tariff ?? raw.tariff_inr ?? 0);
  const clamped = Boolean(raw.shield_intervention_flag ?? raw.clamped ?? raw.intervened ?? false);

  return {
    time: String(raw.time ?? ''),
    solar_kw: solar,
    load_kw: load,
    battery_kw: battery,
    raw_batt_kw: rawBatt,
    net_grid_kw: netGrid,
    soc_pct: soc,
    tariff_inr: tariff,
    clamped,
  };
}

export function normalizeAuditRow(raw: Record<string, unknown>): AuditEntry {
  const time = String(raw.time ?? '');
  const proposedLabel = String(raw.rl_proposed_action ?? 'HOLD 0.0 kW');
  const executedLabel = String(raw.executed_action ?? 'HOLD 0.0 kW');
  const fallbackLabel = String(raw.shield_fallback_action ?? '');
  const reasonRaw = raw.violation_reason ? String(raw.violation_reason).trim() : '';

  return {
    id: makeAuditId(time, proposedLabel, executedLabel),
    time,
    soc_pct: Number(raw.current_soc ?? raw.soc_pct ?? 50),
    rl_proposed: parseKwFromAction(proposedLabel),
    rl_proposed_label: proposedLabel,
    intervened: Boolean(raw.shield_intervention_flag ?? raw.intervened ?? false),
    fallback_label: fallbackLabel,
    executed: parseKwFromAction(executedLabel),
    executed_label: executedLabel,
    latency_ms: Number(raw.computation_latency_ms ?? raw.latency_ms ?? 0),
    violation_reason: reasonRaw.length > 0 ? reasonRaw : null,
  };
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizeMetrics(
  rawMetrics: Record<string, unknown>,
  rawConfig?: Record<string, unknown>,
): Metrics {
  return {
    telemetry_rows: Number(rawMetrics.telemetry_rows ?? 0),
    audit_rows: Number(rawMetrics.audit_rows ?? 0),
    hardware_rows: Number(rawMetrics.hardware_rows ?? 0),
    relay_event_rows: Number(rawMetrics.relay_event_rows ?? 0),
    safety_event_rows: Number(rawMetrics.safety_event_rows ?? 0),
    total_rows: Number(rawMetrics.total_persisted_rows ?? rawMetrics.total_rows ?? 0),
    cumulative_cost_inr: toNullableNum(rawMetrics.cumulative_cost_inr),
    baseline_cost_inr: toNullableNum(rawMetrics.baseline_cost_inr),
    savings_pct: toNullableNum(rawMetrics.savings_pct),
    compliance_pct: toNullableNum(rawMetrics.compliance_pct),
    violations: Number(rawMetrics.total_violations ?? rawMetrics.violations ?? 0),
    interventions: Number(rawMetrics.total_interventions ?? rawMetrics.interventions ?? 0),
    avg_latency_ms: toNullableNum(rawMetrics.avg_latency_ms),
    last_latency_ms: toNullableNum(rawMetrics.last_latency_ms),
    latest_soc_percent: toNullableNum(rawMetrics.latest_soc_percent),
    tariff_mode: toTariffMode(rawConfig?.tariff_mode ?? rawMetrics.tariff_mode),
    tariff_source: String(rawConfig?.tariff_source ?? rawMetrics.tariff_source ?? 'BESCOM_TOD_IST'),
  };
}

export function normalizeConfig(rawConfig: Record<string, unknown>): ControllerConfig {
  return {
    controller: toController(),
    shield_enabled: Boolean(rawConfig.shield_enabled ?? true),
    paused: Boolean(rawConfig.paused ?? false),
    speed: toSpeed(rawConfig.speed),
    stress_mode: toStressMode(rawConfig.stress_mode ?? rawConfig.active_stress),
    tariff_mode: toTariffMode(rawConfig.tariff_mode),
    tariff_source: String(rawConfig.tariff_source ?? 'DATASET_CSV'),
  };
}

export function normalizeDbStatus(rawDb?: Record<string, unknown>): DbStatus {
  return {
    connected: Boolean(rawDb?.connected ?? false),
    status_label: String(rawDb?.status_label ?? 'DB OFFLINE'),
    telemetry_rows: Number(rawDb?.telemetry_rows ?? 0),
    audit_rows: Number(rawDb?.audit_rows ?? 0),
    hardware_rows: Number(rawDb?.hardware_rows ?? 0),
    relay_event_rows: Number(rawDb?.relay_event_rows ?? 0),
    safety_event_rows: Number(rawDb?.safety_event_rows ?? 0),
    total_persisted_rows: Number(rawDb?.total_persisted_rows ?? 0),
  };
}

export function normalizeWsPayload(raw: Record<string, unknown>): LiveFrameState | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type === 'pong') return null;

  const rawMetrics = (raw.metrics as Record<string, unknown> | undefined) ?? {};
  const rawDb = (raw.db_status as Record<string, unknown> | undefined) ?? {};
  const hasTelemetry = Boolean(raw.has_telemetry ?? (raw.time !== null && raw.time !== undefined));

  const frame = hasTelemetry ? normalizeTelemetryRow(raw) : null;
  const config = normalizeConfig(raw);
  const metrics = normalizeMetrics(rawMetrics, raw);
  const db_status = normalizeDbStatus(rawDb);
  const hardware = (raw.hardware as HardwareStatus | null | undefined) ?? null;

  const hasAudit =
    hasTelemetry &&
    typeof raw.rl_proposed_action === 'string' &&
    typeof raw.executed_action === 'string';
  const latest_audit = hasAudit
    ? normalizeAuditRow({
        time: raw.time,
        current_soc: raw.soc_pct,
        rl_proposed_action: raw.rl_proposed_action,
        shield_intervention_flag: raw.intervened,
        shield_fallback_action: raw.shield_fallback_action,
        executed_action: raw.executed_action,
        computation_latency_ms: raw.computation_latency_ms,
        violation_reason: raw.violation_reason,
      })
    : null;

  return {
    type: raw.type === 'tick' ? 'tick' : 'state',
    has_telemetry: hasTelemetry,
    frame,
    metrics,
    config,
    latest_audit,
    hardware,
    db_status,
  };
}

export interface HistoryBundle {
  telemetry: Telemetry[];
  audit_logs: AuditEntry[];
  metrics: Metrics;
  db_status: DbStatus;
}

export async function fetchHistory(limit = 72): Promise<HistoryBundle> {
  const res = await fetch(`/api/history?telemetry_limit=${limit}&audit_limit=50`);
  if (!res.ok) {
    throw new Error(`GET /api/history failed (${res.status})`);
  }
  const data = (await res.json()) as Record<string, unknown>;
  const rawTel = Array.isArray(data.telemetry) ? (data.telemetry as Record<string, unknown>[]) : [];
  const rawAudit = Array.isArray(data.audit_logs)
    ? (data.audit_logs as Record<string, unknown>[])
    : Array.isArray(data.audit_log)
      ? (data.audit_log as Record<string, unknown>[])
      : [];
  const rawDb = (data.db_status as Record<string, unknown> | undefined) ?? {};

  return {
    telemetry: rawTel.map(normalizeTelemetryRow),
    audit_logs: rawAudit.map(normalizeAuditRow),
    metrics: normalizeMetrics(rawDb),
    db_status: normalizeDbStatus(rawDb),
  };
}

export interface MetricsBundle {
  metrics: Metrics;
  config: ControllerConfig;
  db_status: DbStatus;
}

export async function fetchMetrics(): Promise<MetricsBundle> {
  const res = await fetch('/api/metrics');
  if (!res.ok) {
    throw new Error(`GET /api/metrics failed (${res.status})`);
  }
  const data = (await res.json()) as Record<string, unknown>;
  const rawCfg = (data.config as Record<string, unknown> | undefined) ?? {};
  const rawMetrics = (data.metrics as Record<string, unknown> | undefined) ?? {};
  const rawDb = (data.db_status as Record<string, unknown> | undefined) ?? {};

  return {
    metrics: normalizeMetrics(rawMetrics, rawCfg),
    config: normalizeConfig(rawCfg),
    db_status: normalizeDbStatus(rawDb),
  };
}

export async function sendControlRequest(payload: ControlPayload): Promise<LiveFrameState | null> {
  const backendBody: Record<string, unknown> = {};
  if (payload.shield_enabled !== undefined) backendBody.shield_enabled = payload.shield_enabled;
  if (payload.paused !== undefined) backendBody.paused = payload.paused;
  if (payload.speed !== undefined) backendBody.speed = payload.speed;
  if (payload.tariff_mode !== undefined) backendBody.tariff_mode = payload.tariff_mode;
  if (payload.action !== undefined) backendBody.action = payload.action;

  if (payload.stress_mode !== undefined) {
    if (payload.stress_mode === 'none') {
      backendBody.action = 'clear_stress';
    } else if (payload.stress_mode === 'cloud_drop') {
      backendBody.action = 'stress_cloud_drop';
    } else if (payload.stress_mode === 'tariff_spike') {
      backendBody.action = 'stress_tariff_spike';
    }
  }

  const res = await fetch('/api/control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(backendBody),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`POST /api/control failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as Record<string, unknown>;
  return normalizeWsPayload(data);
}

export async function fetchTariffLive(): Promise<TariffQuote> {
  const res = await fetch('/api/tariff/live');
  if (!res.ok) {
    throw new Error(`GET /api/tariff/live failed (${res.status})`);
  }
  return (await res.json()) as TariffQuote;
}

export async function refreshTariffLive(): Promise<TariffQuote> {
  const res = await fetch('/api/tariff/refresh', { method: 'POST' });
  if (!res.ok) {
    throw new Error(`POST /api/tariff/refresh failed (${res.status})`);
  }
  return (await res.json()) as TariffQuote;
}

export async function fetchTariffHistory(limit = 48): Promise<TariffHistoryPoint[]> {
  const res = await fetch(`/api/tariff/history?limit=${limit}`);
  if (!res.ok) {
    throw new Error(`GET /api/tariff/history failed (${res.status})`);
  }
  const data = (await res.json()) as { history?: TariffHistoryPoint[] };
  return Array.isArray(data.history) ? data.history : [];
}

export async function fetchHardwareLatest(): Promise<HardwareStatus> {
  const res = await fetch('/api/hardware/latest');
  if (!res.ok) {
    throw new Error(`GET /api/hardware/latest failed (${res.status})`);
  }
  return (await res.json()) as HardwareStatus;
}
