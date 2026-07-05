import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./routes/auth.routes.js";
import pool from "./config/db.js";
dotenv.config();
import dashboardRoutes from "./routes/dashboard.routes.js";
import assessmentRoutes from "./routes/assessment.routes.js";
import triageRoutes from "./routes/triage.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import publicRoutes from "./routes/public.routes.js";
import ussdRoutes from "./routes/ussd.routes.js";
const app = express();
app.use(cors());
app.use(express.json());
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", db: "connected" });
  } catch {
    res.status(500).json({ status: "error", db: "disconnected" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/assessments", assessmentRoutes);
app.use("/api/triage", triageRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/ussd", ussdRoutes);
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`NutriCare backend running on http://localhost:${PORT}`));