import React from 'react';
import { Activity, BatteryCharging, GitBranch, Sun } from 'lucide-react';
import type {
  ControllerConfig,
  DbStatus,
  HardwareStatus,
  Metrics,
  Telemetry,
  WsConnectionState,
} from '../../types/microgrid';
import { PowerDispatchChart } from '../charts/PowerDispatchChart';
import { GlassCard } from '../glass/GlassCard';
import { StatusFooter } from '../layout/StatusFooter';

interface OverviewPageProps {
  telemetry: Telemetry[];
  activeTelemetry: Telemetry | null;
  hardwareStatus: HardwareStatus;
  config: ControllerConfig;
  metrics: Metrics;
  dbStatus: DbStatus;
  wsState: WsConnectionState;
  tariffLivePrice: number;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  telemetry,
  activeTelemetry,
  hardwareStatus,
  config,
  metrics,
  dbStatus,
  wsState,
  tariffLivePrice,
}) => {
  const hw = hardwareStatus.latest;
  const solarStr =
    hw?.solar_power_mw !== null && hw?.solar_power_mw !== undefined
      ? `${(hw.solar_power_mw / 1000).toFixed(2)} W`
      : activeTelemetry
        ? `${activeTelemetry.solar_kw.toFixed(2)} kW`
        : '—';

  const battStr =
    hw?.battery_power_mw !== null && hw?.battery_power_mw !== undefined
      ? `${(hw.battery_power_mw / 1000).toFixed(2)} W`
      : activeTelemetry
        ? `${activeTelemetry.battery_kw >= 0 ? '+' : ''}${activeTelemetry.battery_kw.toFixed(2)} kW`
        : '—';

  const loadStr =
    hw?.load_power_w !== null && hw?.load_power_w !== undefined
      ? `${hw.load_power_w.toFixed(2)} W`
      : hw?.load_power_mw !== null && hw?.load_power_mw !== undefined
        ? `${(hw.load_power_mw / 1000).toFixed(2)} W`
        : activeTelemetry
          ? `${activeTelemetry.load_kw.toFixed(2)} kW`
          : '—';

  const sourceStr = hw?.active_source ?? '—';

  return (
    <div className="space-y-5">
      {/* 4 Aligned Overview KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 items-stretch">
        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Solar Output
            </span>
            <Sun className="h-4 w-4 text-[#FACC15]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#FACC15]">{solarStr}</div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            {hw?.solar_ok === true ? 'INA219 0x44 OK' : 'Awaiting Telemetry'}
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Battery Discharge Power
            </span>
            <BatteryCharging className="h-4 w-4 text-[#22C55E]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#22C55E]">{battStr}</div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            SoC:{' '}
            {hw?.battery_soc_percent !== null && hw?.battery_soc_percent !== undefined
              ? `${hw.battery_soc_percent.toFixed(1)}%`
              : activeTelemetry
                ? `${activeTelemetry.soc_pct.toFixed(1)}%`
                : '—'}
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Load Consumption
            </span>
            <Activity className="h-4 w-4 text-[#38BDF8]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#38BDF8]">{loadStr}</div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Energy:{' '}
            {hw?.load_energy_wh !== null && hw?.load_energy_wh !== undefined
              ? `${hw.load_energy_wh.toFixed(2)} Wh`
              : '—'}
          </div>
        </GlassCard>

        <GlassCard className="flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CAAAA]">
              Selected Source
            </span>
            <GitBranch className="h-4 w-4 text-[#F4510B]" />
          </div>
          <div className="my-2 font-telemetry text-2xl font-bold text-[#F3F0E8]">{sourceStr}</div>
          <div className="font-telemetry text-[11px] text-[#9CAAAA]">
            Commanded: {hw?.commanded_source ?? '—'}
          </div>
        </GlassCard>
      </section>

      {/* Compact Live Power Chart */}
      <PowerDispatchChart
        telemetry={telemetry}
        metrics={metrics}
        activeTelemetry={activeTelemetry}
        tariffLivePrice={tariffLivePrice}
      />

      {/* System Status */}
      <StatusFooter wsState={wsState} config={config} metrics={metrics} dbStatus={dbStatus} />
    </div>
  );
};
