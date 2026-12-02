-- =====================================================================
-- LittleSteps · 04 · Events, notifications, audit log
--
-- Loose coupling: domain tables only EMIT events ("child checked in").
-- Consumers react independently:
--   * notifications fan-out (below, in the database)        → notification_outbox → send-push function
--   * email (step 2: webhook on events for invitation.created) → send-email function
--   * analytics / billing / anything later                  → their own webhook on events
-- Adding a feature = adding a consumer. Check-in code never changes.
-- =====================================================================

create table events (
  id         bigint generated always as identity primary key,
  school_id  uuid,               -- no FK on purpose: history outlives deleted rows; null = platform-level
  type       text not null,                                     -- e.g. 'attendance.present'
  actor_id   uuid,                                              -- who caused it (auth.uid())
  subject_id uuid,                                              -- main row (child, homework, school…)
  payload    jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on events (school_id, created_at desc);
create index on events (type, created_at desc);

create table push_tokens (
  token      text primary key,
  user_id    uuid not null references profiles(id) on delete cascade,
  platform   text,
  updated_at timestamptz not null default now()
);
create index on push_tokens (user_id);

create table notification_outbox (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  school_id  uuid,
  event_id   bigint references events(id) on delete set null,
  title      text not null,
  body       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  sent_at    timestamptz,
  error      text
);
create index on notification_outbox (user_id, created_at desc);
create index on notification_outbox (created_at) where sent_at is null;

create table audit_log (
  id         bigint generated always as identity primary key,
  school_id  uuid,
  actor_id   uuid,
  action     text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  row_id     text,
  old_data   jsonb,
  new_data   jsonb,
  at         timestamptz not null default now()
);
create index on audit_log (school_id, at desc);
create index on audit_log (table_name, at desc);

alter table events              enable row level security;
alter table push_tokens         enable row level security;
alter table notification_outbox enable row level security;
alter table audit_log           enable row level security;

create policy "school admin reads school events" on events for select using (is_school_admin(school_id));
create policy "platform admin reads platform events" on events for select
  using (is_platform_admin() and (school_id is null or type like 'school.%' or type like 'member.%' or type like 'invitation.%'));

create policy "own push tokens" on push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "read own notifications" on notification_outbox for select using (user_id = auth.uid());
create policy "mark own read" on notification_outbox for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "school admin reads school audit" on audit_log for select using (is_school_admin(school_id));
-- Platform admins see only platform-level tables, never children's records
create policy "platform admin reads platform audit" on audit_log for select
  using (is_platform_admin() and table_name in ('schools', 'school_settings', 'memberships', 'invitations', 'platform_admins'));

-- ---------- emit ----------
create or replace function public.emit_event(p_school uuid, p_type text, p_subject uuid, p_payload jsonb default '{}')
returns bigint language sql security definer set search_path = public as
$$ insert into events (school_id, type, actor_id, subject_id, payload)
   values (p_school, p_type, auth.uid(), p_subject, coalesce(p_payload, '{}')) returning id $$;
revoke all on function public.emit_event from public, anon, authenticated;

-- Domain triggers → events
create or replace function public.trg_emit_attendance() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  perform emit_event(new.school_id, 'attendance.' || new.status, new.child_id, jsonb_build_object(
    'child_id', new.child_id, 'date', new.date, 'check_in_at', new.check_in_at, 'check_out_at', new.check_out_at,
    'picked_up_by', new.picked_up_by, 'absence_reason', new.absence_reason,
    'by_guardian', is_guardian(new.child_id)));
  return new;
end $$;
create trigger t_emit_attendance after insert or update on attendance for each row execute function trg_emit_attendance();

create or replace function public.trg_emit_simple() returns trigger
language plpgsql security definer set search_path = public as
$$ declare j jsonb := to_jsonb(new);
begin
  perform emit_event(new.school_id, tg_argv[0],
    coalesce((j->>'child_id')::uuid, (j->>'id')::uuid), j - 'note' - 'medical_notes');
  return new;
end $$;
create trigger t_emit_diary    after insert on diary_entries  for each row execute function trg_emit_simple('diary.shared');
create trigger t_emit_photo    after insert on photo_children for each row execute function trg_emit_simple('photo.tagged');
create trigger t_emit_homework after insert on homework       for each row execute function trg_emit_simple('homework.assigned');
create trigger t_emit_remark   after insert on remarks        for each row execute function trg_emit_simple('remark.added');
create trigger t_emit_notice   after insert on announcements  for each row execute function trg_emit_simple('notice.posted');
create trigger t_emit_message  after insert on messages       for each row execute function trg_emit_simple('chat.message');

create or replace function public.trg_emit_submission() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done' or new.attachment_path is distinct from old.attachment_path) then
    perform emit_event(new.school_id, 'homework.completed', new.child_id, jsonb_build_object(
      'homework_id', new.homework_id, 'child_id', new.child_id, 'has_photo', new.attachment_path is not null));
  end if;
  return new;
end $$;
create trigger t_emit_submission after insert or update on homework_submissions for each row execute function trg_emit_submission();

create or replace function public.trg_emit_platform() returns trigger
language plpgsql security definer set search_path = public as
$$ declare j jsonb := to_jsonb(coalesce(new, old));
begin
  perform emit_event((j->>'school_id')::uuid, tg_argv[0] || '.' || lower(tg_op), (j->>'id')::uuid, j - 'token');
  return coalesce(new, old);
end $$;
create trigger t_emit_school     after insert or update of status on schools for each row execute function trg_emit_platform('school');
create trigger t_emit_membership after insert or delete or update of status, role on memberships for each row execute function trg_emit_platform('member');
create trigger t_emit_invitation after insert on invitations for each row execute function trg_emit_platform('invitation');

-- schools have no school_id column; fix the event row to point at itself
create or replace function public.trg_event_school_self() returns trigger language plpgsql as
$$ begin
  if new.type like 'school.%' and new.school_id is null then new.school_id := new.subject_id; end if;
  return new;
end $$;
create trigger t_event_school_self before insert on events for each row execute function trg_event_school_self();

-- ---------- Consumer: events → notifications ----------
create or replace function public.notify_users(p_event events, p_users uuid[], p_title text, p_body text, p_type text)
returns void language sql security definer set search_path = public as
$$
  insert into notification_outbox (user_id, school_id, event_id, title, body, data)
  select distinct u, p_event.school_id, p_event.id, p_title, p_body,
         jsonb_build_object('type', p_type, 'school_id', p_event.school_id, 'child_id', p_event.payload->>'child_id')
  from unnest(p_users) u
  where u is not null and u is distinct from p_event.actor_id      -- never notify yourself
$$;
revoke all on function public.notify_users from public, anon, authenticated;

create or replace function public.trg_events_to_notifications() returns trigger
language plpgsql security definer set search_path = public as
$$
declare
  p jsonb := new.payload;
  child uuid := (p->>'child_id')::uuid;
  n text := coalesce(child_name((p->>'child_id')::uuid), '');
  tz text := (select timezone from schools where id = new.school_id);
begin
  case new.type
    when 'attendance.present', 'attendance.late' then
      perform notify_users(new, array(select guardians_of(child)), n || ' arrived at school',
        'Checked in at ' || to_char(coalesce((p->>'check_in_at')::timestamptz, now()) at time zone coalesce(tz, 'UTC'), 'FMHH12:MI AM'), 'attendance');
    when 'attendance.checked_out' then
      perform notify_users(new, array(select guardians_of(child)), n || ' was picked up',
        'By ' || coalesce(p->>'picked_up_by', 'an authorized adult'), 'attendance');
    when 'attendance.absent' then
      if (p->>'by_guardian')::boolean then
        perform notify_users(new, array(select teachers_of(child)), n || ' will be absent',
          to_char((p->>'date')::date, 'Dy DD Mon') || coalesce(': ' || (p->>'absence_reason'), ''), 'attendance');
      end if;
    when 'diary.shared' then
      perform notify_users(new, array(select guardians_of(child)), n || '''s diary is ready', 'See meals, nap and activities from today', 'diary');
    when 'photo.tagged' then
      perform notify_users(new, array(select guardians_of(child)), 'New photo of ' || n, 'A new class moment was shared', 'photo');
    when 'remark.added' then
      perform notify_users(new, array(select guardians_of(child)), 'A note about ' || n, left(p->>'body', 140), 'remark');
    when 'homework.assigned' then
      perform notify_users(new, array(select guardians_in_class((p->>'class_id')::uuid)), 'New homework: ' || (p->>'title'),
        coalesce(left(p->>'description', 120), 'Open the app for details'), 'homework');
    when 'homework.completed' then
      perform notify_users(new, array(select teachers_of(child)), n || ' finished homework',
        (select title from homework where id = (p->>'homework_id')::uuid) ||
          case when (p->>'has_photo')::boolean then ' (photo attached)' else '' end, 'homework');
    when 'notice.posted' then
      perform notify_users(new,
        case when p->>'class_id' is null then array(select guardians_in_school(new.school_id))
             else array(select guardians_in_class((p->>'class_id')::uuid)) end,
        p->>'title', left(p->>'body', 140), 'notice');
    when 'chat.message' then
      perform notify_users(new, array(select guardians_of(child) union select teachers_of(child)),
        (select full_name from profiles where id = (p->>'sender_id')::uuid) || ' · ' || n, left(p->>'body', 140), 'chat');
    else null;
  end case;
  return new;
end $$;
create trigger t_events_to_notifications after insert on events for each row execute function trg_events_to_notifications();

-- ---------- Consumer: audit log ----------
create or replace function public.trg_audit() returns trigger
language plpgsql security definer set search_path = public as
$$ declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
           n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
           j jsonb := coalesce(n, o);
begin
  insert into audit_log (school_id, actor_id, action, table_name, row_id, old_data, new_data)
  values (coalesce((j->>'school_id')::uuid, case when tg_table_name = 'schools' then (j->>'id')::uuid end),
          auth.uid(), lower(tg_op), tg_table_name, coalesce(j->>'id', j->>'user_id', j->>'child_id'),
          o - 'token', n - 'token');
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['schools','school_settings','memberships','invitations','platform_admins',
                           'classes','class_teachers','children','child_guardians','authorized_pickups'] loop
    execute format('create trigger t_audit_%s after insert or update or delete on %I
                    for each row execute function trg_audit()', t, t);
  end loop;
end $$;

-- Realtime
alter publication supabase_realtime add table attendance, diary_entries, photos, remarks, announcements,
  messages, notification_outbox, homework_submissions;
