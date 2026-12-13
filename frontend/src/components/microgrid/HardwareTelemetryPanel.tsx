import React from 'react';
import { Activity, Battery, Cpu, Radio, ShieldAlert, Sun } from 'lucide-react';
import type { HardwareStatus } from '../../types/microgrid';
import { formatDateTimeCompact } from '../../utils/format';
import { GlassCard } from '../glass/GlassCard';

interface HardwareTelemetryPanelProps {
  hardware: HardwareStatus;
}

const NO_DATA = '—';

function fmtVal(val: number | null | undefined, suffix: string, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return NO_DATA;
  return `${val.toFixed(decimals)} ${suffix}`;
}

function fmtMwToW(mw: number | null | undefined): string {
  if (mw === null || mw === undefined || !Number.isFinite(mw)) return NO_DATA;
  return `${(mw / 1000).toFixed(2)} W`;
}

function sensorBadge(ok: boolean | null | undefined): { label: string; cls: string } {
  if (ok === true) {
    return {
      label: 'SENSOR OK',
      cls: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]',
    };
  }
  if (ok === false) {
    return {
      label: 'SENSOR FAULT',
      cls: 'border-[#FB7185]/45 bg-[#FB7185]/18 text-[#FB7185]',
    };
  }
  return {
    label: NO_DATA,
    cls: 'border-[#F3F0E8]/12 bg-[#181E1E]/60 text-[#9CAAAA]',
  };
}

export const HardwareTelemetryPanel: React.FC<HardwareTelemetryPanelProps> = ({ hardware }) => {
  const hw = hardware.latest;
  const battBadge = sensorBadge(hw?.battery_ok);
  const solarBadge = sensorBadge(hw?.solar_ok);
  const loadBadge = sensorBadge(hw?.load_ok);

  const loadPowerW =
    hw?.load_power_w !== null && hw?.load_power_w !== undefined
      ? fmtVal(hw.load_power_w, 'W')
      : fmtMwToW(hw?.load_power_mw);

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {/* 1. Battery INA219 (0x41) */}
      <GlassCard delay={0.23} className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Battery className="h-4 w-4 text-[#22C55E]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F3F0E8]">
              Battery Sensor (0x41)
            </h3>
          </div>
          <span className={`rounded-full border px-2 py-0.5 font-telemetry text-[10px] font-bold ${battBadge.cls}`}>
            {battBadge.label}
          </span>
        </div>
        <div className="space-y-1.5 font-telemetry text-xs">
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Voltage (V)</span>
            <span className="text-[#F3F0E8]">{fmtVal(hw?.battery_voltage, 'V')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Current (mA)</span>
            <span className="text-[#F3F0E8]">{fmtVal(hw?.battery_current_ma, 'mA', 1)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Power (W)</span>
            <span className="text-[#F3F0E8]">{fmtMwToW(hw?.battery_power_mw)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">SoC (%)</span>
            <span className="text-[#38BDF8]">{fmtVal(hw?.battery_soc_percent, '%', 1)}</span>
          </div>
        </div>
      </GlassCard>

      {/* 2. Solar INA219 (0x44) */}
      <GlassCard delay={0.25} className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sun className="h-4 w-4 text-[#FACC15]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F3F0E8]">
              Solar Sensor (0x44)
            </h3>
          </div>
          <span className={`rounded-full border px-2 py-0.5 font-telemetry text-[10px] font-bold ${solarBadge.cls}`}>
            {solarBadge.label}
          </span>
        </div>
        <div className="space-y-1.5 font-telemetry text-xs">
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Voltage (V)</span>
            <span className="text-[#F3F0E8]">{fmtVal(hw?.solar_voltage, 'V')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Current (mA)</span>
            <span className="text-[#F3F0E8]">{fmtVal(hw?.solar_current_ma, 'mA', 1)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Power (W)</span>
            <span className="text-[#FACC15]">{fmtMwToW(hw?.solar_power_mw)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Device</span>
            <span className="text-[#9CAAAA]">{hw?.device_id ?? NO_DATA}</span>
          </div>
        </div>
      </GlassCard>

      {/* 3. Load INA219 (0x40) */}
      <GlassCard delay={0.27} className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#38BDF8]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F3F0E8]">
              Load Sensor (0x40)
            </h3>
          </div>
          <span className={`rounded-full border px-2 py-0.5 font-telemetry text-[10px] font-bold ${loadBadge.cls}`}>
            {loadBadge.label}
          </span>
        </div>
        <div className="space-y-1.5 font-telemetry text-xs">
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Voltage (V)</span>
            <span className="text-[#F3F0E8]">{fmtVal(hw?.load_voltage, 'V')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Current (mA)</span>
            <span className="text-[#F3F0E8]">{fmtVal(hw?.load_current_ma, 'mA', 1)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Power (W)</span>
            <span className="text-[#38BDF8]">{loadPowerW}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Energy (Wh)</span>
            <span className="text-[#F3F0E8]">{fmtVal(hw?.load_energy_wh, 'Wh')}</span>
          </div>
        </div>
      </GlassCard>

      {/* 4. Relay & Communication Status */}
      <GlassCard delay={0.29} className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[#F4510B]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F3F0E8]">
              Relay &amp; Comms
            </h3>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-telemetry text-[10px] font-bold ${
              hardware.online
                ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                : 'border-[#F4510B]/40 bg-[#F4510B]/15 text-[#F4510B]'
            }`}
          >
            <Cpu className="h-3 w-3" />
            {hardware.online ? 'ONLINE' : hardware.status === 'OFFLINE' ? 'OFFLINE' : 'AWAITING'}
          </span>
        </div>
        <div className="space-y-1.5 font-telemetry text-xs">
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Commanded / Active</span>
            <span className="text-[#F3F0E8]">
              {hw ? `${hw.commanded_source ?? 'OFF'} / ${hw.active_source ?? 'OFF'}` : NO_DATA}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Switching / Heartbeat</span>
            <span className="text-[#F3F0E8]">
              {hw
                ? `${hw.switching ? 'SWITCHING' : 'IDLE'} • ${hw.heartbeat_ok ? 'HB OK' : 'HB LOST'}`
                : NO_DATA}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Faults / Bench Test</span>
            <span className="inline-flex items-center gap-1 text-[#F3F0E8]">
              {hw?.relay_fault && <ShieldAlert className="h-3 w-3 text-[#FB7185]" />}
              {hw
                ? `${hw.relay_fault ? 'FAULT' : 'CLEAR'} • ${hw.bench_test ? 'BENCH' : 'PROD'}`
                : NO_DATA}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#9CAAAA]">Last Timestamp</span>
            <span className="truncate max-w-[140px] text-[#9CAAAA]">
              {hw ? formatDateTimeCompact(hw.time) : NO_DATA}
            </span>
          </div>
        </div>
      </GlassCard>
    </section>
  );
};
