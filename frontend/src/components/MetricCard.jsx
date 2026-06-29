import { TrendingUp, TrendingDown } from "lucide-react";

// A dashboard metric card: icon, label, big number, optional trend.
export function MetricCard({ icon: Icon, label, value, accent = "teal", trend, trendDirection }) {
  const ACCENT = {
    teal:  { bg: "bg-teal-50",  icon: "text-teal-700",  text: "text-teal-800" },
    clay:  { bg: "bg-clay-50",  icon: "text-clay-600",  text: "text-clay-700" },
    amber: { bg: "bg-amber-50", icon: "text-amber-600", text: "text-amber-700" },
  }[accent] || { bg: "bg-teal-50", icon: "text-teal-700", text: "text-teal-800" };

  return (
    <div className="bg-white rounded-xl border border-teal-100 shadow-sm p-4 flex items-center justify-between transition-shadow hover:shadow-md">
      <div>
        <p className="text-xs text-teal-700/60 mb-1">{label}</p>
        <p className={`font-display text-3xl ${ACCENT.text}`}>{value}</p>
        {trend != null && (
          <p className={`text-xs mt-1 flex items-center gap-1 ${trendDirection === "down" ? "text-clay-600" : "text-teal-600"}`}>
            {trendDirection === "down" ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
            {trend}
          </p>
        )}
      </div>
      {Icon && (
        <div className={`w-11 h-11 rounded-lg ${ACCENT.bg} flex items-center justify-center shrink-0`}>
          <Icon size={20} className={ACCENT.icon} />
        </div>
      )}
    </div>
  );
}
