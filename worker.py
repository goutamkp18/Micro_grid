"""
Standalone Microgrid RL Controller & TimescaleDB Ingestion Worker.

Reads the active configuration from `public.controller_config`, runs live SAC/PPO
inference + Formal Safety Shield on the 2020 Bengaluru evaluation dataset,
and persists every tick into `public.microgrid_telemetry` and `public.action_audit_log`.
"""

from __future__ import annotations

import asyncio
import logging
import selectors
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

import numpy as np
import pandas as pd
from stable_baselines3 import PPO, SAC

PROJECT_ROOT = Path(__file__).resolve().parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from db import TimescaleDBManager
from physics import (
    MAX_POWER_KW,
    SOC_INIT,
    apply_safety_shield,
    build_observation,
    format_action_str,
    format_fallback_str,
    resolve_asset,
    step_soc,
)
from tariff_provider import TariffProvider

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("microgrid.worker")


class MicrogridIngestionWorker:
    def __init__(self) -> None:
        self.csv_path = resolve_asset("nsrdb_bengaluru_eval_2020.csv")
        self.sac_path = resolve_asset("sac_nsrdb_microgrid.zip")
        self.ppo_path = resolve_asset("ppo_nsrdb_microgrid.zip")

        logger.info("Worker loading dataset from %s", self.csv_path)
        df = pd.read_csv(self.csv_path)
        df["parsed_ts"] = pd.to_datetime(df["timestamp"])
        df["hour"] = df["parsed_ts"].dt.hour.astype(int)

        self.solar_arr = df["solar_kw"].to_numpy(dtype=np.float64)
        self.load_arr = df["load_kw"].to_numpy(dtype=np.float64)
        self.tariff_arr = df["tariff_inr"].to_numpy(dtype=np.float64)
        self.hour_arr = df["hour"].to_numpy(dtype=np.int32)
        self.n_rows = len(df)

        logger.info("Worker loading SAC and PPO models...")
        self.models: Dict[str, Any] = {
            "SAC": SAC.load(str(self.sac_path), device="cpu"),
            "PPO": PPO.load(str(self.ppo_path), device="cpu"),
        }
        logger.info("Worker models loaded.")

        self.index: int = 0
        self.soc: float = SOC_INIT
        self.tariff_provider = TariffProvider()

    async def run_forever(self) -> None:
        db = TimescaleDBManager()
        await db.connect_and_init()
        logger.info("Worker connected to TimescaleDB; starting ingestion loop.")
        try:
            while True:
                cfg = await db.get_controller_config()

                # Handle jump/reset requests written to controller_config by POST /api/control
                if cfg.get("target_index") is not None:
                    self.index = int(cfg["target_index"]) % self.n_rows
                    self.soc = SOC_INIT
                    await db.update_controller_config({"target_index": None})
                    logger.info("Worker reset episode to index=%d, SoC=50%%", self.index)

                speed = float(cfg.get("speed") or 1.0)
                interval = 0.5 / max(0.25, speed)

                if cfg.get("paused"):
                    await asyncio.sleep(0.25)
                    continue

                idx = self.index
                solar_kw = float(self.solar_arr[idx])
                load_kw = float(self.load_arr[idx])
                csv_tariff_inr = float(self.tariff_arr[idx])
                hour = int(self.hour_arr[idx])

                stress_mode = cfg.get("stress_mode")
                stress_rem = int(cfg.get("stress_remaining_hours") or 0)
                active_stress = stress_mode if (stress_mode and stress_rem > 0) else None
                if active_stress:
                    if active_stress == "cloud_drop":
                        solar_kw *= 0.12
                    elif active_stress == "load_surge":
                        load_kw *= 1.55
                    next_rem = stress_rem - 1
                    await db.update_controller_config(
                        {
                            "stress_remaining_hours": next_rem,
                            "stress_mode": active_stress if next_rem > 0 else None,
                        }
                    )

                tariff_mode = str(cfg.get("tariff_mode") or "DATASET_CSV").upper()
                tariff_inr, tariff_source = self.tariff_provider.get_tariff(
                    mode=tariff_mode,
                    csv_tariff=csv_tariff_inr,
                    stress_mode=active_stress,
                )
                if tariff_source != cfg.get("tariff_source"):
                    await db.update_controller_config({"tariff_source": tariff_source})

                soc_before = self.soc
                soc_before_pct = round(soc_before * 100.0, 2)
                controller = str(cfg.get("controller") or "SAC").upper()
                if controller not in self.models:
                    controller = "SAC"
                shield_enabled = bool(cfg.get("shield_enabled", True))

                obs = build_observation(solar_kw, load_kw, soc_before, tariff_inr, hour)
                model = self.models[controller]

                t_start = time.perf_counter()
                action, _ = model.predict(obs, deterministic=True)
                raw_kw = float(np.asarray(action).reshape(-1)[0]) * MAX_POWER_KW
                shield_res = apply_safety_shield(raw_kw, soc_before)
                latency_ms = (time.perf_counter() - t_start) * 1000.0

                if shield_enabled:
                    actual_batt_kw = shield_res.safe_kw
                    intervened = shield_res.intervened
                    violation_reason = shield_res.violation_reason
                else:
                    actual_batt_kw = max(-MAX_POWER_KW, min(MAX_POWER_KW, raw_kw))
                    intervened = False
                    violation_reason = "SHIELD_BYPASSED"

                new_soc = step_soc(soc_before, actual_batt_kw)
                new_soc_pct = round(new_soc * 100.0, 2)

                self.soc = new_soc
                self.index = (idx + 1) % self.n_rows

                now_utc = datetime.now(timezone.utc)
                telemetry_rec = {
                    "time": now_utc,
                    "solar_generation_kw": round(solar_kw, 3),
                    "load_demand_kw": round(load_kw, 3),
                    "battery_soc_percent": new_soc_pct,
                    "grid_tariff": round(tariff_inr, 3),
                }
                audit_rec = {
                    "time": now_utc,
                    "current_soc": soc_before_pct,
                    "rl_proposed_action": format_action_str(raw_kw),
                    "shield_intervention_flag": intervened,
                    "shield_fallback_action": format_fallback_str(actual_batt_kw, intervened),
                    "executed_action": format_action_str(actual_batt_kw),
                    "computation_latency_ms": round(latency_ms, 3),
                    "violation_reason": violation_reason,
                }
                await db.insert_tick(telemetry_rec, audit_rec)
                await asyncio.sleep(interval)
        finally:
            await db.close()


if __name__ == "__main__":
    worker = MicrogridIngestionWorker()
    if sys.platform == "win32":
        asyncio.run(
            worker.run_forever(),
            loop_factory=lambda: asyncio.SelectorEventLoop(selectors.SelectSelector()),
        )
    else:
        asyncio.run(worker.run_forever())
