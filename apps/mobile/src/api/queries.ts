/**
 * Data layer. Every query relies on Row Level Security for scoping:
 * a parent selecting "children" only ever gets their own kids back.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { today } from '../lib/dates';
import { api, PHOTO_BUCKET, supabase } from '../lib/supabase';
import type {
  Announcement, Attendance, Child, ClassRow, DevArea, DiaryEntry, Game, Homework, Photo, Remark,
} from '../lib/types';

const must = <T,>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};

/** For queries with embedded joins: supabase-js can't infer 1:1 joins without generated DB types. */
const mustAs = <T,>(r: unknown): T => must<T>(r as { data: T | null; error: { message: string } | null });

// ---------- Classes & children ----------
// RLS returns everything a person may see across *all* their schools and roles, so every
// list here is also filtered to the active workspace (one school, teacher or parent mode).

/** Staff mode: the classes I teach (school admins: every open class in the school). */
export const useMyClasses = () => {
  const { profile, workspace } = useAuth();
  const staff = workspace?.mode === 'teacher';
  return useQuery({
    queryKey: ['classes', workspace?.key],
    enabled: !!profile && staff,
    queryFn: async () => {
      if (workspace!.isAdmin) {
        return must<ClassRow[]>(await supabase.from('classes').select('id, school_id, name, academic_year, room, archived')
          .eq('school_id', workspace!.school.id).eq('archived', false).order('name'));
      }
      return mustAs<ClassRow[]>(await supabase.from('classes')
        .select('id, school_id, name, academic_year, room, archived, class_teachers!inner(teacher_id)')
        .eq('school_id', workspace!.school.id).eq('archived', false).eq('class_teachers.teacher_id', profile!.id).order('name'));
    },
  });
};

/** Parent mode: my own children at this school. */
export const useMyChildren = () => {
  const { profile, workspace } = useAuth();
  return useQuery({
    queryKey: ['children', workspace?.key],
    enabled: !!profile && workspace?.mode === 'parent',
    queryFn: async () =>
      mustAs<Child[]>(await supabase.from('children').select('*, child_guardians!inner(guardian_id)')
        .eq('school_id', workspace!.school.id).eq('status', 'active').eq('child_guardians.guardian_id', profile!.id)
        .order('first_name')),
  });
};

export const useClassChildren = (classId: string | null) =>
  useQuery({
    queryKey: ['class-children', classId],
    enabled: !!classId,
    queryFn: async () =>
      must<Child[]>(await supabase.from('children').select('*').eq('class_id', classId!).eq('status', 'active').order('first_name')),
  });

/** Staff mode: ids of every child in the given classes (used to filter the chat inbox). */
export const useChildIdsInClasses = (classIds: string[]) =>
  useQuery({
    queryKey: ['class-children', 'ids', classIds],
    enabled: classIds.length > 0,
    queryFn: async () =>
      must<{ id: string }[]>(await supabase.from('children').select('id').in('class_id', classIds).eq('status', 'active'))
        .map((r) => r.id),
  });

export const useUpdateCareInfo = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { childId: string; consent: boolean; allergies: string; medical: string }) =>
      must(await supabase.rpc('update_child_care_info', {
        p_child: v.childId, p_photo_consent: v.consent, p_allergies: v.allergies || null, p_medical_notes: v.medical || null,
      })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['children'] }),
  });
};

// ---------- Realtime: refetch when teachers post ----------
// Several mounted screens (tabs stay alive) can listen to the same table. Supabase reuses a
// channel with the same name, and adding listeners to an already-subscribed channel throws,
// so every subscription gets its own name.
let channelSeq = 0;
const channelName = (base: string) => `${base}-${++channelSeq}`;

export const useLiveRefresh = (table: string, keys: unknown[][]) => {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel(channelName(`live-${table}`))
      .on('postgres_changes', { event: '*', schema: 'public', table }, () =>
        keys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);
};

// ---------- Attendance ----------
export const useAttendance = (childIds: string[], date = today()) =>
  useQuery({
    queryKey: ['attendance', date, childIds],
    enabled: childIds.length > 0,
    queryFn: async () =>
      must<Attendance[]>(await supabase.from('attendance').select('*').eq('date', date).in('child_id', childIds)),
  });

export const useSetAttendance = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: {
      childId: string; status: Attendance['status']; pickedUpBy?: string; reason?: string; date?: string;
    }) => {
      const now = new Date().toISOString();
      const row: Record<string, unknown> = {
        child_id: v.childId, date: v.date ?? today(), status: v.status, recorded_by: profile?.id,
      };
      if (v.status === 'present' || v.status === 'late') row.check_in_at = now;
      if (v.status === 'checked_out') { row.check_out_at = now; row.picked_up_by = v.pickedUpBy ?? null; }
      if (v.status === 'absent') row.absence_reason = v.reason ?? null;
      return must(await supabase.from('attendance').upsert(row, { onConflict: 'child_id,date' }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
};

/** Parent-side: report an absence (RLS only allows status = 'absent'). */
export const useReportAbsence = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { childId: string; date: string; reason: string }) =>
      must(await supabase.from('attendance').insert({
        child_id: v.childId, date: v.date, status: 'absent', absence_reason: v.reason,
      })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
};

// ---------- Diary ----------
export const useDiary = (childId: string | null, date = today()) =>
  useQuery({
    queryKey: ['diary', childId, date],
    enabled: !!childId,
    queryFn: async () =>
      must<DiaryEntry | null>(
        await supabase.from('diary_entries').select('*').eq('child_id', childId!).eq('date', date).maybeSingle(),
      ),
  });

export const useSaveDiary = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (d: DiaryEntry) =>
      must(await supabase.from('diary_entries').upsert({ ...d, id: undefined, created_by: profile?.id }, { onConflict: 'child_id,date' })),
    onSuccess: (_r, d) => qc.invalidateQueries({ queryKey: ['diary', d.child_id] }),
  });
};

// ---------- Storage helpers ----------
export const extFor = (mime?: string | null) => (mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg');
export const fileName = (ext: string) => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

/** Uploads a local image (from the picker) to the private bucket. */
export async function uploadImage(path: string, uri: string, mimeType?: string | null) {
  const body = await (await fetch(uri)).arrayBuffer();
  const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, body, {
    contentType: mimeType ?? 'image/jpeg', upsert: false,
  });
  if (up.error) throw new Error(up.error.message);
  return path;
}

/** Short-lived signed URLs for private files (1 hour). */
export async function signUrls(paths: string[]): Promise<Map<string, string>> {
  const clean = [...new Set(paths.filter(Boolean))];
  if (!clean.length) return new Map();
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(clean, 60 * 60);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

// ---------- Photos ----------
async function withSignedUrls(rows: Photo[]): Promise<Photo[]> {
  const map = await signUrls(rows.map((r) => r.storage_path));
  return rows.map((r) => ({ ...r, url: map.get(r.storage_path) }));
}

/** Teacher: all class photos. Parent: RLS returns only photos their child is tagged in. */
export const usePhotos = (opts: { classId?: string | null; childId?: string | null }) =>
  useQuery({
    queryKey: ['photos', opts.classId ?? null, opts.childId ?? null],
    enabled: !!(opts.classId || opts.childId),
    queryFn: async () => {
      const cols = 'id, storage_path, caption, created_at';
      const r = opts.childId
        ? await supabase.from('photos').select(`${cols}, photo_children!inner(child_id)`)
            .eq('photo_children.child_id', opts.childId).order('created_at', { ascending: false }).limit(60)
        : await supabase.from('photos').select(cols)
            .eq('class_id', opts.classId!).order('created_at', { ascending: false }).limit(60);
      const q = r as { data: Photo[] | null; error: { message: string } | null };
      return withSignedUrls(must<Photo[]>(q));
    },
  });

export const useUploadPhoto = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { uri: string; mimeType?: string; caption: string; classId: string; childIds: string[] }) => {
      if (!profile) throw new Error('Not signed in');
      if (!v.childIds.length) throw new Error('Tag at least one child');
      const ext = extFor(v.mimeType);
      const path = `${profile.school_id}/photos/${fileName(ext)}`;
      await uploadImage(path, v.uri, v.mimeType);
      const photo = must<{ id: string }>(await supabase.from('photos').insert({
        school_id: profile.school_id, class_id: v.classId, storage_path: path,
        caption: v.caption || null, uploaded_by: profile.id,
      }).select('id').single());
      const tags = await supabase.from('photo_children').insert(v.childIds.map((c) => ({ photo_id: photo.id, child_id: c })));
      if (tags.error) {
        // roll back so an untagged photo is never left behind
        await supabase.from('photos').delete().eq('id', photo.id);
        await supabase.storage.from(PHOTO_BUCKET).remove([path]);
        throw new Error(tags.error.message);
      }
      return photo;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['photos'] }),
  });
};

// ---------- Homework ----------
export const useHomework = (classId: string | null) =>
  useQuery({
    queryKey: ['homework', classId],
    enabled: !!classId,
    queryFn: async () =>
      must<Homework[]>(await supabase.from('homework')
        .select('*, homework_submissions(child_id, status, attachment_path)')
        .eq('class_id', classId!).order('created_at', { ascending: false }).limit(50)),
  });

export const useAddHomework = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { classId: string; title: string; description: string; dueDate: string | null }) =>
      must(await supabase.from('homework').insert({
        class_id: v.classId, title: v.title, description: v.description || null, due_date: v.dueDate, created_by: profile?.id,
      })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['homework'] }),
  });
};

/** Parent: upload a photo of the finished homework (marks it done). */
export const useSubmitHomeworkPhoto = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { homeworkId: string; childId: string; uri: string; mimeType?: string | null; note?: string }) => {
      if (!profile) throw new Error('Not signed in');
      const path = await uploadImage(`${profile.school_id}/homework/${v.childId}/${fileName(extFor(v.mimeType))}`, v.uri, v.mimeType);
      return must(await supabase.from('homework_submissions').upsert({
        homework_id: v.homeworkId, child_id: v.childId, status: 'done', attachment_path: path,
        note: v.note || null, submitted_by: profile.id, submitted_at: new Date().toISOString(),
      }, { onConflict: 'homework_id,child_id' }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['homework'] }),
  });
};

export interface SubmissionView {
  child_id: string; status: string; note: string | null; attachment_path: string | null; submitted_at: string;
  child: { first_name: string; last_name: string } | null; url?: string;
}

/** Teacher: who has finished a homework, with their photos. */
export const useSubmissions = (homeworkId: string | null) =>
  useQuery({
    queryKey: ['homework', 'subs', homeworkId],
    enabled: !!homeworkId,
    queryFn: async () => {
      const rows = mustAs<SubmissionView[]>(await supabase.from('homework_submissions')
        .select('child_id, status, note, attachment_path, submitted_at, child:children(first_name, last_name)')
        .eq('homework_id', homeworkId!).order('submitted_at', { ascending: false }));
      const urls = await signUrls(rows.map((r) => r.attachment_path ?? ''));
      return rows.map((r) => ({ ...r, url: r.attachment_path ? urls.get(r.attachment_path) : undefined }));
    },
  });

export const useToggleSubmission = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { homeworkId: string; childId: string; done: boolean }) => {
      if (v.done) {
        return must(await supabase.from('homework_submissions').upsert({
          homework_id: v.homeworkId, child_id: v.childId, status: 'done', submitted_by: profile?.id,
        }, { onConflict: 'homework_id,child_id' }));
      }
      return must(await supabase.from('homework_submissions').delete()
        .eq('homework_id', v.homeworkId).eq('child_id', v.childId));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['homework'] }),
  });
};

// ---------- Remarks ----------
export const useRemarks = (childId: string | null) =>
  useQuery({
    queryKey: ['remarks', childId],
    enabled: !!childId,
    queryFn: async () =>
      mustAs<Remark[]>(await supabase.from('remarks')
        .select('*, author:profiles!remarks_created_by_fkey(full_name)')
        .eq('child_id', childId!).order('created_at', { ascending: false }).limit(50)),
  });

export const useAddRemark = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { childId: string; area: DevArea; stars: number; body: string }) =>
      must(await supabase.from('remarks').insert({
        child_id: v.childId, area: v.area, stars: v.stars, body: v.body, created_by: profile?.id,
      })),
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ['remarks', v.childId] }),
  });
};

// ---------- Announcements ----------
export const useAnnouncements = () => {
  const { profile, workspace } = useAuth();
  return useQuery({
    queryKey: ['announcements', workspace?.key],
    enabled: !!profile,
    queryFn: async () =>
      must<Announcement[]>(await supabase.from('announcements').select('id, title, body, created_at')
        .eq('school_id', profile!.school_id).order('created_at', { ascending: false }).limit(10)),
  });
};

export const useAddAnnouncement = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { classId: string | null; title: string; body: string }) =>
      must(await supabase.from('announcements').insert({
        school_id: profile?.school_id, class_id: v.classId, title: v.title, body: v.body, created_by: profile?.id,
      })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['announcements'] }),
  });
};

// ---------- Learning ----------
export const useRecordGame = () =>
  useMutation({
    mutationFn: async (v: { childId: string; game: Game; correct: number; attempts: number }) =>
      must(await supabase.from('learning_progress').insert({
        child_id: v.childId, game: v.game, correct: v.correct, attempts: v.attempts,
      })),
  });

export const useLearningStats = (childId: string | null) =>
  useQuery({
    queryKey: ['learning', childId],
    enabled: !!childId,
    queryFn: async () =>
      must<{ game: Game; correct: number; attempts: number }[]>(await supabase.from('learning_progress')
        .select('game, correct, attempts').eq('child_id', childId!).order('played_at', { ascending: false }).limit(200)),
  });

// ---------- Chat ----------
export interface Thread { child_id: string; school_id: string; first_name: string; last_name: string; last_body: string | null; last_at: string | null; unread: number }
export interface Message {
  id: string; child_id: string; sender_id: string; body: string; created_at: string;
  sender: { full_name: string } | null;
}

/** Chat inbox for the active school, limited to the given children (my kids, or my classes' kids). */
export const useThreads = (childIds: string[] | undefined) => {
  const { profile, workspace } = useAuth();
  return useQuery({
    queryKey: ['threads', workspace?.key, childIds],
    enabled: !!profile && !!childIds,
    queryFn: async () => {
      const all = (await api.me.threads(profile!.school_id)) as Thread[];
      const allowed = new Set(childIds);
      return all.filter((t) => allowed.has(t.child_id));
    },
  });
};

/** Who counts as "teacher" in a child's chat: the teachers of the child's class. */
export const useClassStaffIds = (childId: string | null) =>
  useQuery({
    queryKey: ['staff-ids', childId],
    enabled: !!childId,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const c = must<{ class_id: string | null }>(await supabase.from('children').select('class_id').eq('id', childId!).single());
      if (!c.class_id) return [] as string[];
      return must<{ teacher_id: string }[]>(await supabase.from('class_teachers').select('teacher_id').eq('class_id', c.class_id))
        .map((r) => r.teacher_id);
    },
  });

export const useMessages = (childId: string | null) => {
  const qc = useQueryClient();
  useEffect(() => {
    if (!childId) return;
    const ch = supabase
      .channel(channelName(`chat-${childId}`))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `child_id=eq.${childId}` }, () => {
        qc.invalidateQueries({ queryKey: ['messages', childId] });
        qc.invalidateQueries({ queryKey: ['threads'] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [childId]);
  return useQuery({
    queryKey: ['messages', childId],
    enabled: !!childId,
    queryFn: async () => mustAs<Message[]>(await supabase.from('messages')
      .select('id, child_id, sender_id, body, created_at, sender:profiles!messages_sender_id_fkey(full_name)')
      .eq('child_id', childId!).order('created_at', { ascending: false }).limit(200)),
  });
};

export const useSendMessage = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { childId: string; body: string }) =>
      must(await supabase.from('messages').insert({ child_id: v.childId, body: v.body, sender_id: profile?.id })),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ['messages', v.childId] });
      qc.invalidateQueries({ queryKey: ['threads'] });
    },
  });
};

export const useMarkThreadRead = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (childId: string) =>
      must(await supabase.from('message_reads').upsert(
        { child_id: childId, user_id: profile?.id, last_read_at: new Date().toISOString() },
        { onConflict: 'child_id,user_id' },
      )),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['threads'] }),
  });
};

// ---------- Authorized pickups ----------
export interface Pickup {
  id: string; child_id: string; name: string; relationship: string | null; phone: string | null; photo_path: string | null; url?: string;
}

export const usePickups = (childId: string | null) =>
  useQuery({
    queryKey: ['pickups', childId],
    enabled: !!childId,
    queryFn: async () => {
      const rows = must<Pickup[]>(await supabase.from('authorized_pickups')
        .select('id, child_id, name, relationship, phone, photo_path')
        .eq('child_id', childId!).eq('active', true).order('created_at'));
      const urls = await signUrls(rows.map((r) => r.photo_path ?? ''));
      return rows.map((r) => ({ ...r, url: r.photo_path ? urls.get(r.photo_path) : undefined }));
    },
  });

export const useAddPickup = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async (v: { childId: string; name: string; relationship: string; phone: string; uri?: string; mimeType?: string | null }) => {
      if (!profile) throw new Error('Not signed in');
      const photo_path = v.uri
        ? await uploadImage(`${profile.school_id}/pickups/${v.childId}/${fileName(extFor(v.mimeType))}`, v.uri, v.mimeType)
        : null;
      return must(await supabase.from('authorized_pickups').insert({
        child_id: v.childId, name: v.name, relationship: v.relationship || null, phone: v.phone || null,
        photo_path, created_by: profile.id,
      }));
    },
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ['pickups', v.childId] }),
  });
};

export const useRemovePickup = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; childId: string }) =>
      must(await supabase.from('authorized_pickups').update({ active: false }).eq('id', v.id)),
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ['pickups', v.childId] }),
  });
};

// ---------- In-app notifications (bell) ----------
export interface AppNotification { id: string; title: string; body: string; data: Record<string, unknown>; created_at: string; read_at: string | null }

export const useNotifications = () => {
  const { profile } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    if (!profile) return;
    const ch = supabase
      .channel(channelName(`bell-${profile.id}`))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notification_outbox', filter: `user_id=eq.${profile.id}` },
        () => qc.invalidateQueries({ queryKey: ['notifications'] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile?.id]);
  return useQuery({
    queryKey: ['notifications', profile?.id, profile?.school_id],
    enabled: !!profile,
    queryFn: async () => must<AppNotification[]>(await supabase.from('notification_outbox')
      .select('id, title, body, data, created_at, read_at').eq('school_id', profile!.school_id)
      .order('created_at', { ascending: false }).limit(50)),
  });
};

export const useMarkAllRead = () => {
  const qc = useQueryClient();
  const { profile } = useAuth();
  return useMutation({
    mutationFn: async () => must(await supabase.from('notification_outbox')
      .update({ read_at: new Date().toISOString() }).eq('user_id', profile?.id ?? '').eq('school_id', profile?.school_id ?? '').is('read_at', null)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
};
