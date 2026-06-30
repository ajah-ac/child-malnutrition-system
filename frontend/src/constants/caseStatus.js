// Case lifecycle shared across the care UI.
// Open states keep a case active; exit outcomes close it (IMAM programme outcomes).

export const OPEN_STATUSES = ["new", "in_treatment"];

// Exit outcomes a health worker can record, in menu order.
export const EXIT_OUTCOMES = [
  { value: "recovered",     label: "Recovered",     tone: "teal" },
  { value: "referred",      label: "Referred",      tone: "amber" },
  { value: "defaulted",     label: "Defaulted",     tone: "clay" },
  { value: "non_recovered", label: "Non-recovered", tone: "clay" },
  { value: "died",          label: "Died",          tone: "clay" },
];

export const STATUS_LABEL = {
  new: "New",
  in_treatment: "In treatment",
  recovered: "Recovered",
  referred: "Referred",
  defaulted: "Defaulted",
  non_recovered: "Non-recovered",
  died: "Died",
};

const STATUS_TONE = {
  new: "teal",
  in_treatment: "amber",
  recovered: "teal",
  referred: "amber",
  defaulted: "clay",
  non_recovered: "clay",
  died: "clay",
};

// Tailwind badge classes per tone.
const TONE_BADGE = {
  teal: "bg-teal-100 text-teal-700",
  amber: "bg-amber-100 text-amber-800",
  clay: "bg-clay-100 text-clay-700",
};

export const isOpen = (status) => OPEN_STATUSES.includes(status);
export const isClosed = (status) => !!status && !isOpen(status);
export const statusLabel = (status) => STATUS_LABEL[status] || status || "—";
export const statusBadgeClass = (status) => TONE_BADGE[STATUS_TONE[status]] || "bg-gray-100 text-gray-600";
