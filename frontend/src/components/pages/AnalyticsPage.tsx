import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import type { HardwareStatus, Metrics, Telemetry } from '../../types/microgrid';
import { formatTimeShort } from '../../utils/format';
import { EChartBox } from '../charts/EChartBox';
import { PowerDispatchChart } from '../charts/PowerDispatchChart';
import { GlassCard } from '../glass/GlassCard';

interface AnalyticsPageProps {
  telemetry: Telemetry[];
  activeTelemetry: Telemetry | null;
  metrics: Metrics;
  hardwareStatus: HardwareStatus;
  tariffLivePrice: number;
}

type TimeRange = '1H' | '6H' | '24H' | 'ALL';

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  telemetry,
  activeTelemetry,
  metrics,
  hardwareStatus,
  tariffLivePrice,
}) => {
  const [range, setRange] = useState<TimeRange>('ALL');

  const filteredTelemetry = useMemo(() => {
    if (range === '1H') return telemetry.slice(-12);
    if (range === '6H') return telemetry.slice(-24);
    if (range === '24H') return telemetry.slice(-48);
    return telemetry;
  }, [telemetry, range]);

  const hw = hardwareStatus.latest;
  const hwTimes = useMemo(() => (hw ? [formatTimeShort(hw.time)] : []), [hw]);

  const makeSimpleOption = (
    series: Array<{ name: string; color: string; data: number[] }>,
    unit: string,
    xData: string[],
  ): echarts.EChartsCoreOption => ({
    backgroundColor: 'transparent',
    animationDurationUpdate: 200,
    grid: { top: 36, right: 16, bottom: 26, left: 52 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(37, 46, 46, 0.95)',
      borderColor: 'rgba(244, 81, 11, 0.45)',
      borderWidth: 1,
      textStyle: { color: '#F3F0E8', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
    },
    legend: { top: 2, textStyle: { color: '#F3F0E8', fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
    xAxis: {
      type: 'category',
      data: xData,
      boundaryGap: false,
      axisLine: { lineStyle: { color: 'rgba(243, 240, 232, 0.14)' } },
      axisLabel: { color: '#9CAAAA', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
    },
    yAxis: {
      type: 'value',
      name: unit,
      nameTextStyle: { color: '#9CAAAA', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(243, 240, 232, 0.08)' } },
      axisLabel: { color: '#9CAAAA', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
    },
    series: series.map((s) => ({
      name: s.name,
      type: 'line',
      data: s.data,
      smooth: 0.25,
      lineStyle: { width: 2.2, color: s.color },
      itemStyle: { color: s.color },
    })),
  });

  const voltageOption = useMemo(
    () =>
      makeSimpleOption(
        [
          { name: 'Battery (V)', color: '#22C55E', data: hw?.battery_voltage != null ? [hw.battery_voltage] : [] },
          { name: 'Solar (V)', color: '#FACC15', data: hw?.solar_voltage != null ? [hw.solar_voltage] : [] },
          { name: 'Load (V)', color: '#38BDF8', data: hw?.load_voltage != null ? [hw.load_voltage] : [] },
        ],
        'V',
        hwTimes,
      ),
    [hw, hwTimes],
  );

  const currentOption = useMemo(
    () =>
      makeSimpleOption(
        [
          { name: 'Battery (mA)', color: '#22C55E', data: hw?.battery_current_ma != null ? [hw.battery_current_ma] : [] },
          { name: 'Solar (mA)', color: '#FACC15', data: hw?.solar_current_ma != null ? [hw.solar_current_ma] : [] },
          { name: 'Load (mA)', color: '#38BDF8', data: hw?.load_current_ma != null ? [hw.load_current_ma] : [] },
        ],
        'mA',
        hwTimes,
      ),
    [hw, hwTimes],
  );

  const energyOption = useMemo(
    () =>
      makeSimpleOption(
        [{ name: 'Load Energy (Wh)', color: '#F4510B', data: hw?.load_energy_wh != null ? [hw.load_energy_wh] : [] }],
        'Wh',
        hwTimes,
      ),
    [hw, hwTimes],
  );

  return (
    <div className="space-y-5">
      {/* Time Filter Bar */}
      <GlassCard className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-[#F3F0E8]">Historical Electrical &amp; Power Analytics</h2>
          <p className="text-xs text-[#9CAAAA]">
            Hardware units: Voltage (V), Current (mA), Energy (Wh) &bull; SAC Dispatch (kW)
          </p>
        </div>

        <div className="flex rounded-xl border border-[#F3F0E8]/12 bg-[#181E1E]/70 p-0.5">
          {(['1H', '6H', '24H', 'ALL'] as TimeRange[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setRange(t)}
              className={`rounded-lg px-3 py-1 font-telemetry text-xs font-semibold transition ${
                range === t ? 'bg-[#F4510B] text-[#F3F0E8]' : 'text-[#9CAAAA] hover:text-[#F3F0E8]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </GlassCard>

      {/* Responsive 2-Column Chart Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <PowerDispatchChart
          telemetry={filteredTelemetry}
          metrics={metrics}
          activeTelemetry={activeTelemetry}
          tariffLivePrice={tariffLivePrice}
        />

        <GlassCard className="flex flex-col p-4 sm:p-5">
          <div className="mb-2">
            <h3 className="text-sm font-bold text-[#F3F0E8]">Bus Voltage (V)</h3>
            <p className="text-xs text-[#9CAAAA]">INA219 Battery, Solar &amp; Load bus voltage</p>
          </div>
          <EChartBox option={voltageOption} className="h-72 w-full" />
        </GlassCard>

        <GlassCard className="flex flex-col p-4 sm:p-5">
          <div className="mb-2">
            <h3 className="text-sm font-bold text-[#F3F0E8]">Bus Current (mA)</h3>
            <p className="text-xs text-[#9CAAAA]">INA219 Battery, Solar &amp; Load current</p>
          </div>
          <EChartBox option={currentOption} className="h-72 w-full" />
        </GlassCard>

        <GlassCard className="flex flex-col p-4 sm:p-5">
          <div className="mb-2">
            <h3 className="text-sm font-bold text-[#F3F0E8]">Load Energy Consumption (Wh)</h3>
            <p className="text-xs text-[#9CAAAA]">Cumulative hardware energy counter</p>
          </div>
          <EChartBox option={energyOption} className="h-72 w-full" />
        </GlassCard>
      </div>
    </div>
  );
};
