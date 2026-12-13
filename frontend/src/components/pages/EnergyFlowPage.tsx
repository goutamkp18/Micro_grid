import React from 'react';
import type { AuditEntry, ControllerConfig, HardwareStatus, Telemetry } from '../../types/microgrid';
import { PowerFlow } from '../microgrid/PowerFlow';

interface EnergyFlowPageProps {
  activeTelemetry: Telemetry | null;
  config: ControllerConfig;
  latestAudit: AuditEntry | null;
  hardwareStatus: HardwareStatus;
}

export const EnergyFlowPage: React.FC<EnergyFlowPageProps> = ({
  activeTelemetry,
  config,
  latestAudit,
  hardwareStatus,
}) => {
  return (
    <div className="space-y-5">
      <PowerFlow
        telemetry={activeTelemetry}
        config={config}
        latestAudit={latestAudit}
        activeSource={hardwareStatus.latest?.active_source ?? null}
      />
    </div>
  );
};
