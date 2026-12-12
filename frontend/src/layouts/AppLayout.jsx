import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const navigation = [
  { label: "Dashboard", path: "/dashboard", permission: "dashboard:read", icon: "dashboard" },
  { label: "Users", path: "/users", permission: "user:read", icon: "users" },
  { label: "Roles", path: "/roles", permission: "role:read", icon: "roles" },
  { label: "Permissions", path: "/permissions", permission: "permission:read", icon: "permissions" },
  { label: "My profile", path: "/profile", permission: "profile:read", icon: "profile" }
];

function NavIcon({ name }) {
  const shapes = {
    dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="4" rx="1.5" /><rect x="13.5" y="10.5" width="7" height="10" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    users: <><path d="M16 20v-1.6a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="3.5" /><path d="M17 4.1a3.5 3.5 0 0 1 0 6.8M21 20v-1.6a4 4 0 0 0-3-3.9" /></>,
    roles: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    permissions: <><circle cx="8" cy="8" r="4.5" /><path d="m11.5 11.5 8 8M16 16l2-2M18 18l2-2" /></>,
    profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>
  };

  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>;
}

export function AppLayout() {
  const { user, hasPermission, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const visibleLinks = navigation.filter((item) => hasPermission(item.permission));
  const currentPage = navigation.find((item) => item.path === location.pathname)?.label || "Workspace";
  const initials = (user?.name || "U").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return <div className="app-shell">
    {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
      <div className="sidebar-brand"><span className="brand-mark brand-mark-logo"><img className="brand-logo" src="/neuroverse-logo.png" alt="" /></span><div><strong>NeuroVerse</strong><small>Access Portal</small></div></div>
      <p className="nav-heading">WORKSPACE</p>
      <nav className="side-nav" aria-label="Main navigation">
        {visibleLinks.map((item) => <NavLink key={item.path} to={item.path} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}>
          <span className="nav-icon"><NavIcon name={item.icon} /></span>{item.label}
        </NavLink>)}
      </nav>
      <div className="sidebar-account"><span className="avatar">{initials}</span><span className="account-copy"><strong>{user?.name}</strong><small>{user?.roles?.map((role) => role.name).join(", ")}</small></span><span className="account-status" title="Signed in" /></div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <button className="menu-button" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}><span></span><span></span><span></span></button>
        <div className="topbar-label"><span>Workspace</span><b aria-hidden="true">/</b><strong>{currentPage}</strong></div>
        <div className="topbar-user"><span className="topbar-avatar">{initials}</span><span className="topbar-name">{user?.name}</span><button className="button button-quiet button-small" type="button" onClick={logout}>Sign out</button></div>
      </header>
      <main className="page-content"><Outlet /></main>
    </div>
  </div>;
}
