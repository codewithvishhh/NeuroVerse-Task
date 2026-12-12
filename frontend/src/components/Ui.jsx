import { useEffect, useId, useRef, useState } from "react";

export function Button({ children, variant = "primary", size = "normal", loading = false, disabled = false, className = "", ...props }) {
  return <button className={`button button-${variant} button-${size} ${className}`} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
    {loading && <span className="button-spinner" aria-hidden="true" />}{children}
  </button>;
}

export function Spinner({ label = "Loading" }) {
  return <span className="spinner-wrap" role="status"><span className="spinner" aria-hidden="true" /><span>{label}</span></span>;
}

export function Field({ label, error, className = "", children }) {
  const id = useId();
  return <div className={`field ${className}`}>
    <label htmlFor={id}>{label}</label>
    {typeof children === "function" ? children({ id, "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-error` : undefined }) : children}
    {error && <span className="field-error" id={`${id}-error`} role="alert">{error}</span>}
  </div>;
}

export function Input({ label, error, className = "", ...props }) {
  return <Field label={label} error={error} className={className}>{(a11y) => <input className="input" {...a11y} {...props} />}</Field>;
}

export function PasswordInput({ label = "Password", error, className = "", ...props }) {
  const [type, setType] = usePasswordVisibility();
  return <Field label={label} error={error} className={className}>{(a11y) => <span className="password-field">
    <input className="input" type={type} {...a11y} {...props} />
    <button className="password-toggle" type="button" onClick={() => setType(type === "password" ? "text" : "password")} aria-label={type === "password" ? "Show password" : "Hide password"}>{type === "password" ? "Show" : "Hide"}</button>
  </span>}</Field>;
}

function usePasswordVisibility() {
  const [type, setType] = useState("password");
  return [type, setType];
}

export function Alert({ children, kind = "info", onClose, role }) {
  return <div className={`alert alert-${kind}`} role={role || (kind === "error" ? "alert" : "status")} aria-live={kind === "error" ? "assertive" : "polite"}>
    <span>{children}</span>{onClose && <button type="button" className="alert-close" onClick={onClose} aria-label="Dismiss message">×</button>}
  </div>;
}

export function Toast({ message, kind = "success", onClose }) {
  useEffect(() => { if (!message) return undefined; const timer = window.setTimeout(onClose, 4200); return () => window.clearTimeout(timer); }, [message, onClose]);
  return message ? <div className="toast-region" aria-live="polite"><Alert kind={kind} onClose={onClose}>{message}</Alert></div> : null;
}

export function Card({ title, description, actions, children, className = "" }) {
  return <section className={`card ${className}`}>
    {(title || actions) && <header className="card-header"><div>{title && <h2>{title}</h2>}{description && <p>{description}</p>}</div>{actions}</header>}
    {children}
  </section>;
}

export function Badge({ children, tone = "neutral" }) { return <span className={`badge badge-${tone}`}>{children}</span>; }

export function EmptyState({ title = "No results", children = "There is nothing to show yet." }) {
  return <div className="empty-state"><strong>{title}</strong><p>{children}</p></div>;
}

export function DataTable({ columns, rows, rowKey = (row) => row.id, emptyTitle, emptyMessage }) {
  if (!rows.length) return <EmptyState title={emptyTitle} >{emptyMessage}</EmptyState>;
  return <div className="table-scroll"><table className="data-table"><thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
    <tbody>{rows.map((row) => <tr key={rowKey(row)}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : row[column.key]}</td>)}</tr>)}</tbody>
  </table></div>;
}

export function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return <nav className="pagination" aria-label="Pagination">
    <Button variant="secondary" size="small" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
    <span>Page {page} of {totalPages}</span>
    <Button variant="secondary" size="small" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</Button>
  </nav>;
}

export function Modal({ title, onClose, children, wide = false }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const focusable = () => dialogRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])") || [];
    focusable()[0]?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        const items = [...focusable()];
        if (!items.length) { event.preventDefault(); dialogRef.current?.focus(); return; }
        const first = items[0]; const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => { window.removeEventListener("keydown", handleKeyDown); previousFocus?.focus?.(); };
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1}>
      <header className="modal-header"><h2 id="modal-title">{title}</h2><button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog">×</button></header>
      {children}
    </section>
  </div>;
}

export function ConfirmDialog({ title, message, confirmText = "Confirm", danger = false, loading = false, onConfirm, onClose }) {
  return <Modal title={title} onClose={onClose}><p className="dialog-copy">{message}</p><footer className="dialog-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmText}</Button></footer></Modal>;
}
