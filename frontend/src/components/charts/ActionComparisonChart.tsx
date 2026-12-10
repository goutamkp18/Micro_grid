import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import { Maximize2 } from 'lucide-react';
import type { AuditEntry, Telemetry } from '../../types/microgrid';
import { formatTimeShort } from '../../utils/format';
import { GlassCard } from '../glass/GlassCard';
import { GlassModal } from '../glass/GlassModal';
import { EChartBox } from './EChartBox';

interface ActionComparisonChartProps {
  telemetry: Telemetry[];
  auditLogs: AuditEntry[];
}

export const ActionComparisonChart: React.FC<ActionComparisonChartProps> = ({
  telemetry,
  auditLogs,
}) => {
  const [expanded, setExpanded] = useState(false);

  const option = useMemo<echarts.EChartsCoreOption>(() => {
    const auditByTime = new Map<string, AuditEntry>();
    for (const a of auditLogs) {
      auditByTime.set(a.time, a);
    }

    const times = telemetry.map((t) => formatTimeShort(t.time));
    const rawVals = telemetry.map((t) => t.raw_batt_kw);
    const safeVals = telemetry.map((t) => t.battery_kw);
    const interventionMarkers = telemetry.map((t) => (t.clamped ? t.battery_kw : null));
    const diffPairs = telemetry.map((t, idx) => [idx, t.raw_batt_kw, t.battery_kw]);

    return {
      backgroundColor: 'transparent',
      animationDurationUpdate: 220,
      grid: { top: 36, right: 16, bottom: 26, left: 48 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(37, 46, 46, 0.96)',
        borderColor: 'rgba(244, 81, 11, 0.45)',
        borderWidth: 1,
        textStyle: { color: '#F3F0E8', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? (params as Array<{ dataIndex: number }>) : [];
          if (!list.length) return '';
          const idx = list[0].dataIndex;
          const row = telemetry[idx];
          if (!row) return '';
          const audit = auditByTime.get(row.time);
          const reason = audit?.violation_reason || (row.clamped ? 'Safety Shield Clamped' : 'SAFE_PASS');
          const latency = audit ? `${audit.latency_ms.toFixed(2)} ms` : '--';
          return [
            `<div style="font-weight:700;margin-bottom:4px;">${formatTimeShort(row.time)}</div>`,
            `<div style="color:#F4510B;">Proposed: ${row.raw_batt_kw.toFixed(1)} kW</div>`,
            `<div style="color:#22C55E;">Executed: ${row.battery_kw.toFixed(1)} kW</div>`,
            `<div style="color:#9CAAAA;margin-top:4px;">Reason: ${reason}</div>`,
            `<div style="color:#38BDF8;">Latency: ${latency}</div>`,
          ].join('');
        },
      },
      legend: {
        top: 2,
        textStyle: { color: '#F3F0E8', fontSize: 11 },
        itemWidth: 14,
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
        min: -55,
        max: 55,
        name: 'kW',
        nameTextStyle: { color: '#9CAAAA', fontSize: 10 },
        splitLine: { lineStyle: { color: 'rgba(243, 240, 232, 0.08)' } },
        axisLabel: { color: '#9CAAAA', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      },
      series: [
        {
          name: 'Shield Correction Band',
          type: 'custom',
          silent: true,
          renderItem: (
            params: { dataIndex: number },
            api: { value: (dim: number) => number; coord: (pt: [number, number]) => [number, number] },
          ) => {
            const idx = params.dataIndex;
            if (idx >= diffPairs.length - 1) return null;
            const p1 = api.coord([idx, diffPairs[idx][1]]);
            const p2 = api.coord([idx + 1, diffPairs[idx + 1][1]]);
            const p3 = api.coord([idx + 1, diffPairs[idx + 1][2]]);
            const p4 = api.coord([idx, diffPairs[idx][2]]);
            return {
              type: 'polygon',
              shape: { points: [p1, p2, p3, p4] },
              style: { fill: 'rgba(244, 81, 11, 0.16)' },
            };
          },
          data: diffPairs,
          z: 1,
        },
        {
          name: 'Raw RL Proposal',
          type: 'line',
          data: rawVals,
          smooth: 0.2,
          showSymbol: false,
          lineStyle: { width: 2, type: 'dashed', color: '#F4510B' },
          itemStyle: { color: '#F4510B' },
          z: 3,
        },
        {
          name: 'Shielded Executed',
          type: 'line',
          data: safeVals,
          smooth: 0.2,
          showSymbol: false,
          lineStyle: { width: 2.4, color: '#22C55E' },
          itemStyle: { color: '#22C55E' },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: 'rgba(243, 240, 232, 0.22)', type: 'solid', width: 1 },
            data: [{ yAxis: 0 }],
          },
          z: 4,
        },
        {
          name: 'Intervention',
          type: 'scatter',
          data: interventionMarkers,
          symbolSize: 8,
          itemStyle: { color: '#F4510B', borderColor: '#F3F0E8', borderWidth: 1 },
          z: 5,
        },
      ],
    };
  }, [telemetry, auditLogs]);

  return (
    <>
      <GlassCard delay={0.34} className="flex flex-col p-4 sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#F3F0E8]">
              Raw RL Action vs. Shielded Action (kW)
            </h3>
            <p className="text-xs text-[#9CAAAA]">
              Shaded band shows unsafe RL commands projected onto safe envelope
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Expand Raw vs Shielded Action chart"
            className="rounded-lg border border-[#F3F0E8]/12 bg-[#252E2E]/70 p-1.5 text-[#9CAAAA] hover:text-[#F3F0E8] transition"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
        <EChartBox option={option} className="h-72 w-full" />
      </GlassCard>

      <GlassModal
        open={expanded}
        onClose={() => setExpanded(false)}
        title="Raw RL Action vs. Shielded Action (kW)"
        subtitle="Dashed burnt-orange RL proposals vs. solid emerald executed actions"
      >
        <EChartBox option={option} className="h-[62vh] w-full" />
      </GlassModal>
    </>
  );
};
