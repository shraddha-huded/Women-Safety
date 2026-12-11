'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Route, Tone } from '@/lib/types';
import { useHaven } from './haven-provider';

export function StatusPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`status-pill status-pill--${tone}`}>{children}</span>;
}

export function Callout({ tone, title, children }: { tone: Tone; title: string; children: ReactNode }) {
  return (
    <div className={`callout callout--${tone}`} role="status">
      <p className="callout__title">{title}</p>
      <div>{children}</div>
    </div>
  );
}

export function PageHeader({ title, pill, children }: { title: string; pill?: ReactNode; children: ReactNode }) {
  return (
    <div className="page-header">
      <div className="page-header__row">
        <h1 className="page-title">{title}</h1>
        {pill}
      </div>
      <p className="page-subtitle">{children}</p>
    </div>
  );
}

type NavLinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { route: Route; current?: Route };

export function NavLink({ route, current, onClick, children, ...rest }: NavLinkProps) {
  const { actions } = useHaven();
  return (
    <a
      href={`#${route}`}
      aria-current={current === route ? 'page' : undefined}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
        actions.navigate(route);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  open: boolean;
  role?: 'dialog' | 'alertdialog';
  labelledBy: string;
  describedBy?: string;
  className?: string;
  onEscape: () => void;
  children: ReactNode;
}

export function Modal({ open, role = 'dialog', labelledBy, describedBy, className = '', onEscape, children }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusables = () => Array.from(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    (focusables()[0] ?? dialog)?.focus();
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onEscapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className={`modal-panel ${className}`}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}
