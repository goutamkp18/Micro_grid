export function parseKwFromAction(actionStr?: string | null): number {
  if (!actionStr) return 0;
  const match = String(actionStr).match(/([+-]?\d+(?:\.\d+)?)\s*kW/i);
  if (!match) {
    const fallback = String(actionStr).match(/([+-]?\d+(?:\.\d+)?)/);
    if (!fallback) return 0;
    const val = parseFloat(fallback[1]);
    return Number.isFinite(val) ? val : 0;
  }
  let val = parseFloat(match[1]);
  if (!Number.isFinite(val)) return 0;
  if (actionStr.toUpperCase().includes('DISCHARGE') && val > 0) {
    val = -val;
  }
  return val;
}

export function formatTimeShort(iso?: string | null): string {
  if (!iso) return '--:--:--';
  const cleaned = String(iso).replace('T', ' ');
  return cleaned.length >= 19 ? cleaned.slice(11, 19) : cleaned;
}

export function formatDateTimeCompact(iso?: string | null): string {
  if (!iso) return '--';
  const cleaned = String(iso).replace('T', ' ');
  return cleaned.length >= 19 ? cleaned.slice(0, 19) : cleaned;
}

export function formatInr(value: number): string {
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatKw(value: number, signed = false): string {
  const rounded = Number.isFinite(value) ? value : 0;
  const prefix = signed && rounded > 0.05 ? '+' : '';
  return `${prefix}${rounded.toFixed(1)} kW`;
}

export function makeAuditId(time: string, proposed: string, executed: string): string {
  return `${time}|${proposed}|${executed}`;
}
