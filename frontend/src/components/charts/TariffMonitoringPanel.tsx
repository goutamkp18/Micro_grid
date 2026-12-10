import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import { Clock, ExternalLink, RefreshCw, Zap } from 'lucide-react';
import type {
  ControlPayload,
  ControllerConfig,
  TariffHistoryPoint,
  TariffMode,
  TariffQuote,
} from '../../types/microgrid';
import { formatDateTimeCompact, formatTimeShort } from '../../utils/format';
import { GlassButton } from '../glass/GlassButton';
import { GlassCard } from '../glass/GlassCard';
import { EChartBox } from './EChartBox';

interface TariffMonitoringPanelProps {
  tariffLive: TariffQuote | null;
  tariffHistory: TariffHistoryPoint[];
  config: ControllerConfig;
  pendingKey: string | null;
  onControl: (key: string, payload: ControlPayload, label?: string) => void;
  onRefreshTariff: () => Promise<void>;
}

const PROVIDERS: { mode: TariffMode; label: string }[] = [
  { mode: 'BESCOM_TOD', label: 'BESCOM ToD' },
  { mode: 'LIVE_IEX', label: 'Live IEX' },
  { mode: 'DATASET_CSV', label: 'Dataset CSV' },
];

export const TariffMonitoringPanel: React.FC<TariffMonitoringPanelProps> = ({
  tariffLive,
  tariffHistory,
  config,
  pendingKey,
  onControl,
  onRefreshTariff,
}) => {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshTariff();
    } finally {
      setRefreshing(false);
    }
  };

  const status = tariffLive?.status ?? 'SCHEDULED';
  const statusCls =
    status === 'LIVE'
      ? 'border-[#22C55E]/45 bg-[#22C55E]/15 text-[#22C55E]'
      : status === 'CACHED'
        ? 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#38BDF8]'
        : status === 'FALLBACK'
          ? 'border-[#F4510B]/50 bg-[#F4510B]/18 text-[#F4510B]'
          : 'border-[#FACC15]/45 bg-[#FACC15]/15 text-[#FACC15]';

  const period = tariffLive?.period ?? 'Normal';
  const periodCls =
    period.toLowerCase().includes('peak') && !period.toLowerCase().includes('off')
      ? 'border-[#FB7185]/45 bg-[#FB7185]/15 text-[#FB7185]'
      : period.toLowerCase().includes('solar')
        ? 'border-[#22C55E]/45 bg-[#22C55E]/15 text-[#22C55E]'
        : 'border-[#F3F0E8]/20 bg-[#252E2E] text-[#F3F0E8]';

  const chartOption = useMemo<echarts.EChartsCoreOption>(() => {
    const times = tariffHistory.map((p) => formatTimeShort(p.time));
    const prices = tariffHistory.map((p) => p.price_inr_kwh);

    return {
      backgroundColor: 'transparent',
      animationDurationUpdate: 200,
      grid: { top: 14, right: 12, bottom: 22, left: 42 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(37, 46, 46, 0.95)',
        borderColor: 'rgba(244, 81, 11, 0.45)',
        borderWidth: 1,
        textStyle: { color: '#F3F0E8', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: times,
        boundaryGap: false,
        axisLine: { lineStyle: { color: 'rgba(243, 240, 232, 0.14)' } },
        axisLabel: { color: '#9CAAAA', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 14,
        splitLine: { lineStyle: { color: 'rgba(243, 240, 232, 0.08)' } },
        axisLabel: {
          color: '#9CAAAA',
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: '₹{value}',
        },
      },
      series: [
        {
          name: 'Tariff (₹/kWh)',
          type: 'line',
          step: 'end',
          data: prices,
          showSymbol: false,
          lineStyle: { width: 2.2, color: '#F4510B' },
          itemStyle: { color: '#F4510B' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(244, 81, 11, 0.28)' },
              { offset: 1, color: 'rgba(244, 81, 11, 0.02)' },
            ]),
          },
        },
      ],
    };
  }, [tariffHistory]);

  return (
    <GlassCard delay={0.24} className="p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Live Price, Period, Freshness & Source */}
        <div className="flex flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#F4510B]" />
              <h2 className="text-sm font-bold text-[#F3F0E8] sm:text-base">
                Dynamic Electricity Tariff Engine
              </h2>
              <span className={`rounded-full border px-2.5 py-0.5 font-telemetry text-[10px] font-bold ${statusCls}`}>
                {status}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 font-telemetry text-[10px] font-bold ${periodCls}`}>
                {period}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border border-[#F3F0E8]/12 bg-[#181E1E]/70 p-0.5">
                {PROVIDERS.map((p) => {
                  const active = config.tariff_mode === p.mode;
                  return (
                    <button
                      key={p.mode}
                      type="button"
                      disabled={pendingKey === `panel-tariff-${p.mode}`}
                      onClick={() =>
                        onControl(`panel-tariff-${p.mode}`, { tariff_mode: p.mode }, `Tariff Mode: ${p.label}`)
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? 'bg-[#F4510B] text-[#F3F0E8] shadow-[0_0_14px_rgba(244,81,11,0.4)]'
                          : 'text-[#9CAAAA] hover:text-[#F3F0E8]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <GlassButton
                size="xs"
                loading={refreshing}
                icon={<RefreshCw className="h-3 w-3" />}
                onClick={() => void handleRefresh()}
              >
                Refresh
              </GlassButton>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/80 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
                Current Rate
              </div>
              <div className="mt-0.5 font-telemetry text-xl font-bold text-[#F3F0E8]">
                ₹{(tariffLive?.price_inr_kwh ?? 0).toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[#9CAAAA]">/kWh</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/80 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
                Next Change (IST)
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-telemetry text-sm font-bold text-[#F3F0E8]">
                <Clock className="h-3.5 w-3.5 text-[#F4510B]" />
                <span>{tariffLive?.next_change_ist ?? '--'}</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/80 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
                Category / Effective
              </div>
              <div className="mt-0.5 truncate font-telemetry text-xs font-bold text-[#F3F0E8]">
                {tariffLive?.consumer_category ?? 'HT-2(b) Commercial'}
              </div>
              <div className="font-telemetry text-[10px] text-[#9CAAAA]">
                Effective {tariffLive?.effective_date ?? '2024-04-01'}
              </div>
            </div>

            <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/80 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
                Last Updated &amp; Source
              </div>
              <div className="mt-0.5 truncate font-telemetry text-xs font-bold text-[#F3F0E8]">
                {tariffLive ? formatDateTimeCompact(tariffLive.last_updated_at) : '--'}
              </div>
              {tariffLive?.source_url && tariffLive.source_url.startsWith('http') ? (
                <a
                  href={tariffLive.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-telemetry text-[10px] text-[#F4510B] hover:underline"
                >
                  <span className="max-w-[140px] truncate">{tariffLive.source_url}</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                </a>
              ) : (
                <div className="truncate font-telemetry text-[10px] text-[#9CAAAA]">
                  {tariffLive?.source_url ?? 'BESCOM Schedule'}
                </div>
              )}
            </div>
          </div>

          {tariffLive?.note && (
            <p className="font-telemetry text-[11px] text-[#9CAAAA]">{tariffLive.note}</p>
          )}
        </div>

        {/* Right: Compact Tariff History Chart */}
        <div className="w-full rounded-2xl border border-[#F3F0E8]/10 bg-[#252E2E]/60 p-3 lg:w-[380px] xl:w-[440px]">
          <div className="mb-1 flex items-center justify-between font-telemetry text-[11px] text-[#9CAAAA]">
            <span>Tariff Trajectory (₹/kWh)</span>
            <span className="text-[#F3F0E8]">{tariffHistory.length} pts</span>
          </div>
          <EChartBox option={chartOption} className="h-32 w-full" />
        </div>
      </div>
    </GlassCard>
  );
};
