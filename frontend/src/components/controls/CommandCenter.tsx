import React from 'react';
import { motion } from 'framer-motion';
import { CloudRain, Cpu, Flame, Zap } from 'lucide-react';
import type { ControlPayload, ControllerConfig, HardwareStatus, TariffMode } from '../../types/microgrid';
import { GlassCard } from '../glass/GlassCard';
import { GlassTooltip } from '../glass/GlassTooltip';

interface CommandCenterProps {
  config: ControllerConfig;
  hardwareStatus: HardwareStatus;
  pendingKey: string | null;
  onControl: (key: string, payload: ControlPayload, label?: string) => void;
}

const TARIFF_OPTIONS: { mode: TariffMode; label: string; tip: string }[] = [
  { mode: 'BESCOM_TOD', label: 'BESCOM ToD', tip: 'Real-time IST KERC Time-of-Day schedule' },
  { mode: 'LIVE_IEX', label: 'Live IEX', tip: 'Indian Energy Exchange RTM snapshot with BESCOM fallback' },
  { mode: 'DATASET_CSV', label: 'Dataset CSV', tip: 'Historical 2020 evaluation dataset tariff compatibility' },
];

export const CommandCenter: React.FC<CommandCenterProps> = ({
  config,
  hardwareStatus,
  pendingKey,
  onControl,
}) => {
  return (
    <GlassCard className="p-3.5 sm:px-5 sm:py-3.5" delay={0.04}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:items-center">
        {/* 1. Hardware Connection Status */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#9CAAAA]">
            Hardware Integration Status
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-telemetry text-xs font-semibold ${
                hardwareStatus.online
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/12 text-[#22C55E]'
                  : 'border-[#F4510B]/40 bg-[#F4510B]/12 text-[#F4510B]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              {hardwareStatus.online
                ? 'ESP32 + Mega Hardware Online'
                : 'Hardware Offline — Awaiting Telemetry'}
            </span>
          </div>
        </div>

        {/* 2. Stress Testing */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#9CAAAA]">
            Stress Testing
          </span>
          <div className="relative inline-flex w-fit rounded-xl border border-[#F3F0E8]/12 bg-[#181E1E]/65 p-0.5">
            {(
              [
                { mode: 'none', label: 'Normal', icon: Zap },
                { mode: 'cloud_drop', label: 'Cloud Drop', icon: CloudRain },
                { mode: 'tariff_spike', label: 'Tariff Spike', icon: Flame },
              ] as const
            ).map((item) => {
              const isActive = config.stress_mode === item.mode;
              const Icon = item.icon;
              return (
                <button
                  key={item.mode}
                  type="button"
                  disabled={pendingKey === `stress-${item.mode}`}
                  onClick={() =>
                    onControl(
                      `stress-${item.mode}`,
                      { stress_mode: item.mode },
                      item.mode === 'none'
                        ? 'Stress Override Cleared'
                        : `Stress Test Active: ${item.label}`,
                    )
                  }
                  className={`relative z-10 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isActive ? 'text-[#F3F0E8]' : 'text-[#9CAAAA] hover:text-[#F3F0E8]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="stress-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 -z-10 rounded-lg ${
                        item.mode === 'none'
                          ? 'bg-[#22C55E]/25 border border-[#22C55E]/50'
                          : 'bg-[#F4510B] shadow-[0_0_16px_rgba(244,81,11,0.45)]'
                      }`}
                    />
                  )}
                  <Icon className="h-3 w-3" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Tariff Mode */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#9CAAAA]">
            Live Tariff Mode
          </span>
          <div className="relative inline-flex w-fit rounded-xl border border-[#F3F0E8]/12 bg-[#181E1E]/65 p-0.5">
            {TARIFF_OPTIONS.map((opt) => {
              const isActive = config.tariff_mode === opt.mode;
              return (
                <GlassTooltip key={opt.mode} content={opt.tip}>
                  <button
                    type="button"
                    disabled={pendingKey === `tariff-${opt.mode}`}
                    onClick={() =>
                      onControl(
                        `tariff-${opt.mode}`,
                        { tariff_mode: opt.mode },
                        `Tariff Mode: ${opt.label}`,
                      )
                    }
                    className={`relative z-10 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      isActive ? 'text-[#F3F0E8]' : 'text-[#9CAAAA] hover:text-[#F3F0E8]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="tariff-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-lg bg-[#F4510B] shadow-[0_0_16px_rgba(244,81,11,0.45)]"
                      />
                    )}
                    {opt.label}
                  </button>
                </GlassTooltip>
              );
            })}
          </div>
        </div>
      </div>
    </GlassCard>
  );
};
