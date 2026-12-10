import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import type { ToastNotice } from '../../types/microgrid';

interface ToastStackProps {
  toasts: ToastNotice[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const borderAccent =
            toast.severity === 'error'
              ? 'border-[#FB7185]/50'
              : toast.severity === 'warning'
                ? 'border-[#F4510B]/55'
                : toast.severity === 'success'
                  ? 'border-[#22C55E]/45'
                  : 'border-[#38BDF8]/45';

          const Icon =
            toast.severity === 'error'
              ? AlertTriangle
              : toast.severity === 'warning'
                ? ShieldAlert
                : toast.severity === 'success'
                  ? CheckCircle2
                  : Info;

          const iconColor =
            toast.severity === 'error'
              ? 'text-[#FB7185]'
              : toast.severity === 'warning'
                ? 'text-[#F4510B]'
                : toast.severity === 'success'
                  ? 'text-[#22C55E]'
                  : 'text-[#38BDF8]';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto glass-elevated rounded-2xl border p-3.5 shadow-2xl ${borderAccent}`}
            >
              <div className="flex items-start gap-2.5">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#F3F0E8]">{toast.title}</div>
                  <div className="mt-0.5 font-telemetry text-[11px] text-[#9CAAAA] break-words">
                    {toast.message}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded-md p-0.5 text-[#9CAAAA] hover:text-[#F3F0E8]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
