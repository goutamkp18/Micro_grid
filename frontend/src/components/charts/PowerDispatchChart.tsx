import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import { Maximize2 } from 'lucide-react';
import type { Metrics, Telemetry } from '../../types/microgrid';
import { formatTimeShort } from '../../utils/format';
import { GlassCard } from '../glass/GlassCard';
import { GlassModal } from '../glass/GlassModal';
import { EChartBox } from './EChartBox';

interface PowerDispatchChartProps {
  telemetry: Telemetry[];
  metrics: Metrics;
  activeTelemetry: Telemetry | null;
  tariffLivePrice?: number;
}

export const PowerDispatchChart: React.FC<PowerDispatchChartProps> = ({
  telemetry,
  metrics,
  activeTelemetry,
  tariffLivePrice = 0,
}) => {
  const [expanded, setExpanded] = useState(false);

  const option = useMemo<echarts.EChartsCoreOption>(() => {
    const times = telemetry.map((t) => formatTimeShort(t.time));
    const solar = telemetry.map((t) => t.solar_kw);
    const load = telemetry.map((t) => t.load_kw);
    const grid = telemetry.map((t) => t.net_grid_kw);
    const batt = telemetry.map((t) => t.battery_kw);

    return {
      backgroundColor: 'transparent',
      animationDurationUpdate: 220,
      grid: { top: 38, right: 16, bottom: 26, left: 48 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(37, 46, 46, 0.94)',
        borderColor: 'rgba(244, 81, 11, 0.45)',
        borderWidth: 1,
        textStyle: { color: '#F3F0E8', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
        axisPointer: { type: 'cross', lineStyle: { color: 'rgba(243, 240, 232, 0.28)' } },
      },
      legend: {
        top: 2,
        textStyle: { color: '#F3F0E8', fontSize: 11 },
        itemWidth: 12,
        itemHeight: 8,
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
        name: 'kW',
        nameTextStyle: { color: '#9CAAAA', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(243, 240, 232, 0.08)' } },
        axisLabel: { color: '#9CAAAA', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: [
        {
          name: 'Solar PV',
          type: 'line',
          data: solar,
          smooth: 0.25,
          showSymbol: false,
          lineStyle: { width: 2.2, color: '#FACC15' },
          itemStyle: { color: '#FACC15' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(250, 204, 21, 0.28)' },
              { offset: 1, color: 'rgba(250, 204, 21, 0.01)' },
            ]),
          },
        },
        {
          name: 'Building Load',
          type: 'line',
          data: load,
          smooth: 0.25,
          showSymbol: false,
          lineStyle: { width: 2.2, color: '#38BDF8' },
          itemStyle: { color: '#38BDF8' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(56, 189, 248, 0.22)' },
              { offset: 1, color: 'rgba(56, 189, 248, 0.01)' },
            ]),
          },
        },
        {
          name: 'Net Grid',
          type: 'line',
          data: grid,
          smooth: 0.25,
          showSymbol: false,
          lineStyle: { width: 2, color: '#FB7185' },
          itemStyle: { color: '#FB7185' },
        },
        {
          name: 'Battery (Safe)',
          type: 'line',
          data: batt,
          smooth: 0.25,
          showSymbol: false,
          lineStyle: { width: 2.2, color: '#22C55E' },
          itemStyle: { color: '#22C55E' },
        },
      ],
    };
  }, [telemetry]);

  return (
    <>
      <GlassCard delay={0.28} className="flex flex-col p-4 sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#F3F0E8]">Power Dispatch (kW)</h3>
            <p className="text-xs text-[#9CAAAA]">
              Solar PV, Building Load, Net Grid &amp; Safe Battery Action (72-hr rolling)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-[#F4510B]/40 bg-[#F4510B]/15 px-2.5 py-0.5 font-telemetry text-[11px] font-semibold text-[#F3F0E8]">
              ₹{(activeTelemetry ? activeTelemetry.tariff_inr : tariffLivePrice).toFixed(2)}/kWh &bull;{' '}
              <span className="text-[#F4510B]">{metrics.tariff_source}</span>
            </span>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Expand Power Dispatch chart"
              className="rounded-lg border border-[#F3F0E8]/12 bg-[#252E2E]/70 p-1.5 text-[#9CAAAA] hover:text-[#F3F0E8] transition"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <EChartBox option={option} className="h-72 w-full" />
      </GlassCard>

      <GlassModal
        open={expanded}
        onClose={() => setExpanded(false)}
        title="Power Dispatch (kW)"
        subtitle={`Tariff: ₹${(activeTelemetry?.tariff_inr ?? 0).toFixed(2)}/kWh (${metrics.tariff_source})`}
      >
        <EChartBox option={option} className="h-[62vh] w-full" />
      </GlassModal>
    </>
  );
};
