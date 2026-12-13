import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Maximize2, Minimize2, ShieldCheck, ShieldOff } from 'lucide-react';
import type { AuditEntry, ControllerConfig, Telemetry } from '../../types/microgrid';
import { formatDateTimeCompact } from '../../utils/format';
import { GlassCard } from '../glass/GlassCard';
import { BatteryStorage } from './BatteryStorage';
import { BuildingLoad } from './BuildingLoad';
import { SolarArray } from './SolarArray';
import { UtilityGrid } from './UtilityGrid';

interface PowerFlowProps {
  telemetry: Telemetry | null;
  config: ControllerConfig;
  latestAudit: AuditEntry | null;
  activeSource?: string | null;
  instant?: boolean;
}

interface FlowParticlesProps {
  pathId: string;
  pathD: string;
  color: string;
  active: boolean;
  reverse?: boolean;
  powerKw: number;
}

const FlowCircuit: React.FC<FlowParticlesProps> = ({
  pathId,
  pathD,
  color,
  active,
  reverse = false,
  powerKw,
}) => {
  const mag = Math.abs(powerKw);
  const dur = Math.max(0.85, Math.min(3.4, 3.6 - mag / 35)).toFixed(2) + 's';

  return (
    <g>
      <path
        id={pathId}
        d={pathD}
        fill="none"
        stroke={active ? color : 'rgba(243, 240, 232, 0.14)'}
        strokeWidth={active ? 2.8 : 1.5}
        strokeOpacity={active ? 0.55 : 0.35}
        strokeDasharray={active ? '6 5' : '4 6'}
      />
      {active &&
        [0, 0.33, 0.66].map((offset, idx) => (
          <circle key={idx} r="4.2" fill={color} opacity="0.95">
            <animateMotion
              dur={dur}
              repeatCount="indefinite"
              begin={`-${(parseFloat(dur) * offset).toFixed(2)}s`}
              keyPoints={reverse ? '1;0' : '0;1'}
              keyTimes="0;1"
              calcMode="linear"
            >
              <mpath href={`#${pathId}`} />
            </animateMotion>
          </circle>
        ))}
    </g>
  );
};

export const PowerFlow: React.FC<PowerFlowProps> = ({
  telemetry,
  config,
  latestAudit,
  activeSource = null,
  instant = false,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const hasTelemetry = telemetry !== null;
  const solarKw = telemetry?.solar_kw ?? 0;
  const loadKw = telemetry?.load_kw ?? 0;
  const batteryKw = telemetry?.battery_kw ?? 0;
  const netGridKw = telemetry?.net_grid_kw ?? 0;
  const socPct = telemetry?.soc_pct ?? 0;
  const tariffInr = telemetry?.tariff_inr ?? 0;
  const intervened = Boolean(latestAudit?.intervened || telemetry?.clamped);

  // Animate only the source supplying the load (respecting activeSource if set by hardware)
  const normSource = activeSource ? activeSource.toUpperCase() : null;
  const solarSupplying = hasTelemetry && (normSource ? normSource === 'SOLAR' : solarKw > 0.1);
  const batterySupplying =
    hasTelemetry && (normSource ? normSource === 'BATTERY' : Math.abs(batteryKw) > 0.05);
  const gridSupplying =
    hasTelemetry && (normSource ? normSource === 'GRID' : Math.abs(netGridKw) > 0.05);
  const loadReceiving = hasTelemetry && (normSource ? normSource !== 'OFF' : loadKw > 0.1);

  const battStateLabel =
    batteryKw > 0.05 ? 'Charge' : batteryKw < -0.05 ? 'Discharge' : 'Hold';
  const gridDirLabel =
    netGridKw > 0.05 ? 'Import' : netGridKw < -0.05 ? 'Export' : 'Balanced';

  const renderSvg = (idPrefix: string) => (
    <div className="relative">
      <svg
        viewBox="0 0 1100 380"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Animated Microgrid Energy Flow System"
      >
        <defs>
          <radialGradient id={`${idPrefix}-hub-glow`} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor={intervened ? '#F4510B' : config.shield_enabled ? '#22C55E' : '#FB7185'}
              stopOpacity="0.32"
            />
            <stop offset="100%" stopColor="#181E1E" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Energy Circuit Pathways (1100x380 coordinate system) */}
        {/* Solar -> Center Hub */}
        <FlowCircuit
          pathId={`${idPrefix}-solar`}
          pathD="M 245 96 L 415 96 L 475 165"
          color="#FACC15"
          active={solarSupplying}
          powerKw={solarKw}
        />

        {/* Utility Grid <-> Center Hub */}
        <FlowCircuit
          pathId={`${idPrefix}-grid`}
          pathD="M 855 96 L 685 96 L 625 165"
          color={netGridKw < -0.05 ? '#22C55E' : '#FB7185'}
          active={gridSupplying}
          reverse={netGridKw < -0.05}
          powerKw={netGridKw}
        />

        {/* Center Hub <-> Battery Storage (+ charging hub->batt, - discharging batt->hub) */}
        <FlowCircuit
          pathId={`${idPrefix}-battery`}
          pathD="M 475 215 L 415 280 L 245 280"
          color={batteryKw < -0.05 ? '#22C55E' : '#38BDF8'}
          active={batterySupplying}
          reverse={batteryKw < -0.05}
          powerKw={batteryKw}
        />

        {/* Center Hub -> Building Load */}
        <FlowCircuit
          pathId={`${idPrefix}-load`}
          pathD="M 625 215 L 685 280 L 855 280"
          color="#38BDF8"
          active={loadReceiving}
          powerKw={loadKw}
        />

        {/* Center Hub: AI EMS + Formal Shield */}
        <g transform="translate(452, 132)">
          <circle cx="98" cy="58" r="88" fill={`url(#${idPrefix}-hub-glow)`} />
          <rect
            x="10"
            y="10"
            width="176"
            height="96"
            rx="18"
            fill="rgba(24, 30, 30, 0.92)"
            stroke={intervened ? '#F4510B' : config.shield_enabled ? '#22C55E' : '#FB7185'}
            strokeWidth={intervened ? 2.4 : 1.8}
          />
          {intervened && (
            <rect
              x="6"
              y="6"
              width="184"
              height="104"
              rx="21"
              fill="none"
              stroke="#F4510B"
              strokeWidth="1.5"
              opacity="0.7"
            >
              <animate attributeName="opacity" values="0.85;0.15;0.85" dur="1.3s" repeatCount="indefinite" />
            </rect>
          )}

          <text x="98" y="32" textAnchor="middle" fill="#9CAAAA" fontSize="9.5" fontWeight="700">
            AI EMS + FORMAL SHIELD
          </text>
          <text
            x="98"
            y="53"
            textAnchor="middle"
            fill="#F3F0E8"
            fontSize="13.5"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            SAC POLICY
          </text>
          <rect
            x="32"
            y="65"
            width="132"
            height="26"
            rx="8"
            fill={
              intervened
                ? 'rgba(244, 81, 11, 0.22)'
                : config.shield_enabled
                  ? 'rgba(34, 197, 94, 0.18)'
                  : 'rgba(251, 113, 133, 0.2)'
            }
            stroke={intervened ? '#F4510B' : config.shield_enabled ? '#22C55E' : '#FB7185'}
            strokeOpacity="0.6"
          />
          <text
            x="98"
            y="82"
            textAnchor="middle"
            fill={intervened ? '#F4510B' : config.shield_enabled ? '#22C55E' : '#FB7185'}
            fontSize="10.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {intervened
              ? 'SHIELD INTERVENED'
              : config.shield_enabled
                ? 'SHIELD NOMINAL'
                : 'SHIELD BYPASSED'}
          </text>
        </g>

        {/* Four Isometric Microgrid Subsystems */}
        <SolarArray x={62} y={32} solarKw={solarKw} />
        <UtilityGrid x={866} y={32} netGridKw={netGridKw} />
        <BatteryStorage x={62} y={214} socPct={socPct} batteryKw={batteryKw} />
        <BuildingLoad x={866} y={214} loadKw={loadKw} />
      </svg>
    </div>
  );

  const sectionBody = (
    <GlassCard
      delay={instant ? 0 : 0.22}
      glow={intervened ? 'intervention' : config.shield_enabled ? 'safe' : 'violation'}
      className={`p-4 sm:p-5 ${
        fullscreen ? 'h-full w-full overflow-auto rounded-none border-0 bg-[#303B3B]' : ''
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {config.shield_enabled ? (
            <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
          ) : (
            <ShieldOff className="h-5 w-5 text-[#FB7185]" />
          )}
          <div>
            <h2 className="text-sm font-bold text-[#F3F0E8] sm:text-base">
              Animated Microgrid Energy Flow System
            </h2>
            <p className="text-xs text-[#9CAAAA]">
              Live power routing driven by Neon PostgreSQL telemetry &bull; Particle velocity scales with kW
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#F3F0E8]/12 bg-[#252E2E]/80 px-2.5 py-1 text-xs font-semibold text-[#9CAAAA] hover:text-[#F3F0E8] transition"
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            {collapsed ? 'Expand' : 'Collapse'}
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen energy flow'}
            className="inline-flex items-center gap-1 rounded-xl border border-[#F3F0E8]/12 bg-[#252E2E]/80 px-2.5 py-1 text-xs font-semibold text-[#9CAAAA] hover:text-[#F3F0E8] transition"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* Isometric 5-Node SVG Diagram */}
      {!collapsed && <div className="mt-3">{renderSvg(fullscreen ? 'fs' : 'main')}</div>}

      {/* Structured & Accessible Telemetry Data Panel (remains visible when collapsed) */}
      <div
        role="region"
        aria-label="Structured Microgrid Routing Telemetry"
        className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl border border-[#F3F0E8]/10 bg-[#252E2E]/75 p-3 font-telemetry text-xs sm:grid-cols-4 xl:grid-cols-7"
      >
        {/* 1. Timestamp (DB) */}
        <div className="rounded-xl bg-[#181E1E]/60 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
            Timestamp (DB)
          </div>
          <div className="mt-0.5 truncate font-bold text-[#F3F0E8]">
            {hasTelemetry && telemetry ? formatDateTimeCompact(telemetry.time) : 'Awaiting ESP32 Telemetry'}
          </div>
        </div>

        {/* 2. Solar PV */}
        <div className="rounded-xl bg-[#181E1E]/60 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
            Solar PV
          </div>
          <div className="mt-0.5 font-bold text-[#FACC15]">
            {hasTelemetry ? `${solarKw.toFixed(1)} kW` : '—'}
          </div>
          <div className="text-[10px] text-[#9CAAAA]">
            {!hasTelemetry ? 'Awaiting Telemetry' : solarKw > 0.1 ? 'Generating' : 'Offline'}
          </div>
        </div>

        {/* 3. Building Load */}
        <div className="rounded-xl bg-[#181E1E]/60 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
            Building Load
          </div>
          <div className="mt-0.5 font-bold text-[#38BDF8]">
            {hasTelemetry ? `${loadKw.toFixed(1)} kW` : '—'}
          </div>
          <div className="text-[10px] text-[#9CAAAA]">
            {hasTelemetry ? 'Active Demand' : 'Awaiting Telemetry'}
          </div>
        </div>

        {/* 4. Battery Dispatch & SoC */}
        <div className="rounded-xl bg-[#181E1E]/60 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
            Battery &amp; SoC
          </div>
          <div className="mt-0.5 font-bold text-[#22C55E]">
            {hasTelemetry
              ? `${batteryKw > 0 ? `+${batteryKw.toFixed(1)}` : batteryKw.toFixed(1)} kW • ${socPct.toFixed(1)}%`
              : '—'}
          </div>
          <div className="text-[10px] text-[#9CAAAA]">
            {hasTelemetry ? battStateLabel : 'SoC Unknown'}
          </div>
        </div>

        {/* 5. Net Grid Exchange */}
        <div className="rounded-xl bg-[#181E1E]/60 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
            Net Grid Exchange
          </div>
          <div
            className="mt-0.5 font-bold"
            style={{ color: !hasTelemetry ? '#9CAAAA' : netGridKw < -0.05 ? '#22C55E' : '#FB7185' }}
          >
            {hasTelemetry
              ? `${netGridKw > 0 ? `+${netGridKw.toFixed(1)}` : netGridKw.toFixed(1)} kW`
              : '—'}
          </div>
          <div className="text-[10px] text-[#9CAAAA]">
            {hasTelemetry ? `${gridDirLabel} • ₹${tariffInr.toFixed(2)}/kWh` : 'Awaiting Telemetry'}
          </div>
        </div>

        {/* 6. SAC Policy Proposed */}
        <div className="rounded-xl bg-[#181E1E]/60 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
            SAC Policy Proposed
          </div>
          <div className="mt-0.5 truncate font-bold text-[#F4510B]">
            {latestAudit ? latestAudit.rl_proposed_label : '—'}
          </div>
          <div className="text-[10px] text-[#9CAAAA]">SAC MlpPolicy</div>
        </div>

        {/* 7. Shield Executed Action */}
        <div className="rounded-xl bg-[#181E1E]/60 px-3 py-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9CAAAA]">
              Shield Executed
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                !latestAudit
                  ? 'bg-[#252E2E] text-[#9CAAAA]'
                  : intervened
                    ? 'bg-[#F4510B]/20 text-[#F4510B]'
                    : 'bg-[#22C55E]/20 text-[#22C55E]'
              }`}
            >
              {!latestAudit ? 'IDLE' : intervened ? 'CLAMPED' : 'PASS'}
            </span>
          </div>
          <div className="mt-0.5 truncate font-bold text-[#22C55E]">
            {latestAudit ? latestAudit.executed_label : '—'}
          </div>
          <div className="truncate text-[10px] text-[#9CAAAA]">
            {latestAudit ? latestAudit.violation_reason || 'SAFE_PASS' : 'Awaiting Decision'}
          </div>
        </div>
      </div>
    </GlassCard>
  );

  return (
    <section
      id="energy-flow-section"
      className={fullscreen ? 'fixed inset-0 z-50 h-screen w-screen bg-[#181E1E]' : ''}
    >
      {sectionBody}
    </section>
  );
};
