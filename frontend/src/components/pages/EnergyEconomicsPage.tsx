import React from 'react';
import { IndianRupee, TrendingDown, Zap } from 'lucide-react';
import type {
  ControlPayload,
  ControllerConfig,
  Metrics,
  TariffHistoryPoint,
  TariffQuote,
} from '../../types/microgrid';
import { TariffMonitoringPanel } from '../charts/TariffMonitoringPanel';
import { GlassCard } from '../glass/GlassCard';

interface EnergyEconomicsPageProps {
  tariffLive: TariffQuote | null;
  tariffHistory: TariffHistoryPoint[];
  config: ControllerConfig;
  metrics: Metrics;
  pendingKey: string | null;
  onControl: (key: string, payload: ControlPayload, label?: string) => void;
  onRefreshTariff: () => Promise<void>;
}

export const EnergyEconomicsPage: React.FC<EnergyEconomicsPageProps> = ({
  tariffLive,
  tariffHistory,
  config,
  metrics,
  pendingKey,
  onControl,
  onRefreshTariff,
}) => {
  const hasCost =
    metrics.telemetry_rows > 0 &&
    metrics.cumulative_cost_inr !== null &&
    metrics.baseline_cost_inr !== null;

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3 items-stretch">
        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Cumulative Grid Cost
            </span>
            <IndianRupee className="h-4 w-4 text-[#FACC15]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#F3F0E8]">
            {hasCost
              ? `₹${(metrics.cumulative_cost_inr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Computed from Neon telemetry
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              No-Battery Baseline Cost
            </span>
            <Zap className="h-4 w-4 text-[#38BDF8]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#F3F0E8]">
            {hasCost
              ? `₹${(metrics.baseline_cost_inr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Direct grid import/export baseline
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Net Energy Savings
            </span>
            <TrendingDown className="h-4 w-4 text-[#22C55E]" />
          </div>
          <div
            className={`my-2 font-telemetry text-2xl font-bold ${
              !hasCost || metrics.savings_pct === null
                ? 'text-[#F3F0E8]'
                : metrics.savings_pct >= 0
                  ? 'text-[#22C55E]'
                  : 'text-[#FB7185]'
            }`}
          >
            {hasCost && metrics.savings_pct !== null
              ? `${metrics.savings_pct >= 0 ? '+' : ''}${metrics.savings_pct.toFixed(2)}%`
              : '—'}
          </div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            SAC + Formal Safety Shield vs Baseline
          </div>
        </GlassCard>
      </section>

      <TariffMonitoringPanel
        tariffLive={tariffLive}
        tariffHistory={tariffHistory}
        config={config}
        pendingKey={pendingKey}
        onControl={onControl}
        onRefreshTariff={onRefreshTariff}
      />
    </div>
  );
};
