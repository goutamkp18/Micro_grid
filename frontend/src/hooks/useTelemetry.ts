import { useMemo } from 'react';
import type { Telemetry } from '../types/microgrid';

export function useTelemetry(telemetry: Telemetry[], latestFrame: Telemetry | null) {
  return useMemo(() => {
    const active = latestFrame ?? telemetry[telemetry.length - 1] ?? null;
    const isCharging = (active?.battery_kw ?? 0) > 0.05;
    const isDischarging = (active?.battery_kw ?? 0) < -0.05;
    const isGridImporting = (active?.net_grid_kw ?? 0) > 0.05;
    const isGridExporting = (active?.net_grid_kw ?? 0) < -0.05;
    const isSocViolation =
      active !== null && (active.soc_pct < 20.0 - 1e-2 || active.soc_pct > 90.0 + 1e-2);

    return {
      active,
      isCharging,
      isDischarging,
      isGridImporting,
      isGridExporting,
      isSocViolation,
    };
  }, [telemetry, latestFrame]);
}
