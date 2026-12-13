"""
Neon PostgreSQL async connection pool manager (`psycopg` v3 + `psycopg_pool`).
Queries the five existing Neon tables (`microgrid_telemetry`, `action_audit_log`,
`hardware_telemetry`, `relay_events`, `safety_events`) without modifying schemas
or inserting synthetic data.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
import sys
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

load_dotenv()

logger = logging.getLogger("microgrid.db")

_EXEC_KW_RE = re.compile(r"([+-]?\d+(?:\.\d+)?)\s*kW", re.IGNORECASE)


def parse_action_kw(action_str: Optional[str]) -> float:
    """Extract signed kW float from executed_action / rl_proposed_action."""
    if not action_str:
        return 0.0
    m = _EXEC_KW_RE.search(action_str)
    if not m:
        return 0.0
    val = float(m.group(1))
    if "DISCHARGE" in action_str.upper() and val > 0.0:
        val = -val
    return val


class NeonDBManager:
    """Neon PostgreSQL async pool manager with automatic reconnection and zero hardcoded credentials."""

    def __init__(self, database_url: Optional[str] = None) -> None:
        self.database_url: str = database_url or os.getenv("DATABASE_URL", "").strip()
        self.pool: Optional[AsyncConnectionPool] = None
        self.connected: bool = False
        self.last_error: Optional[str] = None
        self._last_reconnect_attempt: float = 0.0
        self._reconnect_interval_sec: float = 10.0

    async def connect(self) -> bool:
        """Initialize Neon AsyncConnectionPool with SSL and verify connectivity via SELECT 1."""
        if not self.database_url:
            self.connected = False
            self.last_error = "DATABASE_URL environment variable is not configured."
            logger.error("DATABASE_URL is not set; database connectivity disabled.")
            return False

        self._last_reconnect_attempt = time.monotonic()
        try:
            if self.pool is not None:
                try:
                    await self.pool.close()
                except Exception:
                    pass

            self.pool = AsyncConnectionPool(
                conninfo=self.database_url,
                min_size=1,
                max_size=5,
                max_idle=120,
                open=False,
                check=AsyncConnectionPool.check_connection,
                kwargs={"autocommit": True, "connect_timeout": 8},
            )
            await self.pool.open(wait=True, timeout=10.0)
            async with self.pool.connection() as conn:
                async with conn.cursor() as cur:
                    await cur.execute("SELECT 1")
            self.connected = True
            self.last_error = None
            logger.info("Neon PostgreSQL async pool connected.")
            return True
        except Exception as exc:
            self.connected = False
            self.last_error = type(exc).__name__
            if self.pool is not None:
                try:
                    await self.pool.close()
                except Exception:
                    pass
                self.pool = None
            logger.warning("Neon PostgreSQL connection failed (%s).", type(exc).__name__)
            return False

    async def close(self) -> None:
        if self.pool is not None:
            await self.pool.close()
            self.pool = None
            self.connected = False

    async def ensure_connected(self) -> bool:
        if self.connected and self.pool is not None:
            return True
        if (time.monotonic() - self._last_reconnect_attempt) >= self._reconnect_interval_sec:
            return await self.connect()
        return False

    async def health_check(self) -> Dict[str, Any]:
        """Execute a live SELECT 1 against Neon PostgreSQL and measure round-trip latency."""
        t0 = time.perf_counter()
        if not await self.ensure_connected() or self.pool is None:
            return {
                "connected": False,
                "provider": "neon_postgresql",
                "database": "neondb",
                "status_label": "DB OFFLINE",
                "latency_ms": None,
                "error": self.last_error or "Database unavailable",
            }
        try:
            async with self.pool.connection() as conn:
                async with conn.cursor() as cur:
                    await cur.execute("SELECT 1")
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            self.connected = True
            self.last_error = None
            return {
                "connected": True,
                "provider": "neon_postgresql",
                "database": "neondb",
                "status_label": "DB CONNECTED",
                "latency_ms": latency_ms,
                "error": None,
            }
        except Exception as exc:
            self.connected = False
            self.last_error = type(exc).__name__
            return {
                "connected": False,
                "provider": "neon_postgresql",
                "database": "neondb",
                "status_label": "DB OFFLINE",
                "latency_ms": None,
                "error": self.last_error,
            }

    def _require_pool(self) -> AsyncConnectionPool:
        if self.pool is None or not self.connected:
            raise RuntimeError("Neon PostgreSQL pool is not connected.")
        return self.pool

    async def insert_tick(self, telemetry_rec: Dict[str, Any], audit_rec: Dict[str, Any]) -> None:
        """Persist microgrid telemetry and RL/Shield audit decision inside a transaction."""
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.transaction():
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

    async def insert_hardware_telemetry(self, hw_rec: Dict[str, Any]) -> None:
        """Insert a validated ESP32 hardware telemetry record into public.hardware_telemetry."""
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    INSERT INTO public.hardware_telemetry (
                        time, device_id,
                        battery_voltage, battery_current_ma, battery_power_mw, battery_soc_percent, battery_ok,
                        solar_voltage, solar_current_ma, solar_power_mw, solar_ok,
                        load_voltage, load_current_ma, load_power_mw, load_power_w, load_energy_wh, load_ok,
                        commanded_source, active_source, switching, relay_enabled,
                        heartbeat_ok, relay_fault, command_armed, bench_test,
                        firmware, protocol_version, uptime_ms, raw_payload
                    ) VALUES (
                        %(time)s, %(device_id)s,
                        %(battery_voltage)s, %(battery_current_ma)s, %(battery_power_mw)s, %(battery_soc_percent)s, %(battery_ok)s,
                        %(solar_voltage)s, %(solar_current_ma)s, %(solar_power_mw)s, %(solar_ok)s,
                        %(load_voltage)s, %(load_current_ma)s, %(load_power_mw)s, %(load_power_w)s, %(load_energy_wh)s, %(load_ok)s,
                        %(commanded_source)s, %(active_source)s, %(switching)s, %(relay_enabled)s,
                        %(heartbeat_ok)s, %(relay_fault)s, %(command_armed)s, %(bench_test)s,
                        %(firmware)s, %(protocol_version)s, %(uptime_ms)s, %(raw_payload)s
                    )
                    """,
                    hw_rec,
                )

    async def get_history(self, telemetry_limit: int = 72, audit_limit: int = 50) -> Dict[str, Any]:
        """Query historical rows from microgrid_telemetry and action_audit_log."""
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
            solar_kw = float(r["solar_generation_kw"]) if r.get("solar_generation_kw") is not None else 0.0
            load_kw = float(r["load_demand_kw"]) if r.get("load_demand_kw") is not None else 0.0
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
            "source": "neon_postgresql",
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
                solar_kw = float(row["solar_generation_kw"]) if row.get("solar_generation_kw") is not None else 0.0
                load_kw = float(row["load_demand_kw"]) if row.get("load_demand_kw") is not None else 0.0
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
        """Compute all KPIs directly in Neon PostgreSQL via SQL aggregates."""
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

                await cur.execute(
                    """
                    SELECT
                        (SELECT COUNT(*) FROM public.hardware_telemetry) AS hw_rows,
                        (SELECT COUNT(*) FROM public.relay_events) AS relay_rows,
                        (SELECT COUNT(*) FROM public.safety_events) AS safety_rows
                    """
                )
                extra_agg = await cur.fetchone() or {}

        telemetry_rows = int(t_agg.get("telemetry_rows") or 0)
        audit_rows = int(a_agg.get("audit_rows") or 0)
        hw_rows = int(extra_agg.get("hw_rows") or 0)
        relay_rows = int(extra_agg.get("relay_rows") or 0)
        safety_rows = int(extra_agg.get("safety_rows") or 0)

        total_violations = int(t_agg.get("total_violations") or 0)
        baseline_cost = float(t_agg["baseline_cost_inr"]) if telemetry_rows > 0 and t_agg.get("baseline_cost_inr") is not None else None
        cumulative_cost = float(t_agg["cumulative_cost_inr"]) if telemetry_rows > 0 and t_agg.get("cumulative_cost_inr") is not None else None
        savings_pct = (
            round(((baseline_cost - cumulative_cost) / baseline_cost) * 100.0, 2)
            if (baseline_cost is not None and cumulative_cost is not None and baseline_cost > 1.0)
            else (0.0 if telemetry_rows > 0 else None)
        )
        compliance_pct = (
            round(((telemetry_rows - total_violations) / telemetry_rows) * 100.0, 2)
            if telemetry_rows > 0
            else None
        )
        latest_soc = (
            round(float(t_agg["latest_soc_percent"]), 2)
            if t_agg.get("latest_soc_percent") is not None
            else None
        )
        avg_latency = (
            round(float(a_agg["avg_latency_ms"]), 3)
            if audit_rows > 0 and a_agg.get("avg_latency_ms") is not None
            else None
        )
        last_latency = (
            round(float(a_agg["last_latency_ms"]), 3)
            if audit_rows > 0 and a_agg.get("last_latency_ms") is not None
            else None
        )

        return {
            "telemetry_rows": telemetry_rows,
            "audit_rows": audit_rows,
            "hardware_rows": hw_rows,
            "relay_event_rows": relay_rows,
            "safety_event_rows": safety_rows,
            "total_persisted_rows": telemetry_rows + audit_rows + hw_rows + relay_rows + safety_rows,
            "total_violations": total_violations,
            "total_interventions": int(a_agg.get("total_interventions") or 0),
            "baseline_cost_inr": round(baseline_cost, 2) if baseline_cost is not None else None,
            "cumulative_cost_inr": round(cumulative_cost, 2) if cumulative_cost is not None else None,
            "savings_pct": savings_pct,
            "compliance_pct": compliance_pct,
            "avg_latency_ms": avg_latency,
            "last_latency_ms": last_latency,
            "latest_soc_percent": latest_soc,
        }

    async def get_hardware_status(self, event_limit: int = 20) -> Dict[str, Any]:
        """Fetch latest hardware_telemetry, relay_events, and safety_events from Neon."""
        pool = self._require_pool()
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT
                        id, time, device_id,
                        battery_voltage, battery_current_ma, battery_power_mw, battery_soc_percent, battery_ok,
                        solar_voltage, solar_current_ma, solar_power_mw, solar_ok,
                        load_voltage, load_current_ma, load_power_mw, load_power_w, load_energy_wh, load_ok,
                        commanded_source, active_source, switching, relay_enabled,
                        heartbeat_ok, relay_fault, command_armed, bench_test,
                        firmware, protocol_version, uptime_ms
                    FROM public.hardware_telemetry
                    ORDER BY time DESC
                    LIMIT 1
                    """
                )
                latest_hw = await cur.fetchone()

                await cur.execute(
                    """
                    SELECT id, time, device_id, previous_source, commanded_source,
                           active_source, command_origin, switching_delay_ms, status, bench_test
                    FROM public.relay_events
                    ORDER BY time DESC
                    LIMIT %s
                    """,
                    (event_limit,),
                )
                relay_rows = await cur.fetchall()

                await cur.execute(
                    """
                    SELECT id, time, device_id, event_type, severity, description,
                           commanded_source, active_source, action_taken, resolved, bench_test
                    FROM public.safety_events
                    ORDER BY time DESC
                    LIMIT %s
                    """,
                    (event_limit,),
                )
                safety_rows = await cur.fetchall()

        online = False
        formatted_hw: Optional[Dict[str, Any]] = None
        if latest_hw:
            ts = latest_hw["time"]
            if isinstance(ts, datetime):
                age_sec = (datetime.now(timezone.utc) - ts.astimezone(timezone.utc)).total_seconds()
                online = age_sec <= 30.0 and bool(latest_hw.get("heartbeat_ok", True))
            formatted_hw = {
                **latest_hw,
                "time": ts.isoformat() if isinstance(ts, datetime) else str(ts),
            }

        return {
            "online": online,
            "status": "ONLINE" if online else ("OFFLINE" if formatted_hw else "AWAITING_TELEMETRY"),
            "latest": formatted_hw,
            "relay_events": [
                {
                    **r,
                    "time": r["time"].isoformat() if isinstance(r["time"], datetime) else str(r["time"]),
                }
                for r in relay_rows
            ],
            "safety_events": [
                {
                    **r,
                    "time": r["time"].isoformat() if isinstance(r["time"], datetime) else str(r["time"]),
                }
                for r in safety_rows
            ],
        }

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
                "source": "neon_postgresql",
            }
            for r in rows
        ]
