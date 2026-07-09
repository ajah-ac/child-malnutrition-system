import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useState } from "react";
import { Activity, LogOut, ClipboardList, LayoutDashboard, Users, ListChecks, UserPlus, FileText, Menu, X, Settings } from "lucide-react";

// Navigation per role — only shows what each role can reach
const NAV = {
  health_worker: [
    { to: "/", label: "Home", icon: LayoutDashboard },
    { to: "/new", label: "New assessment", icon: ClipboardList },
    { to: "/queue", label: "Priority queue", icon: ListChecks },
    { to: "/cases", label: "My cases", icon: FileText },
  ],
  triage_clerk: [
    { to: "/intake", label: "Intake", icon: UserPlus },
    { to: "/queue", label: "Priority queue", icon: ListChecks },
  ],
  supervisor: [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/approvals", label: "Approvals", icon: Users },
  ],
  admin: [
    { to: "/users", label: "Users", icon: Users },
    { to: "/facilities", label: "Facilities", icon: LayoutDashboard },
  ],
};

const ROLE_LABEL = {
  health_worker: "Clinical Health Worker",
  triage_clerk: "Triage Clerk",
  supervisor: "Supervisor",
  admin: "Administrator",
};

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const nav = NAV[user.role] || [];
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const initials = (user.name || "?").split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  // Scope shown under the user's role: facility for field staff, district for
  // supervisors, system-wide for admins (who span all districts).
  let scope;
  if (user.role === "health_worker" || user.role === "triage_clerk") {
    scope = user.facility_name;
  } else if (user.role === "supervisor") {
    scope = user.district_name && `${user.district_name} District`;
  } else if (user.role === "admin") {
    scope = "System-wide";
  }

  return (
    <div className="min-h-screen flex">
      {/* Mobile top bar */}
      <div className="sm:hidden fixed top-0 left-0 right-0 z-30 bg-teal-800 text-teal-50 flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity size={20} className="text-clay-100" />
          <span className="font-display text-lg">NutriCare</span>
        </div>
        <button onClick={() => setMobileOpen(true)} aria-label="Open navigation menu" aria-expanded={mobileOpen} className="p-1.5"><Menu size={22} /></button>
      </div>

      {/* Sidebar (overlay on mobile, static on sm+) */}
      {mobileOpen && (
        <div className="sm:hidden fixed inset-0 bg-black/40 z-40" onClick={() => setMobileOpen(false)} />
      )}
      <aside aria-label="Sidebar" className={`w-60 bg-teal-800 text-teal-50 flex flex-col shrink-0 fixed sm:static inset-y-0 left-0 z-50 transform transition-transform ${mobileOpen ? "translate-x-0" : "-translate-x-full"} sm:translate-x-0`}>
        <div className="sm:hidden flex justify-end px-4 pt-3">
          <button onClick={() => setMobileOpen(false)} aria-label="Close navigation menu" className="text-teal-100"><X size={20} /></button>
        </div>
        <div className="px-5 py-5 flex items-center gap-2 border-b border-teal-700">
          <Activity size={22} className="text-clay-100" />
          <span className="font-display text-xl">NutriCare</span>
        </div>
        <div className="px-5 py-4 flex items-center gap-3 border-b border-teal-700/60">
          <div className="w-9 h-9 rounded-full bg-clay-100 text-clay-700 flex items-center justify-center text-sm font-semibold shrink-0">
            {initials}
          </div>
          <div className="overflow-hidden">
            <p className="text-sm font-medium truncate">{user.name}</p>
            <p className="text-xs text-teal-100 truncate">{ROLE_LABEL[user.role]}</p>
            {scope && (
              <p className="text-xs text-teal-100/60 truncate">{scope}</p>
            )}
          </div>
        </div>
        <nav aria-label="Primary" className="flex-1 px-3 py-4 space-y-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${
                  isActive ? "bg-teal-700 text-white" : "text-teal-100 hover:bg-teal-700/50"
                }`
              }
            >
              <Icon size={17} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-teal-700 space-y-1">
          <NavLink
            to="/settings"
            end
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${
                isActive ? "bg-teal-700 text-white" : "text-teal-100 hover:bg-teal-700/50"
              }`
            }
          >
            <Settings size={17} /> Settings
          </NavLink>
          <button onClick={handleLogout} className="flex items-center gap-2 text-xs text-teal-100 hover:text-white px-3 pt-2">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 bg-sand overflow-auto min-w-0 pt-14 sm:pt-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-8">{children}</div>
      </main>
    </div>
  );
}
