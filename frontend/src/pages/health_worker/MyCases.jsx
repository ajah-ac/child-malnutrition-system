import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import Header from "../../layouts/Header.jsx";
import { Card, Spinner, EmptyState, ErrorNote, ClassBadge } from "../../components/UI.jsx";
import { Download, ChevronDown, FileText, FileSpreadsheet, File } from "lucide-react";
import { exportCasesReport } from "../../utils/reportExport.js";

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
  if (caseStatus === "discharged") return { label: "Discharged", cls: "text-teal-700/60" };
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
      {rows === null && <Spinner label="Loading cases" />}
      {rows && rows.length === 0 && (
        <EmptyState title="No cases yet" hint="Assessments you submit will appear here with their classification and follow-up." />
      )}
      {filtered && rows.length > 0 && filtered.length === 0 && (
        <EmptyState title="No matches" hint="Try a different case ID or name." />
      )}
      {filtered && filtered.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <div className="grid grid-cols-[1fr_1.1fr_0.6fr_1fr_0.6fr_1.2fr] px-5 py-3 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
            <span>Case ID</span><span>Name</span><span>Age</span><span>Classification</span><span>WHZ</span><span>Follow-up</span>
          </div>
          {filtered.map((r) => {
            const fs = followStatus(r.follow_up_date, r.case_status);
            return (
              <div key={r.id} onClick={() => navigate(`/cases/${r.id}`)} className="grid grid-cols-[1fr_1.1fr_0.6fr_1fr_0.6fr_1.2fr] px-5 py-3 border-t border-teal-50 text-sm items-center cursor-pointer hover:bg-sand/60">
                <span className="font-medium text-teal-800">{r.case_id}</span>
                <span className="text-teal-800">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}</span>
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
