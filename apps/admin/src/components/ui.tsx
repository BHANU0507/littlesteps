'use client';
import { colorFor, faceSvg, iconSvg, logoSvg, type IconName, type MoodFace } from '@littlesteps/brand';
import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react';

// Icon markup is static artwork from @littlesteps/brand (no user input), so innerHTML is safe here.
export const Icon = ({ name, size = 28 }: { name: IconName; size?: number }) => (
  <span aria-hidden style={{ display: 'inline-flex', width: size, height: size, flex: 'none' }}
    dangerouslySetInnerHTML={{ __html: iconSvg(name, size) }} />
);
export const Face = ({ mood, size = 28 }: { mood: MoodFace; size?: number }) => (
  <span aria-hidden style={{ display: 'inline-flex', width: size, height: size }} dangerouslySetInnerHTML={{ __html: faceSvg(mood, size) }} />
);
export const Logo = ({ size = 44, background = true }: { size?: number; background?: boolean }) => (
  <span role="img" aria-label="LittleSteps" style={{ display: 'inline-flex', width: size, height: size, flex: 'none' }}
    dangerouslySetInnerHTML={{ __html: logoSvg(size, background) }} />
);

export const Avatar = ({ id, name, size = 34 }: { id: string; name: string; size?: number }) => (
  <span className="avatar" style={{ background: colorFor(id), width: size, height: size, fontSize: size * 0.45 }}>
    {name.trim().charAt(0).toUpperCase() || '?'}
  </span>
);

type Tone = 'plum' | 'sun' | 'leaf' | 'sky' | 'tomato' | 'ghost' | 'link';
export function Button({ tone = 'plum', small, busy, icon, children, className, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; small?: boolean; busy?: boolean; icon?: IconName }) {
  return (
    <button {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined}
      className={['btn', tone !== 'plum' && tone, small && 'sm', className].filter(Boolean).join(' ')}>
      {busy ? <span className="spin" aria-hidden /> : icon ? <Icon name={icon} size={small ? 18 : 22} /> : null}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, id }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; id: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? <span className="err" id={`${id}-err`} role="alert">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function TextInput({ id, label, hint, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: ReactNode; error?: string | null }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input id={id} type="text" aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : undefined} {...rest} />
    </Field>
  );
}

export function Select({ id, label, hint, error, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { id: string; label: string; hint?: ReactNode; error?: string | null }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select id={id} aria-invalid={!!error || undefined} {...rest}>{children}</select>
    </Field>
  );
}

export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>
);

export const Badge = ({ tone, children }: { tone?: 'leaf' | 'sun' | 'tomato' | 'sky' | 'plum'; children: ReactNode }) => (
  <span className={['badge', tone].filter(Boolean).join(' ')}>{children}</span>
);

export const Empty = ({ icon = 'balloon', children }: { icon?: IconName; children: ReactNode }) => (
  <div className="empty"><span className="float"><Icon name={icon} size={64} /></span>{children}</div>
);

export const Skeleton = ({ rows = 4 }: { rows?: number }) => (
  <div className="stack" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ width: `${90 - i * 12}%` }} />)}</div>
);

export const ErrorBox = ({ children }: { children: ReactNode }) =>
  children ? <div className="alert bad" role="alert"><Icon name="heart" size={24} />{children}</div> : null;

export function PageHead({ icon, title, sub, children }: { icon: IconName; title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="pagehead">
      <div className="title">
        <span className="badge-icon"><Icon name={icon} size={36} /></span>
        <div><h1>{title}</h1>{sub ? <p className="muted">{sub}</p> : null}</div>
      </div>
      {children ? <div className="actions">{children}</div> : null}
    </div>
  );
}

/** Native <dialog>: focus trapping, Esc to close and accessibility come for free. */
export function Modal({ open, onClose, title, icon, children, footer, wide }:
  { open: boolean; onClose: () => void; title: string; icon?: IconName; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`modal${wide ? ' wide' : ''}`} onClose={onClose} aria-labelledby="modal-title"
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open ? (
        <>
          <div className="modal-head">{icon ? <Icon name={icon} size={34} /> : null}<h2 id="modal-title">{title}</h2></div>
          <div className="modal-body">{children}</div>
          {footer ? <div className="modal-foot">{footer}</div> : null}
        </>
      ) : null}
    </dialog>
  );
}

export function Meter({ value, max }: { value: number; max: number }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className={`meter${pct >= 100 ? ' full' : pct >= 85 ? ' warn' : ''}`} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={`${value} of ${max}`}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

// ---------- Toasts ----------
type Toast = { id: number; text: string; bad?: boolean };
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, bad = false) => {
    const id = Date.now() + Math.random();
    setItems((t) => [...t, { id, text, bad }]);
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast${t.bad ? ' bad' : ''}`}><Icon name={t.bad ? 'heart' : 'check'} size={22} />{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const fmtAgo = (iso: string | null | undefined) => {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};
