import type { Mode, Workspace } from './auth';

/** Notification types that are sent to parents (the rest go to staff, chat goes to both). */
const PARENT_TYPES = new Set(['diary', 'photo', 'remark', 'notice']);

const PARENT_ROUTES: Record<string, string> = {
  chat: '/parent/chat', photo: '/parent/photos', homework: '/parent/family/homework', remark: '/parent/family/progress',
};
const TEACHER_ROUTES: Record<string, string> = {
  chat: '/teacher/chat', homework: '/teacher/class/homework', attendance: '/teacher', notice: '/teacher/class/notices',
};

/** Screen to open for a tapped notification. */
export function routeFor(type: unknown, mode: Mode): string {
  const t = String(type ?? '');
  return mode === 'parent' ? PARENT_ROUTES[t] ?? '/parent' : TEACHER_ROUTES[t] ?? '/teacher';
}

/**
 * Which workspace a notification belongs to. Stays in the current one when it matches the
 * notification's school, otherwise picks the user's workspace at that school (parent or staff
 * depending on the kind of notification). Returns null if the user no longer belongs there.
 */
export function workspaceFor(data: Record<string, unknown> | undefined, all: Workspace[], current: Workspace | null): Workspace | null {
  const schoolId = typeof data?.school_id === 'string' ? data.school_id : current?.school.id;
  const here = all.filter((w) => w.school.id === schoolId);
  if (!here.length) return null;
  if (current && here.some((w) => w.key === current.key)) return current;
  const want: Mode = PARENT_TYPES.has(String(data?.type)) ? 'parent' : 'teacher';
  return here.find((w) => w.mode === want) ?? here[0];
}
