# Microgrid RL Dispatch & Formal Safety Shield

Real-time full-stack Energy Management System (EMS) connecting pre-trained Stable-Baselines3 RL controllers (`SAC` and `PPO`), the 8,760-hour Bengaluru NSRDB 2020 evaluation dataset, a deterministic Formal Safety Shield, and existing PostgreSQL + TimescaleDB hypertables (`public.microgrid_telemetry` and `public.action_audit_log`) to a live SCADA web dashboard.

## Project Structure

- `physics.py` — Battery dynamics (`200 kWh`, `±50 kW`, `eta=0.95`), 6-feature observation builder, Formal Safety Shield (`[20%, 90%]` SoC envelope), grid cost formula, and automatic asset path resolver (`./`, `rl/`, `microgrid RL/`).
- `db.py` — `psycopg` v3 async connection pool (`psycopg_pool.AsyncConnectionPool`) targeting existing `public.microgrid_telemetry` and `public.action_audit_log` hypertables, with in-memory fallback buffer when offline.
- `backend/main.py` — FastAPI server with `WS /ws/live`, `GET /api/history`, `GET /api/metrics`, `GET /api/audit-logs`, `POST /api/control`, and full-year `SAC` vs `PPO` benchmark computation.
- `frontend/index.html` — Dark-mode SCADA dashboard (Tailwind CSS + Chart.js + Annotation plugin) served directly at `http://localhost:8000`.

## Quick Start

### 1. Install Python Dependencies
```powershell
pip install -r requirements.txt
```

### 2. Ensure TimescaleDB is Running
```powershell
docker start microgrid-db
```
*(Configure `DATABASE_URL` in `.env` — defaults to `postgresql://postgres:postgres@localhost:5432/postgres`. If TimescaleDB is temporarily unreachable, the app runs in `DB OFFLINE - BUFFERING` mode and auto-flushes once connected.)*

### 3. Start the FastAPI Backend & Dashboard
```powershell
python -m backend.main
# Or with uvicorn CLI on Windows:
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --loop none
```
Open **http://localhost:8000** in your browser.
