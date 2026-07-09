import { useEffect, useRef, useState } from "react";
import api from "../../api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import Header from "../../layouts/Header.jsx";
import { Card, Spinner, ErrorNote } from "../../components/UI.jsx";
import { MetricCard } from "../../components/MetricCard.jsx";
import { GamGauge, TrendBarChart } from "../../components/Charts.jsx";
import {
  AlertTriangle, TrendingUp, Download, ClipboardList,
  ShieldAlert, Sparkles, ChevronDown, FileText,
  FileSpreadsheet, File, Clock, CheckCircle2, CalendarClock, Users,
  ArrowUpRight, ArrowDownRight, Minus, Info,
} from "lucide-react";
import { exportDashboardReport } from "../../utils/reportExport.js";

// ── Helpers ───────────────────────────────────────────────────────────────────

function daysFromToday(dateStr) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(dateStr);
  return Math.round((due - today) / 86400000);
}

// ── Sub-components ────────────────────────────────────────────────────────────

function WarningBanner({ ew }) {
  if (!ew) return null;

  const pctNow = (ew.current_proportion * 100).toFixed(0);
  const pctPrior = (ew.prior_proportion * 100).toFixed(0);
  const change = ew.prior_proportion > 0
    ? Math.round(((ew.current_proportion - ew.prior_proportion) / ew.prior_proportion) * 100)
    : null;

  // Too few assessments to read a rate. Report the shortfall plainly instead of
  // turning one SAM case into a 100% "emergency".
  if (ew.level === "insufficient_data")
    return (
      <div className="flex items-start gap-3 bg-sand border border-teal-100 text-teal-700 rounded-xl px-4 py-4 mb-6">
        <Info size={20} className="mt-0.5 shrink-0 text-teal-600" />
        <div>
          <p className="font-semibold text-teal-800">Not enough assessments for a reliable rate</p>
          <p className="text-sm mt-0.5 leading-relaxed">
            {ew.current_n} assessment{ew.current_n === 1 ? "" : "s"} in the last 4 weeks; at least {ew.min_n} are
            needed before an acute-malnutrition rate is meaningful. Individual cases are still tracked —
            see follow-up oversight below.
          </p>
        </div>
      </div>
    );

  if (ew.level === "emergency")
    return (
      <div className="flex items-start gap-3 bg-clay-100 border border-clay-200 text-clay-700 rounded-xl px-4 py-4 mb-6">
        <AlertTriangle size={20} className="mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="font-semibold">Emergency signal — acute malnutrition at {pctNow}%</p>
          <p className="text-sm mt-1 leading-relaxed">
            {ew.current_n} assessments in the last 4 weeks show acute malnutrition at or above the
            emergency threshold of {(ew.thresholds.emergency * 100).toFixed(0)}%.
            {change !== null && ` That is ${change > 0 ? "up" : "down"} ${Math.abs(change)}% from the prior 4-week window (${pctPrior}%).`}
            {" "}This is a surveillance signal — review the follow-ups below and consider a facility-level response.
          </p>
        </div>
      </div>
    );

  if (ew.level === "alert" || ew.rising)
    return (
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-4 mb-6">
        <TrendingUp size={20} className="mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="font-semibold">
            {ew.rising ? "Rising trend" : "Elevated rate"} — acute malnutrition at {pctNow}%
          </p>
          <p className="text-sm mt-1 leading-relaxed">
            {ew.rising
              ? `Acute malnutrition has risen from ${pctPrior}% to ${pctNow}% between periods (n=${ew.current_n}). Monitor closely.`
              : `Acute malnutrition is at ${pctNow}% of assessments (n=${ew.current_n}), above the alert threshold of ${(ew.thresholds.alert * 100).toFixed(0)}%.`}
          </p>
        </div>
      </div>
    );

  return (
    <div className="flex items-start gap-3 bg-teal-50 border border-teal-100 text-teal-700 rounded-xl px-4 py-4 mb-6">
      <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-semibold">Within normal range — {pctNow}% acute malnutrition</p>
        <p className="text-sm mt-0.5">
          {ew.current_n} assessments in the last 4 weeks. No elevated signal detected.
        </p>
      </div>
    </div>
  );
}

function ReportDropdown({ stats, trends, followups, user }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function close(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const options = [
    { format: "csv",   label: "CSV (.csv)",   Icon: FileText },
    { format: "excel", label: "Excel (.xlsx)", Icon: FileSpreadsheet },
    { format: "pdf",   label: "PDF (.pdf)",    Icon: File },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="btn-primary flex items-center gap-2 !py-2"
      >
        <Download size={15} /> Generate report
        <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-44 bg-white border border-teal-100 rounded-xl shadow-lg z-20 py-1">
          {options.map(({ format, label, Icon }) => (
            <button
              key={format}
              onClick={() => { setOpen(false); exportDashboardReport({ stats, trends, followups, supervisorName: user.name }, format); }}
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

function ClassificationBar({ counts, total }) {
  const bars = [
    { key: "SAM",       label: "SAM",       color: "bg-clay-500" },
    { key: "MAM",       label: "MAM",       color: "bg-amber-500" },
    { key: "Mild",      label: "Mild",      color: "bg-yellow-400" },
    { key: "Normal",    label: "Normal",    color: "bg-teal-500" },
    { key: "Overweight",label: "Overweight",color: "bg-orange-400" },
  ];
  return (
    <div className="space-y-2.5 mt-1">
      {bars.map(({ key, label, color }) => {
        const n = counts[key] || 0;
        const pct = total ? ((n / total) * 100).toFixed(1) : "0.0";
        const width = total ? Math.max((n / total) * 100, n > 0 ? 2 : 0) : 0;
        return (
          <div key={key}>
            <div className="flex justify-between text-xs text-teal-700/70 mb-1">
              <span>{label}</span>
              <span className="font-medium text-teal-800">{n} <span className="text-teal-700/50 font-normal">({pct}%)</span></span>
            </div>
            <div className="h-2 bg-teal-50 rounded-full overflow-hidden">
              <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${width}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function InsightPanel({ stats, ew, trends, districtName }) {
  // Rates need a denominator worth dividing by; counts are honest at any n.
  const minN = ew?.min_n ?? 30;
  const rateReliable = stats.total >= minN;
  const asPct = (n) => (rateReliable ? `${(((n || 0) / stats.total) * 100).toFixed(1)}%` : "—");

  // A 4-week window below min_n can't support a direction either.
  const trendKnown = ew && ew.level !== "insufficient_data";
  const trendDir = !trendKnown
    ? "unknown"
    : ew.current_proportion > ew.prior_proportion ? "rising"
    : ew.current_proportion < ew.prior_proportion ? "falling"
    : "stable";

  const TrendIcon  = trendDir === "rising" ? ArrowUpRight : trendDir === "falling" ? ArrowDownRight : Minus;
  const trendColor = trendDir === "rising" ? "text-red-400" : trendDir === "falling" ? "text-emerald-400" : "text-teal-100";

  const peakWeek = trends && trends.length
    ? trends.reduce((best, w) => ((w.sam || 0) + (w.mam || 0) > (best.sam || 0) + (best.mam || 0) ? w : best), trends[0])
    : null;

  // e.g. "Kigali District" or null — never double "District District"
  const districtLabel = districtName ? `${districtName} District` : null;

  const tiles = [
    { label: "SAM rate",  value: asPct(stats.counts.SAM),    note: `${stats.counts.SAM} cases`,         labelCls: "text-red-300",     borderCls: "border-red-500/40" },
    { label: "MAM rate",  value: asPct(stats.counts.MAM),    note: `${stats.counts.MAM} cases`,         labelCls: "text-amber-300",   borderCls: "border-amber-500/40" },
    { label: "Normal",    value: asPct(stats.counts.Normal), note: `${stats.counts.Normal || 0} cases`, labelCls: "text-emerald-300", borderCls: "border-emerald-500/40" },
  ];

  return (
    <div className="lg:col-span-2 bg-teal-800 rounded-xl p-6 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-amber-300" />
          <p className="text-sm font-semibold tracking-wide uppercase text-teal-50">
            {districtLabel ? `${districtLabel} — ` : ""}Snapshot
          </p>
        </div>
        <span className="text-xs text-teal-100 bg-teal-900 px-2.5 py-1 rounded-full border border-teal-700">
          {stats.total} total assessments
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-5">
        {tiles.map(({ label, value, note, labelCls, borderCls }) => (
          <div key={label} className={`bg-teal-700 border ${borderCls} rounded-xl px-3 py-3`}>
            <p className={`text-xs ${labelCls} mb-1 font-medium`}>{label}</p>
            <p className="text-2xl font-bold text-teal-50 leading-tight">{value}</p>
            <p className="text-xs text-teal-100 mt-1">{note}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2 text-sm text-teal-100 leading-relaxed">
        {stats.total === 0 ? (
          <p>No assessments recorded yet{districtLabel ? ` in ${districtLabel}` : ""}. Data will appear as health workers submit cases.</p>
        ) : (
          <>
            <p className="flex items-start gap-1.5">
              <TrendIcon size={16} className={`${trendColor} mt-0.5 shrink-0`} />
              {trendKnown ? (
                <span>
                  Acute malnutrition{districtLabel ? <> in <span className="font-semibold text-teal-50">{districtLabel}</span></> : ""} is{" "}
                  <span className="font-semibold text-teal-50">
                    {trendDir === "rising" ? "trending up" : trendDir === "falling" ? "trending down" : "stable"}
                  </span>{" "}
                  vs the prior 4-week window
                  {ew.prior_n > 0
                    ? ` (${(ew.prior_proportion * 100).toFixed(0)}% → ${(ew.current_proportion * 100).toFixed(0)}%).`
                    : "."}
                </span>
              ) : (
                <span>
                  Only <span className="font-semibold text-teal-50">{ew?.current_n ?? 0}</span> assessment
                  {(ew?.current_n ?? 0) === 1 ? "" : "s"} in the last 4 weeks — too few to report a rate or a
                  trend ({minN} needed).
                </span>
              )}
            </p>
            {peakWeek && ((peakWeek.sam || 0) + (peakWeek.mam || 0)) > 0 && (
              <p>
                Peak acute week in the last 8 weeks:{" "}
                <span className="font-semibold text-teal-50">
                  {String(peakWeek.week_start).slice(0, 10)}
                </span>{" "}
                with {(peakWeek.sam || 0) + (peakWeek.mam || 0)} acute cases.
              </p>
            )}
            <p>
              Of {stats.total} assessments{districtLabel ? ` in ${districtLabel}` : ""},{" "}
              <span className="font-semibold text-teal-50">{stats.acute}</span> are acute (SAM + MAM) and{" "}
              <span className="font-semibold text-teal-50">{stats.counts.Normal || 0}</span> are normal.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats]       = useState(null);
  const [trends, setTrends]     = useState(null);
  const [ew, setEw]             = useState(null);
  const [followups, setFollowups] = useState(null);
  const [error, setError]       = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [s, t, e, f] = await Promise.all([
          api.get("/dashboard/stats"),
          api.get("/dashboard/trends"),
          api.get("/dashboard/early-warning"),
          api.get("/dashboard/followups"),
        ]);
        setStats(s.data); setTrends(t.data); setEw(e.data); setFollowups(f.data);
      } catch (err) {
        setError(err.response?.data?.error || "Failed to load dashboard.");
      }
    })();
  }, []);

  if (error) return <div><Header title="Dashboard" /><ErrorNote message={error} /></div>;
  if (!stats) return <div><Header title="Dashboard" /><Spinner label="Loading dashboard" /></div>;

  // Prefer stats (freshest), fall back to what was stored at login, then null
  const resolvedDistrict = stats.district_name || user.district_name || null;

  // Below min_n, proportions are noise (1 SAM case = "100%"), so rates are withheld.
  // Counts and individual cases are always shown.
  const minN = ew?.min_n ?? 30;
  const rateReliable = stats.total >= minN;

  const districtLabel = resolvedDistrict
    ? `${resolvedDistrict} District · all facilities`
    : "All facilities";

  // Aggregate oversight — supervisors manage, they don't do clinical follow-ups,
  // so we surface counts + facility breakdown + a clinical escalation, not a
  // row-level worklist (which also keeps individual case data off this screen).
  const fu = followups || [];
  const overdueCount = fu.filter((f) => daysFromToday(f.follow_up_date) < 0).length;
  const dueSoonCount = fu.filter((f) => daysFromToday(f.follow_up_date) >= 0).length;

  // Critical: SAM cases more than 14 days overdue — a supervisor should escalate these.
  const samCritical = fu
    .filter((f) => f.classification === "SAM" && daysFromToday(f.follow_up_date) < -14)
    .sort((a, b) => new Date(a.follow_up_date) - new Date(b.follow_up_date));

  // Per-facility breakdown so the supervisor knows where to direct attention.
  const byFacility = Object.values(
    fu.reduce((acc, f) => {
      const name = f.facility_name || "Unknown facility";
      acc[name] = acc[name] || { facility: name, due: 0, overdue: 0 };
      if (daysFromToday(f.follow_up_date) < 0) acc[name].overdue += 1;
      else acc[name].due += 1;
      return acc;
    }, {})
  ).sort((a, b) => b.overdue - a.overdue || b.due - a.due);

  return (
    <div>
      <Header
        title={resolvedDistrict ? `${resolvedDistrict} District` : "Supervisor Dashboard"}
        subtitle={districtLabel}
        right={<ReportDropdown stats={stats} trends={trends} followups={followups} user={user} />}
      />

      <WarningBanner ew={ew} />

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <MetricCard icon={ClipboardList} label="Total assessments" value={stats.total} accent="teal" />
        <MetricCard
          icon={ShieldAlert}
          label="Acute (SAM + MAM)"
          value={stats.acute}
          accent="clay"
          trend={rateReliable ? `${(stats.gamProportion * 100).toFixed(1)}% of total` : undefined}
          trendDirection={stats.gamProportion >= 0.10 ? "down" : "up"}
        />
        <MetricCard
          icon={Clock}
          label="Follow-ups overdue"
          value={overdueCount}
          accent={overdueCount > 0 ? "clay" : "teal"}
        />
        <MetricCard
          icon={Users}
          label="Normal / Recovered"
          value={(stats.counts.Normal || 0) + (stats.counts.Mild || 0)}
          accent="teal"
          trend={rateReliable ? `${(((stats.counts.Normal || 0) + (stats.counts.Mild || 0)) / stats.total * 100).toFixed(1)}% of total` : undefined}
          trendDirection="up"
        />
      </div>

      {/* Charts row */}
      <p className="text-xs text-teal-700/50 uppercase tracking-widest mb-3 font-medium">Epidemiological overview</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
        <Card>
          <p className="text-xs text-teal-700/60 uppercase tracking-wide mb-1">
            GAM among assessed children
          </p>
          <GamGauge
            proportion={stats.gamProportion}
            label="of assessments"
            insufficient={!rateReliable}
            minN={minN}
          />
          <p className="text-xs text-teal-700/40 mt-1 leading-snug text-center">
            Children seen at a facility, not district prevalence.
          </p>
        </Card>

        <Card className="lg:col-span-2">
          <p className="text-xs text-teal-700/60 uppercase tracking-wide mb-2">8-week case trends</p>
          <TrendBarChart data={trends} />
          <div className="flex gap-4 text-xs text-teal-700/60 mt-2">
            <span><span className="inline-block w-3 h-2.5 align-middle mr-1 rounded-sm" style={{ background: "#a8543a" }} />SAM</span>
            <span><span className="inline-block w-3 h-2.5 align-middle mr-1 rounded-sm" style={{ background: "#d97706" }} />MAM</span>
            <span><span className="inline-block w-3 h-2.5 align-middle mr-1 rounded-sm" style={{ background: "#1f4e4a" }} />Other</span>
          </div>
        </Card>
      </div>

      {/* Classification + Insight row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
        <Card>
          <p className="text-xs text-teal-700/60 uppercase tracking-wide mb-3">Classification breakdown</p>
          <ClassificationBar counts={stats.counts} total={stats.total} />
        </Card>

        <InsightPanel stats={stats} ew={ew} trends={trends} districtName={resolvedDistrict} />
      </div>

      {/* Follow-up oversight — aggregate, not a worklist */}
      <p className="text-xs text-teal-700/50 uppercase tracking-widest mb-3 font-medium">Follow-up oversight</p>

      {/* Clinical escalation: SAM cases critically overdue */}
      {samCritical.length > 0 && (
        <div className="flex items-start gap-3 bg-clay-100 border border-clay-200 text-clay-700 rounded-xl px-4 py-4 mb-4">
          <ShieldAlert size={20} className="mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">
              {samCritical.length} SAM case{samCritical.length > 1 ? "s" : ""} critically overdue (&gt;14 days)
            </p>
            <p className="text-sm mt-1 leading-relaxed">
              Severe acute malnutrition follow-ups this far overdue need escalation to the responsible facility.
            </p>
            <div className="flex flex-wrap gap-2 mt-2.5">
              {samCritical.map((f) => (
                <span key={f.id} className="inline-flex items-center gap-1.5 bg-white/70 border border-clay-200 rounded-full px-2.5 py-1 text-xs font-medium">
                  {f.case_id}
                  <span className="text-clay-500">· {f.facility_name || "—"}</span>
                  <span className="text-clay-700 font-semibold">{Math.abs(daysFromToday(f.follow_up_date))}d</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Summary tiles */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <MetricCard icon={CalendarClock} label="In follow-up window" value={fu.length} accent="teal" />
        <MetricCard icon={Clock} label="Overdue" value={overdueCount} accent={overdueCount > 0 ? "clay" : "teal"} />
        <MetricCard icon={ClipboardList} label="Due within 7 days" value={dueSoonCount} accent="teal" />
      </div>

      {/* Per-facility breakdown */}
      <Card className="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-teal-50">
          <p className="font-semibold text-teal-800">By facility</p>
          <p className="text-xs text-teal-700/50 mt-0.5">Where follow-ups are concentrated — direct attention to facilities with overdue cases.</p>
        </div>

        {followups === null && <div className="p-6"><Spinner label="Loading follow-ups" /></div>}

        {followups && byFacility.length === 0 && (
          <div className="py-10 text-center">
            <CheckCircle2 className="mx-auto mb-2 text-teal-300" size={28} />
            <p className="text-sm text-teal-700/60 font-medium">No follow-ups due right now</p>
            <p className="text-xs text-teal-700/40 mt-0.5">Cases due within 7 days will appear here.</p>
          </div>
        )}

        {followups && byFacility.length > 0 && (
          <>
            <div className="grid grid-cols-[2fr_1fr_1fr] px-5 py-2.5 bg-sand text-xs uppercase tracking-wide text-teal-700/60">
              <span>Facility</span>
              <span className="text-right">Overdue</span>
              <span className="text-right">Due ≤ 7 days</span>
            </div>
            {byFacility.map((row) => (
              <div key={row.facility} className={`grid grid-cols-[2fr_1fr_1fr] px-5 py-3 border-t border-teal-50 text-sm items-center ${row.overdue > 0 ? "bg-clay-50/40" : ""}`}>
                <span className="font-medium text-teal-800">{row.facility}</span>
                <span className={`text-right font-semibold ${row.overdue > 0 ? "text-clay-700" : "text-teal-700/40"}`}>{row.overdue}</span>
                <span className="text-right text-teal-700/70">{row.due}</span>
              </div>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}
