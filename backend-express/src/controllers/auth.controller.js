import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import pool from "../config/db.js";
dotenv.config();

// Normalise a Rwandan phone number to E.164 (+250XXXXXXXXX) so it matches the
// MSISDN the USSD gateway sends. Accepts +250788…, 250788…, 0788…, or 788…
// Returns null if it can't be made into a valid number.
function normalizePhone(raw) {
  const digits = String(raw).replace(/\D/g, "");
  if (/^250\d{9}$/.test(digits)) return "+" + digits;
  if (/^0\d{9}$/.test(digits)) return "+250" + digits.slice(1);
  if (/^\d{9}$/.test(digits)) return "+250" + digits;
  return null;
}

// Self-registration: triage_clerk or health_worker only, starts as 'pending'
export async function register(req, res) {
  const { name, email, password, role, facility_id, phone } = req.body;

  if (!["triage_clerk", "health_worker"].includes(role)) {
    return res.status(400).json({ error: "Self-registration allowed for clerk or health worker only" });
  }
  if (!name || !email || !password || !facility_id || !phone) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  // Phone is how the USSD gateway identifies the user in the field.
  const normalizedPhone = normalizePhone(phone);
  if (!normalizedPhone) {
    return res.status(400).json({ error: "Enter a valid phone number, e.g. 0788123456" });
  }

  try {
    // Derive district from the chosen facility so the user need not know it
    const [facRows] = await pool.query("SELECT district_id FROM facilities WHERE id = ?", [facility_id]);
    if (!facRows.length) return res.status(400).json({ error: "Invalid facility" });
    const derivedDistrict = facRows[0].district_id;

    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, role, district_id, facility_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [name, email, normalizedPhone, hash, role, derivedDistrict, facility_id]
    );
    res.status(201).json({ message: "Registration submitted. Awaiting supervisor approval." });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      const field = /phone/i.test(err.message) ? "Phone number" : "Email";
      return res.status(409).json({ error: `${field} already registered` });
    }
    console.error(err);
    res.status(500).json({ error: "Registration failed" });
  }
}

export async function login(req, res) {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password required" });
  }

  try {
    const [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [email]);
    const user = rows[0];
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    if (user.status !== "active") {
      return res.status(403).json({ error: `Account is ${user.status}. Cannot log in.` });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role, facility_id: user.facility_id, district_id: user.district_id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    let district_name = null;
    let facility_name = null;
    if (user.district_id) {
      const [[d]] = await pool.query("SELECT name FROM districts WHERE id = ?", [user.district_id]);
      district_name = d?.name ?? null;
    }
    if (user.facility_id) {
      const [[f]] = await pool.query("SELECT name FROM facilities WHERE id = ?", [user.facility_id]);
      facility_name = f?.name ?? null;
    }

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        must_change_password: !!user.must_change_password,
        district_name,
        facility_name,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
}

// ---- self-service profile (any authenticated user, on their own account) ----

// Current user's profile, for the Settings page.
export async function getMe(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.role,
              d.name AS district_name, f.name AS facility_name
         FROM users u
         LEFT JOIN districts d ON d.id = u.district_id
         LEFT JOIN facilities f ON f.id = u.facility_id
        WHERE u.id = ?`,
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: "User not found" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load profile" });
  }
}

// Update own name, email, and phone. Role/facility/district are intentionally not
// editable here — those are set by a supervisor/admin.
export async function updateProfile(req, res) {
  const { name, email, phone } = req.body;
  if (!name || !email) return res.status(400).json({ error: "Name and email are required" });

  // Phone is optional (supervisors/admins have none). If given, normalise to the
  // E.164 form the USSD gateway sends so field intake keeps matching this user.
  let normalizedPhone = null;
  if (phone) {
    normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) return res.status(400).json({ error: "Enter a valid phone number, e.g. 0788123456" });
  }

  try {
    await pool.query(
      "UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?",
      [name, email, normalizedPhone, req.user.id]
    );
    res.json({ name, email, phone: normalizedPhone });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      const field = /phone/i.test(err.message) ? "Phone number" : "Email";
      return res.status(409).json({ error: `${field} already in use` });
    }
    console.error(err);
    res.status(500).json({ error: "Failed to update profile" });
  }
}

// Change own password: verify the current one, then set the new hash.
export async function changePassword(req, res) {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ error: "Current and new password are required" });
  }
  if (String(new_password).length < 6) {
    return res.status(400).json({ error: "New password must be at least 6 characters" });
  }
  try {
    const [rows] = await pool.query("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
    if (!rows.length) return res.status(404).json({ error: "User not found" });

    const ok = await bcrypt.compare(current_password, rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: "Current password is incorrect" });

    const hash = await bcrypt.hash(new_password, 10);
    await pool.query(
      "UPDATE users SET password_hash = ?, must_change_password = FALSE WHERE id = ?",
      [hash, req.user.id]
    );
    res.json({ message: "Password changed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to change password" });
  }
}

// Supervisor/admin approves a pending user in their district
export async function approveUser(req, res) {
  const { userId } = req.params;
  try {
    const [rows] = await pool.query("SELECT * FROM users WHERE id = ?", [userId]);
    const target = rows[0];
    if (!target) return res.status(404).json({ error: "User not found" });

    // Supervisor can only approve within their own district
    if (req.user.role === "supervisor" && target.district_id !== req.user.district_id) {
      return res.status(403).json({ error: "Cannot approve users outside your district" });
    }

    await pool.query(
      "UPDATE users SET status = 'active', approved_by = ? WHERE id = ?",
      [req.user.id, userId]
    );
    res.json({ message: "User approved" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Approval failed" });
  }
}

// List pending users (supervisor sees own district, admin sees all)
export async function listPending(req, res) {
  try {
    let query = "SELECT id, name, email, role, district_id, facility_id, created_at FROM users WHERE status = 'pending'";
    const params = [];
    if (req.user.role === "supervisor") {
      query += " AND district_id = ?";
      params.push(req.user.district_id);
    }
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to list pending users" });
  }
}