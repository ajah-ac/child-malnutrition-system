import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { Card, Spinner, EmptyState, ErrorNote, ClassBadge } from "../../components/UI.jsx";
import { RefreshCw } from "lucide-react";

// Follow-up status: overdue if date passed, else upcoming; none if no date
function followStatus(dateStr, caseStatus) {
  if (caseStatus === "discharged") return { label: "Discharged", cls: "text-teal-700/60" };
  if (!dateStr) return { label: "—", cls: "text-teal-700/40" };
  const today = new Date(); today.setHours(0,0,0,0);
  const due = new Date(dateStr);
  if (due < today) return { label: "Overdue", cls: "text-clay-700 font-medium" };
  return { label: `Due ${dateStr}`, cls: "text-teal-700/80" };
}

export default function MyCases() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const { data } = await api.get("/assessments/mine");
      setRows(data);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load cases.");
      setRows([]);
    }
  }
  useEffect(() => { load(); }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h1 className="font-display text-3xl text-teal-800">My cases</h1>
        <button onClick={load} className="flex items-center gap-2 text-sm text-teal-700 hover:text-teal-800">
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <p className="text-teal-700/60 mb-6">Assessments you've submitted, most recent first.</p>

      <ErrorNote message={error} />
      {rows === null && <Spinner label="Loading cases" />}
      {rows && rows.length === 0 && (
        <EmptyState title="No cases yet" hint="Assessments you submit will appear here with their classification and follow-up." />
      )}
      {rows && rows.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <div className="grid grid-cols-[1.4fr_0.7fr_1fr_0.7fr_1.2fr] px-5 py-3 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
            <span>Case ID</span><span>Age</span><span>Classification</span><span>WHZ</span><span>Follow-up</span>
          </div>
          {rows.map((r) => {
            const fs = followStatus(r.follow_up_date, r.case_status);
            return (
              <div key={r.id} className="grid grid-cols-[1.4fr_0.7fr_1fr_0.7fr_1.2fr] px-5 py-3 border-t border-teal-50 text-sm items-center">
                <span className="font-medium text-teal-800">{r.case_id}</span>
                <span>{r.age_months} mo</span>
                <span><ClassBadge value={r.classification} /></span>
                <span>{r.whz}</span>
                <span className={fs.cls}>{fs.label}</span>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
