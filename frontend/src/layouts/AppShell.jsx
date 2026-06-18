import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { Activity, LogOut, ClipboardList, LayoutDashboard, Users, ListChecks, UserPlus } from "lucide-react";

// Navigation per role — only shows what each role can reach
const NAV = {
  health_worker: [
    { to: "/", label: "New assessment", icon: ClipboardList },
    { to: "/queue", label: "Priority queue", icon: ListChecks },
    { to: "/cases", label: "My cases", icon: ListChecks },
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
  health_worker: "Health Worker",
  triage_clerk: "Triage Clerk",
  supervisor: "Supervisor",
  admin: "Administrator",
};

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const nav = NAV[user.role] || [];

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-60 bg-teal-800 text-teal-50 flex flex-col">
        <div className="px-5 py-5 flex items-center gap-2 border-b border-teal-700">
          <Activity size={22} className="text-clay-100" />
          <span className="font-display text-xl">NutriCare</span>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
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
        <div className="px-4 py-4 border-t border-teal-700">
          <p className="text-sm font-medium">{user.name}</p>
          <p className="text-xs text-teal-200 mb-3">{ROLE_LABEL[user.role]}</p>
          <button onClick={handleLogout} className="flex items-center gap-2 text-xs text-teal-100 hover:text-white">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 bg-sand overflow-auto">
        <div className="max-w-4xl mx-auto px-8 py-8">{children}</div>
      </main>
    </div>
  );
}
