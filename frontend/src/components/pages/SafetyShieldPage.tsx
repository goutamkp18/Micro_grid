import React from 'react';
import { ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react';
import type {
  AuditEntry,
  ControlPayload,
  ControllerConfig,
  Metrics,
  Telemetry,
} from '../../types/microgrid';
import { ActionComparisonChart } from '../charts/ActionComparisonChart';
import { SafetyEnvelopeChart } from '../charts/SafetyEnvelopeChart';
import { GlassCard } from '../glass/GlassCard';

interface SafetyShieldPageProps {
  telemetry: Telemetry[];
  auditLogs: AuditEntry[];
  latestAudit: AuditEntry | null;
  config: ControllerConfig;
  metrics: Metrics;
  pendingKey: string | null;
  onControl: (key: string, payload: ControlPayload, label?: string) => void;
}

export const SafetyShieldPage: React.FC<SafetyShieldPageProps> = ({
  telemetry,
  auditLogs,
  latestAudit,
  config,
  metrics,
  pendingKey,
  onControl,
}) => {
  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 items-stretch">
        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Shield Status
            </span>
            {config.shield_enabled ? (
              <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
            ) : (
              <ShieldOff className="h-4 w-4 text-[#FB7185]" />
            )}
          </div>
          <button
            type="button"
            disabled={pendingKey === 'shield'}
            onClick={() =>
              onControl(
                'shield',
                { shield_enabled: !config.shield_enabled },
                !config.shield_enabled ? 'Formal Safety Shield Activated' : 'Safety Shield Bypassed',
              )
            }
            className={`my-2 w-full rounded-xl border px-3 py-2 font-telemetry text-xs font-bold transition ${
              config.shield_enabled
                ? 'border-[#22C55E]/45 bg-[#22C55E]/15 text-[#22C55E]'
                : 'border-[#FB7185]/45 bg-[#FB7185]/18 text-[#FB7185]'
            }`}
          >
            {config.shield_enabled ? 'SHIELD ACTIVE' : 'SHIELD OFF'}
          </button>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            SoC Bounds: [20%, 90%] &bull; ±50 kW
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Safety Compliance
            </span>
            <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#F3F0E8]">
            {metrics.compliance_pct !== null ? `${metrics.compliance_pct.toFixed(1)}%` : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Violations: {metrics.telemetry_rows > 0 ? metrics.violations : '—'}
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Interventions
            </span>
            <ShieldAlert className="h-4 w-4 text-[#F4510B]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#F4510B]">
            {metrics.audit_rows > 0 ? metrics.interventions.toLocaleString() : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Clamped SAC Proposals
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Latest Violation Reason
            </span>
            <ShieldAlert className="h-4 w-4 text-[#FB7185]" />
          </div>
          <div className="my-2 truncate font-telemetry text-sm font-bold text-[#F3F0E8]">
            {latestAudit?.violation_reason || '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Fallback: {latestAudit?.fallback_label || '—'}
          </div>
        </GlassCard>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SafetyEnvelopeChart telemetry={telemetry} config={config} latestAudit={latestAudit} />
        <ActionComparisonChart telemetry={telemetry} auditLogs={auditLogs} />
      </div>
    </div>
  );
};
