"""
TimescaleDB (PostgreSQL) async connection pool manager (`psycopg` v3 + `psycopg_pool`).
All dashboard queries (`history`, `metrics`, `ws/live`, `controller_config`) execute directly
against `public.microgrid_telemetry`, `public.action_audit_log`, and `public.controller_config`.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
import sys
from datetime import datetime
from typing import Any, Dict, List, Optional

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

load_dotenv()

logger = logging.getLogger("microgrid.db")

DEFAULT_DATABASE_URL = "postgresql://postgres:supersecret@localhost:5432/postgres"

_EXEC_KW_RE = re.compile(r"([+-]?\d+(?:\.\d+)?)\s*kW", re.IGNORECASE)


def parse_action_kw(action_str: Optional[str]) -> float:
    """Extract signed kW float from executed_action / rl_proposed_action (e.g. 'CHARGE +28.4 kW' -> 28.4)."""
    if not action_str:
        return 0.0
    m = _EXEC_KW_RE.search(action_str)
    if not m:
        return 0.0
    val = float(m.group(1))
    if "DISCHARGE" in action_str.upper() and val > 0.0:
        val = -val
    return val

SAFE_GUARD_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS public.microgrid_telemetry (
    time TIMESTAMPTZ NOT NULL,
    solar_generation_kw DOUBLE PRECISION,
    load_demand_kw DOUBLE PRECISION,
    battery_soc_percent DOUBLE PRECISION,
    grid_tariff DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS public.action_audit_log (
    time TIMESTAMPTZ NOT NULL,
    current_soc DOUBLE PRECISION,
    rl_proposed_action VARCHAR(50),
    shield_intervention_flag BOOLEAN,
    shield_fallback_action VARCHAR(50),
    executed_action VARCHAR(50),
    computation_latency_ms DOUBLE PRECISION,
    violation_reason VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS public.controller_config (
    id INTEGER PRIMARY KEY DEFAULT 1,
    controller VARCHAR(16) NOT NULL DEFAULT 'SAC',
    shield_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    paused BOOLEAN NOT NULL DEFAULT FALSE,
    speed DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    target_index INTEGER,
    stress_mode VARCHAR(32),
    stress_remaining_hours INTEGER NOT NULL DEFAULT 0,
    tariff_mode TEXT NOT NULL DEFAULT 'BESCOM_TOD',
    tariff_source TEXT NOT NULL DEFAULT 'BESCOM_TOD_IST',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.controller_config ADD COLUMN IF NOT EXISTS tariff_mode TEXT NOT NULL DEFAULT 'BESCOM_TOD';
ALTER TABLE public.controller_config ADD COLUMN IF NOT EXISTS tariff_source TEXT NOT NULL DEFAULT 'BESCOM_TOD_IST';

INSERT INTO public.controller_config (id, controller, shield_enabled, paused, speed, tariff_mode, tariff_source)
VALUES (1, 'SAC', TRUE, FALSE, 1.0, 'BESCOM_TOD', 'BESCOM_TOD_IST')
ON CONFLICT (id) DO NOTHING;
"""


class TimescaleDBManager:
    """Pure TimescaleDB async pool manager with zero in-memory simulation fallback."""

    def __init__(self, database_url: Optional[str] = None) -> None:
        self.database_url: str = database_url or os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)
        self.pool: Optional[AsyncConnectionPool] = None
        self.connected: bool = False
        self.last_error: Optional[str] = None

    async def connect_and_init(self) -> None:
        self.pool = AsyncConnectionPool(
            conninfo=self.database_url,
            min_size=1,
            max_size=8,
            open=False,
            kwargs={"autocommit": True, "connect_timeout": 5},
        )
        await self.pool.open(wait=True, timeout=5.0)
        async with self.pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(SAFE_GUARD_SCHEMA_SQL)
        self.connected = True
        self.last_error = None
        logger.info("TimescaleDB async pool connected and verified.")

    async def close(self) -> None:
        if self.pool is not None:
            await self.pool.close()
            self.pool = None
            self.connected = False

    def _require_pool(self) -> AsyncConnectionPool:
        if self.pool is None:
            raise RuntimeError("TimescaleDB pool is not initialized.")
        return self.pool

    async def get_controller_config(self) -> Dict[str, Any]:
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT controller, shield_enabled, paused, speed,
                           target_index, stress_mode, stress_remaining_hours,
                           tariff_mode, tariff_source, updated_at
                    FROM public.controller_config
                    WHERE id = 1
                    """
                )
                row = await cur.fetchone()
                if not row:
                    return {
                        "controller": "SAC",
                        "shield_enabled": True,
                        "paused": False,
                        "speed": 1.0,
                        "target_index": None,
                        "stress_mode": None,
                        "stress_remaining_hours": 0,
                        "tariff_mode": "DATASET_CSV",
                        "tariff_source": "DATASET_CSV",
                    }
                return {
                    **row,
                    "updated_at": row["updated_at"].isoformat() if isinstance(row["updated_at"], datetime) else str(row["updated_at"]),
                }

    async def update_controller_config(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        pool = self._require_pool()
        allowed = {
            "controller",
            "shield_enabled",
            "paused",
            "speed",
            "target_index",
            "stress_mode",
            "stress_remaining_hours",
            "tariff_mode",
            "tariff_source",
        }
        fields = {k: v for k, v in updates.items() if k in allowed}
        if fields:
            set_clauses = ", ".join(f"{k} = %({k})s" for k in fields)
            sql = f"UPDATE public.controller_config SET {set_clauses}, updated_at = NOW() WHERE id = 1"
            async with pool.connection() as conn:
                async with conn.cursor() as cur:
                    await cur.execute(sql, fields)
        return await self.get_controller_config()

    async def insert_tick(self, telemetry_rec: Dict[str, Any], audit_rec: Dict[str, Any]) -> None:
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    INSERT INTO public.microgrid_telemetry (
                        time, solar_generation_kw, load_demand_kw, battery_soc_percent, grid_tariff
                    ) VALUES (
                        %(time)s, %(solar_generation_kw)s, %(load_demand_kw)s,
                        %(battery_soc_percent)s, %(grid_tariff)s
                    )
                    """,
                    telemetry_rec,
                )
                await cur.execute(
                    """
                    INSERT INTO public.action_audit_log (
                        time, current_soc, rl_proposed_action, shield_intervention_flag,
                        shield_fallback_action, executed_action, computation_latency_ms, violation_reason
                    ) VALUES (
                        %(time)s, %(current_soc)s, %(rl_proposed_action)s, %(shield_intervention_flag)s,
                        %(shield_fallback_action)s, %(executed_action)s,
                        %(computation_latency_ms)s, %(violation_reason)s
                    )
                    """,
                    audit_rec,
                )

    async def get_history(self, telemetry_limit: int = 72, audit_limit: int = 50) -> Dict[str, Any]:
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT
                        t.time,
                        t.solar_generation_kw,
                        t.load_demand_kw,
                        t.battery_soc_percent,
                        t.grid_tariff,
                        a.rl_proposed_action,
                        a.shield_intervention_flag,
                        a.executed_action
                    FROM public.microgrid_telemetry t
                    LEFT JOIN LATERAL (
                        SELECT rl_proposed_action, shield_intervention_flag, executed_action
                        FROM public.action_audit_log a
                        WHERE a.time BETWEEN t.time - INTERVAL '2 seconds' AND t.time + INTERVAL '2 seconds'
                        ORDER BY ABS(EXTRACT(EPOCH FROM (a.time - t.time))) ASC
                        LIMIT 1
                    ) a ON TRUE
                    ORDER BY t.time DESC
                    LIMIT %s
                    """,
                    (telemetry_limit,),
                )
                t_rows = await cur.fetchall()
                t_rows.reverse()

                await cur.execute(
                    """
                    SELECT time, current_soc, rl_proposed_action, shield_intervention_flag,
                           shield_fallback_action, executed_action, computation_latency_ms, violation_reason
                    FROM public.action_audit_log
                    ORDER BY time DESC
                    LIMIT %s
                    """,
                    (audit_limit,),
                )
                a_rows = await cur.fetchall()

        enriched_telemetry: List[Dict[str, Any]] = []
        for r in t_rows:
            solar_kw = float(r.get("solar_generation_kw") or 0.0)
            load_kw = float(r.get("load_demand_kw") or 0.0)
            raw_kw = parse_action_kw(r.get("rl_proposed_action"))
            battery_kw = parse_action_kw(r.get("executed_action"))
            net_grid_kw = load_kw - solar_kw + battery_kw
            enriched_telemetry.append(
                {
                    **r,
                    "time": r["time"].isoformat() if isinstance(r["time"], datetime) else str(r["time"]),
                    "raw_batt_kw": round(raw_kw, 3),
                    "battery_kw": round(battery_kw, 3),
                    "net_grid_kw": round(net_grid_kw, 3),
                }
            )

        return {
            "source": "timescaledb",
            "telemetry": enriched_telemetry,
            "audit_logs": [
                {
                    **r,
                    "time": r["time"].isoformat() if isinstance(r["time"], datetime) else str(r["time"]),
                }
                for r in a_rows
            ],
        }

    async def get_latest_committed_frame(self) -> Optional[Dict[str, Any]]:
        """Query the latest committed row from microgrid_telemetry paired with action_audit_log."""
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT
                        t.time,
                        t.solar_generation_kw,
                        t.load_demand_kw,
                        t.battery_soc_percent,
                        t.grid_tariff,
                        a.current_soc,
                        a.rl_proposed_action,
                        a.shield_intervention_flag,
                        a.shield_fallback_action,
                        a.executed_action,
                        a.computation_latency_ms,
                        a.violation_reason
                    FROM public.microgrid_telemetry t
                    LEFT JOIN LATERAL (
                        SELECT current_soc, rl_proposed_action, shield_intervention_flag,
                               shield_fallback_action, executed_action, computation_latency_ms, violation_reason
                        FROM public.action_audit_log a
                        WHERE a.time BETWEEN t.time - INTERVAL '2 seconds' AND t.time + INTERVAL '2 seconds'
                        ORDER BY ABS(EXTRACT(EPOCH FROM (a.time - t.time))) ASC
                        LIMIT 1
                    ) a ON TRUE
                    ORDER BY t.time DESC
                    LIMIT 1
                    """
                )
                row = await cur.fetchone()
                if not row:
                    return None
                solar_kw = float(row.get("solar_generation_kw") or 0.0)
                load_kw = float(row.get("load_demand_kw") or 0.0)
                raw_kw = parse_action_kw(row.get("rl_proposed_action"))
                battery_kw = parse_action_kw(row.get("executed_action"))
                net_grid_kw = load_kw - solar_kw + battery_kw
                return {
                    **row,
                    "time": row["time"].isoformat() if isinstance(row["time"], datetime) else str(row["time"]),
                    "raw_batt_kw": round(raw_kw, 3),
                    "battery_kw": round(battery_kw, 3),
                    "net_grid_kw": round(net_grid_kw, 3),
                }

    async def get_metrics_sql(self) -> Dict[str, Any]:
        """Compute all KPIs directly in PostgreSQL / TimescaleDB via SQL aggregates."""
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    WITH paired AS (
                        SELECT
                            t.time,
                            t.solar_generation_kw,
                            t.load_demand_kw,
                            t.battery_soc_percent,
                            t.grid_tariff,
                            COALESCE(
                                NULLIF(substring(a.executed_action FROM '([+-]?[0-9]+\\.?[0-9]*)'), '')::DOUBLE PRECISION,
                                0.0
                            ) AS batt_kw
                        FROM public.microgrid_telemetry t
                        LEFT JOIN LATERAL (
                            SELECT executed_action
                            FROM public.action_audit_log a
                            WHERE a.time BETWEEN t.time - INTERVAL '2 seconds' AND t.time + INTERVAL '2 seconds'
                            ORDER BY ABS(EXTRACT(EPOCH FROM (a.time - t.time))) ASC
                            LIMIT 1
                        ) a ON TRUE
                    )
                    SELECT
                        COUNT(*) AS telemetry_rows,
                        COUNT(*) FILTER (WHERE battery_soc_percent < 20.0 OR battery_soc_percent > 90.0) AS total_violations,
                        COALESCE(SUM(
                            GREATEST(0.0, load_demand_kw - solar_generation_kw) * grid_tariff
                            - GREATEST(0.0, solar_generation_kw - load_demand_kw) * (grid_tariff * 0.5)
                        ), 0.0) AS baseline_cost_inr,
                        COALESCE(SUM(
                            GREATEST(0.0, load_demand_kw - solar_generation_kw + batt_kw) * grid_tariff
                            - GREATEST(0.0, -(load_demand_kw - solar_generation_kw + batt_kw)) * (grid_tariff * 0.5)
                        ), 0.0) AS cumulative_cost_inr,
                        (SELECT battery_soc_percent FROM public.microgrid_telemetry ORDER BY time DESC LIMIT 1) AS latest_soc_percent
                    FROM paired
                    """
                )
                t_agg = await cur.fetchone() or {}

                await cur.execute(
                    """
                    SELECT
                        COUNT(*) AS audit_rows,
                        COUNT(*) FILTER (WHERE shield_intervention_flag = TRUE) AS total_interventions,
                        COALESCE(AVG(computation_latency_ms), 0.0) AS avg_latency_ms,
                        (SELECT computation_latency_ms FROM public.action_audit_log ORDER BY time DESC LIMIT 1) AS last_latency_ms
                    FROM public.action_audit_log
                    """
                )
                a_agg = await cur.fetchone() or {}

        telemetry_rows = int(t_agg.get("telemetry_rows") or 0)
        total_violations = int(t_agg.get("total_violations") or 0)
        baseline_cost = float(t_agg.get("baseline_cost_inr") or 0.0)
        cumulative_cost = float(t_agg.get("cumulative_cost_inr") or 0.0)
        savings_pct = ((baseline_cost - cumulative_cost) / baseline_cost) * 100.0 if baseline_cost > 1.0 else 0.0
        compliance_pct = ((telemetry_rows - total_violations) / telemetry_rows) * 100.0 if telemetry_rows > 0 else 100.0
        latest_soc = float(t_agg.get("latest_soc_percent") or 0.0) if telemetry_rows > 0 else 0.0

        return {
            "telemetry_rows": telemetry_rows,
            "audit_rows": int(a_agg.get("audit_rows") or 0),
            "total_persisted_rows": telemetry_rows + int(a_agg.get("audit_rows") or 0),
            "total_violations": total_violations,
            "total_interventions": int(a_agg.get("total_interventions") or 0),
            "baseline_cost_inr": round(baseline_cost, 2),
            "cumulative_cost_inr": round(cumulative_cost, 2),
            "savings_pct": round(savings_pct, 2),
            "compliance_pct": round(compliance_pct, 2),
            "avg_latency_ms": round(float(a_agg.get("avg_latency_ms") or 0.0), 3),
            "last_latency_ms": round(float(a_agg.get("last_latency_ms") or 0.0), 3),
            "latest_soc_percent": round(latest_soc, 2),
        }

    async def clear_history_db(self) -> Dict[str, Any]:
        """Truncate historical rows from public.action_audit_log and public.microgrid_telemetry."""
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    "TRUNCATE TABLE public.action_audit_log, public.microgrid_telemetry;"
                )
        return await self.get_metrics_sql()

    async def get_recent_audit_logs(self, limit: int = 50) -> List[Dict[str, Any]]:
        history = await self.get_history(telemetry_limit=1, audit_limit=limit)
        return history["audit_logs"]

    async def get_tariff_history(self, limit: int = 48) -> List[Dict[str, Any]]:
        """Query recent tariff values from public.microgrid_telemetry."""
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT time, grid_tariff
                    FROM public.microgrid_telemetry
                    ORDER BY time DESC
                    LIMIT %s
                    """,
                    (limit,),
                )
                rows = await cur.fetchall()
                rows.reverse()
        return [
            {
                "time": r["time"].isoformat() if isinstance(r["time"], datetime) else str(r["time"]),
                "price_inr_kwh": float(r["grid_tariff"] or 0.0),
                "source": "timescaledb",
            }
            for r in rows
        ]
