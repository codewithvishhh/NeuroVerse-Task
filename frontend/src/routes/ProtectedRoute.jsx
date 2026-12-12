import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Spinner } from "../components/Ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <main className="screen-center"><Spinner label="Restoring your session" /></main>;
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />;
}
