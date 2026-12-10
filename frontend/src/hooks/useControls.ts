import { useCallback, useState } from 'react';
import { sendControlRequest } from '../services/api';
import type { ControlPayload, LiveFrameState, ToastNotice } from '../types/microgrid';

interface UseControlsOptions {
  onSuccessState: (state: LiveFrameState, resetWindow?: boolean) => void;
  onResync: (replaceTelemetry?: boolean) => Promise<void>;
  pushToast: (severity: ToastNotice['severity'], title: string, message: string) => void;
}

export function useControls({ onSuccessState, onResync, pushToast }: UseControlsOptions) {
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const dispatchControl = useCallback(
    async (key: string, payload: ControlPayload, label?: string) => {
      setPendingKey(key);
      try {
        const resState = await sendControlRequest(payload);
        const isScenarioReset =
          payload.action === 'reset' || payload.action === 'jump_peak_summer';
        if (resState) {
          onSuccessState(resState, isScenarioReset);
        }
        if (isScenarioReset || payload.tariff_mode !== undefined || payload.stress_mode !== undefined) {
          window.setTimeout(() => {
            void onResync(false);
          }, isScenarioReset ? 700 : 100);
        }
        if (label) {
          pushToast('success', 'Command Confirmed', label);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Control request failed.';
        pushToast('error', 'Control Request Failed', msg);
      } finally {
        setPendingKey(null);
      }
    },
    [onSuccessState, onResync, pushToast],
  );

  return {
    pendingKey,
    dispatchControl,
  };
}
