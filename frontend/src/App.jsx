import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./auth/AuthContext.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
import AppShell from "./layouts/AppShell.jsx";
import Login from "./pages/Login.jsx";
import NewAssessment from "./pages/health_worker/NewAssessment.jsx";
import Placeholder from "./pages/Placeholder.jsx";
import Intake from "./pages/triage_clerk/Intake.jsx";
import Queue from "./pages/triage_clerk/Queue.jsx";
import MyCases from "./pages/health_worker/MyCases.jsx";

// Sends each role to its natural landing page
function RoleHome() {
  const { user } = useAuth();
  if (user.role === "health_worker") return <NewAssessment />;
  if (user.role === "triage_clerk") return <Navigate to="/intake" replace />;
  if (user.role === "supervisor") return <Navigate to="/dashboard" replace />;
  if (user.role === "admin") return <Navigate to="/users" replace />;
  return <Navigate to="/login" replace />;
}

function Shell({ children }) {
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {/* Health worker */}
      <Route path="/" element={<ProtectedRoute><Shell><RoleHome /></Shell></ProtectedRoute>} />
      <Route path="/cases" element={<ProtectedRoute roles={["health_worker"]}><Shell><MyCases /></Shell></ProtectedRoute>} />

      {/* Triage clerk (Layer 3) */}
      <Route path="/intake" element={<ProtectedRoute roles={["triage_clerk"]}><Shell><Intake /></Shell></ProtectedRoute>} />
      <Route path="/queue" element={<ProtectedRoute roles={["triage_clerk","health_worker"]}><Shell><Queue /></Shell></ProtectedRoute>} />

      {/* Supervisor (Layer 5) */}
      <Route path="/dashboard" element={<ProtectedRoute roles={["supervisor"]}><Shell>
        <Placeholder title="Dashboard" note="Malnutrition trends, classification counts, and the early-warning signal per district. Built in Layer 5." />
      </Shell></ProtectedRoute>} />
      <Route path="/approvals" element={<ProtectedRoute roles={["supervisor"]}><Shell>
        <Placeholder title="Approvals" note="Pending health worker and clerk registrations awaiting your approval. The /api/auth/pending endpoint already exists." />
      </Shell></ProtectedRoute>} />

      {/* Admin */}
      <Route path="/users" element={<ProtectedRoute roles={["admin"]}><Shell>
        <Placeholder title="Users" note="Manage accounts and roles across facilities." />
      </Shell></ProtectedRoute>} />
      <Route path="/facilities" element={<ProtectedRoute roles={["admin"]}><Shell>
        <Placeholder title="Facilities" note="Manage districts and facilities." />
      </Shell></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
