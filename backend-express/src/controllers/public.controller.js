import pool from "../config/db.js";

// Public, unauthenticated: list facilities (id, name, district) so the
// signup form can offer a dropdown. Only non-sensitive fields are exposed.
export async function publicFacilities(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT f.id, f.name, f.district_id, d.name AS district_name
       FROM facilities f JOIN districts d ON d.id = f.district_id
       ORDER BY d.name, f.name`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load facilities" });
  }
}
