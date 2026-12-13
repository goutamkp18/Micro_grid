"""
Neon PostgreSQL + FastAPI backend for the Microgrid RL Dispatch & Formal Safety Shield.
Connects to Neon cloud PostgreSQL (`neondb`) over SSL, preserves the SAC model
and Formal Safety Shield, and exposes hardware, relay, safety, tariff, and WebSocket APIs.
"""

from __future__ import annotations

import asyncio
import logging
import math
import os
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
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from stable_baselines3 import SAC

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from db import NeonDBManager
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
    battery_soc_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    tariff_inr: Optional[float] = Field(default=None, ge=0.0, le=100.0)


# In-memory runtime controller configuration (avoids creating extra tables in Neon)
runtime_config: Dict[str, Any] = {
    "controller": "SAC",
    "shield_enabled": True,
    "paused": False,
    "speed": 1.0,
    "stress_mode": None,
    "stress_remaining_hours": 0,
    "tariff_mode": "BESCOM_TOD",
    "tariff_source": "BESCOM_TOD_IST",
}

db_manager = NeonDBManager()
tariff_provider = TariffProvider()
sac_model: Optional[SAC] = None
active_clients: Set[WebSocket] = set()
poll_task: Optional[asyncio.Task[Any]] = None


def empty_metrics() -> Dict[str, Any]:
    return {
        "telemetry_rows": 0,
        "audit_rows": 0,
        "hardware_rows": 0,
        "relay_event_rows": 0,
        "safety_event_rows": 0,
        "total_persisted_rows": 0,
        "total_violations": 0,
        "total_interventions": 0,
        "baseline_cost_inr": None,
        "cumulative_cost_inr": None,
        "savings_pct": None,
        "compliance_pct": None,
        "avg_latency_ms": None,
        "last_latency_ms": None,
        "latest_soc_percent": None,
    }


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
    row: Optional[Dict[str, Any]],
    cfg: Dict[str, Any],
    metrics: Dict[str, Any],
    db_connected: bool = True,
    hardware_status: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    if row is None:
        return {
            "type": "state",
            "time": None,
            "controller": cfg.get("controller", "SAC"),
            "shield_enabled": bool(cfg.get("shield_enabled", True)),
            "paused": bool(cfg.get("paused", False)),
            "speed": float(cfg.get("speed", 1.0)),
            "tariff_mode": cfg.get("tariff_mode", "BESCOM_TOD"),
            "tariff_source": cfg.get("tariff_source", "BESCOM_TOD_IST"),
            "active_stress": cfg.get("stress_mode"),
            "has_telemetry": False,
            "solar_kw": None,
            "load_kw": None,
            "tariff_inr": None,
            "raw_batt_kw": None,
            "battery_kw": None,
            "safe_batt_kw": None,
            "net_grid_kw": None,
            "grid_kw": None,
            "soc_pct": None,
            "intervened": False,
            "violation_reason": "",
            "rl_proposed_action": None,
            "shield_fallback_action": None,
            "executed_action": None,
            "computation_latency_ms": None,
            "metrics": metrics,
            "hardware": hardware_status,
            "db_status": {
                "connected": db_connected,
                "status_label": "DB CONNECTED" if db_connected else "DB OFFLINE",
                **metrics,
            },
        }

    solar_kw = float(row["solar_generation_kw"]) if row.get("solar_generation_kw") is not None else 0.0
    load_kw = float(row["load_demand_kw"]) if row.get("load_demand_kw") is not None else 0.0
    tariff = float(row["grid_tariff"]) if row.get("grid_tariff") is not None else 0.0
    soc_pct = float(row["battery_soc_percent"]) if row.get("battery_soc_percent") is not None else None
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
        "has_telemetry": True,
        "solar_kw": round(solar_kw, 3),
        "load_kw": round(load_kw, 3),
        "tariff_inr": round(tariff, 3),
        "raw_batt_kw": round(raw_kw, 3),
        "battery_kw": round(battery_kw, 3),
        "safe_batt_kw": round(battery_kw, 3),
        "net_grid_kw": round(net_grid_kw, 3),
        "grid_kw": round(net_grid_kw, 3),
        "soc_pct": round(soc_pct, 2) if soc_pct is not None else None,
        "intervened": bool(row.get("shield_intervention_flag", False)),
        "violation_reason": row.get("violation_reason") or "",
        "rl_proposed_action": row.get("rl_proposed_action"),
        "shield_fallback_action": row.get("shield_fallback_action") or "",
        "executed_action": row.get("executed_action"),
        "computation_latency_ms": float(row["computation_latency_ms"]) if row.get("computation_latency_ms") is not None else None,
        "metrics": metrics,
        "hardware": hardware_status,
        "db_status": {
            "connected": db_connected,
            "status_label": "DB CONNECTED" if db_connected else "DB OFFLINE",
            **metrics,
        },
    }


async def db_poll_loop() -> None:
    """Poll Neon PostgreSQL for newly committed telemetry/hardware rows and broadcast over WS /ws/live."""
    last_seen_time: Optional[str] = None
    last_seen_hw_time: Optional[str] = None
    while True:
        try:
            if active_clients and await db_manager.ensure_connected():
                latest = await db_manager.get_latest_committed_frame()
                hw = await db_manager.get_hardware_status()
                hw_time = hw["latest"]["time"] if hw.get("latest") else None
                tel_time = latest["time"] if latest else None

                if (tel_time and tel_time != last_seen_time) or (hw_time and hw_time != last_seen_hw_time):
                    last_seen_time = tel_time
                    last_seen_hw_time = hw_time
                    metrics = await db_manager.get_metrics_sql()
                    payload = build_db_frame_payload(latest, runtime_config, metrics, True, hw)
                    await broadcast_json(payload)
            await asyncio.sleep(1.0)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("DB poll cycle skipped (%s)", type(exc).__name__)
            await asyncio.sleep(2.0)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global poll_task, sac_model
    await db_manager.connect()

    sac_path = resolve_asset("sac_nsrdb_microgrid.zip")
    logger.info("Loading SAC model...")
    sac_model = SAC.load(str(sac_path), device="cpu")
    logger.info("SAC model loaded. Automatic seeding disabled.")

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
    title="Microgrid RL Dispatch & Formal Safety Shield (Neon PostgreSQL)",
    version="3.1.0",
    lifespan=lifespan,
)

allowed_origins_raw = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:8000,http://127.0.0.1:8000,http://localhost:5173",
)
allowed_origins = [o.strip() for o in allowed_origins_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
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


@app.get("/api/health")
async def get_health() -> JSONResponse:
    """Verify actual Neon PostgreSQL connectivity without exposing credentials."""
    status = await db_manager.health_check()
    code = 200 if status["connected"] else 503
    return JSONResponse(status_code=code, content=status)


@app.websocket("/ws/live")
async def websocket_live(ws: WebSocket) -> None:
    await ws.accept()
    active_clients.add(ws)
    try:
        if await db_manager.ensure_connected():
            latest = await db_manager.get_latest_committed_frame()
            metrics = await db_manager.get_metrics_sql()
            hw = await db_manager.get_hardware_status()
            payload = build_db_frame_payload(latest, runtime_config, metrics, True, hw)
        else:
            payload = build_db_frame_payload(None, runtime_config, empty_metrics(), False, None)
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


@app.get("/api/hardware/latest")
async def get_hardware_latest() -> Dict[str, Any]:
    """Return latest hardware_telemetry, relay_events, and safety_events from Neon."""
    if not await db_manager.ensure_connected():
        return {
            "db_connected": False,
            "online": False,
            "status": "DB_UNAVAILABLE",
            "latest": None,
            "relay_events": [],
            "safety_events": [],
        }
    hw = await db_manager.get_hardware_status()
    return {"db_connected": True, **hw}


@app.post("/api/hardware/telemetry")
async def ingest_hardware_telemetry(req: HardwareTelemetryRequest) -> Dict[str, Any]:
    """
    Validate and persist live hardware telemetry.
    Never feeds missing or invalid measurements into SAC and never automatically energizes physical relays.
    """
    if not (math.isfinite(req.solar_kw) and math.isfinite(req.load_kw)):
        raise HTTPException(status_code=422, detail="solar_kw and load_kw must be finite numbers")

    if not await db_manager.ensure_connected():
        raise HTTPException(status_code=503, detail="Neon PostgreSQL database is currently unavailable")

    if req.battery_soc_pct is None or not math.isfinite(req.battery_soc_pct):
        raise HTTPException(
            status_code=422,
            detail="battery_soc_pct is unknown/invalid; SAC inference skipped to protect safety.",
        )

    if sac_model is None:
        raise HTTPException(status_code=503, detail="SAC model not initialized yet")

    controller = "SAC"
    shield_enabled = bool(runtime_config.get("shield_enabled", True))

    solar_kw = float(req.solar_kw)
    load_kw = float(req.load_kw)
    soc_pct = float(req.battery_soc_pct)
    soc = max(0.0, min(1.0, soc_pct / 100.0))

    stress_mode = runtime_config.get("stress_mode")
    stress_rem = int(runtime_config.get("stress_remaining_hours") or 0)
    active_stress = stress_mode if (stress_mode and stress_rem > 0) else None
    if active_stress:
        if active_stress == "cloud_drop":
            solar_kw *= 0.12
        elif active_stress == "load_surge":
            load_kw *= 1.55
        runtime_config["stress_remaining_hours"] = stress_rem - 1
        if runtime_config["stress_remaining_hours"] <= 0:
            runtime_config["stress_mode"] = None

    tariff_mode = str(runtime_config.get("tariff_mode") or "BESCOM_TOD").upper()
    if req.tariff_inr is not None and active_stress != "tariff_spike":
        tariff_inr = float(req.tariff_inr)
        tariff_source = f"ESP32_{req.device_id}"
    else:
        tariff_inr, tariff_source = tariff_provider.get_tariff(
            mode=tariff_mode,
            csv_tariff=7.50,
            stress_mode=active_stress,
        )
    runtime_config["tariff_source"] = tariff_source

    now_utc = datetime.now(timezone.utc)
    now_ist = now_utc.astimezone(IST_TZ)
    obs = build_observation(solar_kw, load_kw, soc, tariff_inr, now_ist.hour)

    t_start = time.perf_counter()
    action, _ = sac_model.predict(obs, deterministic=True)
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
    """Query historical telemetry and audit log rows exclusively from Neon PostgreSQL."""
    if not await db_manager.ensure_connected():
        m = empty_metrics()
        return {
            "source": "neon_postgresql",
            "telemetry": [],
            "audit_logs": [],
            "db_status": {"connected": False, "status_label": "DB OFFLINE", **m},
        }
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
    """Compute all KPIs directly via Neon PostgreSQL SQL queries."""
    if not await db_manager.ensure_connected():
        m = empty_metrics()
        return {
            "source": "neon_postgresql",
            "config": runtime_config,
            "metrics": m,
            "db_status": {"connected": False, "status_label": "DB OFFLINE", **m},
        }
    metrics = await db_manager.get_metrics_sql()
    return {
        "source": "neon_postgresql",
        "config": runtime_config,
        "metrics": metrics,
        "db_status": {
            "connected": True,
            "status_label": "DB CONNECTED",
            **metrics,
        },
    }


@app.get("/api/audit-logs")
async def get_audit_logs(limit: int = 50) -> Dict[str, Any]:
    if not await db_manager.ensure_connected():
        return {"source": "neon_postgresql", "count": 0, "logs": []}
    rows = await db_manager.get_recent_audit_logs(limit=min(max(limit, 1), 200))
    return {
        "source": "neon_postgresql",
        "count": len(rows),
        "logs": rows,
    }


@app.get("/api/tariff/live")
async def get_tariff_live() -> Dict[str, Any]:
    """Return live/scheduled/cached/fallback tariff quote even when tables have 0 rows."""
    stress_mode = runtime_config.get("stress_mode")
    stress_rem = int(runtime_config.get("stress_remaining_hours") or 0)
    active_stress = stress_mode if (stress_mode and stress_rem > 0) else None
    quote = tariff_provider.resolve_quote(
        mode=str(runtime_config.get("tariff_mode") or "BESCOM_TOD"),
        stress_mode=active_stress,
    )
    return quote.to_dict()


@app.post("/api/tariff/refresh")
async def post_tariff_refresh() -> Dict[str, Any]:
    stress_mode = runtime_config.get("stress_mode")
    stress_rem = int(runtime_config.get("stress_remaining_hours") or 0)
    active_stress = stress_mode if (stress_mode and stress_rem > 0) else None
    mode = str(runtime_config.get("tariff_mode") or "BESCOM_TOD")
    quote = tariff_provider.resolve_quote(mode=mode, stress_mode=active_stress, force_refresh=True)
    _, src_label = tariff_provider.get_tariff(mode=mode, stress_mode=active_stress)
    runtime_config["tariff_source"] = src_label
    return quote.to_dict()


@app.get("/api/tariff/sources")
async def get_tariff_sources() -> Dict[str, Any]:
    return {
        "active_mode": runtime_config.get("tariff_mode", "BESCOM_TOD"),
        "active_source": runtime_config.get("tariff_source", "BESCOM_TOD_IST"),
        "sources": TariffProvider.list_sources(),
    }


@app.get("/api/tariff/history")
async def get_tariff_history(limit: int = 48) -> Dict[str, Any]:
    if await db_manager.ensure_connected():
        db_rows = await db_manager.get_tariff_history(limit=min(max(limit, 1), 200))
        if db_rows:
            return {"source": "neon_postgresql", "history": db_rows}
    cached = tariff_provider.get_cached_history()
    if not cached:
        tariff_provider.resolve_quote(mode=str(runtime_config.get("tariff_mode") or "BESCOM_TOD"))
        cached = tariff_provider.get_cached_history()
    return {"source": "tariff_provider_cache", "history": cached}


@app.post("/api/control")
async def post_control(req: ControlRequest) -> Dict[str, Any]:
    """Update runtime controller/shield/tariff/stress settings without altering Neon schemas."""
    if req.controller is not None:
        ctrl = req.controller.upper()
        if ctrl != "SAC":
            raise HTTPException(status_code=400, detail="Only SAC controller is supported")
        runtime_config["controller"] = "SAC"

    if req.shield_enabled is not None:
        runtime_config["shield_enabled"] = req.shield_enabled

    if req.paused is not None:
        runtime_config["paused"] = req.paused

    if req.speed is not None:
        if req.speed not in (0.25, 1.0, 5.0):
            raise HTTPException(status_code=400, detail="speed must be 0.25, 1, or 5")
        runtime_config["speed"] = float(req.speed)

    if req.tariff_mode is not None:
        tm = req.tariff_mode.upper()
        if tm not in ("DATASET_CSV", "BESCOM_TOD", "LIVE_IEX"):
            raise HTTPException(status_code=400, detail="tariff_mode must be DATASET_CSV, BESCOM_TOD, or LIVE_IEX")
        _, resolved_src = tariff_provider.get_tariff(mode=tm)
        runtime_config["tariff_mode"] = tm
        runtime_config["tariff_source"] = resolved_src

    if req.action is not None:
        act = req.action.lower()
        if act == "stress_cloud_drop":
            runtime_config["stress_mode"] = "cloud_drop"
            runtime_config["stress_remaining_hours"] = 8
        elif act == "stress_tariff_spike":
            runtime_config["stress_mode"] = "tariff_spike"
            runtime_config["stress_remaining_hours"] = 8
        elif act == "stress_load_surge":
            runtime_config["stress_mode"] = "load_surge"
            runtime_config["stress_remaining_hours"] = 8
        elif act == "clear_stress":
            runtime_config["stress_mode"] = None
            runtime_config["stress_remaining_hours"] = 0
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported action: {req.action}")

    db_ok = await db_manager.ensure_connected()
    if db_ok:
        metrics = await db_manager.get_metrics_sql()
        latest = await db_manager.get_latest_committed_frame()
        hw = await db_manager.get_hardware_status()
        payload = build_db_frame_payload(latest, runtime_config, metrics, True, hw)
    else:
        payload = build_db_frame_payload(None, runtime_config, empty_metrics(), False, None)
    payload["type"] = "state"
    await broadcast_json(payload)
    return payload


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
