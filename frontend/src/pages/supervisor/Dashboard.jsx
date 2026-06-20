import { useEffect, useState } from "react";
import api from "../../api/client.js";
import { Card, Spinner, ErrorNote, EmptyState } from "../../components/UI.jsx";
import { AlertTriangle, TrendingUp, Activity } from "lucide-react";

const METRIC = [
  ["SAM", "bg-clay-100 text-clay-700"],
  ["MAM", "bg-amber-100 text-amber-800"],
  ["Mild", "bg-yellow-50 text-yellow-700"],
  ["Normal", "bg-teal-100 text-teal-700"],
  ["Overweight", "bg-orange-100 text-orange-700"],
];

function WarningBanner({ ew }) {
  if (!ew) return null;
  if (ew.level === "emergency")
    return (
      <div className="flex items-start gap-3 bg-clay-100 border border-clay-200 text-clay-700 rounded-xl px-4 py-3 mb-6">
        <AlertTriangle size={20} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-medium">Emergency-level acute malnutrition signal</p>
          <p className="text-sm mt-0.5">
            Acute malnutrition is {(ew.current_proportion*100).toFixed(0)}% of recent assessments
            (n={ew.current_n}), at or above the emergency threshold of {(ew.thresholds.emergency*100).toFixed(0)}%.
            This signal warrants investigation; it is not a confirmed outbreak.
          </p>
        </div>
      </div>
    );
  if (ew.level === "alert" || ew.rising)
    return (
      <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 mb-6">
        <TrendingUp size={20} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-medium">{ew.rising ? "Rising acute malnutrition" : "Elevated acute malnutrition"}</p>
          <p className="text-sm mt-0.5">
            Now {(ew.current_proportion*100).toFixed(0)}% of assessments (n={ew.current_n}),
            up from {(ew.prior_proportion*100).toFixed(0)}% in the prior period. Worth monitoring.
          </p>
        </div>
      </div>
    );
  return (
    <div className="flex items-start gap-3 bg-teal-50 border border-teal-100 text-teal-700 rounded-xl px-4 py-3 mb-6">
      <Activity size={20} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-medium">No acute malnutrition alert</p>
        <p className="text-sm mt-0.5">
          Acute malnutrition is {(ew.current_proportion*100).toFixed(0)}% of recent assessments (n={ew.current_n}), within normal range.
        </p>
      </div>
    </div>
  );
}

function TrendChart({ data }) {
  if (!data || data.length === 0)
    return <EmptyState title="No trend data yet" hint="Trends appear as assessments accumulate over weeks." />;
  const max = Math.max(...data.map((d) => Number(d.sam) + Number(d.mam) + Number(d.other)), 1);
  const W = 600, H = 160, pad = 24;
  const x = (i) => pad + (i * (W - 2*pad)) / Math.max(data.length - 1, 1);
  const y = (v) => H - pad - (v / max) * (H - 2*pad);
  const line = (key) => data.map((d, i) => `${x(i)},${y(Number(d[key]))}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <polyline points={line("other")} fill="none" stroke="#1f4e4a" strokeWidth="1.5" />
      <polyline points={data.map((d,i)=>`${x(i)},${y(Number(d.mam))}`).join(" ")} fill="none" stroke="#BA7517" strokeWidth="1.5" />
      <polyline points={data.map((d,i)=>`${x(i)},${y(Number(d.sam))}`).join(" ")} fill="none" stroke="#a8543a" strokeWidth="1.5" />
      {data.map((d,i)=>(
        <text key={i} x={x(i)} y={H-6} fontSize="9" fill="#88a" textAnchor="middle">{String(d.week_start).slice(5)}</text>
      ))}
    </svg>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [trends, setTrends] = useState(null);
  const [ew, setEw] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [s, t, e] = await Promise.all([
          api.get("/dashboard/stats"),
          api.get("/dashboard/trends"),
          api.get("/dashboard/early-warning"),
        ]);
        setStats(s.data); setTrends(t.data); setEw(e.data);
      } catch (err) {
        setError(err.response?.data?.error || "Failed to load dashboard.");
      }
    })();
  }, []);

  if (error) return <div><h1 className="font-display text-3xl text-teal-800 mb-4">Dashboard</h1><ErrorNote message={error} /></div>;
  if (!stats) return <div><h1 className="font-display text-3xl text-teal-800 mb-4">Dashboard</h1><Spinner label="Loading dashboard" /></div>;

  return (
    <div>
      <h1 className="font-display text-3xl text-teal-800 mb-1">Surveillance overview</h1>
      <p className="text-teal-700/60 mb-6">Your district · all assessments</p>

      <WarningBanner ew={ew} />

      <div className="grid grid-cols-3 gap-3 mb-6">
        <Card className="p-4">
          <p className="text-xs text-teal-700/60">Total assessments</p>
          <p className="text-2xl font-semibold text-teal-800">{stats.total}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-teal-700/60">Acute (SAM+MAM)</p>
          <p className="text-2xl font-semibold text-clay-700">{stats.acute}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-teal-700/60">GAM proportion</p>
          <p className="text-2xl font-semibold text-teal-800">{(stats.gamProportion*100).toFixed(1)}%</p>
        </Card>
      </div>

      <div className="grid grid-cols-5 gap-2 mb-6">
        {METRIC.map(([k, cls]) => (
          <div key={k} className={`rounded-lg p-3 ${cls}`}>
            <p className="text-xs">{k}</p>
            <p className="text-xl font-semibold">{stats.counts[k]}</p>
          </div>
        ))}
      </div>

      <Card className="mb-2">
        <p className="text-sm font-medium text-teal-800 mb-3">Classification trend (last 8 weeks)</p>
        <TrendChart data={trends} />
        <div className="flex gap-4 text-xs text-teal-700/60 mt-2">
          <span><span className="inline-block w-3 h-0.5 align-middle mr-1" style={{background:"#a8543a"}}></span>SAM</span>
          <span><span className="inline-block w-3 h-0.5 align-middle mr-1" style={{background:"#BA7517"}}></span>MAM</span>
          <span><span className="inline-block w-3 h-0.5 align-middle mr-1" style={{background:"#1f4e4a"}}></span>Other</span>
        </div>
      </Card>
    </div>
  );
}
