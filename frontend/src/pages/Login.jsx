import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { ErrorNote } from "../components/UI.jsx";
import { Activity } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    setError(""); setBusy(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.error || "Login failed. Check your details.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-teal-800 px-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-teal-50 rounded-xl mb-3">
            <Activity className="text-teal-700" size={24} />
          </div>
          <h1 className="font-display text-2xl text-teal-800">NutriCare</h1>
          <p className="text-sm text-teal-700/60 mt-1">Child malnutrition assessment</p>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Email</label>
            <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()} placeholder="you@facility.rw" />
          </div>
          <div>
            <label className="text-sm text-teal-700/80 block mb-1">Password</label>
            <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()} placeholder="••••••••" />
          </div>
          <ErrorNote message={error} />
          <button className="btn-primary w-full mt-2" onClick={handleSubmit} disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="text-center text-sm text-teal-700/60 mt-1">
            New here? <Link to="/signup" className="text-teal-700 font-medium hover:underline">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
