import pool from "../config/db.js";

// WHO emergency threshold for Global Acute Malnutrition (GAM) proportion
const GAM_EMERGENCY = 0.15;   // 15% combined SAM+MAM = critical (illustrative)
const GAM_ALERT = 0.10;       // 10% = alert

// Supervisor scope: their district's facilities. For simplicity we scope by
// the supervisor's district_id via the facilities table.
async function districtCaseFilter(user) {
  // returns a WHERE fragment + params limiting assessments to the supervisor's district
  if (user.role === "admin") return { clause: "1=1", params: [] };
  return {
    clause: `c.facility_id IN (SELECT id FROM facilities WHERE district_id = ?)`,
    params: [user.district_id],
  };
}

// 1. Classification counts + key metrics
export async function stats(req, res) {
  try {
    const f = await districtCaseFilter(req.user);
    const [rows] = await pool.query(
      `SELECT a.classification, COUNT(*) AS n
       FROM assessments a JOIN children c ON c.case_id = a.case_id
       WHERE ${f.clause}
       GROUP BY a.classification`,
      f.params
    );
    const counts = { SAM: 0, MAM: 0, Mild: 0, Normal: 0, Overweight: 0 };
    let total = 0;
    rows.forEach((r) => { counts[r.classification] = r.n; total += r.n; });
    const acute = counts.SAM + counts.MAM;
    const gamProportion = total ? acute / total : 0;
    res.json({ counts, total, acute, gamProportion: Number(gamProportion.toFixed(3)) });
  } catch (err) {
    console.error(err); res.status(500).json({ error: "Failed to load stats" });
  }
}

// 2. Trend: classification counts per week (last 8 weeks)
export async function trends(req, res) {
  try {
    const f = await districtCaseFilter(req.user);
    const [rows] = await pool.query(
      `SELECT YEARWEEK(a.assessed_at, 3) AS yw,
              MIN(DATE(a.assessed_at)) AS week_start,
              SUM(a.classification='SAM') AS sam,
              SUM(a.classification='MAM') AS mam,
              SUM(a.classification IN ('Normal','Mild','Overweight')) AS other
       FROM assessments a JOIN children c ON c.case_id = a.case_id
       WHERE ${f.clause} AND a.assessed_at >= (NOW() - INTERVAL 8 WEEK)
       GROUP BY yw ORDER BY yw`,
      f.params
    );
    res.json(rows);
  } catch (err) {
    console.error(err); res.status(500).json({ error: "Failed to load trends" });
  }
}

// 3. Early-warning signal: GAM proportion this window vs prior window
export async function earlyWarning(req, res) {
  try {
    const f = await districtCaseFilter(req.user);
    // current = last 4 weeks, prior = the 4 weeks before that
    const [[cur]] = await pool.query(
      `SELECT SUM(a.classification IN ('SAM','MAM')) AS acute, COUNT(*) AS total
       FROM assessments a JOIN children c ON c.case_id = a.case_id
       WHERE ${f.clause} AND a.assessed_at >= (NOW() - INTERVAL 4 WEEK)`,
      f.params
    );
    const [[prev]] = await pool.query(
      `SELECT SUM(a.classification IN ('SAM','MAM')) AS acute, COUNT(*) AS total
       FROM assessments a JOIN children c ON c.case_id = a.case_id
       WHERE ${f.clause} AND a.assessed_at >= (NOW() - INTERVAL 8 WEEK)
         AND a.assessed_at < (NOW() - INTERVAL 4 WEEK)`,
      f.params
    );
    const curProp = cur.total ? cur.acute / cur.total : 0;
    const prevProp = prev.total ? prev.acute / prev.total : 0;
    let level = "normal";
    if (curProp >= GAM_EMERGENCY) level = "emergency";
    else if (curProp >= GAM_ALERT) level = "alert";
    // rising signal: up by more than 50% relative and above a small floor
    const rising = prevProp > 0 && curProp > prevProp * 1.5 && curProp >= 0.05;
    res.json({
      current_proportion: Number(curProp.toFixed(3)),
      prior_proportion: Number(prevProp.toFixed(3)),
      current_n: cur.total, prior_n: prev.total,
      level, rising,
      thresholds: { alert: GAM_ALERT, emergency: GAM_EMERGENCY },
    });
  } catch (err) {
    console.error(err); res.status(500).json({ error: "Failed to compute early warning" });
  }
}

// 4. Follow-up queue: cases due or overdue, not discharged
export async function followups(req, res) {
  try {
    const f = await districtCaseFilter(req.user);
    const [rows] = await pool.query(
      `SELECT a.id, a.case_id, c.age_months, a.classification, a.follow_up_date, a.case_status
       FROM assessments a JOIN children c ON c.case_id = a.case_id
       WHERE ${f.clause} AND a.follow_up_date IS NOT NULL
         AND a.case_status <> 'discharged'
         AND a.follow_up_date <= (CURDATE() + INTERVAL 7 DAY)
       ORDER BY a.follow_up_date ASC`,
      f.params
    );
    res.json(rows);
  } catch (err) {
    console.error(err); res.status(500).json({ error: "Failed to load follow-ups" });
  }
}
