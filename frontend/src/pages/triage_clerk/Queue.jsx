import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import Header from "../../layouts/Header.jsx";
import { Card, Spinner, EmptyState, ErrorNote } from "../../components/UI.jsx";
import { Stethoscope, UserX } from "lucide-react";

const RISK_STYLE = {
  high: "bg-clay-100 text-clay-700",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-teal-100 text-teal-700",
};

export default function Queue() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const { user } = useAuth();
  const navigate = useNavigate();
  const isWorker = user.role === "health_worker";

  async function load() {
    setError("");
    try {
      const { data } = await api.get("/triage/queue");
      setRows(data);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load queue.");
      setRows([]);
    }
  }
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    if (!rows) return rows;
    if (!search) return rows;
    const s = search.toLowerCase();
    return rows.filter((r) =>
      r.case_id.toLowerCase().includes(s) ||
      [r.first_name, r.last_name].filter(Boolean).join(" ").toLowerCase().includes(s)
    );
  }, [rows, search]);

  function assess(child) {
    navigate("/new", { state: { prefill: {
      case_id: child.case_id,
      first_name: child.first_name || "",
      last_name: child.last_name || "",
      age_months: String(child.age_months),
      sex: child.sex,
    }}});
  }

  async function markLeft(child) {
    try {
      await api.patch(`/triage/left/${child.prediction_id}`);
      setRows((rs) => rs.filter((r) => r.prediction_id !== child.prediction_id));
    } catch (err) {
      setError(err.response?.data?.error || "Could not update entry.");
    }
  }

  return (
    <div>
      <Header
        title="Priority queue"
        subtitle={isWorker
          ? `${user.facility_name ? user.facility_name + " · " : ""}Highest risk first — assess these first.`
          : `${user.facility_name ? user.facility_name + " · " : ""}Children you've registered, awaiting assessment.`}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search case ID or name..."
      />

      <ErrorNote message={error} />
      {rows === null && <Spinner label="Loading queue" />}
      {rows && rows.length === 0 && (
        <EmptyState title="Queue is empty" hint="Children registered at intake will appear here, ordered by risk." />
      )}
      {filtered && rows.length > 0 && filtered.length === 0 && (
        <EmptyState title="No matches" hint="Try a different case ID or name." />
      )}
      {filtered && filtered.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <div className="grid grid-cols-[1fr_1.1fr_0.5fr_0.6fr_0.6fr_0.8fr_1fr] px-5 py-3 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
            <span>Case ID</span><span>Name</span><span>Age</span><span>Sex</span><span>Risk</span><span>Priority</span><span className="text-right">Actions</span>
          </div>
          {filtered.map((r) => (
            <div key={r.case_id} className="grid grid-cols-[1fr_1.1fr_0.5fr_0.6fr_0.6fr_0.8fr_1fr] px-5 py-3 border-t border-teal-50 text-sm items-center">
              <span className="font-medium text-teal-800">{r.case_id}</span>
              <span className="text-teal-800">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}</span>
              <span>{r.age_months} mo</span>
              <span className="capitalize">{r.sex}</span>
              <span>{r.risk_score}</span>
              <span>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${RISK_STYLE[r.priority_level]}`}>
                  {r.priority_level}
                </span>
              </span>
              <span className="text-right flex items-center justify-end gap-3">
                {isWorker && (
                  <button onClick={() => assess(r)} className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 text-xs font-medium">
                    <Stethoscope size={14} /> Assess
                  </button>
                )}
                <button onClick={() => markLeft(r)} className="inline-flex items-center gap-1 text-teal-700/50 hover:text-clay-600 text-xs">
                  <UserX size={14} /> Left
                </button>
              </span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
