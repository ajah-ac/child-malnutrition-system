import bcrypt from "bcrypt";
import pool from "../config/db.js";

// ---------- Districts ----------
export async function listDistricts(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT d.id, d.name,
              (SELECT COUNT(*) FROM facilities f WHERE f.district_id = d.id) AS facilities
       FROM districts d ORDER BY d.name`
    );
    res.json(rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Failed to load districts" }); }
}

export async function createDistrict(req, res) {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "District name required" });
  try {
    const [r] = await pool.query("INSERT INTO districts (name) VALUES (?)", [name]);
    res.status(201).json({ id: r.insertId, name });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "District already exists" });
    console.error(err); res.status(500).json({ error: "Failed to create district" });
  }
}

// ---------- Facilities ----------
export async function listFacilities(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT f.id, f.name, f.district_id, d.name AS district_name
       FROM facilities f JOIN districts d ON d.id = f.district_id
       ORDER BY d.name, f.name`
    );
    res.json(rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Failed to load facilities" }); }
}

export async function createFacility(req, res) {
  const { name, district_id } = req.body;
  if (!name || !district_id) return res.status(400).json({ error: "Name and district required" });
  try {
    const [r] = await pool.query(
      "INSERT INTO facilities (name, district_id) VALUES (?, ?)", [name, district_id]);
    res.status(201).json({ id: r.insertId, name, district_id });
  } catch (err) { console.error(err); res.status(500).json({ error: "Failed to create facility" }); }
}

// ---------- Users ----------
export async function listUsers(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.status,
              u.district_id, d.name AS district_name,
              u.facility_id, f.name AS facility_name
       FROM users u
       LEFT JOIN districts d ON d.id = u.district_id
       LEFT JOIN facilities f ON f.id = u.facility_id
       ORDER BY u.role, u.name`
    );
    res.json(rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Failed to load users" }); }
}

// Admin creates a supervisor (or another admin) with a hashed password
export async function createPrivilegedUser(req, res) {
  const { name, email, password, role, district_id } = req.body;
  if (!["supervisor", "admin"].includes(role))
    return res.status(400).json({ error: "Admin can create supervisor or admin only" });
  if (!name || !email || !password)
    return res.status(400).json({ error: "Name, email, password required" });
  if (role === "supervisor" && !district_id)
    return res.status(400).json({ error: "Supervisor needs a district" });
  try {
    const hash = await bcrypt.hash(password, 10);
    const [r] = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, district_id, status, approved_by)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [name, email, hash, role, role === "supervisor" ? district_id : null, req.user.id]
    );
    res.status(201).json({ id: r.insertId, name, email, role });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "Email already in use" });
    console.error(err); res.status(500).json({ error: "Failed to create user" });
  }
}

// Deactivate / reactivate a user
export async function setUserStatus(req, res) {
  const { userId } = req.params;
  const { status } = req.body;
  if (!["active", "deactivated"].includes(status))
    return res.status(400).json({ error: "Status must be active or deactivated" });
  try {
    const [r] = await pool.query("UPDATE users SET status = ? WHERE id = ?", [status, userId]);
    if (r.affectedRows === 0) return res.status(404).json({ error: "User not found" });
    res.json({ message: `User ${status}` });
  } catch (err) { console.error(err); res.status(500).json({ error: "Failed to update user" }); }
}


// Edit a user's name, email, role, district, facility (NOT password — that's a reset flow)
export async function updateUser(req, res) {
  const { userId } = req.params;
  const { name, email, role, district_id, facility_id } = req.body;
  if (!name || !email || !role)
    return res.status(400).json({ error: "Name, email, role required" });
  try {
    const [r] = await pool.query(
      `UPDATE users SET name=?, email=?, role=?, district_id=?, facility_id=? WHERE id=?`,
      [name, email, role, district_id ?? null, facility_id ?? null, userId]
    );
    if (r.affectedRows === 0) return res.status(404).json({ error: "User not found" });
    res.json({ message: "User updated" });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "Email already in use" });
    console.error(err); res.status(500).json({ error: "Failed to update user" });
  }
}

// Edit a district name
export async function updateDistrict(req, res) {
  const { districtId } = req.params;
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name required" });
  try {
    const [r] = await pool.query("UPDATE districts SET name=? WHERE id=?", [name, districtId]);
    if (r.affectedRows === 0) return res.status(404).json({ error: "District not found" });
    res.json({ message: "District updated" });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "District name already exists" });
    console.error(err); res.status(500).json({ error: "Failed to update district" });
  }
}

// Edit a facility name and/or its district
export async function updateFacility(req, res) {
  const { facilityId } = req.params;
  const { name, district_id } = req.body;
  if (!name || !district_id) return res.status(400).json({ error: "Name and district required" });
  try {
    const [r] = await pool.query(
      "UPDATE facilities SET name=?, district_id=? WHERE id=?",
      [name, district_id, facilityId]
    );
    if (r.affectedRows === 0) return res.status(404).json({ error: "Facility not found" });
    res.json({ message: "Facility updated" });
  } catch (err) { console.error(err); res.status(500).json({ error: "Failed to update facility" }); }
}
