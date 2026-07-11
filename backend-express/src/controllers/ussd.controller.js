// USSD field intake. A USSD gateway (e.g. Africa's Talking) POSTs a form-encoded
// callback on every keypress with: sessionId, serviceCode, phoneNumber, text.
// `text` is the full accumulated input joined by '*', e.g. "2*1*8.5*72*0*2".
// We reply with plain text prefixed:
//   CON <menu>  -> keep the session open, show the next prompt
//   END <msg>   -> end the session with a final message
//
// Three functions, gated by role (see MENU):
//   Register & screen -> triage clerk: background features -> risk model -> queue
//   Assess a child    -> health worker: first measurement -> classification -> recommendation
//   Follow up a child -> health worker: re-measure an open case; can close it on recovery
//
// PRIVACY: registration collects an optional first name so health workers can
// identify the child in the queue (a care-interface use, like the web intake
// form), and pickers DISPLAY it — but names are never sent to the AI service,
// matching triage/assessment.controller.js.

import pool from "../config/db.js";

const FASTAPI_URL = process.env.FASTAPI_URL || "http://127.0.0.1:8000";

// Roles allowed to use USSD in the field.
const ALLOWED_ROLES = ["triage_clerk", "health_worker"];

// Menu options per role, in on-screen order. Triage clerks only create the queue
// (register/screen); health workers do the clinical work (assess, follow up). A
// clerk's list has no assess/follow entry, so they cannot reach those flows at all.
const MENU = {
  triage_clerk: [
    { key: "register", label: "Register & screen a child" },
    { key: "requeue", label: "Returning child" },
  ],
  health_worker: [
    { key: "assess", label: "Assess a child" },
    { key: "follow", label: "Follow up a child" },
  ],
};

// Queue window + how many children to list on a picker screen.
const QUEUE_TTL_HOURS = 24;
const LIST_LIMIT = 4;              // children shown per USSD page
const MAX_LIST = 40;               // upper bound on children we page through

// Follow-up interval by classification (days) — mirrors assessment.controller.js.
const FOLLOWUP_DAYS = { SAM: 7, MAM: 14, Mild: 30, Overweight: 30, Normal: null };
const MALNOURISHED = ["SAM", "MAM", "Mild"];

// One-line action per classification, sized for a USSD screen. The full four-part
// guidance is stored in `recommendations` and shown on the web app.
const SHORT_ACTION = {
  SAM: "Refer urgently for treatment today.",
  MAM: "Enrol in supplementary feeding.",
  Mild: "Counsel caregiver on feeding.",
  Normal: "No action needed. Reassure caregiver.",
  Overweight: "Counsel on feeding; avoid sugary foods.",
};

const con = (res, msg) => res.set("Content-Type", "text/plain").send(`CON ${msg}`);
const end = (res, msg) => res.set("Content-Type", "text/plain").send(`END ${msg}`);

function followUpDate(classification) {
  const days = FOLLOWUP_DAYS[classification];
  if (days == null) return null;
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Generate a readable per-facility case id, e.g. 2026-F3-0042.
async function nextCaseId(conn, facility_id) {
  const year = new Date().getFullYear();
  const [[{ n }]] = await conn.query(
    "SELECT COUNT(*) AS n FROM children WHERE facility_id = ? AND YEAR(created_at) = ?",
    [facility_id, year]
  );
  return `${year}-F${facility_id}-${String(n + 1).padStart(4, "0")}`;
}

// Waiting, not-yet-assessed children at a facility, highest-risk first.
// "Not yet assessed" is relative to the waiting prediction, not the child's whole
// history: a returning child (see requeueFlow) has older assessments but is queued
// again by a fresh prediction, so only assessments AFTER it clear them.
async function fetchQueue(facility_id) {
  const [rows] = await pool.query(
    `SELECT c.case_id, c.first_name, c.age_months, c.sex
       FROM children c
       JOIN risk_predictions rp ON rp.case_id = c.case_id
      WHERE c.facility_id = ?
        AND rp.queue_status = 'waiting'
        AND rp.predicted_at >= (NOW() - INTERVAL ? HOUR)
        AND NOT EXISTS (
          SELECT 1 FROM assessments a
           WHERE a.case_id = c.case_id AND a.assessed_at >= rp.predicted_at
        )
      ORDER BY FIELD(rp.priority_level,'high','medium','low'), rp.risk_score DESC
      LIMIT ?`,
    [facility_id, QUEUE_TTL_HOURS, MAX_LIST]
  );
  return rows;
}

// Open cases (latest assessment still new/in_treatment) at a facility, most
// severe first — the children a worker would follow up in the field.
async function fetchOpenCases(facility_id) {
  const [rows] = await pool.query(
    `SELECT c.case_id, c.first_name, c.age_months, c.sex, la.classification
       FROM children c
       JOIN assessments la ON la.id = (
         SELECT id FROM assessments WHERE case_id = c.case_id
          ORDER BY assessed_at DESC, id DESC LIMIT 1
       )
      WHERE c.facility_id = ?
        AND la.case_status IN ('new','in_treatment')
      ORDER BY FIELD(la.classification,'SAM','MAM','Mild','Normal','Overweight'), la.assessed_at DESC
      LIMIT ?`,
    [facility_id, MAX_LIST]
  );
  return rows;
}

// Render one page of a picker list, with Next/Back options as needed. 99 is always
// Next; the Back token is caller-chosen (the assess menu uses 0 for walk-in, so its
// Back is 98). `footer` adds a persistent line (e.g. the walk-in option).
function renderPage(title, items, labelFn, page, pageCount, { backToken = "0", footer = "" } = {}) {
  const slice = items.slice(page * LIST_LIMIT, page * LIST_LIMIT + LIST_LIMIT);
  let menu = `${title} (${page + 1}/${pageCount}):\n`;
  slice.forEach((c, i) => (menu += `${i + 1}. ${labelFn(c)}\n`));
  if (page < pageCount - 1) menu += "99. Next\n";
  if (page > 0) menu += `${backToken}. Back\n`;
  if (footer) menu += footer + "\n";
  return menu.trimEnd();
}

async function wasEverMalnourished(case_id) {
  const [rows] = await pool.query(
    "SELECT 1 FROM assessments WHERE case_id = ? AND classification IN ('SAM','MAM','Mild') LIMIT 1",
    [case_id]
  );
  return rows.length > 0;
}

const queueLabel = (c) =>
  `${c.first_name ? c.first_name + " " : ""}${c.case_id} (${c.age_months}m)`;
const openLabel = (c) =>
  `${c.first_name ? c.first_name + " " : ""}${c.case_id} (${c.age_months}m) ${c.classification}`;

// ---- validators (USSD input is always a string) ----
const validAge = (s) => /^\d{1,2}$/.test(s) && Number(s) <= 59;
const inRange = (s, lo, hi) => {
  const v = Number(s);
  return !Number.isNaN(v) && v > lo && v < hi;
};
const validMuac = (s) => s === "0" || (/^\d{2,3}$/.test(s) && Number(s) >= 60 && Number(s) <= 250);
const validBirthWeight = (s) =>
  s === "0" || (/^\d{3,4}$/.test(s) && Number(s) >= 500 && Number(s) <= 6000);
// "0" skips the name (typing letters on a keypad is slow); otherwise letters only.
const validName = (s) => s === "0" || /^[A-Za-z][A-Za-z' -]{0,29}$/.test(s.trim());

export async function ussd(req, res) {
  const { phoneNumber, text = "" } = req.body;

  const [users] = await pool.query(
    "SELECT id, role, facility_id FROM users WHERE phone = ? AND status = 'active' LIMIT 1",
    [phoneNumber]
  );
  const user = users[0];
  if (!user || !ALLOWED_ROLES.includes(user.role) || !user.facility_id) {
    return end(res, "This number is not registered for NutriCare intake. Contact your supervisor.");
  }

  const parts = text === "" ? [] : text.split("*");
  const actions = MENU[user.role] || [];

  // Main menu: only the options this role is allowed, numbered 1..N.
  if (parts.length === 0) {
    let menu = "NutriCare field intake\n";
    actions.forEach((a, i) => (menu += `${i + 1}. ${a.label}\n`));
    return con(res, menu.trimEnd());
  }

  const choice = actions[Number(parts[0]) - 1];
  const rest = parts.slice(1);
  if (choice?.key === "register") return registerFlow(res, user, rest);
  if (choice?.key === "requeue") return requeueFlow(res, user, rest);
  if (choice?.key === "assess") return assessFlow(res, user, rest);
  if (choice?.key === "follow") return followUpFlow(res, user, rest);
  return end(res, "Invalid choice.");
}

// ---------------------------------------------------------------------------
// 1. Register & screen (triage). Background features -> risk model -> queue.
// birth_order/birth_interval/wealth are defaulted, as the web intake form does.
// ---------------------------------------------------------------------------
function registerFlow(res, user, a) {
  switch (a.length) {
    case 0:
      return con(res, "Child's first name (or 0 to skip):");
    case 1:
      if (!validName(a[0])) return end(res, "Invalid name. Use letters only, or 0 to skip.");
      return con(res, "Child's age in months (0-59):");
    case 2:
      if (!validAge(a[1])) return end(res, "Invalid age. Enter a whole number 0-59.");
      return con(res, "Sex:\n1. Male\n2. Female");
    case 3:
      if (!["1", "2"].includes(a[2])) return end(res, "Invalid choice.");
      return con(res, "Diarrhoea in last 2 weeks?\n1. Yes\n2. No");
    case 4:
      if (!["1", "2"].includes(a[3])) return end(res, "Invalid choice.");
      return con(res, "Fever recently?\n1. Yes\n2. No");
    case 5:
      if (!["1", "2"].includes(a[4])) return end(res, "Invalid choice.");
      return con(res, "Residence:\n1. Rural\n2. Urban");
    case 6:
      if (!["1", "2"].includes(a[5])) return end(res, "Invalid choice.");
      return con(res, "Mother's education:\n1. None\n2. Primary\n3. Secondary\n4. Higher");
    case 7:
      if (!["1", "2", "3", "4"].includes(a[6])) return end(res, "Invalid choice.");
      return con(res, "Region:\n1. Kigali\n2. South\n3. West\n4. North\n5. East");
    case 8:
      if (!["1", "2", "3", "4", "5"].includes(a[7])) return end(res, "Invalid choice.");
      return con(res, "Birth weight in grams (e.g. 3200), or 0 if unknown:");
    case 9:
      if (!validBirthWeight(a[8])) return end(res, "Invalid birth weight. Enter 500-6000 grams, or 0.");
      return con(res, "Size at birth:\n1. Very large\n2. Larger than average\n3. Average\n4. Smaller than average\n5. Very small\n6. Unknown");
    case 10:
      if (!["1", "2", "3", "4", "5", "6"].includes(a[9])) return end(res, "Invalid choice.");
      return doRegister(res, user, a);
    default:
      return end(res, "Session error. Please dial again.");
  }
}

async function doRegister(res, user, a) {
  const first_name = a[0] === "0" ? null : a[0].trim();
  const sex = a[2] === "1" ? "male" : "female";
  // PRIVACY: the name stays out of this payload — it is never sent to the AI service.
  const features = {
    age_months: Number(a[1]),
    sex: sex === "male" ? 1 : 0,
    birth_order: 1,
    birth_interval: 24,
    mother_educ: Number(a[6]) - 1,
    wealth: 3,
    urban: a[5] === "2" ? 1 : 0,
    diarrhea: a[3] === "1" ? 1 : 0,
    fever: a[4] === "1" ? 1 : 0,
    region: Number(a[7]),
    // unknown -> null; the model median-fills these
    birth_weight: a[8] === "0" ? null : Number(a[8]),
    size_at_birth: a[9] === "6" ? null : Number(a[9]),
  };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const case_id = await nextCaseId(conn, user.facility_id);

    await conn.query(
      "INSERT INTO children (case_id, first_name, age_months, sex, facility_id) VALUES (?, ?, ?, ?, ?)",
      [case_id, first_name, features.age_months, sex, user.facility_id]
    );

    const risk = await callFastAPI("/predict", features);

    await conn.query(
      `INSERT INTO risk_predictions (case_id, risk_score, priority_level, queue_status, model_version)
       VALUES (?, ?, ?, 'waiting', ?)`,
      [case_id, risk.risk_score, risk.priority_level, risk.model_version]
    );

    await conn.commit();
    return end(
      res,
      `Case ${case_id}${first_name ? ` (${first_name})` : ""} registered.\nRisk: ${risk.priority_level.toUpperCase()}.\n` +
        (risk.priority_level === "high"
          ? "Refer for assessment now."
          : "Added to the screening queue.")
    );
  } catch (err) {
    await conn.rollback();
    console.error(err);
    return end(res, "Could not register the child. Please try again later.");
  } finally {
    conn.release();
  }
}

// ---------------------------------------------------------------------------
// 1b. Returning child (triage). A child already on file comes back on a later
// visit: re-screen them onto the queue under their EXISTING case id instead of
// registering a duplicate. The clerk types the numeric tail of the case id
// (e.g. 42 for 2026-F1-0042); the child is shown for confirmation first.
//
// Background features were never persisted at registration, so the ones that can
// change (age, symptoms, residence, mother's education, region) are re-asked, and
// birth weight / size at birth are left null for the model to median-fill — the
// same treatment registerFlow gives them when the clerk answers "unknown".
// ---------------------------------------------------------------------------

// Latest assessment still open -> the worker's follow-up flow owns this child.
const OPEN_STATUSES = ["new", "in_treatment"];

const validCaseNo = (s) => /^\d{1,6}$/.test(s);

const childLabel = (c) =>
  `${c.first_name ? c.first_name + " " : ""}${c.case_id} (${c.age_months}m, ${c.sex})`;

// Find a child at this facility by the numeric tail of their case id. Case ids are
// `YYYY-F{facility}-NNNN` over USSD but clerk-typed on the web, so match the last
// dash-segment rather than the whole id. Suffixes repeat across years, so prefer
// the most recent child — the confirmation step shows the full id to catch a miss.
async function findChildByCaseNo(facility_id, raw) {
  const padded = String(Number(raw)).padStart(4, "0");
  const [rows] = await pool.query(
    `SELECT case_id, first_name, age_months, sex
       FROM children
      WHERE facility_id = ?
        AND SUBSTRING_INDEX(case_id, '-', -1) IN (?, ?)
      ORDER BY created_at DESC, case_id DESC
      LIMIT 1`,
    [facility_id, padded, String(raw)]
  );
  return rows[0] || null;
}

async function latestCaseStatus(case_id) {
  const [rows] = await pool.query(
    "SELECT case_status FROM assessments WHERE case_id = ? ORDER BY assessed_at DESC, id DESC LIMIT 1",
    [case_id]
  );
  return rows[0]?.case_status ?? null;
}

// Already holding a live queue slot? Re-queueing would create a second entry.
async function isQueued(case_id) {
  const [rows] = await pool.query(
    `SELECT 1 FROM risk_predictions rp
      WHERE rp.case_id = ?
        AND rp.queue_status = 'waiting'
        AND rp.predicted_at >= (NOW() - INTERVAL ? HOUR)
        AND NOT EXISTS (
          SELECT 1 FROM assessments a
           WHERE a.case_id = rp.case_id AND a.assessed_at >= rp.predicted_at
        )
      LIMIT 1`,
    [case_id, QUEUE_TTL_HOURS]
  );
  return rows.length > 0;
}

async function requeueFlow(res, user, a) {
  if (a.length === 0) return con(res, "Enter the child's case number (e.g. 42):");
  if (!validCaseNo(a[0])) return end(res, "Invalid case number. Enter digits only, e.g. 42.");

  const child = await findChildByCaseNo(user.facility_id, a[0]);
  if (!child) return end(res, `No child with case number ${a[0]} at your facility.`);

  // Guards, re-checked on every keypress (USSD replays the whole input each time).
  if (OPEN_STATUSES.includes(await latestCaseStatus(child.case_id))) {
    return end(res, `Case ${child.case_id} is still open. The health worker should follow it up.`);
  }
  if (await isQueued(child.case_id)) {
    return end(res, `Case ${child.case_id} is already in the screening queue.`);
  }

  switch (a.length) {
    case 1:
      return con(res, `${childLabel(child)}\nIs this the child?\n1. Yes\n2. No`);
    case 2:
      if (a[1] !== "1") return end(res, "Cancelled. Dial again to retry.");
      return con(res, "Child's age in months now (0-59):");
    case 3:
      if (!validAge(a[2])) return end(res, "Invalid age. Enter a whole number 0-59.");
      return con(res, "Diarrhoea in last 2 weeks?\n1. Yes\n2. No");
    case 4:
      if (!["1", "2"].includes(a[3])) return end(res, "Invalid choice.");
      return con(res, "Fever recently?\n1. Yes\n2. No");
    case 5:
      if (!["1", "2"].includes(a[4])) return end(res, "Invalid choice.");
      return con(res, "Residence:\n1. Rural\n2. Urban");
    case 6:
      if (!["1", "2"].includes(a[5])) return end(res, "Invalid choice.");
      return con(res, "Mother's education:\n1. None\n2. Primary\n3. Secondary\n4. Higher");
    case 7:
      if (!["1", "2", "3", "4"].includes(a[6])) return end(res, "Invalid choice.");
      return con(res, "Region:\n1. Kigali\n2. South\n3. West\n4. North\n5. East");
    case 8:
      if (!["1", "2", "3", "4", "5"].includes(a[7])) return end(res, "Invalid choice.");
      return doRequeue(res, user, child, a);
    default:
      return end(res, "Session error. Please dial again.");
  }
}

async function doRequeue(res, user, child, a) {
  const age_months = Number(a[2]);
  const features = {
    age_months,
    sex: child.sex === "male" ? 1 : 0,
    birth_order: 1,
    birth_interval: 24,
    mother_educ: Number(a[6]) - 1,
    wealth: 3,
    urban: a[5] === "2" ? 1 : 0,
    diarrhea: a[3] === "1" ? 1 : 0,
    fever: a[4] === "1" ? 1 : 0,
    region: Number(a[7]),
    // Birth facts aren't re-asked on a return visit; the model median-fills them.
    birth_weight: null,
    size_at_birth: null,
  };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // The child is older now. Stored z-scores were computed at their own visit, so
    // refreshing age here only affects the queue display and the next assessment.
    await conn.query("UPDATE children SET age_months = ? WHERE case_id = ?", [age_months, child.case_id]);

    const risk = await callFastAPI("/predict", features);

    await conn.query(
      `INSERT INTO risk_predictions (case_id, risk_score, priority_level, queue_status, model_version)
       VALUES (?, ?, ?, 'waiting', ?)`,
      [child.case_id, risk.risk_score, risk.priority_level, risk.model_version]
    );

    await conn.commit();
    return end(
      res,
      `Case ${child.case_id} re-added to queue.\nRisk: ${risk.priority_level.toUpperCase()}.\n` +
        (risk.priority_level === "high"
          ? "Refer for assessment now."
          : "Added to the screening queue.")
    );
  } catch (err) {
    await conn.rollback();
    console.error(err);
    return end(res, "Could not re-queue the child. Please try again later.");
  } finally {
    conn.release();
  }
}

// ---------------------------------------------------------------------------
// 2. Assess a child. Pick from the queue (age/sex on file) or register a walk-in,
// then measurements -> classify -> deterministic recommendation.
// Recorded as case_status 'new': it opens a fresh episode. A returning child
// re-queued by requeueFlow may have older, closed assessments — those stay put.
// ---------------------------------------------------------------------------
async function assessFlow(res, user, b) {
  const q = await fetchQueue(user.facility_id);
  const pageCount = Math.max(1, Math.ceil(q.length / LIST_LIMIT));

  // Leading 99 (Next) / 98 (Back) are page nav. The first other token is the
  // selection: "0" = walk-in (any page), 1..LIST_LIMIT = a child on this page.
  let i = 0, page = 0;
  while (i < b.length && (b[i] === "99" || b[i] === "98")) {
    page = b[i] === "99" ? Math.min(pageCount - 1, page + 1) : Math.max(0, page - 1);
    i++;
  }

  // No selection yet -> show this page (or the empty-queue prompt).
  if (i >= b.length) {
    if (!q.length) return con(res, "Assess a child:\nNo children in queue.\n0. New (walk-in) child");
    return con(res, renderPage("Assess a child", q, queueLabel, page, pageCount,
      { backToken: "98", footer: "0. New (walk-in) child" }));
  }

  if (b[i] === "0") return assessNewChild(res, user, b.slice(i + 1));

  const pick = Number(b[i]);
  const absIdx = page * LIST_LIMIT + (pick - 1);
  if (!Number.isInteger(pick) || pick < 1 || absIdx < 0 || absIdx >= q.length) {
    return end(res, "Invalid choice. Please dial again.");
  }
  return assessQueuedChild(res, user, q[absIdx], b.slice(i + 1));
}

// Walk-in: collect identity (age, sex) then measurements.
function assessNewChild(res, user, a) {
  switch (a.length) {
    case 0:
      return con(res, "Child's age in months (0-59):");
    case 1:
      if (!validAge(a[0])) return end(res, "Invalid age. Enter a whole number 0-59.");
      return con(res, "Sex:\n1. Male\n2. Female");
    case 2:
      if (!["1", "2"].includes(a[1])) return end(res, "Invalid choice.");
      return con(res, "Weight in kg (e.g. 8.5):");
    case 3:
      if (!inRange(a[2], 1, 50)) return end(res, "Invalid weight. Enter kg, e.g. 8.5.");
      return con(res, "Height in cm (e.g. 72):");
    case 4:
      if (!inRange(a[3], 30, 130)) return end(res, "Invalid height. Enter cm, e.g. 72.");
      return con(res, "MUAC in mm (60-250), or 0 if not measured:");
    case 5:
      if (!validMuac(a[4])) return end(res, "Invalid MUAC. Enter 60-250, or 0.");
      return con(res, "Bilateral oedema?\n1. Yes\n2. No");
    case 6:
      if (!["1", "2"].includes(a[5])) return end(res, "Invalid choice.");
      return doAssess(res, user, {
        isNew: true,
        age_months: Number(a[0]),
        sex: a[1] === "1" ? "male" : "female",
        weight: Number(a[2]),
        height: Number(a[3]),
        muac: a[4] === "0" ? null : Number(a[4]),
        oedema: a[5] === "1",
      });
    default:
      return end(res, "Session error. Please dial again.");
  }
}

// Queued child: identity known, collect measurements only.
function assessQueuedChild(res, user, child, a) {
  switch (a.length) {
    case 0:
      return con(res, "Weight in kg (e.g. 8.5):");
    case 1:
      if (!inRange(a[0], 1, 50)) return end(res, "Invalid weight. Enter kg, e.g. 8.5.");
      return con(res, "Height in cm (e.g. 72):");
    case 2:
      if (!inRange(a[1], 30, 130)) return end(res, "Invalid height. Enter cm, e.g. 72.");
      return con(res, "MUAC in mm (60-250), or 0 if not measured:");
    case 3:
      if (!validMuac(a[2])) return end(res, "Invalid MUAC. Enter 60-250, or 0.");
      return con(res, "Bilateral oedema?\n1. Yes\n2. No");
    case 4:
      if (!["1", "2"].includes(a[3])) return end(res, "Invalid choice.");
      return doAssess(res, user, {
        isNew: false,
        case_id: child.case_id,
        age_months: child.age_months,
        sex: child.sex,
        weight: Number(a[0]),
        height: Number(a[1]),
        muac: a[2] === "0" ? null : Number(a[2]),
        oedema: a[3] === "1",
      });
    default:
      return end(res, "Session error. Please dial again.");
  }
}

async function doAssess(res, user, c) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let case_id = c.case_id;
    if (c.isNew) {
      case_id = await nextCaseId(conn, user.facility_id);
      await conn.query(
        "INSERT INTO children (case_id, age_months, sex, facility_id) VALUES (?, ?, ?, ?)",
        [case_id, c.age_months, c.sex, user.facility_id]
      );
    }

    const ai = await callFastAPI("/recommend", fastapiBody(c));
    const fu = await persistAssessment(conn, { case_id, meas: c, ai, assessed_by: user.id, caseStatus: "new" });

    // Drops the child from the queue (no-op for a walk-in with no prediction).
    await conn.query(
      "UPDATE risk_predictions SET queue_status = 'assessed' WHERE case_id = ? AND queue_status = 'waiting'",
      [case_id]
    );

    await conn.commit();
    const cls = ai.classification;
    let msg = `Case ${case_id}: ${cls}.\n${SHORT_ACTION[cls] || ""}`;
    if (fu) msg += `\nFollow-up by ${fu}.`;
    msg += "\nFull guidance saved for the facility.";
    return end(res, msg);
  } catch (err) {
    await conn.rollback();
    console.error(err);
    return end(res, "Could not save the assessment. Please try again later.");
  } finally {
    conn.release();
  }
}

// ---------------------------------------------------------------------------
// 3. Follow up a child. Pick an open case, re-measure, classify. If the child is
// now Normal after earlier malnutrition, offer to close the case as recovered.
// ---------------------------------------------------------------------------
async function followUpFlow(res, user, b) {
  const cases = await fetchOpenCases(user.facility_id);
  if (!cases.length) return end(res, "No children in treatment at your facility.");
  const pageCount = Math.max(1, Math.ceil(cases.length / LIST_LIMIT));

  // The child hasn't been picked yet, so leading tokens are page navigation:
  // 99 = Next, 0 = Back. Valid picks are 1..LIST_LIMIT, never 0/99, so the first
  // non-nav token is the pick; measurements follow it (where "0" is literal).
  let i = 0, page = 0;
  while (i < b.length && (b[i] === "99" || b[i] === "0")) {
    page = b[i] === "99" ? Math.min(pageCount - 1, page + 1) : Math.max(0, page - 1);
    i++;
  }

  // No pick yet -> show this page.
  if (i >= b.length) {
    return con(res, renderPage("Follow up a child", cases, openLabel, page, pageCount));
  }

  const pick = Number(b[i]);
  const absIdx = page * LIST_LIMIT + (pick - 1);
  if (!Number.isInteger(pick) || pick < 1 || absIdx < 0 || absIdx >= cases.length) {
    return end(res, "Invalid choice. Please dial again.");
  }
  const child = cases[absIdx];
  const m = b.slice(i + 1); // weight, height, muac, oedema, [recovered?]

  switch (m.length) {
    case 0:
      return con(res, "Weight in kg (e.g. 8.5):");
    case 1:
      if (!inRange(m[0], 1, 50)) return end(res, "Invalid weight. Enter kg, e.g. 8.5.");
      return con(res, "Height in cm (e.g. 72):");
    case 2:
      if (!inRange(m[1], 30, 130)) return end(res, "Invalid height. Enter cm, e.g. 72.");
      return con(res, "MUAC in mm (60-250), or 0 if not measured:");
    case 3:
      if (!validMuac(m[2])) return end(res, "Invalid MUAC. Enter 60-250, or 0.");
      return con(res, "Bilateral oedema?\n1. Yes\n2. No");
    case 4: {
      if (!["1", "2"].includes(m[3])) return end(res, "Invalid choice.");
      const meas = measFrom(child, m);
      const ai = await callFastAPI("/recommend", fastapiBody(meas));
      // Recovery = now Normal after earlier malnutrition -> let the worker close it.
      if (ai.classification === "Normal" && (await wasEverMalnourished(child.case_id))) {
        return con(res, "Child now Normal.\nMark case as recovered?\n1. Yes\n2. No");
      }
      return storeFollowUp(res, user, child, meas, ai, "in_treatment");
    }
    case 5: {
      if (!["1", "2"].includes(m[4])) return end(res, "Invalid choice.");
      const meas = measFrom(child, m);
      const ai = await callFastAPI("/recommend", fastapiBody(meas));
      const caseStatus = m[4] === "1" ? "recovered" : "in_treatment";
      return storeFollowUp(res, user, child, meas, ai, caseStatus);
    }
    default:
      return end(res, "Session error. Please dial again.");
  }
}

async function storeFollowUp(res, user, child, meas, ai, caseStatus) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const fu = await persistAssessment(conn, {
      case_id: child.case_id, meas, ai, assessed_by: user.id, caseStatus,
    });
    await conn.commit();

    const cls = ai.classification;
    if (caseStatus === "recovered") {
      return end(res, `Case ${child.case_id}: ${cls}.\nCase closed - recovered. Well done.`);
    }
    let msg = `Case ${child.case_id}: ${cls}.\n${SHORT_ACTION[cls] || ""}`;
    if (fu) msg += `\nFollow-up by ${fu}.`;
    return end(res, msg);
  } catch (err) {
    await conn.rollback();
    console.error(err);
    return end(res, "Could not save the assessment. Please try again later.");
  } finally {
    conn.release();
  }
}

// ---- shared helpers ----

// Insert the assessment + its recommendation. Single source of truth for the
// columns, so USSD writes exactly like assessment.controller.js. Returns the
// follow-up date (or null).
async function persistAssessment(conn, { case_id, meas, ai, assessed_by, caseStatus }) {
  const fu = followUpDate(ai.classification);
  const [ins] = await conn.query(
    `INSERT INTO assessments
      (case_id, weight, height, muac, oedema, whz, haz, waz, classification, assessed_by, follow_up_date, case_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [case_id, meas.weight, meas.height, meas.muac, meas.oedema,
     ai.whz, ai.haz, ai.waz, ai.classification, assessed_by, fu, caseStatus]
  );
  const r = ai.recommendation;
  await conn.query(
    `INSERT INTO recommendations
      (assessment_id, immediate_action, therapeutic_feeding, followup_guidance, referral, source)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [ins.insertId, r.immediate_action, r.therapeutic_feeding, r.followup_guidance, r.referral, r.source]
  );
  return fu;
}

function measFrom(child, m) {
  return {
    case_id: child.case_id,
    age_months: child.age_months,
    sex: child.sex,
    weight: Number(m[0]),
    height: Number(m[1]),
    muac: m[2] === "0" ? null : Number(m[2]),
    oedema: m[3] === "1",
  };
}

// PRIVACY: names are deliberately NOT included in the AI payload.
const fastapiBody = (meas) => ({
  weight: meas.weight,
  height: meas.height,
  age_months: meas.age_months,
  sex: meas.sex,
  muac: meas.muac,
  oedema: meas.oedema,
  prefer_fallback: true,
});

async function callFastAPI(path, body) {
  const resp = await fetch(`${FASTAPI_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`FastAPI ${path} error: ${resp.status}`);
  return resp.json();
}
