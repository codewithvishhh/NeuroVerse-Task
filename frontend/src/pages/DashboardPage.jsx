import { useEffect, useState } from "react";
import { rolesApi } from "../api/rolesApi.js";
import { profileApi } from "../api/profileApi.js";
import { usersApi } from "../api/usersApi.js";
import { getApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Alert, Badge, Card, DataTable, Spinner } from "../components/Ui.jsx";

function getDashboardRole(roles = []) {
  const names = roles.map((role) => role.name);
  return ["Super Admin", "Admin", "Manager", "Employee", "User"].find((name) => names.includes(name)) || names[0] || "User";
}

function Stat({ label, value, hint }) {
  return <div className="stat-card"><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const dashboardRole = getDashboardRole(user?.roles);
  const isAdminDashboard = ["Super Admin", "Admin"].includes(dashboardRole);
  const isManager = dashboardRole === "Manager";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        let result;
        if (isAdminDashboard) {
          const statuses = ["active", "inactive", "suspended"];
          const [counts, roleSummary] = await Promise.all([
            Promise.all(statuses.map((status) => usersApi.list({ status, page: 1, pageSize: 1 }))),
            rolesApi.list({ page: 1, pageSize: 1 })
          ]);
          result = { counts: Object.fromEntries(statuses.map((status, index) => [status, counts[index].pagination.total])), roleCount: roleSummary.pagination.total };
        } else if (isManager) {
          result = await usersApi.list({ page: 1, pageSize: 5 });
        } else {
          result = await profileApi.get();
        }
        if (active) setData(result);
      } catch (loadError) {
        if (active) setError(getApiError(loadError, "Dashboard information couldn't be loaded."));
      } finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, [isAdminDashboard, isManager]);

  const managerColumns = [
    { key: "name", label: "Name" },
    { key: "email", label: "Email" },
    { key: "roles", label: "Role", render: (row) => row.roles.map((role) => role.name).join(", ") || "—" },
    { key: "status", label: "Status", render: (row) => <Badge tone={row.status}>{row.status}</Badge> }
  ];

  return <div className="page-stack">
    <div className="page-heading"><div><p className="eyebrow">OVERVIEW</p><h1>{dashboardRole} dashboard</h1><p className="muted">Welcome back, {user?.name}.</p></div></div>
    {error && <Alert kind="error">{error}</Alert>}
    {loading ? <div className="loading-panel"><Spinner label="Loading dashboard" /></div> : isAdminDashboard ? <>
      <div className="stat-grid">
        <Stat label="Active accounts" value={data?.counts?.active ?? "—"} hint="Current user records" />
        <Stat label="Inactive accounts" value={data?.counts?.inactive ?? "—"} hint="Not currently active" />
        <Stat label="Suspended accounts" value={data?.counts?.suspended ?? "—"} hint="Access is paused" />
        <Stat label="Roles" value={data?.roleCount ?? "—"} hint="Configured access roles" />
      </div>
      <Card title="Access summary" description="Counts are loaded from the user and role APIs."><p className="card-note">Use the workspace navigation to manage accounts, roles, and permissions available to your role.</p></Card>
    </> : isManager ? <Card title="User summary" description="Read-only view of the latest user records.">
      {data ? <DataTable columns={managerColumns} rows={data.users} emptyTitle="No user records" emptyMessage="There are no users to display." /> : null}
    </Card> : <Card title="Your account" description="Your profile details from the account service.">
      {data ? <dl className="profile-summary">
        <div><dt>Full name</dt><dd>{data.name}</dd></div><div><dt>Email</dt><dd>{data.email}</dd></div>
        <div><dt>Status</dt><dd><Badge tone={data.status}>{data.status}</Badge></dd></div>
        <div><dt>Role</dt><dd>{data.roles.map((role) => role.name).join(", ")}</dd></div>
      </dl> : null}
    </Card>}
  </div>;
}
