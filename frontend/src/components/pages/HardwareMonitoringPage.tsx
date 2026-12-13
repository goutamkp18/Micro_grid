import React from 'react';
import type { HardwareStatus } from '../../types/microgrid';
import { formatDateTimeCompact } from '../../utils/format';
import { GlassCard } from '../glass/GlassCard';
import { HardwareTelemetryPanel } from '../microgrid/HardwareTelemetryPanel';

interface HardwareMonitoringPageProps {
  hardwareStatus: HardwareStatus;
}

export const HardwareMonitoringPage: React.FC<HardwareMonitoringPageProps> = ({
  hardwareStatus,
}) => {
  const hw = hardwareStatus.latest;

  return (
    <div className="space-y-5">
      <HardwareTelemetryPanel hardware={hardwareStatus} />

      <GlassCard className="p-4 sm:p-5">
        <h2 className="text-sm font-bold text-[#F3F0E8]">
          Controller &amp; Firmware Diagnostics
        </h2>
        <p className="mb-4 text-xs text-[#9CAAAA]">
          Arduino Mega 2560 (D7/D8/D9 Relays) + ESP32 Dev Module + INA219 Bus
        </p>

        <div className="grid grid-cols-1 gap-3 font-telemetry text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/75 p-3">
            <div className="text-[10px] uppercase text-[#9CAAAA]">Device ID</div>
            <div className="mt-1 font-bold text-[#F3F0E8]">{hw?.device_id ?? '—'}</div>
          </div>
          <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/75 p-3">
            <div className="text-[10px] uppercase text-[#9CAAAA]">Firmware / Protocol</div>
            <div className="mt-1 font-bold text-[#F3F0E8]">
              {hw?.firmware ? `${hw.firmware} (v${hw.protocol_version ?? '—'})` : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/75 p-3">
            <div className="text-[10px] uppercase text-[#9CAAAA]">Relay Armed / Enabled</div>
            <div className="mt-1 font-bold text-[#F3F0E8]">
              {hw
                ? `${hw.command_armed ? 'ARMED' : 'DISARMED'} • ${hw.relay_enabled ? 'ENABLED' : 'DISABLED'}`
                : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-[#F3F0E8]/10 bg-[#252E2E]/75 p-3">
            <div className="text-[10px] uppercase text-[#9CAAAA]">Uptime / Last Packet</div>
            <div className="mt-1 font-bold text-[#F3F0E8]">
              {hw
                ? `${hw.uptime_ms !== null ? `${(hw.uptime_ms / 1000).toFixed(0)}s` : '—'} • ${formatDateTimeCompact(hw.time)}`
                : '—'}
            </div>
          </div>
        </div>
      </GlassCard>
    </div>
  );
};
