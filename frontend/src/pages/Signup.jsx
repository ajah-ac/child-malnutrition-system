import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api/client.js";
import { ErrorNote, SuccessNote } from "../components/UI.jsx";
import { Activity } from "lucide-react";

export default function Signup() {
  const navigate = useNavigate();
  const [facilities, setFacilities] = useState([]);
  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "", role: "health_worker", facility_id: "",
  });
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/public/facilities");
        setFacilities(data);
        if (data[0]) set("facility_id", String(data[0].id));
      } catch {
        setError("Could not load facilities. Is the server running?");
      }
    })();
  }, []);

  async function submit() {
    setError(""); setBusy(true);
    try {
      await api.post("/auth/register", {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: form.role,
        facility_id: Number(form.facility_id),
      });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.error || "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-teal-800 px-4 py-8">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-teal-50 rounded-xl mb-3">
            <Activity className="text-teal-700" size={24} />
          </div>
          <h1 className="font-display text-2xl text-teal-800">Create your account</h1>
          <p className="text-sm text-teal-700/60 mt-1">For health workers and triage clerks</p>
        </div>

        {done ? (
          <div className="space-y-4">
            <SuccessNote message="Registration submitted. Your account is pending approval by your supervisor. You'll be able to log in once approved." />
            <Link to="/login" className="btn-primary w-full block text-center">Back to sign in</Link>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Full name</label>
              <input className="field" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Jane Uwase" />
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Email</label>
              <input className="field" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="you@facility.rw" />
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Phone number</label>
              <input className="field" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="0788123456" />
              <p className="text-xs text-teal-700/50 mt-1">Used for USSD field intake from your phone.</p>
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Password</label>
              <input className="field" type="password" value={form.password} onChange={(e) => set("password", e.target.value)} placeholder="Choose a password" />
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Role</label>
              <select className="field" value={form.role} onChange={(e) => set("role", e.target.value)}>
                <option value="health_worker">Health Worker</option>
                <option value="triage_clerk">Triage Clerk</option>
              </select>
            </div>
            <div>
              <label className="text-sm text-teal-700/80 block mb-1">Facility</label>
              <select className="field" value={form.facility_id} onChange={(e) => set("facility_id", e.target.value)}>
                {facilities.length === 0 && <option value="">No facilities available</option>}
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>{f.name} · {f.district_name}</option>
                ))}
              </select>
            </div>
            <ErrorNote message={error} />
            <button className="btn-primary w-full mt-2" onClick={submit} disabled={busy || !form.facility_id || !form.phone}>
              {busy ? "Submitting…" : "Register"}
            </button>
            <p className="text-center text-sm text-teal-700/60">
              Already have an account? <Link to="/login" className="text-teal-700 font-medium hover:underline">Sign in</Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
