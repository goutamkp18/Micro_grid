import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Cpu,
  Database,
  Gauge,
  IndianRupee,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import type {
  AuditEntry,
  ControlPayload,
  ControllerConfig,
  DbStatus,
  Metrics,
  Telemetry,
} from '../../types/microgrid';
import { AnimatedNumber } from '../glass/AnimatedNumber';
import { GlassCard } from '../glass/GlassCard';

interface KpiGridProps {
  config: ControllerConfig;
  metrics: Metrics;
  dbStatus: DbStatus;
  activeTelemetry: Telemetry | null;
  auditLogs: AuditEntry[];
  isLoading: boolean;
  pendingKey: string | null;
  tariffLivePrice?: number;
  onControl: (key: string, payload: ControlPayload, label?: string) => void;
}

export const KpiGrid: React.FC<KpiGridProps> = ({
  config,
  metrics,
  dbStatus,
  activeTelemetry,
  auditLogs,
  isLoading,
  pendingKey,
  tariffLivePrice = 0,
  onControl,
}) => {
  const hasTelemetry = activeTelemetry !== null || metrics.telemetry_rows > 0;
  const socPct = activeTelemetry?.soc_pct ?? metrics.latest_soc_percent;
  const battKw = activeTelemetry?.battery_kw ?? null;
  const isCharging = battKw !== null && battKw > 0.05;
  const isDischarging = battKw !== null && battKw < -0.05;
  const socViolation = hasTelemetry && socPct !== null && (socPct < 19.99 || socPct > 90.01);

  // Real historical latency sparkline from audit logs
  const latencyPath = useMemo(() => {
    const samples = auditLogs
      .slice(0, 24)
      .map((a) => a.latency_ms)
      .reverse();
    if (samples.length < 2) return '';
    const maxVal = Math.max(1, ...samples);
    const minVal = Math.min(...samples);
    const span = Math.max(0.2, maxVal - minVal);
    return samples
      .map((v, i) => {
        const x = (i / (samples.length - 1)) * 140;
        const y = 30 - ((v - minVal) / span) * 24;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [auditLogs]);

  // Compliance ring calculations
  const hasDecisions = metrics.telemetry_rows > 0 && metrics.compliance_pct !== null;
  const compliance = hasDecisions ? Math.max(0, Math.min(100, metrics.compliance_pct ?? 0)) : 0;
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - compliance / 100);

  // Cost comparison ratio
  const hasCostData =
    metrics.telemetry_rows > 0 &&
    metrics.cumulative_cost_inr !== null &&
    metrics.baseline_cost_inr !== null;
  const baselineCost = hasCostData ? Math.max(1, Math.abs(metrics.baseline_cost_inr ?? 1)) : 1;
  const actualCostRatio = hasCostData
    ? Math.max(0, Math.min(100, (Math.abs(metrics.cumulative_cost_inr ?? 0) / baselineCost) * 100))
    : 0;

  if (isLoading) {
    return (
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="glass-panel h-[178px] animate-pulse p-4">
            <div className="h-3 w-24 rounded bg-[#F3F0E8]/10" />
            <div className="mt-5 h-8 w-28 rounded bg-[#F3F0E8]/10" />
            <div className="mt-6 h-3 w-full rounded bg-[#F3F0E8]/10" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6 items-stretch">
      {/* Card 1 — AI Controller & Safety */}
      <GlassCard
        delay={0.05}
        glow={config.shield_enabled ? 'safe' : 'violation'}
        className="flex h-full flex-col justify-between p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#252E2E] border border-[#F3F0E8]/10">
              <Cpu className="h-4 w-4 text-[#F4510B] animate-pulse" />
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              AI Controller
            </span>
          </div>

          <span className="rounded-lg border border-[#F4510B]/45 bg-[#F4510B]/15 px-2.5 py-1 font-telemetry text-[10px] font-bold tracking-wider text-[#F4510B]">
            SAC CONTROLLER
          </span>
        </div>

        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#9CAAAA]">
            <span>Formal Safety Shield</span>
            {!config.shield_enabled && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FB7185]">
                <AlertTriangle className="h-3 w-3" /> UNGUARDED
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={pendingKey === 'shield'}
            onClick={() =>
              onControl(
                'shield',
                { shield_enabled: !config.shield_enabled },
                !config.shield_enabled
                  ? 'Formal Safety Shield Activated'
                  : 'Warning: Formal Safety Shield Bypassed',
              )
            }
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 font-telemetry text-xs font-bold transition-all ${
              config.shield_enabled
                ? 'border-[#22C55E]/45 bg-[#22C55E]/15 text-[#22C55E] shadow-[0_0_20px_rgba(34,197,94,0.2)] hover:bg-[#22C55E]/25'
                : 'border-[#FB7185]/55 bg-[#FB7185]/18 text-[#FB7185] shadow-[0_0_18px_rgba(251,113,133,0.2)] hover:bg-[#FB7185]/28'
            }`}
          >
            {config.shield_enabled ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <ShieldOff className="h-4 w-4" />
            )}
            <span>{config.shield_enabled ? 'SHIELD ACTIVE' : 'SHIELD OFF'}</span>
          </button>
        </div>
      </GlassCard>

      {/* Card 2 — Battery State of Charge */}
      <GlassCard
        delay={0.08}
        glow={socViolation ? 'violation' : 'none'}
        className="flex h-full flex-col justify-between p-4"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
            Battery SoC
          </span>
          <span
            className={`rounded-full px-2 py-0.5 font-telemetry text-[10px] font-bold ${
              !hasTelemetry || socPct === null
                ? 'bg-[#252E2E] text-[#9CAAAA] border border-[#F3F0E8]/10'
                : socViolation
                  ? 'bg-[#FB7185]/20 text-[#FB7185] border border-[#FB7185]/45'
                  : isCharging
                    ? 'bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/40'
                    : isDischarging
                      ? 'bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/40'
                      : 'bg-[#252E2E] text-[#9CAAAA] border border-[#F3F0E8]/10'
            }`}
          >
            {!hasTelemetry || socPct === null
              ? 'NO DATA'
              : socViolation
                ? 'LIMIT BREACH'
                : isCharging
                  ? 'CHARGING'
                  : isDischarging
                    ? 'DISCHARGING'
                    : 'IDLE'}
          </span>
        </div>

        <div className="my-2 flex items-center justify-between gap-3">
          <div>
            {hasTelemetry && socPct !== null ? (
              <>
                <div className="text-3xl font-bold text-[#F3F0E8]">
                  <AnimatedNumber value={socPct} decimals={1} suffix="%" />
                </div>
                <div className="mt-0.5 font-telemetry text-[11px] text-[#9CAAAA]">
                  200 kWh &bull;{' '}
                  {battKw !== null ? `${battKw >= 0 ? '+' : ''}${battKw.toFixed(1)} kW` : 'No Data'}
                </div>
              </>
            ) : (
              <>
                <div className="font-telemetry text-sm font-bold text-[#9CAAAA]">
                  No Data Available
                </div>
                <div className="mt-0.5 font-telemetry text-[11px] text-[#9CAAAA]/70">
                  Awaiting validated SoC
                </div>
              </>
            )}
          </div>

          {/* Translucent Animated Battery Illustration */}
          <div className="relative flex items-center">
            <div className="relative h-14 w-9 overflow-hidden rounded-lg border border-[#F3F0E8]/25 bg-[#181E1E]/75 p-0.5">
              {/* 90% and 20% markers */}
              <div className="absolute inset-x-0 top-[10%] z-20 h-px bg-[#FB7185]/70" title="90% Max Safe" />
              <div className="absolute inset-x-0 bottom-[20%] z-20 h-px bg-[#FB7185]/70" title="20% Min Safe" />
              {hasTelemetry && socPct !== null && (
                <motion.div
                  className="absolute inset-x-0.5 bottom-0.5 rounded-md"
                  animate={{ height: `${Math.max(4, Math.min(94, socPct))}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  style={{
                    background: socViolation
                      ? 'linear-gradient(180deg, #FB7185 0%, #F4510B 100%)'
                      : 'linear-gradient(180deg, #38BDF8 0%, #22C55E 100%)',
                  }}
                />
              )}
            </div>
            <div className="absolute -top-1.5 left-1/2 h-1.5 w-4 -translate-x-1/2 rounded-t-sm bg-[#F3F0E8]/35" />
          </div>
        </div>

        <div className="flex items-center justify-between font-telemetry text-[10px] text-[#9CAAAA]">
          <span>Min 20%</span>
          <span>Envelope Safe</span>
          <span>Max 90%</span>
        </div>
      </GlassCard>

      {/* Card 3 — Energy Economics */}
      <GlassCard delay={0.11} className="flex h-full flex-col justify-between p-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
            Energy Economics
          </span>
          <IndianRupee className="h-4 w-4 text-[#FACC15]" />
        </div>

        <div className="my-1.5">
          {hasCostData ? (
            <>
              <div className="text-2xl font-bold text-[#F3F0E8]">
                <AnimatedNumber value={metrics.cumulative_cost_inr ?? 0} decimals={2} prefix="₹" locale />
              </div>
              <div className="mt-0.5 flex items-center justify-between font-telemetry text-[11px] text-[#9CAAAA]">
                <span>Baseline</span>
                <span className="text-[#F3F0E8]">
                  ₹{(metrics.baseline_cost_inr ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="font-telemetry text-sm font-bold text-[#9CAAAA]">
                No Data Available
              </div>
              <div className="mt-0.5 font-telemetry text-[11px] text-[#9CAAAA]/70">
                Awaiting telemetry for cost
              </div>
            </>
          )}
        </div>

        {/* Compact Cost Comparison Bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#181E1E]/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#38BDF8] transition-all duration-300"
              style={{ width: `${actualCostRatio}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-telemetry text-[11px]">
            <span className="text-[#9CAAAA]">
              ₹{(activeTelemetry ? activeTelemetry.tariff_inr : tariffLivePrice).toFixed(2)}/kWh
            </span>
            {hasCostData && metrics.savings_pct !== null ? (
              <span
                className={`font-bold ${
                  metrics.savings_pct >= 0 ? 'text-[#22C55E]' : 'text-[#FB7185]'
                }`}
              >
                {metrics.savings_pct >= 0 ? '+' : ''}
                {metrics.savings_pct.toFixed(2)}% saved
              </span>
            ) : (
              <span className="text-[#9CAAAA]">No Data Available</span>
            )}
          </div>
        </div>
      </GlassCard>

      {/* Card 4 — Formal Safety Compliance */}
      <GlassCard
        delay={0.14}
        glow={!hasDecisions ? 'none' : metrics.violations === 0 ? 'safe' : 'intervention'}
        className="flex h-full flex-col justify-between p-4"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
            Safety Compliance
          </span>
          <span className="font-telemetry text-[10px] font-bold text-[#F4510B]">
            {metrics.interventions} Clamped
          </span>
        </div>

        <div className="my-1.5 flex items-center justify-between gap-3">
          <div>
            {hasDecisions ? (
              <>
                <div className="text-2xl font-bold text-[#F3F0E8]">
                  <AnimatedNumber value={compliance} decimals={1} suffix="%" />
                </div>
                <div className="mt-0.5 font-telemetry text-[11px] text-[#9CAAAA]">
                  Violations:{' '}
                  <strong className={metrics.violations > 0 ? 'text-[#FB7185]' : 'text-[#22C55E]'}>
                    {metrics.violations}
                  </strong>
                </div>
              </>
            ) : (
              <>
                <div className="font-telemetry text-sm font-bold text-[#9CAAAA]">
                  No Data Available
                </div>
                <div className="mt-0.5 font-telemetry text-[11px] text-[#9CAAAA]/70">
                  No decisions evaluated
                </div>
              </>
            )}
          </div>

          {/* Animated Circular Compliance Ring */}
          <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
            <circle
              cx="28"
              cy="28"
              r={ringRadius}
              fill="none"
              stroke="rgba(243, 240, 232, 0.1)"
              strokeWidth="5"
            />
            {hasDecisions && (
              <motion.circle
                cx="28"
                cy="28"
                r={ringRadius}
                fill="none"
                stroke={metrics.violations === 0 ? '#22C55E' : '#F4510B'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                animate={{ strokeDashoffset: ringOffset }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
              />
            )}
          </svg>
        </div>

        <div className="flex items-center justify-between border-t border-[#F3F0E8]/10 pt-1.5 font-telemetry text-[11px] text-[#9CAAAA]">
          <span>Shield Interventions</span>
          <span className="font-bold text-[#F4510B]">{metrics.interventions.toLocaleString()}</span>
        </div>
      </GlassCard>

      {/* Card 5 — Execution Latency */}
      <GlassCard delay={0.17} className="flex h-full flex-col justify-between p-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
            Execution Latency
          </span>
          <Gauge className="h-4 w-4 text-[#38BDF8]" />
        </div>

        <div className="my-1">
          {metrics.audit_rows > 0 && metrics.avg_latency_ms !== null ? (
            <div className="text-2xl font-bold text-[#F3F0E8]">
              <AnimatedNumber value={metrics.avg_latency_ms} decimals={2} suffix=" ms" />
            </div>
          ) : (
            <div className="font-telemetry text-sm font-bold text-[#9CAAAA]">
              No Data Available
            </div>
          )}
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            SQL Avg (SAC + Shield)
          </div>
        </div>

        <div className="space-y-1">
          {latencyPath ? (
            <svg viewBox="0 0 140 34" className="h-8 w-full overflow-visible">
              <path
                d={latencyPath}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <div className="h-8 flex items-center font-telemetry text-[10px] text-[#9CAAAA]">
              No Data Available
            </div>
          )}
          <div className="flex items-center justify-between border-t border-[#F3F0E8]/10 pt-1 font-telemetry text-[11px]">
            <span className="text-[#9CAAAA]">Latest</span>
            <span className="font-bold text-[#F3F0E8]">
              {metrics.last_latency_ms !== null ? `${metrics.last_latency_ms.toFixed(2)} ms` : 'No Data Available'}
            </span>
          </div>
        </div>
      </GlassCard>

      {/* Card 6 — Neon PostgreSQL Storage */}
      <GlassCard delay={0.2} className="flex h-full flex-col justify-between p-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
            Neon PostgreSQL
          </span>
          <span className="relative flex h-6 w-6 items-center justify-center rounded-lg bg-[#252E2E] border border-[#F3F0E8]/10">
            <Database
              className={`h-3.5 w-3.5 ${
                dbStatus.connected ? 'text-[#22C55E] animate-pulse' : 'text-[#FB7185]'
              }`}
            />
          </span>
        </div>

        <div className="my-1 space-y-1 font-telemetry text-xs">
          <div className="flex items-center justify-between text-[#9CAAAA]">
            <span>Telemetry</span>
            <AnimatedNumber value={metrics.telemetry_rows} locale className="font-semibold text-[#F3F0E8]" />
          </div>
          <div className="flex items-center justify-between text-[#9CAAAA]">
            <span>Audit Log</span>
            <AnimatedNumber value={metrics.audit_rows} locale className="font-semibold text-[#F3F0E8]" />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#F3F0E8]/10 pt-1.5 font-telemetry text-[11px]">
          <span className={dbStatus.connected ? 'text-[#22C55E] font-semibold' : 'text-[#FB7185] font-semibold'}>
            {dbStatus.connected ? 'NEON DB READY' : 'DB OFFLINE'}
          </span>
          <AnimatedNumber value={metrics.total_rows} locale className="font-bold text-[#F4510B]" />
        </div>
      </GlassCard>
    </section>
  );
};
