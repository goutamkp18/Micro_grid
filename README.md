# Micro_grid — SAC Microgrid Energy Management System with Formal Runtime Assurance

Real-time **Soft Actor-Critic (SAC)** microgrid energy dispatch and **Formal Runtime Safety Shield** application backed by **Neon cloud PostgreSQL**, **FastAPI**, and a **React + TypeScript + ECharts** SCADA dashboard.

## Architecture

- `physics.py` — Battery dynamics (`200 kWh`, `±50 kW`, `eta=0.95`), 6-feature observation builder, deterministic Formal Safety Shield (`[20%, 90%]` SoC envelope), and grid cost formula.
- `db.py` — `NeonDBManager` (`psycopg` v3 + `psycopg_pool.AsyncConnectionPool`) connecting over SSL to `neondb` (`microgrid_telemetry`, `action_audit_log`, `hardware_telemetry`, `relay_events`, `safety_events`).
- `tariff_provider.py` — Dynamic electricity tariff engine (`BESCOM_TOD`, `LIVE_IEX`, `DATASET_CSV`).
- `backend/main.py` — FastAPI server exposing `/api/health`, `/api/metrics`, `/api/history`, `/api/audit-logs`, `/api/hardware/latest`, `/api/hardware/telemetry`, `/api/tariff/*`, `/api/control`, and `WS /ws/live`.
- `frontend/` — Dark glassmorphism React + Vite + ECharts SCADA dashboard served at `http://localhost:8000`.

## Quick Start

### 1. Environment Configuration
Copy `.env.example` to `.env` and set your Neon `DATABASE_URL`.

### 2. Install & Build Frontend
```powershell
cd frontend
npm install
npm run build
```

### 3. Start Backend & Dashboard
```powershell
pip install -r requirements.txt
python -m backend.main
```
Open **http://localhost:8000** in your browser.
