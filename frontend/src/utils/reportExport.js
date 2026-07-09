import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// ── helpers ────────────────────────────────────────────────────────────────────

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

// ── Supervisor dashboard report ────────────────────────────────────────────────

/**
 * @param {{ stats, trends, followups }} data  already-fetched dashboard data
 * @param {"csv"|"excel"|"pdf"} format
 */
// Mirrors MIN_WINDOW_N in dashboard.controller.js: below this many assessments a
// proportion is noise (1 SAM case reads as "100%"), so the report withholds it.
const MIN_RATE_N = 30;

export function exportDashboardReport(data, format) {
  const { stats, trends, followups, supervisorName } = data;
  const district = stats.district_name || "District";
  const slug = district.toLowerCase().replace(/\s+/g, "-");
  const filename = `nutricare-${slug}-${today()}`;
  const reportTitle = `NutriCare — ${district} District Report`;

  const gamCell = stats.total >= MIN_RATE_N
    ? `${(stats.gamProportion * 100).toFixed(1)}%`
    : `n/a (needs ${MIN_RATE_N}+ assessments, have ${stats.total})`;

  const summaryRows = [
    ["Metric", "Value"],
    ["District", `${district} District`],
    ["Prepared by", supervisorName || "Supervisor"],
    ["Generated", today()],
    ["Total assessments", stats.total],
    ["Acute cases (SAM + MAM)", stats.acute],
    ["GAM among assessed children", gamCell],
    ...(stats.counts
      ? Object.entries(stats.counts).map(([k, v]) => [`Classification – ${k}`, v])
      : []),
  ];

  const followupHeaders = ["Case ID", "Age (mo)", "Classification", "Follow-up date", "Status"];
  const followupRows = (followups || []).map((f) => [
    f.case_id,
    f.age_months,
    f.classification,
    f.follow_up_date,
    f.case_status,
  ]);

  const trendHeaders = ["Week", "SAM", "MAM", "Other"];
  const trendRows = (trends || []).map((t) => [t.week_start ?? t.week, t.sam ?? t.SAM ?? 0, t.mam ?? t.MAM ?? 0, t.other ?? 0]);

  if (format === "csv") {
    const rows = [
      [reportTitle, `Generated: ${today()}`],
      [],
      ...summaryRows,
      [],
      [`Follow-ups Due / Overdue — ${district} District`],
      followupHeaders,
      ...followupRows,
      [],
      [`8-Week Case Trends — ${district} District`],
      trendHeaders,
      ...trendRows,
    ];
    const csv = rows.map((r) => r.map((c) => `"${c ?? ""}"`).join(",")).join("\n");
    downloadBlob(new Blob([csv], { type: "text/csv" }), `${filename}.csv`);
    return;
  }

  if (format === "excel") {
    const wb = XLSX.utils.book_new();

    const summaryWs = XLSX.utils.aoa_to_sheet([[reportTitle, `Generated: ${today()}`], [], ...summaryRows]);
    XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");

    const followupWs = XLSX.utils.aoa_to_sheet([
      [`${district} District — Follow-ups Due / Overdue`],
      [],
      followupHeaders,
      ...followupRows,
    ]);
    XLSX.utils.book_append_sheet(wb, followupWs, "Follow-ups");

    const trendWs = XLSX.utils.aoa_to_sheet([
      [`${district} District — 8-Week Case Trends`],
      [],
      trendHeaders,
      ...trendRows,
    ]);
    XLSX.utils.book_append_sheet(wb, trendWs, "Trends");

    XLSX.writeFile(wb, `${filename}.xlsx`);
    return;
  }

  if (format === "pdf") {
    const doc = new jsPDF();
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFontSize(16);
    doc.setTextColor(31, 78, 74);
    doc.text(reportTitle, pageW / 2, 18, { align: "center" });

    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `${district} District  ·  Prepared by: ${supervisorName || "Supervisor"}  ·  Generated: ${today()}`,
      pageW / 2, 25, { align: "center" }
    );

    doc.setFontSize(11);
    doc.setTextColor(31, 78, 74);
    doc.text("Summary", 14, 35);

    autoTable(doc, {
      startY: 39,
      head: [["Metric", "Value"]],
      body: summaryRows.slice(1),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [31, 78, 74] },
    });

    let y = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(11);
    doc.setTextColor(31, 78, 74);
    doc.text(`Follow-ups Due / Overdue — ${district} District`, 14, y);

    autoTable(doc, {
      startY: y + 4,
      head: [followupHeaders],
      body: followupRows,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [31, 78, 74] },
    });

    y = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(11);
    doc.setTextColor(31, 78, 74);
    doc.text(`8-Week Case Trends — ${district} District`, 14, y);

    autoTable(doc, {
      startY: y + 4,
      head: [trendHeaders],
      body: trendRows,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [31, 78, 74] },
    });

    doc.save(`${filename}.pdf`);
  }
}

// ── Health worker — single child's case history ───────────────────────────────

/**
 * @param {{ case_id, first_name, last_name, age_months, sex, history: Array }} child
 * @param {"csv"|"excel"|"pdf"} format
 */
export function exportCaseHistory(child, format) {
  const name = [child.first_name, child.last_name].filter(Boolean).join(" ") || "—";
  const filename = `nutricare-case-${String(child.case_id).replace(/\s+/g, "-")}-${today()}`;
  const reportTitle = `NutriCare — Case Record ${child.case_id}`;

  const infoRows = [
    ["Case ID", child.case_id],
    ["Name", name],
    ["Age (months)", child.age_months],
    ["Sex", child.sex === "male" ? "Male" : "Female"],
    ["Records", (child.history || []).length],
    ["Generated", today()],
  ];

  const headers = ["Date", "Classification", "WHZ", "HAZ", "WAZ", "Weight (kg)", "Height (cm)", "MUAC (mm)", "Oedema", "Follow-up", "Status"];
  const rows = (child.history || []).map((h) => [
    h.assessed_at ? new Date(h.assessed_at).toISOString().slice(0, 10) : "—",
    h.classification ?? "—",
    h.whz ?? "—",
    h.haz ?? "—",
    h.waz ?? "—",
    h.weight ?? "—",
    h.height ?? "—",
    h.muac ?? "—",
    h.oedema ? "Yes" : "No",
    h.follow_up_date ?? "—",
    h.case_status ?? "—",
  ]);

  if (format === "csv") {
    const all = [[reportTitle], [], ...infoRows, [], headers, ...rows];
    const csv = all.map((r) => r.map((c) => `"${c ?? ""}"`).join(",")).join("\n");
    downloadBlob(new Blob([csv], { type: "text/csv" }), `${filename}.csv`);
    return;
  }

  if (format === "excel") {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      [reportTitle],
      [],
      ...infoRows,
      [],
      headers,
      ...rows,
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "Case Record");
    XLSX.writeFile(wb, `${filename}.xlsx`);
    return;
  }

  if (format === "pdf") {
    const doc = new jsPDF({ orientation: "landscape" });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFontSize(16);
    doc.setTextColor(31, 78, 74);
    doc.text(reportTitle, pageW / 2, 18, { align: "center" });

    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `${name}  ·  ${child.age_months} mo  ·  ${child.sex === "male" ? "Male" : "Female"}  ·  Generated: ${today()}`,
      pageW / 2, 25, { align: "center" }
    );

    autoTable(doc, {
      startY: 32,
      head: [["Assessment history"]],
      body: [],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [31, 78, 74] },
    });

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 2,
      head: [headers],
      body: rows,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [31, 78, 74] },
    });

    doc.save(`${filename}.pdf`);
  }
}

// ── Health worker — My Cases report ───────────────────────────────────────────

/**
 * @param {Array} cases  rows from /assessments/mine
 * @param {"csv"|"excel"|"pdf"} format
 */
export function exportCasesReport(cases, format) {
  const filename = `nutricare-my-cases-${today()}`;

  const headers = ["Case ID", "Name", "Age (mo)", "Classification", "WHZ", "HAZ", "WAZ", "MUAC", "Follow-up date", "Status"];
  const rows = cases.map((r) => [
    r.case_id,
    [r.first_name, r.last_name].filter(Boolean).join(" ") || "—",
    r.age_months,
    r.classification ?? "—",
    r.whz ?? "—",
    r.haz ?? "—",
    r.waz ?? "—",
    r.muac ?? "—",
    r.follow_up_date ?? "—",
    r.case_status,
  ]);

  if (format === "csv") {
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${c ?? ""}"`).join(",")).join("\n");
    downloadBlob(new Blob([csv], { type: "text/csv" }), `${filename}.csv`);
    return;
  }

  if (format === "excel") {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["NutriCare — My Cases", `Generated: ${today()}`],
      [],
      headers,
      ...rows,
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "My Cases");
    XLSX.writeFile(wb, `${filename}.xlsx`);
    return;
  }

  if (format === "pdf") {
    const doc = new jsPDF({ orientation: "landscape" });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFontSize(16);
    doc.setTextColor(31, 78, 74);
    doc.text("NutriCare — My Cases Report", pageW / 2, 18, { align: "center" });

    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(`Generated: ${today()}  ·  ${cases.length} record(s)`, pageW / 2, 25, { align: "center" });

    autoTable(doc, {
      startY: 32,
      head: [headers],
      body: rows,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [31, 78, 74] },
    });

    doc.save(`${filename}.pdf`);
  }
}
