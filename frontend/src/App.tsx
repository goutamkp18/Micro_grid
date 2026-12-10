import React, { useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ActionComparisonChart } from './components/charts/ActionComparisonChart';
import { AuditLogTable } from './components/charts/AuditLogTable';
import { PowerDispatchChart } from './components/charts/PowerDispatchChart';
import { SafetyEnvelopeChart } from './components/charts/SafetyEnvelopeChart';
import { TariffMonitoringPanel } from './components/charts/TariffMonitoringPanel';
import { CommandCenter } from './components/controls/CommandCenter';
import { AmbientBackground } from './components/glass/AmbientBackground';
import { GlassButton } from './components/glass/GlassButton';
import { KpiGrid } from './components/kpi/KpiGrid';
import { CinematicDemoOverlay } from './components/layout/CinematicDemoOverlay';
import { GlassNavbar } from './components/layout/GlassNavbar';
import { StatusFooter } from './components/layout/StatusFooter';
import { ToastStack } from './components/layout/ToastStack';
import { PowerFlow } from './components/microgrid/PowerFlow';
import { useControls } from './hooks/useControls';
import { useMicrogridStore } from './hooks/useMicrogridStore';
import { useTelemetry } from './hooks/useTelemetry';

export const App: React.FC = () => {
  const {
    telemetry,
    auditLogs,
    metrics,
    config,
    dbStatus,
    latestFrame,
    latestAudit,
    isLoading,
    backendError,
    isStale,
    wsState,
    reconnectAttempt,
    toasts,
    tariffLive,
    tariffHistory,
    pushToast,
    dismissToast,
    syncFromBackend,
    applyLiveState,
    handleClearHistory,
    handleRefreshTariff,
  } = useMicrogridStore();

  const { active: activeTelemetry } = useTelemetry(telemetry, latestFrame);
  const { pendingKey, dispatchControl } = useControls({
    onSuccessState: applyLiveState,
    onResync: syncFromBackend,
    pushToast,
  });

  const [demoMode, setDemoMode] = useState(false);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#181E1E] text-[#F3F0E8]">
      <AmbientBackground />

      <div className="relative z-10 mx-auto max-w-[1680px] space-y-4 px-3 py-3 sm:px-5 sm:py-4 lg:space-y-5 lg:px-6 lg:py-5">
        {/* Glass Navigation Bar */}
        <GlassNavbar
          wsState={wsState}
          reconnectAttempt={reconnectAttempt}
          dbStatus={dbStatus}
          lastTimestamp={activeTelemetry?.time ?? null}
          isStale={isStale}
          isDemoMode={demoMode}
          onToggleDemoMode={() => setDemoMode((d) => !d)}
        />

        {/* Backend / Connection Alert Banner (only when unavailable or unverified) */}
        {backendError && (
          <div className="glass-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FB7185]/45 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-[#FB7185]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>Backend / TimescaleDB Connection Issue:</strong> {backendError}. Preserving last verified telemetry (labeled stale).
              </span>
            </div>
            <GlassButton
              size="xs"
              variant="danger"
              icon={<RefreshCw className="h-3 w-3" />}
              onClick={() => void syncFromBackend(true)}
            >
              Retry Sync
            </GlassButton>
          </div>
        )}

        {/* Glass Command Center */}
        <CommandCenter
          config={config}
          pendingKey={pendingKey}
          onControl={(k, p, lbl) => void dispatchControl(k, p, lbl)}
          onClearDb={handleClearHistory}
        />

        {/* Six Equal-Height Glassmorphism KPI Cards */}
        <KpiGrid
          config={config}
          metrics={metrics}
          dbStatus={dbStatus}
          activeTelemetry={activeTelemetry}
          auditLogs={auditLogs}
          isLoading={isLoading}
          pendingKey={pendingKey}
          tariffLivePrice={tariffLive?.price_inr_kwh ?? 0}
          onControl={(k, p, lbl) => void dispatchControl(k, p, lbl)}
        />

        {/* Animated Microgrid Energy Flow System */}
        <PowerFlow telemetry={activeTelemetry} config={config} latestAudit={latestAudit} />

        {/* Dynamic Electricity Tariff Monitoring Panel */}
        <TariffMonitoringPanel
          tariffLive={tariffLive}
          tariffHistory={tariffHistory}
          config={config}
          pendingKey={pendingKey}
          onControl={(k, p, lbl) => void dispatchControl(k, p, lbl)}
          onRefreshTariff={handleRefreshTariff}
        />

        {/* 2x2 Analytics Grid */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
          <PowerDispatchChart
            telemetry={telemetry}
            metrics={metrics}
            activeTelemetry={activeTelemetry}
            tariffLivePrice={tariffLive?.price_inr_kwh ?? 0}
          />
          <SafetyEnvelopeChart
            telemetry={telemetry}
            config={config}
            latestAudit={latestAudit}
          />
          <ActionComparisonChart telemetry={telemetry} auditLogs={auditLogs} />
          <AuditLogTable
            logs={auditLogs}
            onRefresh={() => void syncFromBackend(false)}
          />
        </section>

        {/* System Status Footer */}
        <StatusFooter
          wsState={wsState}
          config={config}
          metrics={metrics}
          dbStatus={dbStatus}
        />
      </div>

      {/* Cinematic Fullscreen Demonstration Mode */}
      <CinematicDemoOverlay
        open={demoMode}
        onExit={() => setDemoMode(false)}
        telemetry={activeTelemetry}
        metrics={metrics}
        config={config}
        latestAudit={latestAudit}
        wsState={wsState}
      />

      {/* Toast Notifications */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default App;
