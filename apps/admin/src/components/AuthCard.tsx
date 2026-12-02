'use client';
import type { ReactNode } from 'react';
import { Logo } from './ui';

/** Sunny full-screen layout for login, invite and password pages. */
export function AuthCard({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <main className="auth">
      <div className="box">
        <div className="hero">
          <span className="float"><Logo size={96} /></span>
          <h1>{title}</h1>
          {sub ? <p style={{ fontWeight: 600, maxWidth: 360 }}>{sub}</p> : null}
        </div>
        <div className="card stack">{children}</div>
        <p className="small" style={{ textAlign: 'center', fontWeight: 600 }}>Private &amp; invite-only. Photos are never public.</p>
      </div>
    </main>
  );
}
