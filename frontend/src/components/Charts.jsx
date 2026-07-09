import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, RadialBarChart, RadialBar } from "recharts";

const CLASS_COLORS = {
  SAM: "#a8543a",
  MAM: "#d97706",
  Mild: "#ca8a04",
  Normal: "#1f4e4a",
  Overweight: "#c2410c",
};

// Donut chart: classification breakdown
export function ClassificationDonut({ counts }) {
  const data = Object.entries(counts)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => ({ name: k, value: v }));
  const total = data.reduce((s, d) => s + d.value, 0);

  if (total === 0) {
    return <div className="h-44 flex items-center justify-center text-sm text-teal-700/50">No data yet</div>;
  }

  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={176}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2}>
            {data.map((d) => <Cell key={d.name} fill={CLASS_COLORS[d.name] || "#999"} />)}
          </Pie>
          <Tooltip formatter={(v, n) => [`${v} cases`, n]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="font-display text-2xl text-teal-800">{total}</span>
        <span className="text-xs text-teal-700/60">total</span>
      </div>
    </div>
  );
}

export function ClassificationLegend({ counts }) {
  const total = Object.values(counts).reduce((s, v) => s + v, 0) || 1;
  return (
    <div className="space-y-1.5 mt-2">
      {Object.entries(counts).filter(([, v]) => v > 0).map(([k, v]) => (
        <div key={k} className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: CLASS_COLORS[k] }} />
            <span className="text-teal-700/80">{k}</span>
          </span>
          <span className="text-teal-700/60">{v} · {Math.round(100 * v / total)}%</span>
        </div>
      ))}
    </div>
  );
}

// Radial gauge: GAM proportion vs a reference line.
// `insufficient` blanks the reading: a proportion from a handful of assessments
// (1 SAM case = "100%") would otherwise look like a catastrophic rate.
export function GamGauge({ proportion, label, insufficient = false, minN }) {
  const pct = Math.round(proportion * 100);
  const data = [{
    value: insufficient ? 0 : pct,
    fill: pct >= 15 ? "#a8543a" : pct >= 10 ? "#d97706" : "#1f4e4a",
  }];
  return (
    <div className="relative flex flex-col items-center">
      <ResponsiveContainer width="100%" height={150}>
        <RadialBarChart innerRadius="70%" outerRadius="100%" data={data} startAngle={90} endAngle={-270}>
          <RadialBar dataKey="value" cornerRadius={20} background={{ fill: "#f0f5f4" }} max={100} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none" style={{ top: -8 }}>
        {insufficient ? (
          <>
            <span className="font-display text-3xl text-teal-700/30">—</span>
            <span className="text-xs text-teal-700/50 text-center px-2">needs {minN}+ assessments</span>
          </>
        ) : (
          <>
            <span className="font-display text-3xl text-teal-800">{pct}%</span>
            <span className="text-xs text-teal-700/60">{label}</span>
          </>
        )}
      </div>
    </div>
  );
}

// Stacked bar chart: weekly SAM/MAM/Other trend
export function TrendBarChart({ data }) {
  if (!data || data.length === 0) {
    return <div className="h-48 flex items-center justify-center text-sm text-teal-700/50">No trend data yet</div>;
  }
  const chartData = data.map((d) => ({
    week: String(d.week_start).slice(5, 10),
    SAM: Number(d.sam),
    MAM: Number(d.mam),
    Other: Number(d.other),
  }));
  return (
    <ResponsiveContainer width="100%" height={190}>
      <BarChart data={chartData} barCategoryGap={10}>
        <XAxis dataKey="week" tick={{ fontSize: 10, fill: "#1f4e4a99" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 10, fill: "#1f4e4a99" }} axisLine={false} tickLine={false} width={24} />
        <Tooltip />
        <Bar dataKey="Other" stackId="a" fill="#1f4e4a" radius={[0,0,0,0]} />
        <Bar dataKey="MAM" stackId="a" fill="#d97706" radius={[0,0,0,0]} />
        <Bar dataKey="SAM" stackId="a" fill="#a8543a" radius={[4,4,0,0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
