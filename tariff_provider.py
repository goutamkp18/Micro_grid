"""
Production Dynamic Electricity Tariff Engine for Bengaluru Microgrid EMS.

Providers:
  1. BESCOM_TOD (Default): KERC FY 2024-25 HT-2(b) Commercial Time-of-Day schedule (IST).
  2. LIVE_IEX: Wholesale Market Clearing Price (MCP) from IEX RTM (via official APITokenNo
     when configured, or public snapshot probe with explicit LIVE / CACHED / FALLBACK status).
  3. DATASET_CSV: Historical evaluation dataset tariff compatibility (no background replay).
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
import urllib.request
from collections import deque
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any, Deque, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

logger = logging.getLogger("microgrid.tariff")

IST_TZ = ZoneInfo("Asia/Kolkata")
IEX_CACHE_TTL_SEC = float(os.getenv("IEX_CACHE_TTL_SEC", "300"))  # 5 minutes
IEX_TIMEOUT_SEC = float(os.getenv("IEX_TIMEOUT_SEC", "5.0"))
IEX_MAX_RETRIES = 2

BESCOM_SOURCE_URL = "https://bescom.karnataka.gov.in/"
KERC_EFFECTIVE_DATE = "2024-04-01"
DEFAULT_CONSUMER_CATEGORY = "HT-2(b) Commercial"

IEX_SNAPSHOT_URL = "https://www.iexindia.com/market-data/real-time-market/market-snapshot"
IEX_DSM_URL = "https://iexrtmprice.com/DSM_Data/"


@dataclass
class TariffQuote:
    price_inr_kwh: float
    provider: str
    status: str  # LIVE | CACHED | SCHEDULED | FALLBACK
    period: str  # Peak | Solar Off-Peak | Normal | Market Block | Stress Override
    next_change_ist: str
    consumer_category: str
    effective_date: str
    source_url: str
    last_updated_at: str
    is_stale: bool
    note: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def evaluate_bescom_tod(
    dt_ist: Optional[datetime] = None,
    consumer_category: str = DEFAULT_CONSUMER_CATEGORY,
) -> Tuple[float, str, str]:
    """
    Evaluate KERC FY 2024-25 BESCOM HT-2(b) Time-of-Day schedule in IST:
      - Morning Peak:   06:00–08:59 IST -> 9.50 INR/kWh (next change 09:00 IST)
      - Normal:         09:00–09:59 IST -> 7.50 INR/kWh (next change 10:00 IST)
      - Solar Off-Peak: 10:00–17:59 IST -> 5.80 INR/kWh (next change 18:00 IST)
      - Evening Peak:   18:00–21:59 IST -> 9.50 INR/kWh (next change 22:00 IST)
      - Normal (Night): 22:00–05:59 IST -> 7.50 INR/kWh (next change 06:00 IST)
    """
    now = dt_ist.astimezone(IST_TZ) if dt_ist else datetime.now(IST_TZ)
    h = now.hour

    if 6 <= h <= 8:
        return 9.50, "Peak", "09:00 IST"
    if h == 9:
        return 7.50, "Normal", "10:00 IST"
    if 10 <= h <= 17:
        return 5.80, "Solar Off-Peak", "18:00 IST"
    if 18 <= h <= 21:
        return 9.50, "Peak", "22:00 IST"
    return 7.50, "Normal", "06:00 IST"


def get_bescom_tod_tariff(now_ist: Optional[datetime] = None) -> float:
    price, _, _ = evaluate_bescom_tod(now_ist)
    return price


def _extract_mcp_inr_per_mwh(payload_text: str) -> Optional[float]:
    """Extract numeric MCP (INR/MWh) from JSON or HTML responses without fabricating values."""
    try:
        data = json.loads(payload_text)
        if isinstance(data, dict):
            for key in ("Price_Rs_MWh", "mcp", "MCP", "market_clearing_price", "price", "latest_mcp"):
                val = data.get(key)
                if isinstance(val, (int, float)) and val > 0:
                    return float(val)
            details = data.get("Delivery_Date_Details") or data.get("data")
            if isinstance(details, list) and details:
                last_item = details[-1]
                if isinstance(last_item, dict):
                    for key in ("Price_Rs_MWh", "mcp", "MCP", "market_clearing_price", "price"):
                        val = last_item.get(key)
                        if isinstance(val, (int, float)) and val > 0:
                            return float(val)
    except Exception:
        pass

    m = re.search(
        r'"?(?:Price_Rs_MWh|mcp|MCP|Market\s*Clearing\s*Price)"?\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)',
        payload_text,
    )
    if m:
        val = float(m.group(1))
        if val > 0:
            return val
    return None


def _next_15min_block_ist(now_ist: datetime) -> str:
    minute = now_ist.minute
    next_q = ((minute // 15) + 1) * 15
    if next_q >= 60:
        next_h = (now_ist.hour + 1) % 24
        return f"{next_h:02d}:00 IST"
    return f"{now_ist.hour:02d}:{next_q:02d} IST"


class TariffProvider:
    """
    Modular tariff service with TTL caching, retries, validation, stale detection,
    and automatic fallback to the KERC/BESCOM Time-of-Day schedule.
    """

    def __init__(self) -> None:
        self._iex_cached_price: Optional[float] = None
        self._iex_cached_at_mono: float = 0.0
        self._iex_cached_iso: Optional[str] = None
        self._iex_source_url: str = IEX_SNAPSHOT_URL
        self._history_buffer: Deque[Dict[str, Any]] = deque(maxlen=48)

    def _record_history(self, quote: TariffQuote) -> None:
        self._history_buffer.append(
            {
                "time": quote.last_updated_at,
                "price_inr_kwh": quote.price_inr_kwh,
                "provider": quote.provider,
                "status": quote.status,
                "period": quote.period,
            }
        )

    def get_cached_history(self) -> List[Dict[str, Any]]:
        return list(self._history_buffer)

    def _fetch_live_iex_kwh(self, force_refresh: bool = False) -> Tuple[Optional[float], str, str]:
        """
        Attempt to retrieve live IEX RTM MCP (INR/MWh -> INR/kWh).
        Returns (price_or_none, status ['LIVE'|'CACHED'|'FALLBACK'], source_url).
        """
        now_mono = time.monotonic()
        age = now_mono - self._iex_cached_at_mono
        if not force_refresh and self._iex_cached_price is not None and age < IEX_CACHE_TTL_SEC:
            return self._iex_cached_price, "CACHED", self._iex_source_url

        # 1. Official IEX Market Data API if subscriber token is configured in environment
        api_token = os.getenv("IEX_API_TOKEN", "").strip()
        api_url = os.getenv("IEX_API_URL", "https://www.iexindia.com/IEXPublish/api/IEXGetTradeData").strip()
        if api_token:
            today_str = datetime.now(IST_TZ).strftime("%d/%m/%Y")
            payload = json.dumps(
                {
                    "APITokenNo": api_token,
                    "Product_Code": 3,
                    "From_Date": today_str,
                    "From_Token": 1,
                    "To_Date": today_str,
                    "To_Token": 96,
                    "Date_Type": 2,
                }
            ).encode("utf-8")
            for _ in range(IEX_MAX_RETRIES):
                try:
                    req = urllib.request.Request(
                        api_url,
                        data=payload,
                        headers={"Content-Type": "application/json", "User-Agent": "Microgrid-EMS/3.0"},
                        method="POST",
                    )
                    with urllib.request.urlopen(req, timeout=IEX_TIMEOUT_SEC) as resp:
                        body = resp.read().decode("utf-8", errors="ignore")
                    mcp = _extract_mcp_inr_per_mwh(body)
                    if mcp is not None:
                        kwh = round(max(1.0, min(15.0, mcp / 1000.0)), 3)
                        self._iex_cached_price = kwh
                        self._iex_cached_at_mono = now_mono
                        self._iex_cached_iso = datetime.now(timezone.utc).isoformat()
                        self._iex_source_url = api_url
                        return kwh, "LIVE", api_url
                except Exception as exc:
                    logger.debug("IEX official API attempt failed: %s", exc)

        # 2. Public endpoint probe (custom env override or public IEX snapshot pages)
        probe_urls = [u for u in (os.getenv("IEX_RTM_ENDPOINT", "").strip(), IEX_DSM_URL, IEX_SNAPSHOT_URL) if u]
        for url in probe_urls:
            for _ in range(IEX_MAX_RETRIES):
                try:
                    req = urllib.request.Request(
                        url,
                        headers={"User-Agent": "Mozilla/5.0 Microgrid-EMS/3.0", "Accept": "application/json,text/html"},
                    )
                    with urllib.request.urlopen(req, timeout=IEX_TIMEOUT_SEC) as resp:
                        body = resp.read().decode("utf-8", errors="ignore")
                    mcp = _extract_mcp_inr_per_mwh(body)
                    if mcp is not None:
                        kwh = round(max(1.0, min(15.0, mcp / 1000.0)), 3)
                        self._iex_cached_price = kwh
                        self._iex_cached_at_mono = now_mono
                        self._iex_cached_iso = datetime.now(timezone.utc).isoformat()
                        self._iex_source_url = url
                        return kwh, "LIVE", url
                    break  # Reachable HTML SPA without machine-readable MCP; no need to retry same URL
                except Exception as exc:
                    logger.debug("IEX probe %s failed: %s", url, exc)

        return None, "FALLBACK", IEX_SNAPSHOT_URL

    def resolve_quote(
        self,
        mode: str = "BESCOM_TOD",
        csv_tariff: Optional[float] = None,
        stress_mode: Optional[str] = None,
        dt_utc: Optional[datetime] = None,
        force_refresh: bool = False,
    ) -> TariffQuote:
        """Resolve full TariffQuote with explicit status, period, next change, and freshness."""
        now_utc = dt_utc or datetime.now(timezone.utc)
        now_ist = now_utc.astimezone(IST_TZ)
        now_iso = now_utc.isoformat()

        if stress_mode == "tariff_spike":
            q = TariffQuote(
                price_inr_kwh=12.50,
                provider=(mode or "BESCOM_TOD").upper(),
                status="SCHEDULED",
                period="Stress Override",
                next_change_ist=_next_15min_block_ist(now_ist),
                consumer_category=DEFAULT_CONSUMER_CATEGORY,
                effective_date=KERC_EFFECTIVE_DATE,
                source_url=BESCOM_SOURCE_URL,
                last_updated_at=now_iso,
                is_stale=False,
                note="Manual tariff_spike stress override active (12.50 INR/kWh).",
            )
            self._record_history(q)
            return q

        norm_mode = (mode or "BESCOM_TOD").upper()

        if norm_mode == "LIVE_IEX":
            iex_price, status, src_url = self._fetch_live_iex_kwh(force_refresh=force_refresh)
            if iex_price is not None and status in ("LIVE", "CACHED"):
                age = time.monotonic() - self._iex_cached_at_mono
                q = TariffQuote(
                    price_inr_kwh=iex_price,
                    provider="LIVE_IEX",
                    status=status,
                    period="Market Block",
                    next_change_ist=_next_15min_block_ist(now_ist),
                    consumer_category="Wholesale RTM (MCP)",
                    effective_date=now_ist.strftime("%Y-%m-%d"),
                    source_url=src_url,
                    last_updated_at=self._iex_cached_iso or now_iso,
                    is_stale=age > IEX_CACHE_TTL_SEC,
                    note="Converted from IEX RTM Market Clearing Price (INR/MWh ÷ 1000).",
                )
                self._record_history(q)
                return q

            # Automatic fallback to BESCOM_TOD, explicitly marked FALLBACK
            tod_price, period, next_change = evaluate_bescom_tod(now_ist)
            q = TariffQuote(
                price_inr_kwh=tod_price,
                provider="LIVE_IEX",
                status="FALLBACK",
                period=period,
                next_change_ist=next_change,
                consumer_category=DEFAULT_CONSUMER_CATEGORY,
                effective_date=KERC_EFFECTIVE_DATE,
                source_url=BESCOM_SOURCE_URL,
                last_updated_at=now_iso,
                is_stale=True,
                note="IEX public RTM feed requires APITokenNo or client-side XHR; using BESCOM_TOD fallback.",
            )
            self._record_history(q)
            return q

        if norm_mode == "DATASET_CSV":
            price = float(csv_tariff) if csv_tariff is not None else get_bescom_tod_tariff(now_ist)
            _, period, next_change = evaluate_bescom_tod(now_ist)
            q = TariffQuote(
                price_inr_kwh=round(price, 3),
                provider="DATASET_CSV",
                status="SCHEDULED",
                period=period,
                next_change_ist=next_change,
                consumer_category="NSRDB 2020 Eval Tariff",
                effective_date="2020-01-01",
                source_url="local://nsrdb_bengaluru_eval_2020.csv",
                last_updated_at=now_iso,
                is_stale=False,
                note="Historical evaluation dataset compatibility mode.",
            )
            self._record_history(q)
            return q

        # Default: BESCOM_TOD
        tod_price, period, next_change = evaluate_bescom_tod(now_ist)
        q = TariffQuote(
            price_inr_kwh=tod_price,
            provider="BESCOM_TOD",
            status="SCHEDULED",
            period=period,
            next_change_ist=next_change,
            consumer_category=DEFAULT_CONSUMER_CATEGORY,
            effective_date=KERC_EFFECTIVE_DATE,
            source_url=BESCOM_SOURCE_URL,
            last_updated_at=now_iso,
            is_stale=False,
            note="KERC FY 2024-25 BESCOM HT-2(b) Commercial Time-of-Day schedule (IST).",
        )
        self._record_history(q)
        return q

    def get_tariff(
        self,
        mode: str,
        csv_tariff: float = 7.50,
        stress_mode: Optional[str] = None,
    ) -> Tuple[float, str]:
        """Compatibility helper returning (price_inr_kwh, source_label)."""
        quote = self.resolve_quote(mode=mode, csv_tariff=csv_tariff, stress_mode=stress_mode)
        if quote.status == "FALLBACK":
            return quote.price_inr_kwh, "BESCOM_TOD_FALLBACK"
        if quote.provider == "LIVE_IEX":
            return quote.price_inr_kwh, f"IEX_RTM_{quote.status}"
        if quote.provider == "DATASET_CSV":
            return quote.price_inr_kwh, "DATASET_CSV"
        if quote.period == "Stress Override":
            return quote.price_inr_kwh, "STRESS_SPIKE"
        return quote.price_inr_kwh, "BESCOM_TOD_IST"

    @staticmethod
    def list_sources() -> List[Dict[str, Any]]:
        has_iex_token = bool(os.getenv("IEX_API_TOKEN", "").strip())
        return [
            {
                "id": "BESCOM_TOD",
                "name": "KERC / BESCOM Time-of-Day (HT-2b)",
                "url": BESCOM_SOURCE_URL,
                "auth_required": False,
                "reachable": True,
                "availability": "AVAILABLE",
                "freshness": "Deterministic IST Schedule (FY 2024-25 Order)",
            },
            {
                "id": "LIVE_IEX",
                "name": "Indian Energy Exchange (IEX) RTM",
                "url": IEX_SNAPSHOT_URL,
                "auth_required": True,
                "reachable": True,
                "availability": "LIVE_WITH_TOKEN" if has_iex_token else "FALLBACK_TO_BESCOM",
                "freshness": "15-min RTM blocks (APITokenNo required for JSON API)",
            },
            {
                "id": "DATASET_CSV",
                "name": "Bengaluru NSRDB 2020 Evaluation CSV",
                "url": "local://nsrdb_bengaluru_eval_2020.csv",
                "auth_required": False,
                "reachable": True,
                "availability": "COMPATIBILITY_ONLY",
                "freshness": "Static 2020 hourly evaluation dataset",
            },
        ]
