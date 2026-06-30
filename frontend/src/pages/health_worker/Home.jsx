import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import Header from "../../layouts/Header.jsx";
import { MetricCard } from "../../components/MetricCard.jsx";
import { Card, Spinner, EmptyState, ErrorNote } from "../../components/UI.jsx";
import { ClipboardList, CalendarClock, Users2, Stethoscope, Plus, AlertTriangle, CheckCircle2 } from "lucide-react";
import { isOpen } from "../../constants/caseStatus.js";

const RISK_STYLE = {
  high: "bg-clay-100 text-clay-700",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-teal-100 text-teal-700",
};

const CLASS_STYLE = {
  SAM: "bg-clay-100 text-clay-700",
  MAM: "bg-amber-100 text-amber-800",
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function daysFromToday(dateStr) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(dateStr) - today) / 86400000);
}

function urgency(days) {
  if (days < 0) return { text: `${Math.abs(days)}d overdue`, cls: "text-clay-700 font-semibold" };
  if (days === 0) return { text: "Due today", cls: "text-amber-700 font-semibold" };
  return { text: `Due in ${days}d`, cls: "text-teal-700/70" };
}

function rowAccent(days) {
  if (days < 0) return "bg-clay-50/50 hover:bg-clay-50";
  if (days === 0) return "bg-amber-50/50 hover:bg-amber-50";
  return "hover:bg-sand/60";
}

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [queue, setQueue] = useState(null);
  const [cases, setCases] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [q, c] = await Promise.all([
          api.get("/triage/queue"),
          api.get("/assessments/mine"),
        ]);
        setQueue(q.data);
        setCases(c.data);
      } catch (err) {
        setError(err.response?.data?.error || "Failed to load dashboard.");
        setQueue([]); setCases([]);
      }
    })();
  }, []);

  const today = new Date().toDateString();
  const assessmentsToday = (cases || []).filter((c) => new Date(c.assessed_at).toDateString() === today).length;
  const pendingFollowups = (cases || []).filter((c) => {
    if (!c.follow_up_date || !isOpen(c.case_status)) return false;
    return new Date(c.follow_up_date) <= new Date();
  }).length;
  const activeCases = (cases || []).filter((c) => isOpen(c.case_status)).length;

  // Actionable follow-up worklist: latest assessment per case, due within 7 days
  // or overdue, still an open case — sorted most-overdue first. (cases come ordered
  // by assessed_at DESC, so the first row seen per case_id is the latest.)
  const followups = (() => {
    if (!cases) return [];
    const seen = new Set();
    return cases
      .filter((c) => {
        if (seen.has(c.case_id)) return false;
        seen.add(c.case_id);
        if (!c.follow_up_date || !isOpen(c.case_status)) return false;
        return daysFromToday(c.follow_up_date) <= 7;
      })
      .sort((a, b) => new Date(a.follow_up_date) - new Date(b.follow_up_date));
  })();

  function assess(child) {
    navigate("/new", { state: { prefill: {
      case_id: child.case_id,
      first_name: child.first_name || "",
      last_name: child.last_name || "",
      age_months: String(child.age_months),
      sex: child.sex,
    }}});
  }

  return (
    <div>
      <Header
        title={`${greeting()}, ${user.name?.split(" ")[0] || ""}`}
        subtitle={user.facility_name || undefined}
        right={
          <button onClick={() => navigate("/new")} className="btn-primary flex items-center gap-2 !py-2">
            <Plus size={16} /> New assessment
          </button>
        }
      />

      <ErrorNote message={error} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <MetricCard icon={ClipboardList} label="Assessments today" value={cases === null ? "—" : assessmentsToday} accent="teal" />
        <MetricCard icon={CalendarClock} label="Pending follow-ups" value={cases === null ? "—" : pendingFollowups} accent="amber" />
        <MetricCard icon={Users2} label="Active cases" value={cases === null ? "—" : activeCases} accent="teal" />
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-teal-50">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-clay-600" />
            <p className="font-medium text-teal-800">Priority queue</p>
          </div>
          <button onClick={() => navigate("/queue")} className="text-sm text-teal-700 hover:underline">View all</button>
        </div>

        {queue === null && <div className="p-6"><Spinner label="Loading queue" /></div>}
        {queue && queue.length === 0 && (
          <div className="p-6"><EmptyState title="Queue is empty" hint="Children registered by the triage clerk will appear here." /></div>
        )}
        {queue && queue.length > 0 && (
          <div className="overflow-x-auto">
            <div className="min-w-[560px]">
              <div className="grid grid-cols-[1fr_1.2fr_0.5fr_0.9fr_0.7fr] px-5 py-2.5 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
                <span>Case ID</span><span>Child name</span><span>Age</span><span>Risk score</span><span className="text-right">Action</span>
              </div>
              {queue.slice(0, 5).map((r) => (
                <div key={r.case_id} className="grid grid-cols-[1fr_1.2fr_0.5fr_0.9fr_0.7fr] px-5 py-3 border-t border-teal-50 text-sm items-center">
                  <span className="font-medium text-teal-800">#{r.case_id}</span>
                  <span className="text-teal-800">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}</span>
                  <span>{r.age_months}m</span>
                  <span>
                    <span className={`px-2.5 py-1 rounded-md text-xs font-medium ${RISK_STYLE[r.priority_level]}`}>
                      {r.priority_level === "high" ? "▲ High Risk" : r.priority_level === "medium" ? "● Moderate" : "● Stable"}
                    </span>
                  </span>
                  <span className="text-right">
                    <button onClick={() => assess(r)} aria-label={`Assess case ${r.case_id}`} className="inline-flex items-center gap-1 btn-primary !py-1.5 !px-3 text-xs">
                      <Stethoscope size={13} /> Assess
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Due & overdue follow-ups — the health worker's actionable worklist */}
      <Card className="p-0 overflow-hidden mt-6">
        <div className="flex items-center justify-between px-5 py-4 border-b border-teal-50">
          <div className="flex items-center gap-2">
            <CalendarClock size={16} className="text-amber-600" />
            <p className="font-medium text-teal-800">Due &amp; overdue follow-ups</p>
          </div>
          <button onClick={() => navigate("/cases")} className="text-sm text-teal-700 hover:underline">All cases</button>
        </div>

        {cases === null && <div className="p-6"><Spinner label="Loading follow-ups" /></div>}

        {cases && followups.length === 0 && (
          <div className="py-10 text-center">
            <CheckCircle2 className="mx-auto mb-2 text-teal-300" size={28} />
            <p className="text-sm text-teal-700/60 font-medium">No follow-ups due</p>
            <p className="text-xs text-teal-700/40 mt-0.5">Cases due within 7 days will appear here.</p>
          </div>
        )}

        {cases && followups.length > 0 && (
          <div className="overflow-x-auto">
            <div className="min-w-[560px]">
              <div className="grid grid-cols-[1fr_1.2fr_0.8fr_0.9fr_0.7fr] px-5 py-2.5 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
                <span>Case ID</span><span>Child name</span><span>Classification</span><span>Urgency</span><span className="text-right">Action</span>
              </div>
              {followups.map((c) => {
                const days = daysFromToday(c.follow_up_date);
                const urg = urgency(days);
                return (
                  <div key={c.case_id} className={`grid grid-cols-[1fr_1.2fr_0.8fr_0.9fr_0.7fr] px-5 py-3 border-t border-teal-50 text-sm items-center transition ${rowAccent(days)}`}>
                    <span className="font-medium text-teal-800">#{c.case_id}</span>
                    <span className="text-teal-800">{[c.first_name, c.last_name].filter(Boolean).join(" ") || "—"}</span>
                    <span>
                      <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${CLASS_STYLE[c.classification] || "bg-teal-50 text-teal-700"}`}>
                        {c.classification || "—"}
                      </span>
                    </span>
                    <span className={urg.cls}>{urg.text}</span>
                    <span className="text-right">
                      <button onClick={() => assess(c)} aria-label={`Follow up case ${c.case_id}`} className="inline-flex items-center gap-1 btn-primary !py-1.5 !px-3 text-xs">
                        <Stethoscope size={13} /> Follow up
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
