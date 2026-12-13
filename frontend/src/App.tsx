import React, { useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { AmbientBackground } from './components/glass/AmbientBackground';
import { GlassButton } from './components/glass/GlassButton';
import { CinematicDemoOverlay } from './components/layout/CinematicDemoOverlay';
import { NAV_ITEMS, type NavPageId } from './components/layout/navItems';
import { Sidebar } from './components/layout/Sidebar';
import { ToastStack } from './components/layout/ToastStack';
import { TopHeader } from './components/layout/TopHeader';
import { AnalyticsPage } from './components/pages/AnalyticsPage';
import { DatabasePage } from './components/pages/DatabasePage';
import { EnergyEconomicsPage } from './components/pages/EnergyEconomicsPage';
import { EnergyFlowPage } from './components/pages/EnergyFlowPage';
import { EventLogsPage } from './components/pages/EventLogsPage';
import { HardwareMonitoringPage } from './components/pages/HardwareMonitoringPage';
import { OverviewPage } from './components/pages/OverviewPage';
import { SacControllerPage } from './components/pages/SacControllerPage';
import { SafetyShieldPage } from './components/pages/SafetyShieldPage';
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
    hardwareStatus,
    latestFrame,
    latestAudit,
    backendError,
    wsState,
    reconnectAttempt,
    toasts,
    tariffLive,
    tariffHistory,
    pushToast,
    dismissToast,
    syncFromBackend,
    applyLiveState,
    handleRefreshTariff,
  } = useMicrogridStore();

  const { active: activeTelemetry } = useTelemetry(telemetry, latestFrame);
  const { pendingKey, dispatchControl } = useControls({
    onSuccessState: applyLiveState,
    onResync: syncFromBackend,
    pushToast,
  });

  const [activePage, setActivePage] = useState<NavPageId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const currentNav = useMemo(
    () => NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0],
    [activePage],
  );

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[#181E1E] text-[#F3F0E8]">
      <AmbientBackground />

      {/* Left Collapsible Navigation Sidebar */}
      <Sidebar
        activePage={activePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        onSelectPage={setActivePage}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* Right Workspace Column: Persistent Header + Scrollable Main Content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopHeader
          pageTitle={currentNav.label}
          pageSubtitle={currentNav.subtitle}
          wsState={wsState}
          reconnectAttempt={reconnectAttempt}
          dbStatus={dbStatus}
          hardwareStatus={hardwareStatus}
          isDemoMode={demoMode}
          onToggleDemoMode={() => setDemoMode((d) => !d)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6">
          <div className="mx-auto max-w-[1520px] space-y-5">
            {backendError && (
              <div className="glass-elevated flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FB7185]/45 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-[#FB7185]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>Backend / Neon PostgreSQL Connection Issue:</strong> {backendError}. Preserving last verified telemetry.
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

            {activePage === 'overview' && (
              <OverviewPage
                telemetry={telemetry}
                activeTelemetry={activeTelemetry}
                hardwareStatus={hardwareStatus}
                config={config}
                metrics={metrics}
                dbStatus={dbStatus}
                wsState={wsState}
                tariffLivePrice={tariffLive?.price_inr_kwh ?? 0}
              />
            )}

            {activePage === 'hardware' && (
              <HardwareMonitoringPage hardwareStatus={hardwareStatus} />
            )}

            {activePage === 'energy-flow' && (
              <EnergyFlowPage
                activeTelemetry={activeTelemetry}
                config={config}
                latestAudit={latestAudit}
                hardwareStatus={hardwareStatus}
              />
            )}

            {activePage === 'sac' && (
              <SacControllerPage
                metrics={metrics}
                latestAudit={latestAudit}
                auditLogs={auditLogs}
                onRefresh={() => void syncFromBackend(false)}
              />
            )}

            {activePage === 'shield' && (
              <SafetyShieldPage
                telemetry={telemetry}
                auditLogs={auditLogs}
                latestAudit={latestAudit}
                config={config}
                metrics={metrics}
                pendingKey={pendingKey}
                onControl={(k, p, lbl) => void dispatchControl(k, p, lbl)}
              />
            )}

            {activePage === 'economics' && (
              <EnergyEconomicsPage
                tariffLive={tariffLive}
                tariffHistory={tariffHistory}
                config={config}
                metrics={metrics}
                pendingKey={pendingKey}
                onControl={(k, p, lbl) => void dispatchControl(k, p, lbl)}
                onRefreshTariff={handleRefreshTariff}
              />
            )}

            {activePage === 'analytics' && (
              <AnalyticsPage
                telemetry={telemetry}
                activeTelemetry={activeTelemetry}
                metrics={metrics}
                hardwareStatus={hardwareStatus}
                tariffLivePrice={tariffLive?.price_inr_kwh ?? 0}
              />
            )}

            {activePage === 'logs' && (
              <EventLogsPage
                auditLogs={auditLogs}
                hardwareStatus={hardwareStatus}
                onRefresh={() => void syncFromBackend(false)}
              />
            )}

            {activePage === 'database' && (
              <DatabasePage
                dbStatus={dbStatus}
                metrics={metrics}
                activeTelemetry={activeTelemetry}
                hardwareStatus={hardwareStatus}
                onRefresh={() => void syncFromBackend(false)}
              />
            )}
          </div>
        </main>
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
