"""
100% Hardware-Driven & TimescaleDB-Backed FastAPI backend for the Microgrid RL Dispatch & Formal Safety Shield.
Receives live telemetry from ESP32 via POST /api/hardware/telemetry, runs SAC/PPO + Formal Safety Shield,
persists to TimescaleDB, and streams live updates over WS /ws/live.
"""

from __future__ import annotations

import asyncio
import logging
import re
import selectors
import sys
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set
from zoneinfo import ZoneInfo

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

import numpy as np
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from stable_baselines3 import PPO, SAC

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from db import TimescaleDBManager
from physics import (
    MAX_POWER_KW,
    apply_safety_shield,
    build_observation,
    compute_grid_and_cost,
    format_action_str,
    format_fallback_str,
    resolve_asset,
)
from tariff_provider import TariffProvider

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("microgrid.backend")

IST_TZ = ZoneInfo("Asia/Kolkata")
_KW_RE = re.compile(r"([+-]?[0-9]+\.?[0-9]*)")


def parse_kw(action_str: Optional[str]) -> float:
    if not action_str:
        return 0.0
    m = _KW_RE.search(action_str)
    return float(m.group(1)) if m else 0.0


class ControlRequest(BaseModel):
    controller: Optional[str] = None
    shield_enabled: Optional[bool] = None
    paused: Optional[bool] = None
    speed: Optional[float] = None
    tariff_mode: Optional[str] = None
    action: Optional[str] = None


class HardwareTelemetryRequest(BaseModel):
    device_id: str = Field(default="esp32-microgrid-01", min_length=1, max_length=64)
    solar_kw: float = Field(..., ge=0.0, le=500.0)
    load_kw: float = Field(..., ge=0.0, le=500.0)
    battery_soc_pct: float = Field(..., ge=0.0, le=100.0)
    tariff_inr: Optional[float] = Field(default=None, ge=0.0, le=100.0)


db_manager = TimescaleDBManager()
tariff_provider = TariffProvider()
models: Dict[str, Any] = {}
active_clients: Set[WebSocket] = set()
poll_task: Optional[asyncio.Task[Any]] = None


async def broadcast_json(payload: Dict[str, Any]) -> None:
    if not active_clients:
        return
    dead: List[WebSocket] = []
    for ws in list(active_clients):
        try:
            await ws.send_json(payload)
        except Exception:
            dead.append(ws)
    for ws in dead:
        active_clients.discard(ws)


def build_db_frame_payload(
    row: Dict[str, Any],
    cfg: Dict[str, Any],
    metrics: Dict[str, Any],
) -> Dict[str, Any]:
    solar_kw = float(row.get("solar_generation_kw") or 0.0)
    load_kw = float(row.get("load_demand_kw") or 0.0)
    tariff = float(row.get("grid_tariff") or 0.0)
    soc_pct = float(row.get("battery_soc_percent") or 50.0)
    raw_kw = float(row["raw_batt_kw"]) if "raw_batt_kw" in row else parse_kw(row.get("rl_proposed_action"))
    battery_kw = float(row["battery_kw"]) if "battery_kw" in row else parse_kw(row.get("executed_action"))
    net_grid_kw = float(row["net_grid_kw"]) if "net_grid_kw" in row else (load_kw - solar_kw + battery_kw)

    return {
        "type": "tick",
        "time": row["time"],
        "controller": cfg.get("controller", "SAC"),
        "shield_enabled": bool(cfg.get("shield_enabled", True)),
        "paused": bool(cfg.get("paused", False)),
        "speed": float(cfg.get("speed", 1.0)),
        "tariff_mode": cfg.get("tariff_mode", "BESCOM_TOD"),
        "tariff_source": cfg.get("tariff_source", "BESCOM_TOD_IST"),
        "active_stress": cfg.get("stress_mode"),
        "solar_kw": round(solar_kw, 3),
        "load_kw": round(load_kw, 3),
        "tariff_inr": round(tariff, 3),
        "raw_batt_kw": round(raw_kw, 3),
        "battery_kw": round(battery_kw, 3),
        "safe_batt_kw": round(battery_kw, 3),
        "net_grid_kw": round(net_grid_kw, 3),
        "grid_kw": round(net_grid_kw, 3),
        "soc_pct": round(soc_pct, 2),
        "intervened": bool(row.get("shield_intervention_flag", False)),
        "violation_reason": row.get("violation_reason") or "",
        "rl_proposed_action": row.get("rl_proposed_action") or "HOLD 0.0 kW",
        "shield_fallback_action": row.get("shield_fallback_action") or "",
        "executed_action": row.get("executed_action") or "HOLD 0.0 kW",
        "computation_latency_ms": float(row.get("computation_latency_ms") or 0.0),
        "metrics": metrics,
        "db_status": {
            "connected": True,
            "status_label": "DB CONNECTED",
            **metrics,
        },
    }


async def db_poll_loop() -> None:
    """Poll TimescaleDB for newly committed hardware rows and broadcast them over WS /ws/live."""
    last_seen_time: Optional[str] = None
    while True:
        try:
            if active_clients:
                latest = await db_manager.get_latest_committed_frame()
                if latest and latest["time"] != last_seen_time:
                    last_seen_time = latest["time"]
                    cfg = await db_manager.get_controller_config()
                    metrics = await db_manager.get_metrics_sql()
                    payload = build_db_frame_payload(latest, cfg, metrics)
                    await broadcast_json(payload)
            await asyncio.sleep(0.25)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.exception("Error in DB poll loop: %s", exc)
            await asyncio.sleep(0.5)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global poll_task
    await db_manager.connect_and_init()

    sac_path = resolve_asset("sac_nsrdb_microgrid.zip")
    ppo_path = resolve_asset("ppo_nsrdb_microgrid.zip")
    logger.info("Loading SAC and PPO models for live hardware dispatch...")
    models["SAC"] = SAC.load(str(sac_path), device="cpu")
    models["PPO"] = PPO.load(str(ppo_path), device="cpu")
    logger.info("SAC and PPO models loaded. CSV replay worker is disabled (100%% hardware mode).")

    poll_task = asyncio.create_task(db_poll_loop())
    yield
    if poll_task:
        poll_task.cancel()
        try:
            await poll_task
        except asyncio.CancelledError:
            pass
    await db_manager.close()


app = FastAPI(
    title="Microgrid RL Dispatch & Formal Safety Shield (ESP32 Hardware Mode)",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_dist_assets = PROJECT_ROOT / "frontend" / "dist" / "assets"
if _dist_assets.is_dir():
    app.mount("/assets", StaticFiles(directory=str(_dist_assets)), name="assets")


@app.get("/")
async def serve_dashboard() -> FileResponse:
    dist_index = PROJECT_ROOT / "frontend" / "dist" / "index.html"
    if dist_index.is_file():
        return FileResponse(dist_index)
    index_file = PROJECT_ROOT / "frontend" / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="frontend/index.html not found")
    return FileResponse(index_file)


@app.websocket("/ws/live")
async def websocket_live(ws: WebSocket) -> None:
    await ws.accept()
    active_clients.add(ws)
    try:
        latest = await db_manager.get_latest_committed_frame()
        cfg = await db_manager.get_controller_config()
        metrics = await db_manager.get_metrics_sql()
        if latest:
            payload = build_db_frame_payload(latest, cfg, metrics)
            payload["type"] = "state"
            await ws.send_json(payload)
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_json({"type": "pong"})
    except WebSocketDisconnect:
        active_clients.discard(ws)
    except Exception:
        active_clients.discard(ws)


@app.post("/api/hardware/telemetry")
async def ingest_hardware_telemetry(req: HardwareTelemetryRequest) -> Dict[str, Any]:
    """
    Receive live hardware telemetry from ESP32, run SAC/PPO inference + Formal Safety Shield,
    persist to TimescaleDB, broadcast to dashboard, and return the safe actuation command.
    """
    if not models:
        raise HTTPException(status_code=503, detail="RL models not initialized yet")

    cfg = await db_manager.get_controller_config()
    controller = str(cfg.get("controller") or "SAC").upper()
    if controller not in models:
        controller = "SAC"
    shield_enabled = bool(cfg.get("shield_enabled", True))

    solar_kw = float(req.solar_kw)
    load_kw = float(req.load_kw)
    soc_pct = float(req.battery_soc_pct)
    soc = max(0.0, min(1.0, soc_pct / 100.0))

    stress_mode = cfg.get("stress_mode")
    stress_rem = int(cfg.get("stress_remaining_hours") or 0)
    active_stress = stress_mode if (stress_mode and stress_rem > 0) else None
    if active_stress:
        if active_stress == "cloud_drop":
            solar_kw *= 0.12
        elif active_stress == "load_surge":
            load_kw *= 1.55
        next_rem = stress_rem - 1
        await db_manager.update_controller_config(
            {
                "stress_remaining_hours": next_rem,
                "stress_mode": active_stress if next_rem > 0 else None,
            }
        )

    tariff_mode = str(cfg.get("tariff_mode") or "BESCOM_TOD").upper()
    if tariff_mode == "DATASET_CSV":
        tariff_mode = "BESCOM_TOD"

    if req.tariff_inr is not None and active_stress != "tariff_spike":
        tariff_inr = float(req.tariff_inr)
        tariff_source = f"ESP32_{req.device_id}"
    else:
        tariff_inr, tariff_source = tariff_provider.get_tariff(
            mode=tariff_mode,
            csv_tariff=7.50,
            stress_mode=active_stress,
        )

    if tariff_source != cfg.get("tariff_source"):
        await db_manager.update_controller_config({"tariff_source": tariff_source})

    now_utc = datetime.now(timezone.utc)
    now_ist = now_utc.astimezone(IST_TZ)

    obs = build_observation(solar_kw, load_kw, soc, tariff_inr, now_ist.hour)
    model = models[controller]

    t_start = time.perf_counter()
    action, _ = model.predict(obs, deterministic=True)
    raw_kw = float(np.asarray(action).reshape(-1)[0]) * MAX_POWER_KW
    shield_res = apply_safety_shield(raw_kw, soc)
    latency_ms = (time.perf_counter() - t_start) * 1000.0

    if shield_enabled:
        actual_batt_kw = shield_res.safe_kw
        intervened = shield_res.intervened
        violation_reason = shield_res.violation_reason
    else:
        actual_batt_kw = max(-MAX_POWER_KW, min(MAX_POWER_KW, raw_kw))
        intervened = False
        violation_reason = "SHIELD_BYPASSED"

    net_grid_kw, step_cost_inr = compute_grid_and_cost(solar_kw, load_kw, actual_batt_kw, tariff_inr)

    rl_proposed_str = format_action_str(raw_kw)
    fallback_str = format_fallback_str(actual_batt_kw, intervened)
    executed_str = format_action_str(actual_batt_kw)

    telemetry_rec = {
        "time": now_utc,
        "solar_generation_kw": round(solar_kw, 3),
        "load_demand_kw": round(load_kw, 3),
        "battery_soc_percent": round(soc_pct, 2),
        "grid_tariff": round(tariff_inr, 3),
    }
    audit_rec = {
        "time": now_utc,
        "current_soc": round(soc_pct, 2),
        "rl_proposed_action": rl_proposed_str,
        "shield_intervention_flag": intervened,
        "shield_fallback_action": fallback_str,
        "executed_action": executed_str,
        "computation_latency_ms": round(latency_ms, 3),
        "violation_reason": violation_reason,
    }
    await db_manager.insert_tick(telemetry_rec, audit_rec)

    return {
        "device_id": req.device_id,
        "time": now_utc.isoformat(),
        "controller": controller,
        "shield_enabled": shield_enabled,
        "raw_batt_kw": round(raw_kw, 3),
        "executed_batt_kw": round(actual_batt_kw, 3),
        "intervened": intervened,
        "violation_reason": violation_reason,
        "rl_proposed_action": rl_proposed_str,
        "executed_action": executed_str,
        "net_grid_kw": round(net_grid_kw, 3),
        "tariff_inr": round(tariff_inr, 3),
        "tariff_source": tariff_source,
        "step_cost_inr": round(step_cost_inr, 2),
        "computation_latency_ms": round(latency_ms, 3),
    }


@app.get("/api/history")
async def get_history(telemetry_limit: int = 72, audit_limit: int = 50) -> Dict[str, Any]:
    """Query historical telemetry and audit log rows exclusively from TimescaleDB."""
    history = await db_manager.get_history(
        telemetry_limit=min(max(telemetry_limit, 1), 500),
        audit_limit=min(max(audit_limit, 1), 200),
    )
    metrics = await db_manager.get_metrics_sql()
    return {
        **history,
        "db_status": {
            "connected": True,
            "status_label": "DB CONNECTED",
            **metrics,
        },
    }


@app.get("/api/metrics")
async def get_metrics() -> Dict[str, Any]:
    """Compute all KPIs directly via PostgreSQL / TimescaleDB SQL queries."""
    cfg = await db_manager.get_controller_config()
    metrics = await db_manager.get_metrics_sql()
    return {
        "source": "timescaledb",
        "config": cfg,
        "metrics": metrics,
        "db_status": {
            "connected": True,
            "status_label": "DB CONNECTED",
            **metrics,
        },
    }


@app.get("/api/audit-logs")
async def get_audit_logs(limit: int = 50) -> Dict[str, Any]:
    rows = await db_manager.get_recent_audit_logs(limit=min(max(limit, 1), 200))
    return {
        "source": "timescaledb",
        "count": len(rows),
        "logs": rows,
    }


@app.get("/api/tariff/live")
async def get_tariff_live() -> Dict[str, Any]:
    """Return live/scheduled/cached/fallback tariff quote even when microgrid_telemetry has 0 rows."""
    cfg = await db_manager.get_controller_config()
    stress_mode = cfg.get("stress_mode")
    stress_rem = int(cfg.get("stress_remaining_hours") or 0)
    active_stress = stress_mode if (stress_mode and stress_rem > 0) else None
    quote = tariff_provider.resolve_quote(
        mode=str(cfg.get("tariff_mode") or "BESCOM_TOD"),
        stress_mode=active_stress,
    )
    return quote.to_dict()


@app.post("/api/tariff/refresh")
async def post_tariff_refresh() -> Dict[str, Any]:
    """Force-refresh active tariff provider and update controller_config tariff_source."""
    cfg = await db_manager.get_controller_config()
    stress_mode = cfg.get("stress_mode")
    stress_rem = int(cfg.get("stress_remaining_hours") or 0)
    active_stress = stress_mode if (stress_mode and stress_rem > 0) else None
    mode = str(cfg.get("tariff_mode") or "BESCOM_TOD")
    quote = tariff_provider.resolve_quote(
        mode=mode,
        stress_mode=active_stress,
        force_refresh=True,
    )
    _, src_label = tariff_provider.get_tariff(mode=mode, stress_mode=active_stress)
    if src_label != cfg.get("tariff_source"):
        await db_manager.update_controller_config({"tariff_source": src_label})
    return quote.to_dict()


@app.get("/api/tariff/sources")
async def get_tariff_sources() -> Dict[str, Any]:
    """List available tariff providers, verified URLs, auth requirements, and availability."""
    cfg = await db_manager.get_controller_config()
    return {
        "active_mode": cfg.get("tariff_mode", "BESCOM_TOD"),
        "active_source": cfg.get("tariff_source", "BESCOM_TOD_IST"),
        "sources": TariffProvider.list_sources(),
    }


@app.get("/api/tariff/history")
async def get_tariff_history(limit: int = 48) -> Dict[str, Any]:
    """Return recent tariff history from TimescaleDB (or provider quote history when DB is empty)."""
    db_rows = await db_manager.get_tariff_history(limit=min(max(limit, 1), 200))
    if db_rows:
        return {"source": "timescaledb", "history": db_rows}
    cached = tariff_provider.get_cached_history()
    if not cached:
        cfg = await db_manager.get_controller_config()
        tariff_provider.resolve_quote(mode=str(cfg.get("tariff_mode") or "BESCOM_TOD"))
        cached = tariff_provider.get_cached_history()
    return {"source": "tariff_provider_cache", "history": cached}


@app.post("/api/clear-history")
async def post_clear_history() -> Dict[str, Any]:
    """Truncate historical telemetry & audit logs in TimescaleDB and broadcast clean state."""
    metrics = await db_manager.clear_history_db()
    cfg = await db_manager.get_controller_config()
    payload = {
        "type": "state",
        "controller": cfg.get("controller", "SAC"),
        "shield_enabled": bool(cfg.get("shield_enabled", True)),
        "paused": bool(cfg.get("paused", False)),
        "speed": float(cfg.get("speed", 1.0)),
        "tariff_mode": cfg.get("tariff_mode", "BESCOM_TOD"),
        "tariff_source": cfg.get("tariff_source", "BESCOM_TOD_IST"),
        "active_stress": cfg.get("stress_mode"),
        "metrics": metrics,
        "db_status": {
            "connected": True,
            "status_label": "DB CONNECTED",
            **metrics,
        },
    }
    await broadcast_json(payload)
    return {"status": "cleared", **payload}


@app.post("/api/control")
async def post_control(req: ControlRequest) -> Dict[str, Any]:
    """Persist controller/shield/tariff/stress updates to `public.controller_config` in TimescaleDB."""
    updates: Dict[str, Any] = {}

    if req.controller is not None:
        ctrl = req.controller.upper()
        if ctrl not in ("SAC", "PPO"):
            raise HTTPException(status_code=400, detail="controller must be SAC or PPO")
        updates["controller"] = ctrl

    if req.shield_enabled is not None:
        updates["shield_enabled"] = req.shield_enabled

    if req.paused is not None:
        updates["paused"] = req.paused

    if req.speed is not None:
        if req.speed not in (0.25, 1.0, 5.0):
            raise HTTPException(status_code=400, detail="speed must be 0.25, 1, or 5")
        updates["speed"] = float(req.speed)

    if req.tariff_mode is not None:
        tm = req.tariff_mode.upper()
        if tm not in ("DATASET_CSV", "BESCOM_TOD", "LIVE_IEX"):
            raise HTTPException(status_code=400, detail="tariff_mode must be DATASET_CSV, BESCOM_TOD, or LIVE_IEX")
        _, resolved_src = tariff_provider.get_tariff(mode=tm)
        updates["tariff_mode"] = tm
        updates["tariff_source"] = resolved_src

    if req.action is not None:
        act = req.action.lower()
        if act == "reset":
            updates["target_index"] = 0
            updates["stress_mode"] = None
            updates["stress_remaining_hours"] = 0
        elif act == "jump_peak_summer":
            updates["target_index"] = 3240
            updates["stress_mode"] = None
            updates["stress_remaining_hours"] = 0
        elif act == "stress_cloud_drop":
            updates["stress_mode"] = "cloud_drop"
            updates["stress_remaining_hours"] = 8
        elif act == "stress_tariff_spike":
            updates["stress_mode"] = "tariff_spike"
            updates["stress_remaining_hours"] = 8
        elif act == "stress_load_surge":
            updates["stress_mode"] = "load_surge"
            updates["stress_remaining_hours"] = 8
        elif act == "clear_stress":
            updates["stress_mode"] = None
            updates["stress_remaining_hours"] = 0
        else:
            raise HTTPException(status_code=400, detail=f"Unknown action: {req.action}")

    cfg = await db_manager.update_controller_config(updates)
    metrics = await db_manager.get_metrics_sql()
    latest = await db_manager.get_latest_committed_frame()
    if latest:
        payload = build_db_frame_payload(latest, cfg, metrics)
        payload["type"] = "state"
        await broadcast_json(payload)
        return payload
    return {"type": "state", "config": cfg, "metrics": metrics}


if __name__ == "__main__":
    import uvicorn

    config = uvicorn.Config("backend.main:app", host="0.0.0.0", port=8000, reload=False)
    server = uvicorn.Server(config)
    if sys.platform == "win32":
        asyncio.run(
            server.serve(),
            loop_factory=lambda: asyncio.SelectorEventLoop(selectors.SelectSelector()),
        )
    else:
        asyncio.run(server.serve())
