import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import { Maximize2 } from 'lucide-react';
import type { AuditEntry, ControllerConfig, Telemetry } from '../../types/microgrid';
import { formatTimeShort } from '../../utils/format';
import { GlassCard } from '../glass/GlassCard';
import { GlassModal } from '../glass/GlassModal';
import { EChartBox } from './EChartBox';

interface SafetyEnvelopeChartProps {
  telemetry: Telemetry[];
  config: ControllerConfig;
  latestAudit: AuditEntry | null;
}

export const SafetyEnvelopeChart: React.FC<SafetyEnvelopeChartProps> = ({
  telemetry,
  config,
  latestAudit,
}) => {
  const [expanded, setExpanded] = useState(false);

  const guardStatus = !config.shield_enabled
    ? 'SHIELD_BYPASSED'
    : latestAudit?.intervened
      ? latestAudit.violation_reason || 'INTERVENED'
      : 'SAFE_PASS';

  const guardBadgeCls = !config.shield_enabled
    ? 'border-[#FB7185]/45 bg-[#FB7185]/15 text-[#FB7185]'
    : latestAudit?.intervened
      ? 'border-[#F4510B]/50 bg-[#F4510B]/18 text-[#F4510B]'
      : 'border-[#22C55E]/45 bg-[#22C55E]/15 text-[#22C55E]';

  const option = useMemo<echarts.EChartsCoreOption>(() => {
    const times = telemetry.map((t) => formatTimeShort(t.time));
    const socValues = telemetry.map((t) => t.soc_pct);
    const clampedPoints = telemetry.map((t) => (t.clamped ? t.soc_pct : null));

    return {
      backgroundColor: 'transparent',
      animationDurationUpdate: 220,
      grid: { top: 36, right: 20, bottom: 26, left: 48 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(37, 46, 46, 0.94)',
        borderColor: 'rgba(244, 81, 11, 0.45)',
        borderWidth: 1,
        textStyle: { color: '#F3F0E8', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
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
        min: 0,
        max: 100,
        name: 'SoC %',
        nameTextStyle: { color: '#9CAAAA', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(243, 240, 232, 0.08)' } },
        axisLabel: { color: '#9CAAAA', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: [
        {
          name: 'Battery SoC (%)',
          type: 'line',
          data: socValues,
          smooth: 0.2,
          showSymbol: false,
          lineStyle: { width: 2.5, color: '#38BDF8' },
          itemStyle: { color: '#38BDF8' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(56, 189, 248, 0.24)' },
              { offset: 1, color: 'rgba(56, 189, 248, 0.02)' },
            ]),
          },
          markArea: {
            silent: true,
            data: [
              [
                { yAxis: 20, itemStyle: { color: 'rgba(34, 197, 94, 0.07)' } },
                { yAxis: 90 },
              ],
              [
                { yAxis: 0, itemStyle: { color: 'rgba(251, 113, 133, 0.08)' } },
                { yAxis: 20 },
              ],
              [
                { yAxis: 90, itemStyle: { color: 'rgba(251, 113, 133, 0.08)' } },
                { yAxis: 100 },
              ],
            ],
          },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#FB7185', type: 'dashed', width: 1.8 },
            label: {
              color: '#FB7185',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 10,
              position: 'insideStartTop',
            },
            data: [
              { yAxis: 20, name: '20% Min Safe' },
              { yAxis: 90, name: '90% Max Safe' },
            ],
          },
        },
        {
          name: 'Shield Clamped',
          type: 'scatter',
          data: clampedPoints,
          symbolSize: 9,
          itemStyle: {
            color: '#F4510B',
            borderColor: '#F3F0E8',
            borderWidth: 1.2,
          },
        },
      ],
    };
  }, [telemetry]);

  return (
    <>
      <GlassCard delay={0.31} className="flex flex-col p-4 sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#F3F0E8]">
              Battery SoC &amp; Formal Safety Envelope (%)
            </h3>
            <p className="text-xs text-[#9CAAAA]">
              Safe band [20%, 90%] with orange Shield intervention markers
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 font-telemetry text-[11px] font-bold ${guardBadgeCls}`}>
              {guardStatus}
            </span>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Expand Battery Safety Envelope chart"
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
        title="Battery SoC & Formal Safety Envelope (%)"
        subtitle={`Guard Status: ${guardStatus}`}
      >
        <EChartBox option={option} className="h-[62vh] w-full" />
      </GlassModal>
    </>
  );
};
