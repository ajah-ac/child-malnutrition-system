// Small shared UI primitives: Card, Spinner, EmptyState, Toast, Badge
import { AlertCircle, CheckCircle2, Inbox, Loader2 } from "lucide-react";

export function Card({ children, className = "" }) {
  return <div className={`bg-white rounded-xl border border-teal-100 p-6 ${className}`}>{children}</div>;
}

export function Spinner({ label = "Loading" }) {
  return (
    <div className="flex items-center gap-2 text-teal-700 py-8 justify-center">
      <Loader2 className="animate-spin" size={18} /> <span className="text-sm">{label}</span>
    </div>
  );
}

export function EmptyState({ title, hint }) {
  return (
    <div className="text-center py-12 text-teal-700/70">
      <Inbox className="mx-auto mb-3" size={28} />
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm mt-1">{hint}</p>}
    </div>
  );
}

export function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 bg-clay-50 text-clay-700 border border-clay-100 rounded-lg px-3 py-2 text-sm">
      <AlertCircle size={16} className="mt-0.5 shrink-0" /> <span>{message}</span>
    </div>
  );
}

export function SuccessNote({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 bg-teal-50 text-teal-700 border border-teal-100 rounded-lg px-3 py-2 text-sm">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> <span>{message}</span>
    </div>
  );
}

const BADGE = {
  SAM: "bg-clay-100 text-clay-700",
  MAM: "bg-amber-100 text-amber-800",
  Mild: "bg-yellow-50 text-yellow-700",
  Normal: "bg-teal-100 text-teal-700",
  Overweight: "bg-orange-100 text-orange-700",
};
export function ClassBadge({ value }) {
  return <span className={`px-2.5 py-1 rounded-md text-sm font-medium ${BADGE[value] || "bg-gray-100"}`}>{value}</span>;
}
