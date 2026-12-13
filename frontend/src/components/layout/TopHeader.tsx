import React from 'react';
import { Cpu, Database, Maximize2, Menu, Minimize2, Radio, WifiOff } from 'lucide-react';
import type { DbStatus, HardwareStatus, WsConnectionState } from '../../types/microgrid';

interface TopHeaderProps {
  pageTitle: string;
  pageSubtitle: string;
  wsState: WsConnectionState;
  reconnectAttempt: number;
  dbStatus: DbStatus;
  hardwareStatus: HardwareStatus;
  isDemoMode: boolean;
  onToggleDemoMode: () => void;
  onOpenMobileNav: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  pageTitle,
  pageSubtitle,
  wsState,
  reconnectAttempt,
  dbStatus,
  hardwareStatus,
  isDemoMode,
  onToggleDemoMode,
  onOpenMobileNav,
}) => {
  const wsLabel =
    wsState === 'live'
      ? 'WS LIVE'
      : wsState === 'connecting'
        ? 'WS CONNECTING'
        : wsState === 'reconnecting'
          ? `RECONNECTING (#${reconnectAttempt})`
          : 'WS OFFLINE';

  const wsBadgeStyle =
    wsState === 'live'
      ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
      : wsState === 'connecting' || wsState === 'reconnecting'
        ? 'bg-[#F4510B]/15 text-[#F4510B] border-[#F4510B]/40'
        : 'bg-[#FB7185]/15 text-[#FB7185] border-[#FB7185]/40';

  const dbBadgeStyle = dbStatus.connected
    ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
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
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#F3F0E8]/10 bg-[#1c2323]/85 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="rounded-xl border border-[#F3F0E8]/12 bg-[#252E2E] p-2 text-[#F3F0E8] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold tracking-tight text-[#F3F0E8] sm:text-base">
            {pageTitle}
          </h1>
          <p className="hidden truncate text-xs text-[#9CAAAA] sm:block">{pageSubtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-telemetry text-[11px] font-semibold ${dbBadgeStyle}`}
        >
          <Database className="h-3 w-3" />
          <span className="hidden sm:inline">{dbStatus.connected ? 'NEON DB CONNECTED' : 'NEON DB OFFLINE'}</span>
          <span className="sm:hidden">{dbStatus.connected ? 'DB OK' : 'DB OFF'}</span>
        </span>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-telemetry text-[11px] font-semibold ${wsBadgeStyle}`}
        >
          {wsState === 'live' ? (
            <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
          ) : wsState === 'disconnected' ? (
            <WifiOff className="h-3 w-3" />
          ) : (
            <Radio className="h-3 w-3 animate-pulse" />
          )}
          <span className="hidden md:inline">{wsLabel}</span>
        </span>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-telemetry text-[11px] font-semibold ${hwBadgeStyle}`}
        >
          <Cpu className="h-3 w-3" />
          <span>{hwLabel}</span>
        </span>

        <button
          type="button"
          onClick={onToggleDemoMode}
          aria-label="Toggle fullscreen demonstration mode"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F4510B]/45 bg-[#F4510B]/15 px-3 py-1 text-xs font-semibold text-[#F3F0E8] transition hover:bg-[#F4510B]"
        >
          {isDemoMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{isDemoMode ? 'Exit Fullscreen' : 'Fullscreen'}</span>
        </button>
      </div>
    </header>
  );
};
