import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { Card, Spinner, ErrorNote, ClassBadge, EmptyState } from "../../components/UI.jsx";
import { exportCaseHistory } from "../../utils/reportExport.js";
import { formatDate } from "../../utils/date.js";
import { statusLabel, statusBadgeClass } from "../../constants/caseStatus.js";
import { ArrowLeft, History, FileDown } from "lucide-react";

// Full assessment history for one child (case_id), with an Export PDF of the
// whole record. Each row opens that assessment's detail view.
export default function ChildHistory() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.get(`/assessments/case/${encodeURIComponent(caseId)}`)
      .then(({ data }) => { if (active) setData(data); })
      .catch((err) => { if (active) setError(err.response?.data?.error || "Failed to load child history."); });
    return () => { active = false; };
  }, [caseId]);

  const back = (
    <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-teal-700 hover:text-teal-900 mb-4">
      <ArrowLeft size={16} /> Back
    </button>
  );

  if (error) return <div>{back}<ErrorNote message={error} /></div>;
  if (!data) return <div>{back}<Spinner label="Loading child history" /></div>;

  const name = [data.first_name, data.last_name].filter(Boolean).join(" ") || "Unnamed case";
  const records = data.history || [];

  return (
    <div>
      {back}

      <Card className="mb-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="text-xs text-teal-700/60">CASE ID: {data.case_id}</p>
            <h1 className="font-display text-2xl text-teal-800">{name}</h1>
            <p className="text-teal-700/70 text-sm mt-0.5">
              Age: {data.age_months} months · Sex: {data.sex === "male" ? "Male" : "Female"} ·{" "}
              {records.length} record{records.length === 1 ? "" : "s"}
            </p>
          </div>
          <button
            onClick={() => exportCaseHistory(data, "pdf")}
            disabled={records.length === 0}
            className="btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileDown size={15} /> Export
          </button>
        </div>
      </Card>

      {records.length === 0 ? (
        <EmptyState title="No records yet" hint="This child has no recorded assessments." />
      ) : (
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <History size={18} className="text-teal-700" />
            <p className="text-sm font-medium text-teal-800">Assessment history <span className="text-teal-700/50 font-normal">· most recent first</span></p>
          </div>
          <div className="divide-y divide-teal-50">
            {records.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => navigate(`/cases/${h.id}`)}
                className="w-full flex items-center justify-between gap-3 py-2.5 px-2 rounded-lg text-left hover:bg-sand"
              >
                <span className="text-sm text-teal-800 whitespace-nowrap">{formatDate(h.assessed_at)}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-teal-700/60 hidden sm:inline">WHZ {h.whz ?? "—"}</span>
                  <ClassBadge value={h.classification} />
                  <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${statusBadgeClass(h.case_status)}`}>
                    {statusLabel(h.case_status)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
