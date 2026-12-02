import AsyncStorage from '@react-native-async-storage/async-storage';
import { friendlyMessage, type DiaryField, type Module, type MyContext, type MySchool } from '@littlesteps/api';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setSchoolTimeZone } from './dates';
import { unregisterPush } from './pushToken';
import { api, supabase, WEBSITE_URL } from './supabase';
import type { Profile } from './types';

/**
 * A workspace is one school + one way of using it. The same person can be a teacher at
 * Sunflower and a parent at Rainbow (or both at the same school): each is its own workspace,
 * and every screen only shows data for the active one.
 */
export type Mode = 'teacher' | 'parent';
export interface Workspace {
  key: string;            // `${schoolId}:${mode}`
  school: MySchool;
  mode: Mode;
  isAdmin: boolean;       // school admin: sees every class in staff mode
}

const STORE_KEY = 'littlesteps.workspace';

export function workspacesOf(ctx: MyContext | null): Workspace[] {
  if (!ctx) return [];
  const out: Workspace[] = [];
  for (const s of ctx.schools) {
    const isAdmin = s.roles.includes('school_admin');
    if (isAdmin || s.roles.includes('teacher')) out.push({ key: `${s.id}:teacher`, school: s, mode: 'teacher', isAdmin });
    if (s.roles.includes('parent')) out.push({ key: `${s.id}:parent`, school: s, mode: 'parent', isAdmin: false });
  }
  return out;
}

export const roleLabel = (w: Workspace) => (w.mode === 'parent' ? 'Parent' : w.isAdmin ? 'School admin' : 'Teacher');
export const schoolName = (s: MySchool) => s.settings.display_name || s.name;

interface AuthState {
  session: Session | null;
  /** True until we know who is signed in and which schools they belong to. */
  loading: boolean;
  me: MyContext | null;
  /** Could not load the user's schools (offline, server down). */
  loadError: string | null;
  workspaces: Workspace[];
  workspace: Workspace | null;
  /** Person + active school/role, in the shape screens use. Null until a workspace is chosen. */
  profile: Profile | null;
  school: MySchool | null;
  hasModule: (m: Module) => boolean;
  hasDiaryField: (f: DiaryField) => boolean;
  switchWorkspace: (key: string) => Promise<void>;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  resetPassword: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  // Until the stored session has been read we don't know if the user is signed in.
  // Treating that moment as "signed out" would redirect away from deep links.
  const [sessionReady, setSessionReady] = useState(false);
  const [me, setMe] = useState<MyContext | null>(null);
  const [meReady, setMeReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setSessionReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => { setSession(s); setSessionReady(true); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      let ctx = await api.me.context();
      // Invited to another school since last time? Accept it now so it shows up straight away.
      if (ctx.pending_invitations > 0) {
        const claimed = await api.me.claimInvitations().catch(() => 0);
        if (claimed > 0) ctx = await api.me.context();
      }
      const list = workspacesOf(ctx);
      const saved = await AsyncStorage.getItem(STORE_KEY).catch(() => null);
      setMe(ctx);
      setActiveKey((cur) => {
        const keep = [cur, saved].find((k) => k && list.some((w) => w.key === k));
        return keep ?? (list.length === 1 ? list[0].key : null);
      });
    } catch (e) {
      setLoadError(friendlyMessage(e));
    } finally {
      setMeReady(true);
    }
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!sessionReady) return;
    if (!userId) {
      setMe(null); setActiveKey(null); setMeReady(true);
      return;
    }
    setMeReady(false);
    load();
  }, [userId, sessionReady, load]);

  const workspaces = useMemo(() => workspacesOf(me), [me]);
  const workspace = workspaces.find((w) => w.key === activeKey) ?? null;
  const school = workspace?.school ?? null;

  useEffect(() => { setSchoolTimeZone(school?.timezone); }, [school?.timezone]);

  const profile = useMemo<Profile | null>(() => {
    if (!me?.profile || !workspace) return null;
    return {
      id: me.profile.id, full_name: me.profile.full_name, phone: me.profile.phone, avatar_path: me.profile.avatar_path,
      school_id: workspace.school.id,
      role: workspace.mode === 'parent' ? 'parent' : workspace.isAdmin ? 'admin' : 'teacher',
    };
  }, [me, workspace]);

  const value: AuthState = {
    session,
    loading: !sessionReady || (!!session && !meReady),
    me,
    loadError,
    workspaces,
    workspace,
    profile,
    school,
    hasModule: (m) => !!school?.settings.modules.includes(m),
    hasDiaryField: (f) => !!school?.settings.diary_fields.includes(f),
    async switchWorkspace(key) {
      if (key === activeKey) return;
      // Drop every cached screen so nothing from the previous school flashes up.
      qc.removeQueries();
      setActiveKey(key);
      await AsyncStorage.setItem(STORE_KEY, key).catch(() => {});
    },
    refresh: load,
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (!error) return null;
      if (/invalid login/i.test(error.message)) return 'That email and password don’t match. Try again or reset your password.';
      if (/not confirmed/i.test(error.message)) return 'Please confirm your email first. Check your inbox for the link.';
      return error.message;
    },
    // Only works for emails a school has invited (enforced by a database trigger).
    async signUp(email, password) {
      const { error } = await supabase.auth.signUp({ email: email.trim(), password });
      if (!error) return null;
      if (/database error/i.test(error.message)) return 'This email has not been invited yet. Please ask your school office.';
      if (/already registered/i.test(error.message)) return 'You already have an account. Sign in instead.';
      return error.message;
    },
    async resetPassword(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), WEBSITE_URL ? { redirectTo: `${WEBSITE_URL}/reset-password` } : undefined);
      return error?.message ?? null;
    },
    async signOut() {
      await unregisterPush();
      await AsyncStorage.removeItem(STORE_KEY).catch(() => {});
      qc.clear();
      await supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
