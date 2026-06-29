import { Search } from "lucide-react";

export default function Header({ title, subtitle, search, onSearchChange, searchPlaceholder, right }) {
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
      <div>
        <h1 className="font-display text-3xl text-teal-800">{title}</h1>
        <p className="text-teal-700/60 text-sm mt-0.5">{subtitle || today}</p>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        {search !== undefined && (
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-teal-700/40 pointer-events-none" />
            <label htmlFor="header-search" className="sr-only">{searchPlaceholder || "Search"}</label>
            <input
              id="header-search"
              type="search"
              className="field !pl-9 !py-2 w-44 sm:w-56"
              placeholder={searchPlaceholder || "Search..."}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
        )}
        {right}
      </div>
    </div>
  );
}
