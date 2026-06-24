import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./auth/AuthContext.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
import AppShell from "./layouts/AppShell.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import NewAssessment from "./pages/health_worker/NewAssessment.jsx";
import Home from "./pages/health_worker/Home.jsx";
import Placeholder from "./pages/Placeholder.jsx";
import Intake from "./pages/triage_clerk/Intake.jsx";
import Queue from "./pages/triage_clerk/Queue.jsx";
import MyCases from "./pages/health_worker/MyCases.jsx";
import CaseDetail from "./pages/health_worker/CaseDetail.jsx";
import Dashboard from "./pages/supervisor/Dashboard.jsx";
import Approvals from "./pages/supervisor/Approvals.jsx";
import AdminUsers from "./pages/admin/Users.jsx";
import AdminFacilities from "./pages/admin/Facilities.jsx";

// Sends each role to its natural landing page
function RoleHome() {
  const { user } = useAuth();
  if (user.role === "health_worker") return <Home />;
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
      <Route path="/signup" element={<Signup />} />

      {/* Health worker */}
      <Route path="/" element={<ProtectedRoute><Shell><RoleHome /></Shell></ProtectedRoute>} />
      <Route path="/new" element={<ProtectedRoute roles={["health_worker"]}><Shell><NewAssessment /></Shell></ProtectedRoute>} />
      <Route path="/cases" element={<ProtectedRoute roles={["health_worker"]}><Shell><MyCases /></Shell></ProtectedRoute>} />
      <Route path="/cases/:id" element={<ProtectedRoute roles={["health_worker","supervisor"]}><Shell><CaseDetail /></Shell></ProtectedRoute>} />

      {/* Triage clerk (Layer 3) */}
      <Route path="/intake" element={<ProtectedRoute roles={["triage_clerk"]}><Shell><Intake /></Shell></ProtectedRoute>} />
      <Route path="/queue" element={<ProtectedRoute roles={["triage_clerk","health_worker"]}><Shell><Queue /></Shell></ProtectedRoute>} />

      {/* Supervisor (Layer 5) */}
      <Route path="/dashboard" element={<ProtectedRoute roles={["supervisor"]}><Shell><Dashboard /></Shell></ProtectedRoute>} />
      <Route path="/approvals" element={<ProtectedRoute roles={["supervisor"]}><Shell><Approvals /></Shell></ProtectedRoute>} />

      {/* Admin */}
      <Route path="/users" element={<ProtectedRoute roles={["admin"]}><Shell><AdminUsers /></Shell></ProtectedRoute>} />
      <Route path="/facilities" element={<ProtectedRoute roles={["admin"]}><Shell><AdminFacilities /></Shell></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
