import React from 'react';
import { Database, RefreshCw } from 'lucide-react';
import type { DbStatus, HardwareStatus, Metrics, Telemetry } from '../../types/microgrid';
import { formatDateTimeCompact } from '../../utils/format';
import { GlassButton } from '../glass/GlassButton';
import { GlassCard } from '../glass/GlassCard';

interface DatabasePageProps {
  dbStatus: DbStatus;
  metrics: Metrics;
  activeTelemetry: Telemetry | null;
  hardwareStatus: HardwareStatus;
  onRefresh: () => void;
}

export const DatabasePage: React.FC<DatabasePageProps> = ({
  dbStatus,
  metrics,
  activeTelemetry,
  hardwareStatus,
  onRefresh,
}) => {
  const tables = [
    {
      name: 'public.microgrid_telemetry',
      rows: metrics.telemetry_rows,
      latest: activeTelemetry ? formatDateTimeCompact(activeTelemetry.time) : '—',
      purpose: 'Microgrid power, SoC & tariff telemetry',
    },
    {
      name: 'public.action_audit_log',
      rows: metrics.audit_rows,
      latest: activeTelemetry ? formatDateTimeCompact(activeTelemetry.time) : '—',
      purpose: 'SAC proposals, Safety Shield interventions & latency',
    },
    {
      name: 'public.hardware_telemetry',
      rows: metrics.hardware_rows ?? dbStatus.hardware_rows ?? 0,
      latest: hardwareStatus.latest ? formatDateTimeCompact(hardwareStatus.latest.time) : '—',
      purpose: 'ESP32 + Mega INA219 sensor & relay readings',
    },
    {
      name: 'public.relay_events',
      rows: metrics.relay_event_rows ?? dbStatus.relay_event_rows ?? 0,
      latest:
        hardwareStatus.relay_events.length > 0
          ? formatDateTimeCompact(hardwareStatus.relay_events[0].time)
          : '—',
      purpose: 'Source switching & break-before-make relay log',
    },
    {
      name: 'public.safety_events',
      rows: metrics.safety_event_rows ?? dbStatus.safety_event_rows ?? 0,
      latest:
        hardwareStatus.safety_events.length > 0
          ? formatDateTimeCompact(hardwareStatus.safety_events[0].time)
          : '—',
      purpose: 'Hardware fault & safety interlock events',
    },
  ];

  return (
    <div className="space-y-5">
      <GlassCard className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#F3F0E8]/12 bg-[#252E2E]">
            <Database className={`h-5 w-5 ${dbStatus.connected ? 'text-[#22C55E]' : 'text-[#FB7185]'}`} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#F3F0E8] sm:text-base">
              Neon Cloud PostgreSQL (neondb)
            </h2>
            <p className="font-telemetry text-xs text-[#9CAAAA]">
              Status:{' '}
              <strong className={dbStatus.connected ? 'text-[#22C55E]' : 'text-[#FB7185]'}>
                {dbStatus.connected ? 'CONNECTED (SSL Pool)' : 'OFFLINE'}
              </strong>{' '}
              &bull; Total Persisted Rows: <strong className="text-[#F4510B]">{metrics.total_rows}</strong>
            </p>
          </div>
        </div>

        <GlassButton icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onRefresh}>
          Refresh Counts
        </GlassButton>
      </GlassCard>

      <GlassCard className="p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-bold text-[#F3F0E8]">Existing Database Tables</h3>
        <div className="overflow-auto rounded-2xl border border-[#F3F0E8]/10 bg-[#181E1E]/45">
          <table className="w-full text-left font-telemetry text-xs">
            <thead className="border-b border-[#F3F0E8]/10 bg-[#252E2E]/95 text-[11px] text-[#9CAAAA]">
              <tr>
                <th className="py-2.5 px-3">Table Name</th>
                <th className="py-2.5 px-3 text-right">Record Count</th>
                <th className="py-2.5 px-3">Latest Timestamp</th>
                <th className="py-2.5 px-3">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F0E8]/6">
              {tables.map((t) => (
                <tr key={t.name} className="hover:bg-[#252E2E]/70">
                  <td className="py-2.5 px-3 font-bold text-[#F4510B]">{t.name}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-[#F3F0E8]">
                    {t.rows.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-[#9CAAAA]">{t.latest}</td>
                  <td className="py-2.5 px-3 text-[#9CAAAA]">{t.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
};
