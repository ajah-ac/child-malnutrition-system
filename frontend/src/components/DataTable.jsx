// Accessible, responsive table. Renders a real <table> (semantic + screen-reader
// friendly) that collapses to stacked cards on mobile via the .data-table CSS.
//
// columns: [{ key, header, render?(row), align?: "right", mobileLabel? }]
//   render defaults to row[key]. mobileLabel overrides the data-label shown on
//   mobile (pass "" to hide the label, e.g. for an action cell).
// rowKey(row) -> unique key. onRowClick makes rows clickable + keyboard-operable.
export default function DataTable({ columns, rows, rowKey, onRowClick, rowClassName, caption }) {
  const clickable = typeof onRowClick === "function";

  return (
    <div className="data-table-wrap overflow-x-auto">
      <table className="data-table text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.align === "right" ? "!text-right" : ""}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={clickable ? () => onRowClick(row) : undefined}
              onKeyDown={clickable ? (e) => { if (e.key === "Enter") onRowClick(row); } : undefined}
              tabIndex={clickable ? 0 : undefined}
              role={clickable ? "button" : undefined}
              className={`${clickable ? "cursor-pointer hover:bg-sand/60 focus:bg-sand/60 focus-visible:bg-sand/60 transition-colors" : ""} ${rowClassName ? rowClassName(row) : ""}`}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  data-label={c.mobileLabel ?? c.header}
                  className={c.align === "right" ? "text-right" : ""}
                >
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
