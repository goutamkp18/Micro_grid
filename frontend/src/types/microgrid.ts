export type ControllerType = 'SAC';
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
  hardware_rows?: number;
  relay_event_rows?: number;
  safety_event_rows?: number;
  total_rows: number;
  cumulative_cost_inr: number | null;
  baseline_cost_inr: number | null;
  savings_pct: number | null;
  compliance_pct: number | null;
  violations: number;
  interventions: number;
  avg_latency_ms: number | null;
  last_latency_ms: number | null;
  latest_soc_percent: number | null;
  tariff_mode: TariffMode;
  tariff_source: string;
}

export interface HardwareTelemetryRow {
  id: number;
  time: string;
  device_id: string;
  battery_voltage: number | null;
  battery_current_ma: number | null;
  battery_power_mw: number | null;
  battery_soc_percent: number | null;
  battery_ok: boolean | null;
  solar_voltage: number | null;
  solar_current_ma: number | null;
  solar_power_mw: number | null;
  solar_ok: boolean | null;
  load_voltage: number | null;
  load_current_ma: number | null;
  load_power_mw: number | null;
  load_power_w: number | null;
  load_energy_wh: number | null;
  load_ok: boolean | null;
  commanded_source: string | null;
  active_source: string | null;
  switching: boolean | null;
  relay_enabled: boolean | null;
  heartbeat_ok: boolean | null;
  relay_fault: boolean | null;
  command_armed: boolean | null;
  bench_test: boolean;
  firmware: string | null;
  protocol_version: number | null;
  uptime_ms: number | null;
}

export interface RelayEventRow {
  id: number;
  time: string;
  device_id: string;
  previous_source: string | null;
  commanded_source: string | null;
  active_source: string | null;
  command_origin: string | null;
  switching_delay_ms: number | null;
  status: string | null;
  bench_test: boolean;
}

export interface SafetyEventRow {
  id: number;
  time: string;
  device_id: string;
  event_type: string;
  severity: string | null;
  description: string | null;
  commanded_source: string | null;
  active_source: string | null;
  action_taken: string | null;
  resolved: boolean | null;
  bench_test: boolean;
}

export interface HardwareStatus {
  online: boolean;
  status: 'ONLINE' | 'OFFLINE' | 'AWAITING_TELEMETRY' | 'DB_UNAVAILABLE';
  latest: HardwareTelemetryRow | null;
  relay_events: RelayEventRow[];
  safety_events: SafetyEventRow[];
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
  hardware_rows?: number;
  relay_event_rows?: number;
  safety_event_rows?: number;
  total_persisted_rows: number;
}

export interface LiveFrameState {
  type: 'tick' | 'state';
  has_telemetry: boolean;
  frame: Telemetry | null;
  metrics: Metrics;
  config: ControllerConfig;
  latest_audit: AuditEntry | null;
  hardware: HardwareStatus | null;
  db_status: DbStatus;
}

export interface ControlPayload {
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
