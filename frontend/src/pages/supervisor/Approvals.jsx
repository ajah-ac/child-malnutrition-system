import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Card, Spinner, EmptyState, ErrorNote } from "../../components/UI.jsx";
import { Check, RefreshCw } from "lucide-react";

const ROLE_LABEL = { health_worker: "Health Worker", triage_clerk: "Triage Clerk" };

export default function Approvals() {
  const { user } = useAuth();
  const districtLabel = user.district_name ? `${user.district_name} District` : "your district";
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    setError("");
    try {
      const { data } = await api.get("/auth/pending");
      setRows(data);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load pending users.");
      setRows([]);
    }
  }
  useEffect(() => { load(); }, []);

  async function approve(u) {
    setMsg("");
    try {
      await api.patch(`/auth/approve/${u.id}`);
      setRows((rs) => rs.filter((r) => r.id !== u.id));
      setMsg(`Approved ${u.name}.`);
    } catch (err) {
      setError(err.response?.data?.error || "Approval failed.");
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h1 className="font-display text-3xl text-teal-800">Approvals</h1>
        <button onClick={load} className="flex items-center gap-2 text-sm text-teal-700 hover:text-teal-800">
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <p className="text-teal-700/60 mb-6">Pending registrations in {districtLabel} awaiting approval.</p>

      <ErrorNote message={error} />
      {msg && <div className="text-sm text-teal-700 bg-teal-50 border border-teal-100 rounded-lg px-3 py-2 mb-4">{msg}</div>}

      {rows === null && <Spinner label="Loading pending users" />}
      {rows && rows.length === 0 && (
        <EmptyState title="Nothing pending" hint={`New self-registrations in ${districtLabel} will appear here for approval.`} />
      )}
      {rows && rows.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <div className="grid grid-cols-[1.4fr_1.6fr_1fr_0.8fr] px-5 py-3 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
            <span>Name</span><span>Email</span><span>Role</span><span className="text-right">Action</span>
          </div>
          {rows.map((u) => (
            <div key={u.id} className="grid grid-cols-[1.4fr_1.6fr_1fr_0.8fr] px-5 py-3 border-t border-teal-50 text-sm items-center">
              <span className="font-medium text-teal-800">{u.name}</span>
              <span className="text-teal-700/70">{u.email}</span>
              <span>{ROLE_LABEL[u.role] || u.role}</span>
              <span className="text-right">
                <button onClick={() => approve(u)} className="inline-flex items-center gap-1 btn-primary !py-1 !px-3 text-xs">
                  <Check size={14} /> Approve
                </button>
              </span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
