import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import Header from "../../layouts/Header.jsx";
import { SkeletonTable, EmptyState, ErrorNote } from "../../components/UI.jsx";
import DataTable from "../../components/DataTable.jsx";
import { Stethoscope, UserX } from "lucide-react";

const RISK_LABEL = { high: "High", medium: "Moderate", low: "Stable" };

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
      {rows === null && <SkeletonTable rows={6} cols={7} />}
      {rows && rows.length === 0 && (
        <EmptyState title="Queue is empty" hint="Children registered at intake will appear here, ordered by risk." />
      )}
      {filtered && rows.length > 0 && filtered.length === 0 && (
        <EmptyState title="No matches" hint="Try a different case ID or name." />
      )}
      {filtered && filtered.length > 0 && (
        <DataTable
          rows={filtered}
          rowKey={(r) => r.case_id}
          caption="Priority queue, highest risk first"
          columns={[
            { key: "case_id", header: "Case ID", render: (r) => <span className="font-medium text-teal-800">{r.case_id}</span> },
            { key: "name", header: "Name", render: (r) => <span className="text-teal-800">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}</span> },
            { key: "age", header: "Age", render: (r) => `${r.age_months} mo` },
            { key: "sex", header: "Sex", render: (r) => <span className="capitalize">{r.sex}</span> },
            { key: "risk", header: "Risk", render: (r) => r.risk_score },
            { key: "priority", header: "Priority", render: (r) => (
              <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${RISK_STYLE[r.priority_level]}`}>
                {RISK_LABEL[r.priority_level] || r.priority_level}
              </span>
            ) },
            { key: "actions", header: "Actions", align: "right", mobileLabel: "", render: (r) => (
              <span className="flex items-center justify-end gap-3">
                {isWorker && (
                  <button onClick={() => assess(r)} aria-label={`Assess ${r.case_id}`} className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 text-xs font-medium">
                    <Stethoscope size={14} /> Assess
                  </button>
                )}
                <button onClick={() => markLeft(r)} aria-label={`Mark ${r.case_id} as left`} className="inline-flex items-center gap-1 text-teal-700/50 hover:text-clay-600 text-xs">
                  <UserX size={14} /> Left
                </button>
              </span>
            ) },
          ]}
        />
      )}
    </div>
  );
}
