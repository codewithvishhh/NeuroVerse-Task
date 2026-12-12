import { Link } from "react-router-dom";
import { Button } from "../components/Ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function AccessDeniedPage() {
  const { hasPermission } = useAuth();
  return <section className="page-narrow">
    <div className="denied-icon" aria-hidden="true">403</div>
    <p className="eyebrow">ACCESS DENIED</p><h1>You don't have access to this page</h1>
    <p className="muted">Your account does not have permission to open this resource. If you think you should have access, contact your administrator.</p>
    {hasPermission("dashboard:read") && <Link to="/dashboard"><Button>Back to my dashboard</Button></Link>}
  </section>;
}
