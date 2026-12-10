export type ControllerType = 'SAC' | 'PPO';
export type TariffMode = 'DATASET_CSV' | 'BESCOM_TOD' | 'LIVE_IEX';
export type StressMode = 'none' | 'cloud_drop' | 'tariff_spike' | 'load_surge';
export type PlaybackSpeed = 0.25 | 1 | 5;

export interface Telemetry {
  time: string;
  solar_kw: number;
  load_kw: number;
  battery_kw: number;
  raw_batt_kw: number;
  net_grid_kw: number;
  soc_pct: number;
  tariff_inr: number;
  clamped: boolean;
}

export interface AuditEntry {
  id: string;
  time: string;
  soc_pct: number;
  rl_proposed: number;
  rl_proposed_label: string;
  intervened: boolean;
  fallback_label: string;
  executed: number;
  executed_label: string;
  latency_ms: number;
  violation_reason: string | null;
}

export interface Metrics {
  telemetry_rows: number;
  audit_rows: number;
  total_rows: number;
  cumulative_cost_inr: number;
  baseline_cost_inr: number;
  savings_pct: number;
  compliance_pct: number;
  violations: number;
  interventions: number;
  avg_latency_ms: number;
  last_latency_ms: number;
  latest_soc_percent: number;
  tariff_mode: TariffMode;
  tariff_source: string;
}

export interface ControllerConfig {
  controller: ControllerType;
  shield_enabled: boolean;
  paused: boolean;
  speed: PlaybackSpeed;
  stress_mode: StressMode;
  tariff_mode: TariffMode;
  tariff_source: string;
}

export interface DbStatus {
  connected: boolean;
  status_label: string;
  telemetry_rows: number;
  audit_rows: number;
  total_persisted_rows: number;
}

export interface LiveFrameState {
  type: 'tick' | 'state';
  frame: Telemetry;
  metrics: Metrics;
  config: ControllerConfig;
  latest_audit: AuditEntry | null;
  db_status: DbStatus;
}

export interface ControlPayload {
  controller?: ControllerType;
  shield_enabled?: boolean;
  paused?: boolean;
  speed?: PlaybackSpeed;
  action?: 'reset' | 'jump_peak_summer';
  stress_mode?: 'none' | 'cloud_drop' | 'tariff_spike';
  tariff_mode?: TariffMode;
}

export type WsConnectionState = 'connecting' | 'live' | 'reconnecting' | 'disconnected';

export interface ToastNotice {
  id: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: number;
}

export type TariffStatus = 'LIVE' | 'CACHED' | 'SCHEDULED' | 'FALLBACK';

export interface TariffQuote {
  price_inr_kwh: number;
  provider: TariffMode;
  status: TariffStatus;
  period: string;
  next_change_ist: string;
  consumer_category: string;
  effective_date: string;
  source_url: string;
  last_updated_at: string;
  is_stale: boolean;
  note?: string;
}

export interface TariffHistoryPoint {
  time: string;
  price_inr_kwh: number;
}
