import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { usersApi } from "../api/usersApi.js";
import { rolesApi } from "../api/rolesApi.js";
import { getApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { createUserSchema, editUserSchema } from "../utils/validators.js";
import { zodResolver } from "../utils/formResolver.js";
import { Alert, Badge, Button, Card, ConfirmDialog, DataTable, EmptyState, Field, Input, Modal, Pagination, PasswordInput, Spinner } from "../components/Ui.jsx";

const PAGE_SIZE = 20;

function UserEditor({ mode, user, canAssignRoles, onClose, onSaved }) {
  const isCreate = mode === "create";
  const [availableRoles, setAvailableRoles] = useState([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState(user?.roles?.map((role) => role.id) || []);
  const [serverError, setServerError] = useState("");
  const [loadingRoles, setLoadingRoles] = useState(canAssignRoles);
  const [createdUser, setCreatedUser] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(isCreate ? createUserSchema : editUserSchema),
    defaultValues: { name: user?.name || "", email: user?.email || "", password: "", confirmPassword: "" }
  });

  useEffect(() => {
    if (!canAssignRoles) return;
    let active = true;
    usersApi.assignableRoles().then((roles) => {
      if (active) {
        setAvailableRoles(roles);
        if (isCreate && roles.length === 1) setSelectedRoleIds([roles[0].id]);
      }
    }).catch((error) => { if (active) setServerError(getApiError(error, "Assignable roles couldn't be loaded.")); })
      .finally(() => { if (active) setLoadingRoles(false); });
    return () => { active = false; };
  }, [canAssignRoles, isCreate]);

  async function submit(values) {
    setServerError("");
    if (canAssignRoles && selectedRoleIds.length === 0) {
      setServerError("Select at least one role before saving.");
      return;
    }
    try {
      let saved;
      if (isCreate) {
        saved = createdUser || await usersApi.create(values);
        if (canAssignRoles) {
          setCreatedUser(saved);
          try { saved = await usersApi.assignRoles(saved.id, selectedRoleIds); }
          catch (assignError) { setServerError(`The account was created with its default role, but the selected roles could not be assigned: ${getApiError(assignError)}`); return; }
        }
      } else {
        const { password, confirmPassword, ...details } = values;
        saved = await usersApi.update(user.id, details);
        if (canAssignRoles) saved = await usersApi.assignRoles(user.id, selectedRoleIds);
      }
      onSaved(saved);
    } catch (error) {
      setServerError(getApiError(error, isCreate ? "User couldn't be created." : "User couldn't be updated."));
    }
  }

  if (mode === "view") return <Modal title="User details" onClose={onClose}>
    {!user ? <div className="loading-panel"><Spinner label="Loading user" /></div> : <dl className="profile-summary">
      <div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div>
      <div><dt>Status</dt><dd><Badge tone={user.status}>{user.status}</Badge></dd></div>
      <div><dt>Roles</dt><dd>{user.roles.map((role) => role.name).join(", ") || "—"}</dd></div>
      <div><dt>Created</dt><dd>{new Date(user.createdAt).toLocaleDateString()}</dd></div>
    </dl>}
    <footer className="dialog-actions"><Button variant="secondary" onClick={onClose}>Close</Button></footer>
  </Modal>;

  return <Modal title={isCreate ? "Create user" : "Edit user"} onClose={onClose}>
    {serverError && <Alert kind="error">{serverError}</Alert>}
    <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
      <Input label="Full name" autoComplete="name" error={errors.name?.message} {...register("name")} />
      <Input label="Email address" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
      {isCreate && <>
        <PasswordInput label="Temporary password" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
        <PasswordInput label="Confirm password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register("confirmPassword")} />
      </>}
      {canAssignRoles && <fieldset className="role-picker">
        <legend>Assign roles</legend>
        {loadingRoles ? <Spinner label="Loading roles" /> : availableRoles.length ? availableRoles.map((role) => <label className="checkbox-row" key={role.id}>
          <input type="checkbox" checked={selectedRoleIds.includes(role.id)} onChange={(event) => setSelectedRoleIds((current) => event.target.checked ? [...current, role.id] : current.filter((id) => id !== role.id))} />
          <span><strong>{role.name}</strong><small>Rank {role.rank}</small></span>
        </label>) : <p className="field-hint">No assignable roles are available.</p>}
        {isCreate && <p className="field-hint">If no role is selected, the account keeps the configured default role.</p>}
      </fieldset>}
      <footer className="dialog-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={isSubmitting} disabled={loadingRoles}>{createdUser ? "Assign roles" : isCreate ? "Create user" : "Save changes"}</Button></footer>
    </form>
  </Modal>;
}

export function UsersPage() {
  const { user, hasPermission } = useAuth();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [roleId, setRoleId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const canAssignRoles = hasPermission("user:assign_roles");
  const isSuperAdmin = user?.roles?.some((role) => role.name === "Super Admin");

  useEffect(() => { const timer = window.setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 250); return () => window.clearTimeout(timer); }, [search]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        if (!roleId) {
          const result = await usersApi.list({ page, pageSize: PAGE_SIZE, search: debouncedSearch || undefined, status: status || undefined });
          if (active) { setUsers(result.users); setPagination(result.pagination); }
        } else {
          const filters = { pageSize: 100, search: debouncedSearch || undefined, status: status || undefined };
          const first = await usersApi.list({ ...filters, page: 1 });
          const all = [...first.users];
          for (let start = 2; start <= first.pagination.totalPages; start += 4) {
            const pageResults = await Promise.all(Array.from({ length: Math.min(4, first.pagination.totalPages - start + 1) }, (_, index) => usersApi.list({ ...filters, page: start + index })));
            pageResults.forEach((result) => all.push(...result.users));
          }
          const filtered = all.filter((item) => item.roles.some((role) => role.id === roleId));
          const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
          if (active) { setUsers(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)); setPagination({ page, pageSize: PAGE_SIZE, total: filtered.length, totalPages }); }
        }
      } catch (loadError) { if (active) setError(getApiError(loadError, "Users couldn't be loaded.")); }
      finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, [page, debouncedSearch, status, roleId, revision]);

  useEffect(() => {
    let active = true;
    const request = hasPermission("role:read") ? rolesApi.list({ page: 1, pageSize: 100 }).then((result) => result.roles) : canAssignRoles ? usersApi.assignableRoles() : Promise.resolve([]);
    request.then((items) => { if (active) setRoles(items); }).catch(() => { if (active) setRoles([]); });
    return () => { active = false; };
  }, [hasPermission, canAssignRoles]);

  const refresh = useCallback(() => { setRevision((current) => current + 1); }, []);
  function savedUser(saved) { setEditor(null); setNotice(`User ${saved.name} saved.`); refresh(); }
  async function confirmAction() {
    const action = confirm;
    if (!action) return;
    setConfirm({ ...action, loading: true });
    try {
      if (action.type === "delete") await usersApi.remove(action.id);
      else await usersApi.setStatus(action.id, action.status);
      setNotice(action.successMessage);
      setConfirm(null);
      setRevision((current) => current + 1);
    } catch (actionError) { setConfirm(null); setError(getApiError(actionError, "That action couldn't be completed.")); }
  }

  const columns = useMemo(() => [
    { key: "name", label: "User", render: (row) => <span className="user-cell"><strong>{row.name}</strong><small>{row.email}</small></span> },
    { key: "roles", label: "Role", render: (row) => <span className="chip-list">{row.roles.map((role) => <Badge key={role.id}>{role.name}</Badge>)}</span> },
    { key: "status", label: "Status", render: (row) => <Badge tone={row.status}>{row.status}</Badge> },
    { key: "actions", label: "Actions", render: (row) => {
      const isOwnAccount = row.id === user?.id;
      const hasSystemRole = row.roles.some((role) => role.name === "Super Admin");
      const protectedTarget = hasSystemRole && !isSuperAdmin;
      const canEdit = hasPermission("user:update") && !protectedTarget;
      const canDelete = hasPermission("user:delete") && !isOwnAccount && !protectedTarget;
      const availableStatusActions = [
        { permission: "user:activate", status: "active", label: "Activate" },
        { permission: "user:deactivate", status: "inactive", label: "Deactivate" },
        { permission: "user:suspend", status: "suspended", label: "Suspend" }
      ].filter((action) => hasPermission(action.permission) && row.status !== action.status && !isOwnAccount && !protectedTarget);
      return <div className="table-actions">
        {hasPermission("user:read") && <Button variant="quiet" size="small" onClick={async () => { setEditor({ mode: "view", user: null }); try { const details = await usersApi.get(row.id); setEditor({ mode: "view", user: details }); } catch (actionError) { setEditor(null); setError(getApiError(actionError)); } }}>View</Button>}
        {canEdit && <Button variant="quiet" size="small" onClick={async () => { try { const details = await usersApi.get(row.id); setEditor({ mode: "edit", user: details }); } catch (actionError) { setError(getApiError(actionError)); } }}>Edit</Button>}
        {availableStatusActions.length > 0 && <details className="action-menu"><summary>Change status</summary><div className="action-menu-popover">{availableStatusActions.map((action) => <button key={action.status} type="button" onClick={() => setConfirm({ type: "status", id: row.id, status: action.status, title: `${action.label} account`, message: `Set ${row.name}'s account to ${action.status}?`, successMessage: `${row.name}'s status was changed.` })}>{action.label}</button>)}</div></details>}
        {canDelete && <Button variant="danger-quiet" size="small" onClick={() => setConfirm({ type: "delete", id: row.id, title: "Delete user", message: `Soft-delete ${row.name}'s account? Their sessions will be revoked.`, successMessage: `${row.name}'s account was deleted.`, danger: true })}>Delete</Button>}
      </div>;
    } }
  ], [user?.id, isSuperAdmin, hasPermission]);

  return <div className="page-stack">
    <div className="page-heading"><div><p className="eyebrow">DIRECTORY</p><h1>User management</h1><p className="muted">Search accounts and manage access based on your permissions.</p></div>
      {hasPermission("user:create") && <Button onClick={() => setEditor({ mode: "create", user: null })}>Create user</Button>}
    </div>
    {notice && <Alert kind="success" onClose={() => setNotice("")}>{notice}</Alert>}
    {error && <Alert kind="error" onClose={() => setError("")}>{error}</Alert>}
    <Card>
      <div className="filter-bar">
        <label className="search-control"><span>Search users</span><input className="input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" /></label>
        <label className="filter-control"><span>Status</span><select className="input" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option></select></label>
        {roles.length > 0 && <label className="filter-control"><span>Role</span><select className="input" value={roleId} onChange={(event) => { setRoleId(event.target.value); setPage(1); }}><option value="">All roles</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>}
      </div>
      {loading ? <div className="loading-panel"><Spinner label="Loading users" /></div> : <DataTable columns={columns} rows={users} emptyTitle="No users found" emptyMessage="Try changing your search or filters." />}
      <div className="table-footer"><span>{pagination.total || 0} users</span><Pagination page={page} totalPages={pagination.totalPages || 1} onChange={setPage} /></div>
    </Card>
    {editor && <UserEditor mode={editor.mode} user={editor.user} canAssignRoles={canAssignRoles && editor.user?.id !== user?.id} onClose={() => setEditor(null)} onSaved={savedUser} />}
    {confirm && <ConfirmDialog {...confirm} onClose={() => setConfirm(null)} onConfirm={confirmAction} />}
  </div>;
}
