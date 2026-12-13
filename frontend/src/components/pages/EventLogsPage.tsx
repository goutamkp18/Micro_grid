import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AuditEntry, HardwareStatus } from '../../types/microgrid';
import { formatDateTimeCompact } from '../../utils/format';
import { AuditLogTable } from '../charts/AuditLogTable';
import { GlassCard } from '../glass/GlassCard';

interface EventLogsPageProps {
  auditLogs: AuditEntry[];
  hardwareStatus: HardwareStatus;
  onRefresh: () => void;
}

const PAGE_SIZE = 10;

export const EventLogsPage: React.FC<EventLogsPageProps> = ({
  auditLogs,
  hardwareStatus,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'audit' | 'relay' | 'safety'>('audit');
  const [page, setPage] = useState(1);

  const relayEvents = hardwareStatus.relay_events;
  const safetyEvents = hardwareStatus.safety_events;

  const activeTotal = tab === 'relay' ? relayEvents.length : safetyEvents.length;
  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'audit', label: `Action Audit Logs (${auditLogs.length})` },
            { id: 'relay', label: `Relay Events (${relayEvents.length})` },
            { id: 'safety', label: `Safety Events (${safetyEvents.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setPage(1);
            }}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              tab === item.id
                ? 'border-[#F4510B] bg-[#F4510B] text-[#F3F0E8]'
                : 'border-[#F3F0E8]/12 bg-[#252E2E]/75 text-[#9CAAAA] hover:text-[#F3F0E8]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'audit' && <AuditLogTable logs={auditLogs} onRefresh={onRefresh} />}

      {tab === 'relay' && (
        <GlassCard className="p-4 sm:p-5">
          <h3 className="mb-3 text-sm font-bold text-[#F3F0E8]">
            Relay Switching History (public.relay_events)
          </h3>
          <div className="overflow-auto rounded-2xl border border-[#F3F0E8]/10 bg-[#181E1E]/45">
            <table className="w-full text-left font-telemetry text-xs">
              <thead className="border-b border-[#F3F0E8]/10 bg-[#252E2E]/95 text-[11px] text-[#9CAAAA]">
                <tr>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Device</th>
                  <th className="py-2.5 px-3">Previous</th>
                  <th className="py-2.5 px-3">Commanded</th>
                  <th className="py-2.5 px-3">Active</th>
                  <th className="py-2.5 px-3">Delay</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0E8]/6">
                {relayEvents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#9CAAAA]">
                      No relay switching events recorded in Neon PostgreSQL.
                    </td>
                  </tr>
                ) : (
                  relayEvents.slice(start, start + PAGE_SIZE).map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#252E2E]/70">
                      <td className="py-2 px-3 text-[#9CAAAA]">{formatDateTimeCompact(ev.time)}</td>
                      <td className="py-2 px-3 text-[#F3F0E8]">{ev.device_id}</td>
                      <td className="py-2 px-3 text-[#9CAAAA]">{ev.previous_source ?? '—'}</td>
                      <td className="py-2 px-3 text-[#F4510B]">{ev.commanded_source ?? '—'}</td>
                      <td className="py-2 px-3 text-[#22C55E]">{ev.active_source ?? '—'}</td>
                      <td className="py-2 px-3 text-[#38BDF8]">
                        {ev.switching_delay_ms !== null ? `${ev.switching_delay_ms} ms` : '—'}
                      </td>
                      <td className="py-2 px-3 text-[#F3F0E8]">{ev.status ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {activeTotal > PAGE_SIZE && (
            <div className="mt-3 flex items-center justify-end gap-2 font-telemetry text-xs text-[#9CAAAA]">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#F3F0E8]/12 p-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span>
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-[#F3F0E8]/12 p-1 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </GlassCard>
      )}

      {tab === 'safety' && (
        <GlassCard className="p-4 sm:p-5">
          <h3 className="mb-3 text-sm font-bold text-[#F3F0E8]">
            Hardware Safety Events (public.safety_events)
          </h3>
          <div className="overflow-auto rounded-2xl border border-[#F3F0E8]/10 bg-[#181E1E]/45">
            <table className="w-full text-left font-telemetry text-xs">
              <thead className="border-b border-[#F3F0E8]/10 bg-[#252E2E]/95 text-[11px] text-[#9CAAAA]">
                <tr>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Device</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3">Action Taken</th>
                  <th className="py-2.5 px-3">Resolved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F0E8]/6">
                {safetyEvents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#9CAAAA]">
                      No safety events recorded in Neon PostgreSQL.
                    </td>
                  </tr>
                ) : (
                  safetyEvents.slice(start, start + PAGE_SIZE).map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#252E2E]/70">
                      <td className="py-2 px-3 text-[#9CAAAA]">{formatDateTimeCompact(ev.time)}</td>
                      <td className="py-2 px-3 text-[#F3F0E8]">{ev.device_id}</td>
                      <td className="py-2 px-3 text-[#F4510B]">{ev.event_type}</td>
                      <td className="py-2 px-3 text-[#FB7185]">{ev.severity ?? '—'}</td>
                      <td className="py-2 px-3 text-[#F3F0E8]">{ev.description ?? '—'}</td>
                      <td className="py-2 px-3 text-[#22C55E]">{ev.action_taken ?? '—'}</td>
                      <td className="py-2 px-3 text-[#9CAAAA]">
                        {ev.resolved === true ? 'YES' : ev.resolved === false ? 'NO' : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {activeTotal > PAGE_SIZE && (
            <div className="mt-3 flex items-center justify-end gap-2 font-telemetry text-xs text-[#9CAAAA]">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#F3F0E8]/12 p-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span>
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-[#F3F0E8]/12 p-1 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </GlassCard>
      )}
    </div>
  );
};
