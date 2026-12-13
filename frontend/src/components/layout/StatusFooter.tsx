import React from 'react';
import { Database, ShieldCheck, ShieldOff } from 'lucide-react';
import type { ControllerConfig, DbStatus, Metrics, WsConnectionState } from '../../types/microgrid';

interface StatusFooterProps {
  wsState: WsConnectionState;
  config: ControllerConfig;
  metrics: Metrics;
  dbStatus: DbStatus;
}

export const StatusFooter: React.FC<StatusFooterProps> = ({
  wsState,
  config,
  metrics,
  dbStatus,
}) => {
  return (
    <footer className="glass-panel px-5 py-3 text-xs text-[#9CAAAA]">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                wsState === 'live' ? 'bg-[#22C55E]' : 'bg-[#FB7185]'
              }`}
            />
            <strong className="text-[#F3F0E8]">System Status:</strong>{' '}
            {wsState === 'live' ? 'Real-Time Stream Active' : `Stream ${wsState.toUpperCase()}`}
          </span>
          <span className="hidden h-3 w-px bg-[#F3F0E8]/15 sm:inline-block" />
          <span className="inline-flex items-center gap-1.5">
            {config.shield_enabled ? (
              <ShieldCheck className="h-3.5 w-3.5 text-[#22C55E]" />
            ) : (
              <ShieldOff className="h-3.5 w-3.5 text-[#FB7185]" />
            )}
            <strong className="text-[#F3F0E8]">Runtime Assurance:</strong>{' '}
            {config.shield_enabled
              ? metrics.compliance_pct !== null
                ? `Formal Shield Enforced [20%–90% SoC] • ${metrics.compliance_pct.toFixed(1)}% Compliance`
                : 'Formal Shield Enforced [20%–90% SoC] • Awaiting Decisions'
              : 'Shield Bypassed (Unconstrained SAC Policy)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-telemetry text-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-[#38BDF8]" />
            <strong className="text-[#F3F0E8]">Database:</strong> {dbStatus.status_label} (
            {metrics.total_rows.toLocaleString()} rows)
          </span>
          <span className="text-[#9CAAAA]">
            Tariff: <strong className="text-[#F3F0E8]">{metrics.tariff_source}</strong>
          </span>
        </div>
      </div>
    </footer>
  );
};
