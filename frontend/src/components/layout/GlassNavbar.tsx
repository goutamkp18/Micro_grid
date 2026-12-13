import React from 'react';
import { Activity, Cpu, Database, Maximize2, Minimize2, Radio, WifiOff } from 'lucide-react';
import type { DbStatus, HardwareStatus, WsConnectionState } from '../../types/microgrid';
import { formatDateTimeCompact } from '../../utils/format';
import { GlassTooltip } from '../glass/GlassTooltip';

interface GlassNavbarProps {
  wsState: WsConnectionState;
  reconnectAttempt: number;
  dbStatus: DbStatus;
  hardwareStatus: HardwareStatus;
  lastTimestamp: string | null;
  isStale: boolean;
  isDemoMode: boolean;
  onToggleDemoMode: () => void;
}

export const GlassNavbar: React.FC<GlassNavbarProps> = ({
  wsState,
  reconnectAttempt,
  dbStatus,
  hardwareStatus,
  lastTimestamp,
  isStale,
  isDemoMode,
  onToggleDemoMode,
}) => {
  const wsLabel =
    wsState === 'live'
      ? 'WS LIVE'
      : wsState === 'connecting'
        ? 'WS CONNECTING'
        : wsState === 'reconnecting'
          ? `RECONNECTING (#${reconnectAttempt})`
          : 'WS DISCONNECTED';

  const wsBadgeStyle =
    wsState === 'live'
      ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40 shadow-[0_0_14px_rgba(34,197,94,0.2)]'
      : wsState === 'connecting' || wsState === 'reconnecting'
        ? 'bg-[#F4510B]/15 text-[#F4510B] border-[#F4510B]/40'
        : 'bg-[#FB7185]/15 text-[#FB7185] border-[#FB7185]/40';

  const dbBadgeStyle = dbStatus.connected
    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40 shadow-[0_0_14px_rgba(34,197,94,0.16)]'
    : 'bg-[#FB7185]/15 text-[#FB7185] border-[#FB7185]/40';

  const hwBadgeStyle = hardwareStatus.online
    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
    : 'bg-[#F4510B]/15 text-[#F4510B] border-[#F4510B]/40';

  const hwLabel = hardwareStatus.online
    ? 'HW ONLINE'
    : hardwareStatus.status === 'OFFLINE'
      ? 'HW OFFLINE'
      : 'HW AWAITING';

  return (
    <header className="glass-nav sticky top-3 z-30 px-4 py-3 sm:px-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F4510B] font-telemetry text-sm font-bold tracking-wider text-[#F3F0E8] shadow-[0_0_24px_rgba(244,81,11,0.45)]">
            EMS
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-bold tracking-tight text-[#F3F0E8] sm:text-lg">
                Microgrid Energy Management System
              </h1>
              {isStale && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F4510B]/45 bg-[#F4510B]/15 px-2 py-0.5 font-telemetry text-[10px] font-bold text-[#F4510B]">
                  STALE DATA
                </span>
              )}
            </div>
            <p className="text-xs text-[#9CAAAA]">
              Formal Runtime Assurance for Learning-Based Microgrid Energy Dispatch
            </p>
          </div>
        </div>

        {/* Right: Live Status & Telemetry Metadata */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* WS Status */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-telemetry text-[11px] font-semibold ${wsBadgeStyle}`}
          >
            {wsState === 'live' ? (
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22C55E] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22C55E]" />
              </span>
            ) : wsState === 'disconnected' ? (
              <WifiOff className="h-3 w-3" />
            ) : (
              <Radio className="h-3 w-3 animate-pulse" />
            )}
            {wsLabel}
          </span>

          {/* DB Status (separate from Hardware Status) */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-telemetry text-[11px] font-semibold ${dbBadgeStyle}`}
          >
            <Database className="h-3 w-3" />
            {dbStatus.connected ? 'NEON DB CONNECTED' : 'NEON DB OFFLINE'}
          </span>

          {/* Hardware Status */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-telemetry text-[11px] font-semibold ${hwBadgeStyle}`}
          >
            <Cpu className="h-3 w-3" />
            {hwLabel}
          </span>

          {/* Last Committed Timestamp & Row Counts */}
          <div className="hidden items-center gap-3 rounded-full border border-[#F3F0E8]/10 bg-[#252E2E]/70 px-3 py-1 font-telemetry text-[11px] text-[#9CAAAA] md:inline-flex">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3 w-3 text-[#38BDF8]" />
              <span className="text-[#F3F0E8]">
                {lastTimestamp ? formatDateTimeCompact(lastTimestamp) : 'Awaiting ESP32 Telemetry'}
              </span>
            </span>
            <span className="h-3 w-px bg-[#F3F0E8]/15" />
            <span>
              Tel: <strong className="text-[#F3F0E8]">{dbStatus.telemetry_rows.toLocaleString()}</strong>
            </span>
            <span>
              Audit: <strong className="text-[#F3F0E8]">{dbStatus.audit_rows.toLocaleString()}</strong>
            </span>
          </div>

          {/* Fullscreen Demonstration Button */}
          <GlassTooltip content="Launch Cinematic Demonstration Mode (Esc to exit)">
            <button
              type="button"
              onClick={onToggleDemoMode}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F4510B]/45 bg-[#F4510B]/15 px-3 py-1 text-xs font-semibold text-[#F3F0E8] transition hover:bg-[#F4510B] hover:shadow-[0_0_20px_rgba(244,81,11,0.4)]"
            >
              {isDemoMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isDemoMode ? 'Exit Demo' : 'Demo Mode'}</span>
            </button>
          </GlassTooltip>
        </div>
      </div>
    </header>
  );
};
