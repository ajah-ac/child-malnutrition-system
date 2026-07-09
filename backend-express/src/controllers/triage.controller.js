// PRIVACY RULE: child names (first_name, last_name) are part of the
// care interface ONLY. They must not appear in:
//   - exports (CSV, Excel, PDF) — see dashboard.controller.js
//   - AI service calls (predict, recommend) — see the fetch() body below
//   - surveillance dashboard aggregates
// If you add a new endpoint that returns child data, decide explicitly
// whether names belong, and document the choice.

import pool from "../config/db.js";

const FASTAPI_URL = process.env.FASTAPI_URL || "http://127.0.0.1:8000";

// How long a queue entry stays "live" before it's considered expired (hours)
const QUEUE_TTL_HOURS = 24;

// Triage clerk registers an arriving child with background features.
export async function intake(req, res) {
  const {
    case_id, first_name, last_name, age_months, sex,
    birth_order, birth_interval, mother_educ, wealth,
    urban, diarrhea, fever, region,
    birth_weight, size_at_birth,
  } = req.body;
  const facility_id = req.user.facility_id;

  if (!case_id || age_months == null || !sex) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO children (case_id, first_name, last_name, age_months, sex, facility_id)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         first_name = COALESCE(VALUES(first_name), first_name),
         last_name  = COALESCE(VALUES(last_name),  last_name),
         age_months = VALUES(age_months)`,
      [case_id, first_name || null, last_name || null, age_months, sex, facility_id]
    );

    // PRIVACY: names are deliberately NOT included in this payload.
    const aiResp = await fetch(`${FASTAPI_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        age_months: Number(age_months),
        sex: sex === "male" ? 1 : 0,
        birth_order: Number(birth_order ?? 1),
        birth_interval: Number(birth_interval ?? 24),
        mother_educ: Number(mother_educ ?? 0),
        wealth: Number(wealth ?? 3),
        urban: Number(urban ?? 0),
        diarrhea: Number(diarrhea ?? 0),
        fever: Number(fever ?? 0),
        region: Number(region ?? 1),
        // unknown at intake -> null; the model median-fills these
        birth_weight: birth_weight != null && birth_weight !== "" ? Number(birth_weight) : null,
        size_at_birth: size_at_birth != null && size_at_birth !== "" ? Number(size_at_birth) : null,
      }),
    });
    if (!aiResp.ok) throw new Error(`FastAPI /predict error: ${aiResp.status}`);
    const risk = await aiResp.json();

    // New prediction starts as 'waiting'
    await conn.query(
      `INSERT INTO risk_predictions (case_id, risk_score, priority_level, queue_status, model_version)
       VALUES (?, ?, ?, 'waiting', ?)`,
      [case_id, risk.risk_score, risk.priority_level, risk.model_version]
    );

    await conn.commit();
    res.status(201).json({
      case_id,
      first_name: first_name || null,
      last_name: last_name || null,
      ...risk,
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Intake failed: " + err.message });
  } finally {
    conn.release();
  }
}

// Priority queue: latest 'waiting' prediction per child, within the TTL window,
// not yet assessed, scoped to facility, ordered high-risk first.
// "Not yet assessed" is relative to the waiting prediction, not the child's whole
// history, so a returning child re-queued over USSD (a fresh prediction on an
// existing case) shows up here alongside first-time children.
export async function queue(req, res) {
  const facility_id = req.user.facility_id;
  try {
    const [rows] = await pool.query(
      `SELECT c.case_id, c.first_name, c.last_name, c.age_months, c.sex,
              rp.id AS prediction_id, rp.risk_score, rp.priority_level, rp.predicted_at
       FROM children c
       JOIN risk_predictions rp ON rp.case_id = c.case_id
       WHERE c.facility_id = ?
         AND rp.queue_status = 'waiting'
         AND rp.predicted_at >= (NOW() - INTERVAL ? HOUR)
         AND NOT EXISTS (
           SELECT 1 FROM assessments a
            WHERE a.case_id = c.case_id AND a.assessed_at >= rp.predicted_at
         )
       ORDER BY FIELD(rp.priority_level,'high','medium','low'), rp.risk_score DESC`,
      [facility_id, QUEUE_TTL_HOURS]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load queue" });
  }
}

// Manually mark a queued child as "left before assessment".
// Keeps the prediction row; only changes its queue_status.
export async function markLeft(req, res) {
  const { predictionId } = req.params;
  try {
    const [result] = await pool.query(
      `UPDATE risk_predictions SET queue_status = 'left'
       WHERE id = ? AND queue_status = 'waiting'`,
      [predictionId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Queue entry not found or already cleared" });
    }
    res.json({ message: "Marked as left before assessment" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update queue entry" });
  }
}
