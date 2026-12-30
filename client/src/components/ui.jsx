import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { run } from '../lib/toast.js';

export function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const add = (event) => {
      const item = { ...event.detail, id: Math.random() };
      setItems((list) => [...list.slice(-3), item]);
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== item.id)), 4000);
    };
    window.addEventListener('toast', add);
    return () => window.removeEventListener('toast', add);
  }, []);
  return (
    <div className="toasts" role="status">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function Page({ title, subtitle, actions, children }) {
  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions && <div className="row">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <span className="searchbox">
      <Search size={17} aria-hidden="true" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </span>
  );
}

export function Chips({ options, value, onChange, label }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" className={value === id ? 'on' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export const Badge = ({ tone = '', children }) => <span className={`badge ${tone}`}>{children}</span>;

const AVATAR_TONES = 5;
export function Avatar({ name, large }) {
  const tone = [...String(name || '?')].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATAR_TONES;
  return (
    <span className={`avatar tone-${tone}${large ? ' large' : ''}`}>
      {String(name || '?')
        .slice(0, 1)
        .toUpperCase()}
    </span>
  );
}

/** A card that leans towards the mouse pointer. */
export function Tilt({ as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useRef(null);
  const move = (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = ref.current.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    ref.current.style.transform = `perspective(800px) rotateX(${-y * 9}deg) rotateY(${x * 9}deg) translateZ(4px)`;
  };
  const leave = () => {
    ref.current.style.transform = '';
  };
  return (
    <Tag ref={ref} className={`tilt ${className}`} onPointerMove={move} onPointerLeave={leave} {...rest}>
      {children}
    </Tag>
  );
}

export function Stat({ label, value, icon: Icon, tone = 'brand', note }) {
  return (
    <Tilt className={`stat tone-${tone}`}>
      {Icon && <Icon size={22} aria-hidden="true" />}
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </Tilt>
  );
}

const PAGE_SIZE = 25;
/** columns: [{ label, key, render, num }] */
export function DataTable({ columns, rows, empty = 'Nothing here yet' }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  return (
    <div className="panel table-panel">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label} className={c.num ? 'num' : ''}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={row.id ?? i}>
                {columns.map((c) => (
                  <td key={c.label} className={c.num ? 'num' : ''}>
                    {c.render ? c.render(row) : row[c.key]}
                  </td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={columns.length} className="empty">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <button className="icon" onClick={() => setPage(current - 1)} disabled={!current} aria-label="Previous page">
            <ChevronLeft size={18} />
          </button>
          <span>
            Page {current + 1} of {pages}
          </span>
          <button className="icon" onClick={() => setPage(current + 1)} disabled={current >= pages - 1} aria-label="Next page">
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function Field({ field, value, onChange, autoFocus }) {
  if (field.type === 'checkbox') {
    return (
      <label className="check">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /> {field.label}
      </label>
    );
  }
  return (
    <label>
      {field.label}
      {field.type === 'select' ? (
        <select value={value ?? ''} required={field.required} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {field.options.map(([id, text]) => (
            <option key={id} value={id}>
              {text}
            </option>
          ))}
        </select>
      ) : (
        <input
          autoFocus={autoFocus}
          type={field.type || 'text'}
          step={field.step}
          min={field.type === 'number' ? 0 : undefined}
          required={field.required}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}

/** fields: [{ name, label, type, options, required }] */
export function FormModal({ title, fields, initial = {}, onSubmit, onClose, submit = 'Save', success = 'Saved' }) {
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    const ok = await run(() => onSubmit(values), success);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={save} className="form-grid">
        {fields.map((field, i) => (
          <Field
            key={field.name}
            field={field}
            value={values[field.name]}
            autoFocus={i === 0}
            onChange={(v) => setValues({ ...values, [field.name]: v })}
          />
        ))}
        <button className="primary full" disabled={busy}>
          {busy ? 'Saving…' : submit}
        </button>
      </form>
    </Modal>
  );
}
