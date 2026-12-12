import { useEffect, useMemo, useState } from "react";
import { rolesApi } from "../api/rolesApi.js";
import { getApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Alert, Button, Card, EmptyState, Spinner } from "../components/Ui.jsx";

const requiredSystemPermissions = new Set(["role:read", "permission:read", "role:assign_permissions"]);

export function PermissionsPage() {
  const { user, hasPermission } = useAuth();
  const [permissions, setPermissions] = useState([]);
  const [roles, setRoles] = useState([]);
  const [roleId, setRoleId] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selectedRole = useMemo(() => roles.find((role) => role.id === roleId), [roles, roleId]);
  const canAssign = hasPermission("role:assign_permissions");
  const isOwnRole = user?.roles?.some((role) => role.id === roleId);
  const canEditSelected = canAssign && selectedRole && (!isOwnRole || (selectedRole.isSystem && user?.roles?.some((role) => role.name === "Super Admin")));

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const [permissionItems, roleResult] = await Promise.all([rolesApi.permissions(), rolesApi.list({ page: 1, pageSize: 100 })]);
        if (!active) return;
        setPermissions(permissionItems);
        setRoles(roleResult.roles);
        setRoleId((current) => current || roleResult.roles[0]?.id || "");
      } catch (loadError) { if (active) setError(getApiError(loadError, "Permissions couldn't be loaded.")); }
      finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedRole) return;
    setSelectedIds(selectedRole.permissions.map((permission) => permission.id));
    setNotice("");
  }, [selectedRole]);

  async function save() {
    if (!selectedRole) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const updated = await rolesApi.setPermissions(roleId, selectedIds);
      setRoles((current) => current.map((role) => role.id === updated.id ? updated : role));
      setNotice(`Permissions saved for ${updated.name}.`);
    } catch (saveError) { setError(getApiError(saveError, "Permissions couldn't be saved.")); }
    finally { setSaving(false); }
  }

  return <div className="page-stack">
    <div className="page-heading"><div><p className="eyebrow">ACCESS CONTROL</p><h1>Permission management</h1><p className="muted">Review available permissions and assign them to a role.</p></div></div>
    {notice && <Alert kind="success" onClose={() => setNotice("")}>{notice}</Alert>}{error && <Alert kind="error" onClose={() => setError("")}>{error}</Alert>}
    {loading ? <div className="loading-panel"><Spinner label="Loading permissions" /></div> : !permissions.length ? <EmptyState title="No permissions configured" /> : <>
      <Card title="Select role" description="Permission changes apply to every user assigned to this role.">
        <label className="filter-control role-select"><span>Role</span><select className="input" value={roleId} onChange={(event) => setRoleId(event.target.value)}>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}{role.isSystem ? " · system" : ""}</option>)}</select></label>
        {selectedRole?.isSystem && <Alert kind="info">The Super Admin role must keep its role and permission administration permissions.</Alert>}
        {isOwnRole && !canEditSelected && <Alert kind="info">You cannot change permissions for a role assigned to your own account.</Alert>}
      </Card>
      <Card title="Available permissions" description="Select the permission keys this role should receive.">
        <div className="permission-list">{permissions.map((permission) => {
          const checked = selectedIds.includes(permission.id);
          const required = selectedRole?.isSystem && requiredSystemPermissions.has(permission.key);
          return <label className={`permission-row ${!canEditSelected ? "permission-readonly" : ""}`} key={permission.id}>
            <input type="checkbox" checked={checked} disabled={!canEditSelected || required} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, permission.id] : current.filter((id) => id !== permission.id))} />
            <span><strong><code>{permission.key}</code>{required && <small className="required-tag">Required</small>}</strong><small>{permission.description}</small></span>
          </label>;
        })}</div>
        {canEditSelected && <footer className="card-footer"><Button onClick={save} loading={saving}>Save permissions</Button></footer>}
      </Card>
    </>}
  </div>;
}
