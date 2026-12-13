import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, RefreshCw, Search } from 'lucide-react';
import type { AuditEntry } from '../../types/microgrid';
import { formatDateTimeCompact } from '../../utils/format';
import { GlassButton } from '../glass/GlassButton';
import { GlassCard } from '../glass/GlassCard';

interface AuditLogTableProps {
  logs: AuditEntry[];
  onRefresh: () => void;
}

export const AuditLogTable: React.FC<AuditLogTableProps> = ({ logs, onRefresh }) => {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'intervened' | 'safe'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((row) => {
      if (filterMode === 'intervened' && !row.intervened) return false;
      if (filterMode === 'safe' && row.intervened) return false;
      if (!q) return true;
      return (
        row.time.toLowerCase().includes(q) ||
        row.rl_proposed_label.toLowerCase().includes(q) ||
        row.executed_label.toLowerCase().includes(q) ||
        (row.violation_reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, query, filterMode]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    onRefresh();
    window.setTimeout(() => setRefreshing(false), 350);
  };

  const handleExportCsv = () => {
    const headers = [
      'time',
      'soc_pct',
      'rl_proposed_action',
      'intervened',
      'shield_fallback_action',
      'executed_action',
      'latency_ms',
      'violation_reason',
    ];
    const rows = filteredLogs.map((r) => [
      r.time,
      r.soc_pct.toFixed(2),
      `"${r.rl_proposed_label}"`,
      String(r.intervened),
      `"${r.fallback_label}"`,
      `"${r.executed_label}"`,
      r.latency_ms.toFixed(3),
      `"${r.violation_reason ?? ''}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((line) => line.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `microgrid_audit_log_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <GlassCard delay={0.37} className="flex flex-col p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#F3F0E8]">
            Neon PostgreSQL Live Audit Log{' '}
            <span className="font-telemetry text-xs text-[#F4510B]">
              (public.action_audit_log)
            </span>
          </h3>
          <p className="text-xs text-[#9CAAAA]">
            Showing {filteredLogs.length} deduplicated database records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CAAAA]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter logs..."
              aria-label="Filter audit logs"
              className="w-32 sm:w-40 rounded-xl border border-[#F3F0E8]/12 bg-[#181E1E]/75 py-1 pl-7 pr-2.5 text-xs text-[#F3F0E8] placeholder-[#9CAAAA]/70 focus:border-[#F4510B]/60 focus:outline-none"
            />
          </div>

          <div className="flex rounded-xl border border-[#F3F0E8]/12 bg-[#181E1E]/70 p-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'intervened', label: 'Clamped' },
                { id: 'safe', label: 'Pass' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`rounded-lg px-2 py-0.5 font-semibold transition ${
                  filterMode === f.id
                    ? 'bg-[#F4510B] text-[#F3F0E8]'
                    : 'text-[#9CAAAA] hover:text-[#F3F0E8]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <GlassButton
            size="xs"
            icon={<RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />}
            onClick={handleManualRefresh}
          >
            Refresh
          </GlassButton>
          <GlassButton
            size="xs"
            icon={<Download className="h-3 w-3" />}
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
          >
            CSV
          </GlassButton>
        </div>
      </div>

      <div className="h-72 overflow-auto rounded-2xl border border-[#F3F0E8]/10 bg-[#181E1E]/45">
        <table className="w-full text-left font-telemetry text-xs">
          <thead className="sticky top-0 z-10 border-b border-[#F3F0E8]/10 bg-[#252E2E]/95 text-[11px] text-[#9CAAAA] backdrop-blur-md">
            <tr>
              <th className="w-6 py-2.5 pl-2.5" />
              <th className="py-2.5 px-2">Time</th>
              <th className="py-2.5 px-2 text-right">SoC</th>
              <th className="py-2.5 px-2">RL Proposed</th>
              <th className="py-2.5 px-2">Intervened</th>
              <th className="py-2.5 px-2">Executed</th>
              <th className="py-2.5 px-2 text-right">Latency</th>
              <th className="py-2.5 px-2">Violation Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F0E8]/6">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-[#9CAAAA]">
                  Awaiting ESP32 Telemetry — No audit records in Neon PostgreSQL.
                </td>
              </tr>
            ) : (
              filteredLogs.map((row) => {
                const isExpanded = expandedId === row.id;
                return (
                  <React.Fragment key={row.id}>
                    <tr
                      onClick={() => setExpandedId(isExpanded ? null : row.id)}
                      className={`cursor-pointer transition-colors ${
                        row.intervened
                          ? 'bg-[#F4510B]/8 hover:bg-[#F4510B]/15'
                          : 'hover:bg-[#252E2E]/70'
                      }`}
                    >
                      <td className="py-2 pl-2.5 text-[#9CAAAA]">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2 px-2 text-[#9CAAAA]">
                        {formatDateTimeCompact(row.time)}
                      </td>
                      <td className="py-2 px-2 text-right text-[#F3F0E8]">
                        {row.soc_pct.toFixed(1)}%
                      </td>
                      <td className="whitespace-nowrap py-2 px-2 text-[#F4510B]">
                        {row.rl_proposed_label}
                      </td>
                      <td className="py-2 px-2">
                        {row.intervened ? (
                          <span className="rounded-md border border-[#F4510B]/45 bg-[#F4510B]/18 px-1.5 py-0.5 text-[10px] font-bold text-[#F4510B]">
                            CLAMPED
                          </span>
                        ) : (
                          <span className="rounded-md border border-[#22C55E]/40 bg-[#22C55E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#22C55E]">
                            SAFE
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2 px-2 text-[#22C55E]">
                        {row.executed_label}
                      </td>
                      <td className="whitespace-nowrap py-2 px-2 text-right text-[#38BDF8]">
                        {row.latency_ms.toFixed(2)} ms
                      </td>
                      <td className="whitespace-nowrap py-2 px-2 text-[#F3F0E8]/85">
                        {row.violation_reason ?? '—'}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#252E2E]/60">
                        <td colSpan={8} className="px-6 py-2.5 text-[11px] text-[#9CAAAA]">
                          <div className="flex flex-wrap gap-x-6 gap-y-1">
                            <span>
                              <strong className="text-[#F3F0E8]">ISO Timestamp:</strong> {row.time}
                            </span>
                            <span>
                              <strong className="text-[#F3F0E8]">Proposed (kW):</strong>{' '}
                              {row.rl_proposed.toFixed(2)}
                            </span>
                            <span>
                              <strong className="text-[#F3F0E8]">Executed (kW):</strong>{' '}
                              {row.executed.toFixed(2)}
                            </span>
                            {row.fallback_label && (
                              <span>
                                <strong className="text-[#F4510B]">Fallback:</strong>{' '}
                                {row.fallback_label}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </GlassCard>
  );
};
