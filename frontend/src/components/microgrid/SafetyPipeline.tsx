import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowRight, Cpu, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import type { AuditEntry, ControllerConfig, Telemetry } from '../../types/microgrid';
import { formatTimeShort } from '../../utils/format';
import { GlassCard } from '../glass/GlassCard';

interface SafetyPipelineProps {
  telemetry: Telemetry | null;
  config: ControllerConfig;
  latestAudit: AuditEntry | null;
  instant?: boolean;
}

export const SafetyPipeline: React.FC<SafetyPipelineProps> = ({
  telemetry,
  config,
  latestAudit,
  instant = false,
}) => {
  const intervened = Boolean(latestAudit?.intervened);
  const rawLabel = latestAudit?.rl_proposed_label ?? 'HOLD 0.0 kW';
  const executedLabel = latestAudit?.executed_label ?? 'HOLD 0.0 kW';
  const fallbackLabel = latestAudit?.fallback_label ?? '';
  const reason = latestAudit?.violation_reason;
  const socPct = telemetry?.soc_pct ?? latestAudit?.soc_pct ?? 50;

  const stages = [
    {
      title: 'Microgrid State',
      value: `SoC ${socPct.toFixed(1)}% • ${(telemetry?.solar_kw ?? 0).toFixed(1)}kW PV`,
      sub: `Load ${(telemetry?.load_kw ?? 0).toFixed(1)} kW`,
      accent: 'border-[#38BDF8]/35 text-[#38BDF8]',
      icon: Zap,
    },
    {
      title: `${config.controller} Agent`,
      value: 'MlpPolicy',
      sub: '6-D Obs Vector',
      accent: 'border-[#F3F0E8]/20 text-[#F3F0E8]',
      icon: Cpu,
    },
    {
      title: 'Raw RL Proposal',
      value: rawLabel,
      sub: intervened ? 'Unsafe Command' : 'Nominal Proposal',
      accent: intervened
        ? 'border-[#F4510B]/60 bg-[#F4510B]/12 text-[#F4510B]'
        : 'border-[#F3F0E8]/20 text-[#F3F0E8]',
      icon: Zap,
    },
    {
      title: 'Formal Safety Shield',
      value: config.shield_enabled
        ? intervened
          ? 'INTERVENED'
          : 'SAFE_PASS'
        : 'BYPASSED',
      sub: reason || (fallbackLabel ? fallbackLabel : 'Envelope [20%, 90%]'),
      accent: intervened
        ? 'border-[#F4510B]/65 bg-[#F4510B]/16 text-[#F4510B]'
        : config.shield_enabled
          ? 'border-[#22C55E]/50 bg-[#22C55E]/12 text-[#22C55E]'
          : 'border-[#FB7185]/55 bg-[#FB7185]/14 text-[#FB7185]',
      icon: intervened ? ShieldAlert : ShieldCheck,
    },
    {
      title: 'Safe Executed Action',
      value: executedLabel,
      sub: `${(latestAudit?.latency_ms ?? 0).toFixed(2)} ms`,
      accent: 'border-[#22C55E]/50 bg-[#22C55E]/10 text-[#22C55E]',
      icon: ShieldCheck,
    },
    {
      title: 'Microgrid Env',
      value: `Grid ${(telemetry?.net_grid_kw ?? 0).toFixed(1)} kW`,
      sub: latestAudit ? formatTimeShort(latestAudit.time) : '--:--:--',
      accent: 'border-[#38BDF8]/35 text-[#38BDF8]',
      icon: Zap,
    },
  ];

  return (
    <GlassCard
      delay={instant ? 0 : 0.25}
      glow={intervened ? 'intervention' : 'none'}
      className="p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#F3F0E8]">
            Formal Runtime Assurance Pipeline
          </h2>
          <p className="text-xs text-[#9CAAAA]">
            Real-time deterministic barrier verification before actuation
          </p>
        </div>

        {intervened && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className="inline-flex items-center gap-2 rounded-full border border-[#F4510B]/50 bg-[#F4510B]/15 px-3 py-1 font-telemetry text-[11px] font-bold text-[#F4510B]"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>
              CLAMPED: {rawLabel} → {executedLabel}
              {reason ? ` (${reason})` : ''}
            </span>
          </motion.div>
        )}
      </div>

      <div className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          return (
            <React.Fragment key={stage.title}>
              <motion.div
                layout
                className={`flex-1 min-w-0 rounded-2xl border bg-[#252E2E]/75 p-3 ${stage.accent}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[#9CAAAA]">
                    {stage.title}
                  </span>
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                </div>
                <div className="mt-1 truncate font-telemetry text-xs font-bold text-[#F3F0E8]">
                  {stage.value}
                </div>
                <div className="mt-0.5 truncate font-telemetry text-[10px] text-[#9CAAAA]">
                  {stage.sub}
                </div>
              </motion.div>

              {idx < stages.length - 1 && (
                <div className="flex shrink-0 items-center justify-center text-[#9CAAAA]">
                  <ArrowRight className="hidden h-4 w-4 lg:block" />
                  <ArrowDown className="h-4 w-4 lg:hidden" />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </GlassCard>
  );
};
