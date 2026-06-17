import pool from "../config/db.js";

const FASTAPI_URL = process.env.FASTAPI_URL || "http://127.0.0.1:8000";

// Triage clerk registers an arriving child with background features.
// The risk model scores them; the child enters the priority queue.
export async function intake(req, res) {
  const {
    case_id, age_months, sex,
    birth_order, birth_interval, mother_educ, wealth,
    urban, diarrhea, fever, region,
  } = req.body;
  const facility_id = req.user.facility_id;

  if (!case_id || age_months == null || !sex) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Create/Update the child
    await conn.query(
      `INSERT INTO children (case_id, age_months, sex, facility_id)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE age_months = VALUES(age_months)`,
      [case_id, age_months, sex, facility_id]
    );

    // 2. Call FastAPI /predict (model uses sex as 1=male/0=female)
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
      }),
    });
    if (!aiResp.ok) throw new Error(`FastAPI /predict error: ${aiResp.status}`);
    const risk = await aiResp.json();

    // 3. Save the prediction
    await conn.query(
      `INSERT INTO risk_predictions (case_id, risk_score, priority_level, model_version)
       VALUES (?, ?, ?, ?)`,
      [case_id, risk.risk_score, risk.priority_level, risk.model_version]
    );

    await conn.commit();
    res.status(201).json({ case_id, ...risk });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Intake failed: " + err.message });
  } finally {
    conn.release();
  }
}

// Priority queue: children with a risk prediction but not yet assessed,
// ordered high-risk first. Health worker and triage clerk can read it.
export async function queue(req, res) {
  const facility_id = req.user.facility_id;
  try {
    const [rows] = await pool.query(
      `SELECT c.case_id, c.age_months, c.sex,
              rp.risk_score, rp.priority_level, rp.predicted_at
       FROM children c
       JOIN risk_predictions rp ON rp.case_id = c.case_id
       LEFT JOIN assessments a ON a.case_id = c.case_id
       WHERE c.facility_id = ? AND a.id IS NULL
       ORDER BY FIELD(rp.priority_level,'high','medium','low'), rp.risk_score DESC`,
      [facility_id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load queue" });
  }
}
