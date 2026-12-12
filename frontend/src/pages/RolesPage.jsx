import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { rolesApi } from "../api/rolesApi.js";
import { getApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { roleSchema } from "../utils/validators.js";
import { zodResolver } from "../utils/formResolver.js";
import { Alert, Badge, Button, Card, ConfirmDialog, DataTable, Input, Modal, Pagination, Spinner } from "../components/Ui.jsx";

const PAGE_SIZE = 20;

function RoleEditor({ role, onClose, onSaved }) {
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(roleSchema),
    defaultValues: { name: role?.name || "", description: role?.description || "", rank: role?.rank ?? 0 }
  });
  async function submit(values) {
    setServerError("");
    try {
      const body = { ...values, description: values.description || null };
      const saved = role ? await rolesApi.update(role.id, body) : await rolesApi.create(body);
      onSaved(saved);
    } catch (error) { setServerError(getApiError(error, "Role couldn't be saved.")); }
  }
  return <Modal title={role ? "Edit role" : "Create role"} onClose={onClose}>
    {serverError && <Alert kind="error">{serverError}</Alert>}
    <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
      <Input label="Role name" error={errors.name?.message} {...register("name")} />
      <label className="field"><span>Description</span><textarea className="input textarea" rows="3" maxLength="500" {...register("description")} /></label>
      <Input label="Rank" type="number" error={errors.rank?.message} {...register("rank")} />
      <p className="field-hint">Higher ranks represent more authority. The server will reject ranks above your own.</p>
      <footer className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting}>{role ? "Save changes" : "Create role"}</Button></footer>
    </form>
  </Modal>;
}

function RoleDetails({ role, onClose }) {
  return <Modal title={role.name} onClose={onClose} wide>
    <p className="muted">{role.description || "No description provided."}</p>
    <dl className="role-meta"><div><dt>Rank</dt><dd>{role.rank}</dd></div><div><dt>Type</dt><dd>{role.isSystem ? <Badge tone="info">System role</Badge> : role.isDefault ? <Badge>Default role</Badge> : <Badge>Custom role</Badge>}</dd></div></dl>
    <h3 className="section-title">Permissions ({role.permissions.length})</h3>
    {role.permissions.length ? <ul className="permission-key-list">{role.permissions.map((permission) => <li key={permission.id}><code>{permission.key}</code><span>{permission.description}</span></li>)}</ul> : <p className="muted">No permissions assigned.</p>}
    <footer className="dialog-actions"><Button variant="secondary" onClick={onClose}>Close</Button></footer>
  </Modal>;
}

export function RolesPage() {
  const { user, hasPermission } = useAuth();
  const [roles, setRoles] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState(null);
  const [details, setDetails] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const isSuperAdmin = user?.roles?.some((role) => role.name === "Super Admin");

  useEffect(() => { const timer = window.setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 250); return () => window.clearTimeout(timer); }, [search]);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    rolesApi.list({ page, pageSize: PAGE_SIZE, search: debouncedSearch || undefined })
      .then((result) => { if (active) { setRoles(result.roles); setPagination(result.pagination); } })
      .catch((loadError) => { if (active) setError(getApiError(loadError, "Roles couldn't be loaded.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, debouncedSearch, revision]);

  async function deleteRole() {
    setConfirm((current) => ({ ...current, loading: true }));
    try { await rolesApi.remove(confirm.id); setConfirm(null); setNotice("Role deleted."); setRevision((value) => value + 1); }
    catch (actionError) { setConfirm(null); setError(getApiError(actionError, "Role couldn't be deleted.")); }
  }

  const columns = [
    { key: "name", label: "Role", render: (role) => <span className="user-cell"><strong>{role.name}</strong><small>{role.description || "No description"}</small></span> },
    { key: "rank", label: "Rank" },
    { key: "permissions", label: "Permissions", render: (role) => role.permissions.length },
    { key: "type", label: "Type", render: (role) => role.isSystem ? <Badge tone="info">System · protected</Badge> : role.isDefault ? <Badge tone="success">Default</Badge> : <Badge>Custom</Badge> },
    { key: "actions", label: "Actions", render: (role) => {
      const protectedSelfRole = user?.roles?.some((item) => item.id === role.id) && !isSuperAdmin;
      return <div className="table-actions">
        <Button variant="quiet" size="small" onClick={() => setDetails(role)}>View</Button>
        {hasPermission("role:update") && (!role.isSystem || isSuperAdmin) && !protectedSelfRole && <Button variant="quiet" size="small" onClick={() => setEditor(role)}>Edit</Button>}
        {hasPermission("role:delete") && !role.isSystem && !role.isDefault && <Button variant="danger-quiet" size="small" onClick={() => setConfirm({ id: role.id, title: "Delete role", message: `Delete the ${role.name} role? It must not be assigned to any users.`, danger: true })}>Delete</Button>}
      </div>;
    } }
  ];

  return <div className="page-stack">
    <div className="page-heading"><div><p className="eyebrow">ACCESS CONTROL</p><h1>Role management</h1><p className="muted">Review roles and their permission grants.</p></div>{hasPermission("role:create") && <Button onClick={() => setEditor(false)}>Create role</Button>}</div>
    {notice && <Alert kind="success" onClose={() => setNotice("")}>{notice}</Alert>}{error && <Alert kind="error" onClose={() => setError("")}>{error}</Alert>}
    <Card>
      <div className="filter-bar"><label className="search-control"><span>Search roles</span><input className="input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Role name" /></label><span className="filter-summary">{pagination.total || 0} roles</span></div>
      {loading ? <div className="loading-panel"><Spinner label="Loading roles" /></div> : <DataTable columns={columns} rows={roles} emptyTitle="No roles found" emptyMessage="Try another search." />}
      <div className="table-footer"><span>{pagination.total || 0} roles</span><Pagination page={page} totalPages={pagination.totalPages || 1} onChange={setPage} /></div>
    </Card>
    {editor !== null && <RoleEditor role={editor || null} onClose={() => setEditor(null)} onSaved={(saved) => { setEditor(null); setNotice(`Role ${saved.name} saved.`); setRevision((value) => value + 1); }} />}
    {details && <RoleDetails role={details} onClose={() => setDetails(null)} />}
    {confirm && <ConfirmDialog {...confirm} confirmText="Delete role" onClose={() => setConfirm(null)} onConfirm={deleteRole} />}
  </div>;
}
