# NutriCare — Child Malnutrition Screening & Case Management

A system for community screening and management of child acute malnutrition in
Rwanda. It combines a machine-learning **risk model** (triage prioritisation), a
deterministic **WHO/IMAM classifier** (SAM/MAM/…), and **AI care recommendations**
(Claude, with an offline-safe fallback). Staff use it via a **web app** or a
**USSD** feature-phone interface.

## Architecture

| Component | Folder | Stack | Port |
|-----------|--------|-------|------|
| Frontend | `frontend/` | React + Vite + Tailwind | 5173 |
| Backend API | `backend-express/` | Node/Express + MySQL + JWT | 4000 |
| ML / classification service | `service-fastapi/` | Python + FastAPI | 8000 |
| Database | `db/` | MySQL | 3306 |
| USSD | (in backend) | see [USSD.md](USSD.md) | — |

Data flow: **Frontend → Backend → FastAPI (predict / classify / recommend) → Backend → MySQL.**
USSD hits the same backend endpoint set.

## Prerequisites

- **Node.js** 18+ (works on 22)
- **Python** 3.10+
- **MySQL** 8+

---

## 1. Database

The database must be up first — the backend and USSD depend on it.

```bash
# Create the schema (creates the `nutricare` database and base tables)
mysql -u root -p < db/schema.sql

# Apply migrations, in order
mysql -u root -p nutricare < db/migration.sql                 # child name fields
mysql -u root -p nutricare < db/migration_case_outcomes.sql   # IMAM case outcomes
mysql -u root -p nutricare < db/migration_ussd.sql            # users.phone (USSD)
mysql -u root -p nutricare < db/migration_queue_status.sql    # triage queue state

# Seed reference data (districts + facilities) so users can sign up
mysql -u root -p nutricare < db/seed.sql
```

**First account:** users self-register in the web app (pending approval). To get
the first approver, create/activate a supervisor or admin directly:
```sql
UPDATE users SET status='active', role='admin' WHERE email='you@example.com';
```

---

## 2. ML service (`service-fastapi/`)

```bash
cd service-fastapi
pip install -r requirements.txt

# Create .env with your Anthropic key (for LLM recommendations).
# Optional — without it, recommendations use the deterministic fallback.
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env

# The trained risk model ships at model/stunting_model.joblib.
# To retrain from the survey data: python train_model.py RWKR81FL.DTA

uvicorn main:app --port 8000
```

Check: `curl -s -o /dev/null -w "%{http_code}\n" localhost:8000/docs` → `200`.

---

## 3. Backend API (`backend-express/`)

```bash
cd backend-express
npm install
```

Configure `backend-express/.env` (defaults shown; change DB creds + `JWT_SECRET`
for anything real):
```ini
PORT=4000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=nutricare
JWT_SECRET=change-me
JWT_EXPIRES_IN=8h
FASTAPI_URL=http://localhost:8000
```

Run it:
```bash
npm run dev      # auto-reload (or: npm start)
```

Check: `curl -s localhost:4000/health` → `{"status":"ok","db":"connected"}`.

---

## 4. Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173  (npm run build for production)
```

The API base URL is `http://localhost:4000/api` (in `src/api/client.js`). If you
deploy the backend elsewhere, update it there.

Open **http://localhost:5173**, sign up, and have a supervisor/admin approve the
account (or activate it via SQL as above).

---

## 5. USSD (`USSD.md`)

The USSD feature phone interface runs on the backend at `POST /api/ussd`. To test
it with a real virtual phone you expose the backend with a Cloudflare tunnel and
point Africa's Talking at it. Full instructions — tunnel, callback URL, sandbox
simulator, role behaviour, and troubleshooting — are in **[USSD.md](USSD.md)**.

Short version:
```powershell
# expose the backend (leave open); copy the printed URL + /api/ussd into Africa's Talking
& "C:\Users\YOGA\cloudflared\cloudflared.exe" tunnel --url http://localhost:4000
```

---

## Bring-up order (quick reference)

1. MySQL up + schema/migrations/seed applied
2. `service-fastapi` → `uvicorn main:app --port 8000`
3. `backend-express` → `npm run dev`
4. `frontend` → `npm run dev`
5. (optional) USSD tunnel + Africa's Talking — see [USSD.md](USSD.md)

## Notes

- **`service-fastapi/.env` is gitignored** — you must create it after cloning.
- **`backend-express/.env` is committed with a weak `JWT_SECRET`** — replace it
  before any real deployment.
