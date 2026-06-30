import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import Header from "../../layouts/Header.jsx";
import { SkeletonTable, EmptyState, ErrorNote, ClassBadge } from "../../components/UI.jsx";
import DataTable from "../../components/DataTable.jsx";
import { Download, ChevronDown, FileText, FileSpreadsheet, File } from "lucide-react";
import { exportCasesReport } from "../../utils/reportExport.js";
import { isClosed, statusLabel } from "../../constants/caseStatus.js";

function CasesReportDropdown({ cases }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function close(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const options = [
    { format: "csv", label: "CSV (.csv)", Icon: FileText },
    { format: "excel", label: "Excel (.xlsx)", Icon: FileSpreadsheet },
    { format: "pdf", label: "PDF (.pdf)", Icon: File },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={!cases || cases.length === 0}
        className="btn-primary flex items-center gap-2 !py-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Download size={15} /> Export <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-44 bg-white border border-teal-100 rounded-xl shadow-lg z-20 py-1">
          {options.map(({ format, label, Icon }) => (
            <button
              key={format}
              onClick={() => { setOpen(false); exportCasesReport(cases, format); }}
              className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-teal-800 hover:bg-teal-50 transition"
            >
              <Icon size={15} className="text-teal-600" /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function followStatus(dateStr, caseStatus) {
  if (isClosed(caseStatus)) {
    const cls = caseStatus === "recovered" ? "text-teal-700 font-medium" : "text-clay-700 font-medium";
    return { label: statusLabel(caseStatus), cls };
  }
  if (!dateStr) return { label: "—", cls: "text-teal-700/40" };
  const today = new Date(); today.setHours(0,0,0,0);
  const due = new Date(dateStr);
  if (due < today) return { label: "Overdue", cls: "text-clay-700 font-medium" };
  return { label: `Due ${dateStr}`, cls: "text-teal-700/80" };
}

export default function MyCases() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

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

  const filtered = useMemo(() => {
    if (!rows) return rows;
    if (!search) return rows;
    const s = search.toLowerCase();
    return rows.filter((r) =>
      r.case_id.toLowerCase().includes(s) ||
      [r.first_name, r.last_name].filter(Boolean).join(" ").toLowerCase().includes(s)
    );
  }, [rows, search]);

  return (
    <div>
      <Header
        title="My cases"
        subtitle={user.facility_name
          ? `${user.facility_name} · Most recent first`
          : "Assessments you've submitted, most recent first."}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search case ID or name..."
        right={rows && rows.length > 0 && <CasesReportDropdown cases={rows} />}
      />

      <ErrorNote message={error} />
      {rows === null && <SkeletonTable rows={6} cols={6} />}
      {rows && rows.length === 0 && (
        <EmptyState title="No cases yet" hint="Assessments you submit will appear here with their classification and follow-up." />
      )}
      {filtered && rows.length > 0 && filtered.length === 0 && (
        <EmptyState title="No matches" hint="Try a different case ID or name." />
      )}
      {filtered && filtered.length > 0 && (
        <DataTable
          rows={filtered}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/cases/${r.id}`)}
          caption="Your submitted cases, most recent first"
          columns={[
            { key: "case_id", header: "Case ID", render: (r) => <span className="font-medium text-teal-800">{r.case_id}</span> },
            { key: "name", header: "Name", render: (r) => <span className="text-teal-800">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}</span> },
            { key: "age", header: "Age", render: (r) => `${r.age_months} mo` },
            { key: "classification", header: "Classification", render: (r) => <ClassBadge value={r.classification} /> },
            { key: "whz", header: "WHZ", render: (r) => r.whz },
            { key: "followup", header: "Follow-up", render: (r) => {
              const fs = followStatus(r.follow_up_date, r.case_status);
              return <span className={fs.cls}>{fs.label}</span>;
            } },
          ]}
        />
      )}
    </div>
  );
}
