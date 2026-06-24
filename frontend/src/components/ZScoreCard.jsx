import { AlertTriangle, TrendingDown, BarChart3 } from "lucide-react";

// Visual z-score card: value, a position bar showing where it sits against
// the -3/-2/0 reference bands, and a short interpretive label.
function interpret(label, z) {
  if (z == null || Number.isNaN(z)) return { text: "No data", tone: "neutral" };
  if (label === "WHZ") {
    if (z < -3) return { text: "Critical: below -3 SD (severe wasting)", tone: "critical" };
    if (z < -2) return { text: "Below -2 SD (moderate wasting)", tone: "warning" };
    if (z > 2) return { text: "Above +2 SD (overweight)", tone: "warning" };
    return { text: "Within normal range", tone: "ok" };
  }
  if (label === "HAZ") {
    if (z < -3) return { text: "Critical: severe stunting", tone: "critical" };
    if (z < -2) return { text: "Below -2 SD (stunting observed)", tone: "warning" };
    return { text: "Within normal range", tone: "ok" };
  }
  // WAZ
  if (z < -3) return { text: "Critical: underweight status severe", tone: "critical" };
  if (z < -2) return { text: "Below -2 SD (underweight)", tone: "warning" };
  return { text: "Within normal range", tone: "ok" };
}

const TONE_STYLE = {
  critical: { text: "text-clay-700", bar: "bg-clay-600" },
  warning:  { text: "text-amber-700", bar: "bg-amber-500" },
  ok:       { text: "text-teal-700",  bar: "bg-teal-600" },
  neutral:  { text: "text-teal-700/50", bar: "bg-teal-200" },
};

const ICONS = { WHZ: TrendingDown, HAZ: BarChart3, WAZ: AlertTriangle };

export function ZScoreCard({ label, value, fullName }) {
  const z = typeof value === "number" ? value : parseFloat(value);
  const info = interpret(label, z);
  const style = TONE_STYLE[info.tone];
  const Icon = ICONS[label] || BarChart3;
  // Map z-score (-4 to +4 clamp) to a 0-100% bar position
  const pct = Math.max(0, Math.min(100, ((z + 4) / 8) * 100));

  return (
    <div className="bg-white rounded-xl border border-teal-100 p-4">
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs text-teal-700/60 uppercase tracking-wide">{fullName || label}</p>
        <Icon size={14} className={style.text} />
      </div>
      <p className={`font-display text-2xl ${style.text}`}>{Number.isFinite(z) ? z.toFixed(1) : "—"} <span className="text-sm font-sans">SD</span></p>
      <div className="h-1.5 bg-teal-50 rounded-full mt-3 overflow-hidden">
        <div className={`h-full ${style.bar} rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <p className={`text-xs mt-2 ${style.text}`}>{info.text}</p>
    </div>
  );
}
