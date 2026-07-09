# NutriCare USSD — Setup & Testing Guide

Field intake over a feature phone (no smartphone or data needed), via a USSD
gateway (Africa's Talking). Health staff dial a code and work through text menus.

---

## What it does

One endpoint, `POST /api/ussd`, with a menu **gated by role**:

| Role | Menu | Purpose |
|------|------|---------|
| **Triage clerk** | `1. Register & screen a child`  ·  `2. Returning child` | Background features → risk model → adds to the queue |
| **Health worker** | `1. Assess a child`  ·  `2. Follow up a child` | Measurements → WHO classification → recommendation; follow-ups can close a case on recovery |

- A clerk **cannot** reach assess/follow-up (enforced server-side, not just hidden).
- **Case IDs are auto-generated** (`2026-F{facility}-NNNN`); nobody types one in full.

### Returning child (`2` on the clerk menu)
A child already on file who comes back on a later visit is re-screened onto the queue
under their **existing case id**, instead of being registered again as a duplicate.

- The clerk types only the **numeric tail** of the case id (`42` for `2026-F1-0042`),
  then confirms the child shown (name, age, full case id) before continuing.
- Refused if the child's **latest case is still open** (`new`/`in_treatment`) — that
  belongs in the worker's follow-up flow — or if they are **already in the queue**.
- Age and the questions that can change (diarrhoea, fever, residence, mother's
  education, region) are re-asked; birth weight / size at birth are left for the
  model to median-fill, as when a clerk answers "unknown" at registration.
- Writes a fresh `waiting` row in `risk_predictions` against the same `case_id` and
  refreshes `children.age_months`. Earlier assessments are left untouched, so the
  child's history stays intact and the next assessment opens a new episode.
- **Recommendations over USSD are always the deterministic fallback** (no LLM latency, fits the screen). The full four-part guidance is saved and shows on the web app.
- **Pickers are paginated** — 4 per page. Assess: `99` Next, `98` Back, `0` walk-in. Follow-up: `99` Next, `0` Back.

### How a user is identified
The gateway sends only the caller's phone number. It's matched to a `users` row
by `phone` (E.164, e.g. `+250788123456`). The user must be `status = 'active'`
and a `triage_clerk` or `health_worker` with a `facility_id`. Phone is captured
at signup and normalised to `+250…`.

---

## Prerequisites (run order)

1. **MySQL** running, with the USSD migration applied:
   ```bash
   mysql -u root nutricare < db/migration_ussd.sql   # adds users.phone (run once)
   ```
2. **FastAPI** (classification + risk model), port 8000:
   ```bash
   cd service-fastapi
   uvicorn main:app --port 8000
   ```
3. **Backend** (Express), port 4000:
   ```bash
   cd backend-express
   npm run dev
   ```

Quick health checks:
```bash
curl -s localhost:4000/health          # {"status":"ok","db":"connected"}
curl -s -o /dev/null -w "%{http_code}\n" localhost:8000/docs   # 200
```

A user needs a phone on file to use USSD. Set one on an existing user with:
```sql
UPDATE users SET phone = '+250788123456' WHERE email = 'clerk@test.rw';
```

---

## Exposing the backend with a Cloudflare tunnel

USSD needs the gateway to reach your backend over the internet. `cloudflared`
gives a temporary public URL to `localhost:4000` with no account.

Binary location (already downloaded): `C:\Users\YOGA\cloudflared\cloudflared.exe`

Start the tunnel (PowerShell) and **leave the window open**:
```powershell
& "C:\Users\YOGA\cloudflared\cloudflared.exe" tunnel --url http://localhost:4000
```

It prints a URL inside a box:
```
https://<random-words>.trycloudflare.com
```
Your USSD callback URL is that **+ `/api/ussd`**:
```
https://<random-words>.trycloudflare.com/api/ussd
```

> ⚠️ The random subdomain **changes every restart**, so you must re-paste the
> callback into Africa's Talking each time. To get a permanent URL, use an
> **ngrok free static domain** or a **Cloudflare named tunnel** (needs an account).

---

## Africa's Talking sandbox + virtual phone

1. Sign up at **account.africastalking.com**, open the **sandbox** app (not Live).
2. **USSD → Create Channel**: pick a channel number (e.g. `5640`) → it gives you a
   dial code like `*384*5640#`. Set the **Callback URL** to your tunnel URL + `/api/ussd`. Save.
3. **Launch Simulator**: set the phone number to a registered user's number
   (e.g. `+250788000002`), then dial the code.

You should see:
```
NutriCare field intake
1. Register & screen a child
```

### Troubleshooting
- **"You have reached Africa's Talking USSD services"** → AT didn't call your
  callback. Check the callback URL is saved on the exact channel you dialed and
  includes `/api/ussd`; confirm you dialed the full `*384*<channel>#`.
- **"This number is not registered"** → the simulator's number has no matching
  `active` user with a `phone`. Fix the number or set `users.phone`.
- Confirm the tunnel is reaching you: `cloudflared` counts requests at
  `http://127.0.0.1:20241/metrics` (grep `cloudflared_tunnel_total_requests`).

---

## Test users

| Role | Phone | Facility | Email |
|------|-------|----------|-------|
| Triage clerk | `+250788000002` | 1 | clerk@test.rw |
| Health worker | `+250788000001` | 1 | worker@test.rw |

Both are facility 1, so a case registered by the clerk appears in the worker's
queue — a good end-to-end hand-off test.

---

## Going live (later)

A real dial-in code needs a production USSD shortcode (application with Africa's
Talking + the telco). Costs: shortcode rental + per-session fees. For a health
service, arrange a **zero-rated** code so the worker pays nothing. The backend
must then be permanently reachable (a deployment), not a temporary tunnel.

---

## Key files

| File | Purpose |
|------|---------|
| `backend-express/src/controllers/ussd.controller.js` | All USSD logic (menus, flows, pagination) |
| `backend-express/src/routes/ussd.routes.js` | `POST /api/ussd` (form-encoded, no JWT) |
| `service-fastapi/main.py` | `/predict`, `/classify`, `/recommend` (`prefer_fallback` for USSD) |
| `db/migration_ussd.sql` | Adds `users.phone` |
