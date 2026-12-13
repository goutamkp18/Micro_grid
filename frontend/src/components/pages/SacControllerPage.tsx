import React from 'react';
import { Cpu, Gauge, ShieldCheck, Zap } from 'lucide-react';
import type { AuditEntry, Metrics } from '../../types/microgrid';
import { AuditLogTable } from '../charts/AuditLogTable';
import { GlassCard } from '../glass/GlassCard';

interface SacControllerPageProps {
  metrics: Metrics;
  latestAudit: AuditEntry | null;
  auditLogs: AuditEntry[];
  onRefresh: () => void;
}

export const SacControllerPage: React.FC<SacControllerPageProps> = ({
  metrics,
  latestAudit,
  auditLogs,
  onRefresh,
}) => {
  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 items-stretch">
        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Active RL Policy
            </span>
            <Cpu className="h-4 w-4 text-[#F4510B]" />
          </div>
          <div className="my-2 font-telemetry text-xl font-bold text-[#F4510B]">
            SAC CONTROLLER
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Soft Actor-Critic (MlpPolicy) &bull; 6-D Obs
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              SAC Proposed Action
            </span>
            <Zap className="h-4 w-4 text-[#FACC15]" />
          </div>
          <div className="my-2 font-telemetry text-xl font-bold text-[#F3F0E8]">
            {latestAudit ? latestAudit.rl_proposed_label : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Action Space: ±50.0 kW
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Approved Action
            </span>
            <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
          </div>
          <div className="my-2 font-telemetry text-xl font-bold text-[#22C55E]">
            {latestAudit ? latestAudit.executed_label : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            {latestAudit
              ? latestAudit.intervened
                ? `Clamped (${latestAudit.violation_reason ?? 'Guard'})`
                : 'Passed Formal Shield'
              : 'Awaiting Decision'}
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Execution Latency
            </span>
            <Gauge className="h-4 w-4 text-[#38BDF8]" />
          </div>
          <div className="my-2 font-telemetry text-xl font-bold text-[#F3F0E8]">
            {metrics.avg_latency_ms !== null ? `${metrics.avg_latency_ms.toFixed(2)} ms` : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Latest:{' '}
            {metrics.last_latency_ms !== null ? `${metrics.last_latency_ms.toFixed(2)} ms` : '—'}
          </div>
        </GlassCard>
      </section>

      <AuditLogTable logs={auditLogs} onRefresh={onRefresh} />
    </div>
  );
};
