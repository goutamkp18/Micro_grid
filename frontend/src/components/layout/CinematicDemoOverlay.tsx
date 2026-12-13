import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minimize2, ShieldAlert, ShieldCheck } from 'lucide-react';
import type {
  AuditEntry,
  ControllerConfig,
  Metrics,
  Telemetry,
  WsConnectionState,
} from '../../types/microgrid';
import { AnimatedNumber } from '../glass/AnimatedNumber';
import { PowerFlow } from '../microgrid/PowerFlow';
import { SafetyPipeline } from '../microgrid/SafetyPipeline';

interface CinematicDemoOverlayProps {
  open: boolean;
  onExit: () => void;
  telemetry: Telemetry | null;
  metrics: Metrics;
  config: ControllerConfig;
  latestAudit: AuditEntry | null;
  wsState: WsConnectionState;
}

export const CinematicDemoOverlay: React.FC<CinematicDemoOverlayProps> = ({
  open,
  onExit,
  telemetry,
  metrics,
  config,
  latestAudit,
  wsState,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onExit]);

  const intervened = Boolean(latestAudit?.intervened);
  const socPct = telemetry?.soc_pct ?? metrics.latest_soc_percent ?? 50;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 overflow-auto bg-[#181E1E] p-5 sm:p-8"
        >
          <div className="mx-auto max-w-[1720px] space-y-5">
            {/* Minimal Demo Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4510B] font-telemetry text-sm font-bold text-[#F3F0E8]">
                  EMS
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#F3F0E8]">
                    Live Demonstration — Formal Runtime Assurance
                  </h2>
                  <p className="font-telemetry text-xs text-[#9CAAAA]">
                    Policy: SAC &bull; Stream: {wsState.toUpperCase()} &bull; Press{' '}
                    <kbd className="rounded border border-[#F3F0E8]/20 px-1.5 py-0.5 text-[#F3F0E8]">
                      Esc
                    </kbd>{' '}
                    to exit
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-2 rounded-full border border-[#F3F0E8]/20 bg-[#303B3B]/80 px-4 py-2 text-xs font-semibold text-[#F3F0E8] hover:border-[#F4510B] transition"
              >
                <Minimize2 className="h-4 w-4" />
                Exit Demo Mode
              </button>
            </div>

            {/* Large Presentation KPI Strip */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
              <div className="glass-panel p-4">
                <div className="text-xs font-semibold uppercase text-[#9CAAAA]">Solar PV</div>
                <div className="mt-1 text-3xl font-bold text-[#FACC15]">
                  <AnimatedNumber value={telemetry?.solar_kw ?? 0} decimals={1} suffix=" kW" />
                </div>
              </div>
              <div className="glass-panel p-4">
                <div className="text-xs font-semibold uppercase text-[#9CAAAA]">Building Load</div>
                <div className="mt-1 text-3xl font-bold text-[#38BDF8]">
                  <AnimatedNumber value={telemetry?.load_kw ?? 0} decimals={1} suffix=" kW" />
                </div>
              </div>
              <div className="glass-panel p-4">
                <div className="text-xs font-semibold uppercase text-[#9CAAAA]">Battery Action</div>
                <div className="mt-1 text-3xl font-bold text-[#22C55E]">
                  <AnimatedNumber value={telemetry?.battery_kw ?? 0} decimals={1} suffix=" kW" />
                </div>
              </div>
              <div className="glass-panel p-4">
                <div className="text-xs font-semibold uppercase text-[#9CAAAA]">Net Grid</div>
                <div className="mt-1 text-3xl font-bold text-[#FB7185]">
                  <AnimatedNumber value={telemetry?.net_grid_kw ?? 0} decimals={1} suffix=" kW" />
                </div>
              </div>
              <div className="glass-panel p-4">
                <div className="text-xs font-semibold uppercase text-[#9CAAAA]">Battery SoC</div>
                <div className="mt-1 text-3xl font-bold text-[#F3F0E8]">
                  {telemetry !== null ? (
                    <AnimatedNumber value={socPct} decimals={1} suffix="%" />
                  ) : (
                    <span className="font-telemetry text-base text-[#9CAAAA]">No Data Available</span>
                  )}
                </div>
              </div>
              <div
                className={`glass-panel p-4 ${
                  intervened ? 'glow-intervention' : metrics.compliance_pct !== null ? 'glow-safe' : ''
                }`}
              >
                <div className="text-xs font-semibold uppercase text-[#9CAAAA]">Safety Compliance</div>
                <div className="mt-1 flex items-center gap-2 text-3xl font-bold text-[#22C55E]">
                  {intervened ? (
                    <ShieldAlert className="h-7 w-7 text-[#F4510B]" />
                  ) : (
                    <ShieldCheck className="h-7 w-7 text-[#22C55E]" />
                  )}
                  {metrics.compliance_pct !== null ? (
                    <AnimatedNumber value={metrics.compliance_pct} decimals={1} suffix="%" />
                  ) : (
                    <span className="font-telemetry text-base text-[#9CAAAA]">No Data Available</span>
                  )}
                </div>
              </div>
            </div>

            {/* Expanded Microgrid Energy Flow */}
            <PowerFlow telemetry={telemetry} config={config} latestAudit={latestAudit} instant />

            {/* Formal Safety Decision Pipeline */}
            <SafetyPipeline telemetry={telemetry} config={config} latestAudit={latestAudit} instant />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
