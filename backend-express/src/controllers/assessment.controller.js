// PRIVACY RULE: child names (first_name, last_name) are part of the
// care interface ONLY. They must not appear in:
//   - exports (CSV, Excel, PDF) — see dashboard.controller.js
//   - AI service calls (predict, recommend) — see the fetch() bodies below
//   - surveillance dashboard aggregates
// If you add a new endpoint that returns child data, decide explicitly
// whether names belong, and document the choice.

import pool from "../config/db.js";

const FASTAPI_URL = process.env.FASTAPI_URL || "http://localhost:8000";

// Follow-up interval by classification (days). Normal/Overweight handled separately.
const FOLLOWUP_DAYS = { SAM: 7, MAM: 14, Mild: 30, Overweight: 30, Normal: null };

function followUpDate(classification) {
  const days = FOLLOWUP_DAYS[classification];
  if (days == null) return null;
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

// Case lifecycle. Open states keep a case active; exit outcomes close it.
const OPEN_STATUSES = ["new", "in_treatment"];
const EXIT_OUTCOMES = ["recovered", "referred", "defaulted", "non_recovered", "died"];
const MALNOURISHED = ["SAM", "MAM", "Mild"];

export async function createAssessment(req, res) {
  const { case_id, first_name, last_name, age_months, sex,
    weight, height, muac, oedema } = req.body;
  const facility_id = req.user.facility_id;
  const assessed_by = req.user.id;

  if (!case_id || age_months == null || !sex || weight == null || height == null) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Ensure the child exists (create if first assessment)
    await conn.query(
     `INSERT INTO children (case_id, first_name, last_name, age_months, sex, facility_id)
   VALUES (?, ?, ?, ?, ?, ?)
   ON DUPLICATE KEY UPDATE
     first_name = COALESCE(VALUES(first_name), first_name),
     last_name  = COALESCE(VALUES(last_name),  last_name),
     age_months = VALUES(age_months)`,
  [case_id, first_name || null, last_name || null, age_months, sex, facility_id]
    );

    // 2. Call FastAPI for classification + recommendation
    // PRIVACY: names are deliberately NOT included in this payload.
    const aiResp = await fetch(`${FASTAPI_URL}/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weight, height, age_months, sex, muac: muac ?? null, oedema: !!oedema }),
    });
    if (!aiResp.ok) throw new Error(`FastAPI error: ${aiResp.status}`);
    const ai = await aiResp.json();

    // 2b. Determine where this sits in the case lifecycle. A first assessment (or
    // one after a previously-closed episode) opens a new case; otherwise it is a
    // follow-up within an open episode. If a follow-up now classifies Normal after
    // earlier malnutrition, flag a recovery for the worker to confirm.
    const [prior] = await conn.query(
      "SELECT classification, case_status FROM assessments WHERE case_id = ? ORDER BY assessed_at DESC, id DESC",
      [case_id]
    );
    const priorCount = prior.length;
    const latestClosed = priorCount > 0 && EXIT_OUTCOMES.includes(prior[0].case_status);
    const everMalnourished = prior.some((p) => MALNOURISHED.includes(p.classification));
    const caseStatus = (priorCount === 0 || latestClosed) ? "new" : "in_treatment";
    const recoverySuggested =
      priorCount > 0 && !latestClosed && everMalnourished && ai.classification === "Normal";

    // 3. Save the assessment
    const fu = followUpDate(ai.classification);
    const [assessResult] = await conn.query(
      `INSERT INTO assessments
        (case_id, weight, height, muac, oedema, whz, haz, waz, classification, assessed_by, follow_up_date, case_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [case_id, weight, height, muac ?? null, !!oedema, ai.whz, ai.haz, ai.waz, ai.classification, assessed_by, fu, caseStatus]
    );
    const assessmentId = assessResult.insertId;

    // 4. Save the recommendation (cached, keyed to this assessment)
    const r = ai.recommendation;
    await conn.query(
      `INSERT INTO recommendations
        (assessment_id, immediate_action, therapeutic_feeding, followup_guidance, referral, source)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [assessmentId, r.immediate_action, r.therapeutic_feeding, r.followup_guidance, r.referral, r.source]
    );

    // Mark any waiting prediction for this child as assessed (drops it from queue)
    await conn.query(
      "UPDATE risk_predictions SET queue_status = 'assessed' WHERE case_id = ? AND queue_status = 'waiting'",
      [case_id]
    );

    await conn.commit();

    // 5. Return the full result to the client
    res.status(201).json({
      assessment_id: assessmentId,
      case_id,
      first_name: first_name || null,
      last_name: last_name || null,
      classification: ai.classification,
      whz: ai.whz, haz: ai.haz, waz: ai.waz,
      follow_up_date: fu,
      case_status: caseStatus,
      recovery_suggested: recoverySuggested,
      recommendation: r,
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Assessment failed: " + err.message });
  } finally {
    conn.release();
  }
}

// Retrieve a saved assessment + child info + cached recommendation (no re-call to AI)
export async function getAssessment(req, res) {
  const { id } = req.params;
  try {
    const [rows] = await pool.query(
      `SELECT a.*, c.first_name, c.last_name, c.age_months, c.sex,
              r.immediate_action, r.therapeutic_feeding, r.followup_guidance, r.referral, r.source
       FROM assessments a
       JOIN children c ON c.case_id = a.case_id
       LEFT JOIN recommendations r ON r.assessment_id = a.id
       WHERE a.id = ?`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    const row = rows[0];

    // Suggest recovery when this (open) assessment is Normal and the case had
    // earlier malnutrition — so the case detail can offer one-click confirmation.
    const [hist] = await pool.query(
      "SELECT id, classification FROM assessments WHERE case_id = ? ORDER BY assessed_at, id",
      [row.case_id]
    );
    const idx = hist.findIndex((h) => h.id === row.id);
    const earlier = idx >= 0 ? hist.slice(0, idx) : hist;
    const everMalnourished = earlier.some((h) => MALNOURISHED.includes(h.classification));
    row.recovery_suggested =
      OPEN_STATUSES.includes(row.case_status) && row.classification === "Normal" && everMalnourished;

    res.json(row);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch assessment" });
  }
}

// Full assessment history for one child (case_id), most recent first.
// This is the care interface, so child names are included (as in listMyCases).
// Health workers are scoped to their own facility; supervisors may view any case.
export async function listCaseHistory(req, res) {
  const { caseId } = req.params;
  try {
    const [childRows] = await pool.query(
      `SELECT case_id, first_name, last_name, age_months, sex, facility_id
       FROM children WHERE case_id = ?`,
      [caseId]
    );
    if (!childRows.length) return res.status(404).json({ error: "Case not found" });
    const child = childRows[0];

    if (req.user.role === "health_worker" && child.facility_id !== req.user.facility_id) {
      return res.status(404).json({ error: "Case not found" });
    }

    const [history] = await pool.query(
      `SELECT a.id, a.assessed_at, a.weight, a.height, a.muac, a.oedema,
              a.whz, a.haz, a.waz, a.classification, a.follow_up_date, a.case_status
       FROM assessments a
       WHERE a.case_id = ?
       ORDER BY a.assessed_at DESC, a.id DESC`,
      [caseId]
    );

    res.json({
      case_id: child.case_id,
      first_name: child.first_name,
      last_name: child.last_name,
      age_months: child.age_months,
      sex: child.sex,
      history,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load case history" });
  }
}

// Record a case outcome on an assessment (closes the case, or reopens it with
// 'in_treatment'). Health worker only, scoped to their facility.
export async function setOutcome(req, res) {
  const { id } = req.params;
  const { outcome } = req.body;
  const allowed = [...EXIT_OUTCOMES, "in_treatment"];
  if (!allowed.includes(outcome)) {
    return res.status(400).json({ error: "Invalid outcome" });
  }
  try {
    // Resolve the case from this assessment, scoped to the worker's facility.
    const [rows] = await pool.query(
      `SELECT a.case_id FROM assessments a
       JOIN children c ON c.case_id = a.case_id
       WHERE a.id = ? AND c.facility_id = ?`,
      [id, req.user.facility_id]
    );
    if (!rows.length) return res.status(404).json({ error: "Case not found" });
    const caseId = rows[0].case_id;

    // The current lifecycle state lives on the latest assessment, so close the
    // case there regardless of which assessment the request referenced.
    await pool.query(
      `UPDATE assessments SET case_status = ?
       WHERE case_id = ? ORDER BY assessed_at DESC, id DESC LIMIT 1`,
      [outcome, caseId]
    );
    res.json({ case_id: caseId, case_status: outcome });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update case outcome" });
  }
}

// List assessments submitted by the logged-in health worker (their facility),
// most recent first, with classification and follow-up status.
export async function listMyCases(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT a.id, a.case_id, c.first_name, c.last_name, c.age_months, c.sex,
              a.classification, a.whz, a.assessed_at, a.follow_up_date, a.case_status
       FROM assessments a
       JOIN children c ON c.case_id = a.case_id
       WHERE a.assessed_by = ?
       ORDER BY a.assessed_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load cases" });
  }
}
