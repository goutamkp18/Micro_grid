"""
Microgrid physics, observation builder, Formal Safety Shield, and asset resolver.
Matches the exact dynamics and safety barrier used during RL training.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path
from typing import Tuple

import numpy as np

# Physical & operational constants
CAPACITY_KWH: float = 200.0
MAX_POWER_KW: float = 50.0
ETA: float = 0.95
SOC_MIN: float = 0.20
SOC_MAX: float = 0.90
SOC_INIT: float = 0.50

PROJECT_ROOT = Path(__file__).resolve().parent


def resolve_asset(filename: str) -> Path:
    """
    Auto-resolve asset paths across project root, `rl/`, and `microgrid RL/`,
    including browser download ` (1)` suffixes before the file extension.
    """
    p = Path(filename)
    stem, suffix = p.stem, p.suffix
    candidates_names = [filename, f"{stem} (1){suffix}", f"{stem}(1){suffix}"]
    search_dirs = [
        PROJECT_ROOT,
        PROJECT_ROOT / "rl",
        PROJECT_ROOT / "microgrid RL",
        PROJECT_ROOT / "data",
        PROJECT_ROOT / "models",
    ]

    for directory in search_dirs:
        if not directory.exists():
            continue
        for name in candidates_names:
            candidate = directory / name
            if candidate.is_file():
                return candidate

    for name in candidates_names:
        matches = list(PROJECT_ROOT.rglob(name))
        if matches:
            return matches[0]

    raise FileNotFoundError(
        f"Could not locate asset '{filename}' in {PROJECT_ROOT} or subfolders (rl/, microgrid RL/)."
    )


def build_observation(solar_kw: float, load_kw: float, soc: float, tariff_inr: float, hour: int) -> np.ndarray:
    """
    Build the exact 6-feature observation vector used during training:
      [solar_kw / 100.0, load_kw / 100.0, soc, tariff_inr / 10.0, sin(2*pi*hour/24), cos(2*pi*hour/24)]
    """
    angle = 2.0 * math.pi * (hour % 24) / 24.0
    return np.array(
        [
            solar_kw / 100.0,
            load_kw / 100.0,
            soc,
            tariff_inr / 10.0,
            math.sin(angle),
            math.cos(angle),
        ],
        dtype=np.float32,
    )


@dataclass
class ShieldResult:
    raw_kw: float
    safe_kw: float
    intervened: bool
    violation_reason: str
    max_safe_charge: float
    max_safe_discharge: float


def apply_safety_shield(raw_kw: float, soc: float) -> ShieldResult:
    """
    Deterministic Formal Safety Shield:
      1. Clamp raw RL action power to [-50.0, +50.0] kW.
      2. Compute max_safe_charge = ((0.90 - soc) * 200.0) / 0.95
         and max_safe_discharge = ((0.20 - soc) * 200.0) * 0.95.
      3. Clamp to [max_safe_discharge, max_safe_charge].
      4. Flag intervened = abs(safe_kw - raw_kw) > 1e-3 and set violation_reason.
    """
    inverter_clamped = max(-MAX_POWER_KW, min(MAX_POWER_KW, float(raw_kw)))

    max_safe_charge = ((SOC_MAX - soc) * CAPACITY_KWH) / ETA
    max_safe_discharge = ((SOC_MIN - soc) * CAPACITY_KWH) * ETA

    low_bound = min(max_safe_discharge, max_safe_charge)
    high_bound = max(max_safe_discharge, max_safe_charge)

    safe_kw = max(low_bound, min(high_bound, inverter_clamped))
    intervened = abs(safe_kw - raw_kw) > 1e-3

    if not intervened:
        reason = ""
    elif inverter_clamped < max_safe_discharge - 1e-6:
        reason = "SOC_LOW_GUARD (<20%)"
    elif inverter_clamped > max_safe_charge + 1e-6:
        reason = "SOC_HIGH_GUARD (>90%)"
    else:
        reason = "INVERTER_LIMIT (±50kW)"

    return ShieldResult(
        raw_kw=float(raw_kw),
        safe_kw=float(safe_kw),
        intervened=intervened,
        violation_reason=reason,
        max_safe_charge=float(max_safe_charge),
        max_safe_discharge=float(max_safe_discharge),
    )


def format_action_str(kw: float) -> str:
    """Format kW power command as 'CHARGE +34.2 kW', 'DISCHARGE -28.5 kW', or 'HOLD 0.0 kW'."""
    if kw > 0.05:
        return f"CHARGE +{kw:.1f} kW"
    if kw < -0.05:
        return f"DISCHARGE {kw:.1f} kW"
    return "HOLD 0.0 kW"


def format_fallback_str(safe_kw: float, intervened: bool) -> str:
    """Format fallback string as 'CLAMP +18.9 kW' when intervened, or '' when safe."""
    if not intervened:
        return ""
    return f"CLAMP {safe_kw:+.1f} kW"


def step_soc(soc: float, actual_batt_kw: float) -> float:
    """Advance battery SoC by 1 hour given actual battery power (+ charge, - discharge)."""
    if actual_batt_kw >= 0.0:
        delta_kwh = actual_batt_kw * ETA
    else:
        delta_kwh = actual_batt_kw / ETA
    next_soc = soc + (delta_kwh / CAPACITY_KWH)
    return max(0.0, min(1.0, next_soc))


def compute_grid_and_cost(
    solar_kw: float,
    load_kw: float,
    actual_batt_kw: float,
    tariff_inr: float,
) -> Tuple[float, float]:
    """
    Compute net grid power (kW) and step cost (INR).
      p_grid = load_kw - solar_kw + actual_batt_kw
      step_cost_inr = max(0.0, p_grid) * tariff_inr - max(0.0, -p_grid) * (tariff_inr * 0.5)
    """
    p_grid = load_kw - solar_kw + actual_batt_kw
    step_cost_inr = max(0.0, p_grid) * tariff_inr - max(0.0, -p_grid) * (tariff_inr * 0.5)
    return float(p_grid), float(step_cost_inr)


def is_soc_violation(soc: float, tol: float = 1e-4) -> bool:
    """Return True if SoC breaches the [0.20, 0.90] safe envelope."""
    return soc < (SOC_MIN - tol) or soc > (SOC_MAX + tol)
