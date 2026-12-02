-- =====================================================================
-- LittleSteps · 06 · API layer (server functions / RPCs)
--
-- The apps call these named functions instead of writing tables directly
-- for anything administrative. Each one:
--   1. checks who is calling (assert_platform_admin / assert_school_admin)
--   2. validates input and returns clear errors
--   3. does the work in one transaction
-- Error convention (read by packages/api to show friendly messages):
--   42501 forbidden · 22023 invalid input (HINT = field) · 23505 duplicate
--   P0002 not found · P0001 plan limit (HINT = plan_limit)
-- =====================================================================

alter table invitations add column if not exists last_emailed_at timestamptz;
alter table invitations add column if not exists email_error text;
alter table invitations add column if not exists send_count int not null default 0;

-- ---------- "Today" = the school's local date (fix for Step 1) ----------
-- current_date is the server's UTC date. A school in Sydney checking in at 8am would land
-- on yesterday. Attendance and diary dates now default to the school's own timezone.
create or replace function public.school_today(p_school uuid) returns date
language sql stable security definer set search_path = public as
$$ select (now() at time zone coalesce((select timezone from schools where id = p_school), 'UTC'))::date $$;

create or replace function public.trg_local_date() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if new.date is null then
    new.date := school_today((select school_id from children where id = new.child_id));
  end if;
  return new;
end $$;

alter table attendance    alter column date drop default;
alter table diary_entries alter column date drop default;
create trigger t_attendance_local_date before insert on attendance    for each row execute function trg_local_date();
create trigger t_diary_local_date      before insert on diary_entries for each row execute function trg_local_date();

drop policy if exists "guardian reports absence" on attendance;
create policy "guardian reports absence" on attendance for insert
  with check (is_guardian(child_id) and status = 'absent' and check_in_at is null and date >= school_today(school_id));

-- ---------- guards & validators ----------
create or replace function public.assert_platform_admin() returns void
language plpgsql stable security definer set search_path = public as
$$ begin
  if not is_platform_admin() then raise exception 'Only platform admins can do this' using errcode = '42501'; end if;
end $$;

create or replace function public.assert_school_admin(p_school uuid) returns void
language plpgsql stable security definer set search_path = public as
$$ begin
  if p_school is null or not (is_school_admin(p_school) or is_platform_admin()) then
    raise exception 'Only this school''s admins can do this' using errcode = '42501';
  end if;
end $$;

create or replace function public.bad_input(p_field text, p_msg text) returns void
language plpgsql as
$$ begin raise exception '%', p_msg using errcode = '22023', hint = p_field; end $$;

create or replace function public.clean_email(p text) returns text
language plpgsql immutable as
$$ declare e text := lower(trim(coalesce(p, '')));
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then perform bad_input('email', 'Enter a valid email address'); end if;
  return e;
end $$;

create or replace function public.clean_name(p text, p_field text default 'name') returns text
language plpgsql immutable as
$$ declare n text := regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g');
begin
  if char_length(n) < 1 or char_length(n) > 120 then perform bad_input(p_field, 'Name is required (max 120 characters)'); end if;
  return n;
end $$;

-- =====================================================================
-- EVERYONE
-- =====================================================================

-- Everything an app needs right after login, in one round trip
create or replace function public.my_context() returns jsonb
language sql stable security definer set search_path = public as
$$
  select jsonb_build_object(
    'profile', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'phone', p.phone,
                                          'avatar_path', p.avatar_path, 'locale', p.locale)
                from profiles p where p.id = auth.uid()),
    'platform_admin', is_platform_admin(),
    'schools', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'slug', s.slug, 'status', s.status, 'timezone', s.timezone,
               'roles', x.roles,
               'settings', jsonb_build_object(
                  'display_name', ss.display_name, 'logo_path', ss.logo_path, 'accent_color', ss.accent_color,
                  'locale', ss.locale, 'modules', ss.modules, 'diary_fields', ss.diary_fields,
                  'school_day_start', ss.school_day_start, 'school_day_end', ss.school_day_end))
             order by s.name)
      from (select m.school_id, array_agg(m.role order by m.role) as roles
            from memberships m where m.user_id = auth.uid() and m.status = 'active' group by m.school_id) x
      join schools s on s.id = x.school_id and s.status in ('trial', 'active')
      join school_settings ss on ss.school_id = s.id), '[]'::jsonb),
    'pending_invitations', (select count(*) from invitations i join auth.users u on lower(u.email) = lower(i.email)
                            where u.id = auth.uid() and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()))
$$;

-- Public preview for the invite link page (no login). Never reveals the full email.
create or replace function public.invitation_preview(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as
$$ declare i invitations; sname text; logo text; accent text;
begin
  select * into i from invitations where token = p_token;
  if i.id is null or char_length(coalesce(p_token, '')) < 32 then
    return jsonb_build_object('valid', false, 'reason', 'not_found');
  end if;
  select s.name, ss.logo_path, ss.accent_color into sname, logo, accent
    from schools s join school_settings ss on ss.school_id = s.id where s.id = i.school_id;
  return jsonb_build_object(
    'valid', i.accepted_at is null and i.revoked_at is null and i.expires_at > now(),
    'reason', case when i.accepted_at is not null then 'accepted' when i.revoked_at is not null then 'revoked'
                   when i.expires_at <= now() then 'expired' else null end,
    'role', i.role, 'full_name', i.full_name,
    'email_hint', left(split_part(i.email, '@', 1), 2) || '•••@' || split_part(i.email, '@', 2),
    'school_name', coalesce(sname, 'LittleSteps'), 'accent_color', coalesce(accent, '#6C3FC5'),
    'expires_at', i.expires_at);
end $$;

-- =====================================================================
-- PLATFORM (SUPER) ADMIN
-- =====================================================================

create or replace function public.platform_create_school(
  p_name text, p_slug text, p_admin_email text, p_admin_name text,
  p_timezone text default 'UTC', p_country text default null, p_plan text default 'starter',
  p_max_children int default 60, p_max_staff int default 15)
returns jsonb language plpgsql security definer set search_path = public as
$$ declare sid uuid; iid uuid; v_slug text := lower(trim(coalesce(p_slug, '')));
begin
  perform assert_platform_admin();
  if v_slug !~ '^[a-z0-9][a-z0-9-]{2,39}$' then
    perform bad_input('slug', 'Short name must be 3–40 lowercase letters, numbers or dashes');
  end if;
  if exists (select 1 from schools s where s.slug = v_slug) then
    raise exception 'That short name is already taken' using errcode = '23505', hint = 'slug';
  end if;
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then
    perform bad_input('timezone', 'Unknown timezone');
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then perform bad_input('name', 'School name must be at least 2 characters'); end if;
  if coalesce(p_max_children, 0) < 1 or coalesce(p_max_staff, 0) < 1 then
    perform bad_input('limits', 'Limits must be at least 1');
  end if;

  insert into schools (name, slug, timezone, country, plan, max_children, max_staff, created_by, status)
  values (clean_name(p_name, 'name'), v_slug, p_timezone, p_country, coalesce(p_plan, 'starter'),
          p_max_children, p_max_staff, auth.uid(), 'trial')
  returning id into sid;

  insert into invitations (school_id, email, role, full_name, invited_by)
  values (sid, clean_email(p_admin_email), 'school_admin', clean_name(p_admin_name, 'admin_name'), auth.uid())
  returning id into iid;

  return jsonb_build_object('school_id', sid, 'invitation_id', iid);
end $$;

create or replace function public.platform_set_school_status(p_school uuid, p_status school_status)
returns void language plpgsql security definer set search_path = public as
$$ begin
  perform assert_platform_admin();
  update schools set status = p_status where id = p_school;
  if not found then raise exception 'School not found' using errcode = 'P0002'; end if;
end $$;

create or replace function public.platform_update_plan(
  p_school uuid, p_plan text, p_max_children int, p_max_staff int, p_storage_limit_mb int default null)
returns void language plpgsql security definer set search_path = public as
$$ declare kids int; staff int;
begin
  perform assert_platform_admin();
  select count(*) into kids from children where school_id = p_school and status = 'active';
  select count(distinct user_id) into staff from memberships where school_id = p_school and role <> 'parent' and status = 'active';
  if p_max_children < kids then perform bad_input('max_children', format('School already has %s active children', kids)); end if;
  if p_max_staff < staff then perform bad_input('max_staff', format('School already has %s staff', staff)); end if;
  update schools set plan = p_plan, max_children = p_max_children, max_staff = p_max_staff,
                     storage_limit_mb = coalesce(p_storage_limit_mb, storage_limit_mb)
   where id = p_school;
  if not found then raise exception 'School not found' using errcode = 'P0002'; end if;
end $$;

-- Counts only. Platform admins never see children's records.
create or replace function public.platform_schools_overview()
returns table (id uuid, name text, slug text, status school_status, plan text, created_at timestamptz,
               children int, max_children int, staff int, max_staff int, parents int,
               pending_invites int, admin_emails text[], last_activity_at timestamptz)
language plpgsql stable security definer set search_path = public as
$$ begin
  perform assert_platform_admin();
  return query
  select s.id, s.name, s.slug, s.status, s.plan, s.created_at,
    (select count(*)::int from children c where c.school_id = s.id and c.status = 'active'), s.max_children,
    (select count(distinct m.user_id)::int from memberships m where m.school_id = s.id and m.role <> 'parent' and m.status = 'active'), s.max_staff,
    (select count(distinct m.user_id)::int from memberships m where m.school_id = s.id and m.role = 'parent' and m.status = 'active'),
    (select count(*)::int from invitations i where i.school_id = s.id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()),
    (select coalesce(array_agg(u.email order by u.email), '{}') from memberships m join auth.users u on u.id = m.user_id
      where m.school_id = s.id and m.role = 'school_admin' and m.status = 'active'),
    (select max(e.created_at) from events e where e.school_id = s.id)
  from schools s order by s.created_at desc;
end $$;

create or replace function public.platform_invite_admin(p_email text, p_name text) returns uuid
language plpgsql security definer set search_path = public as
$$ declare iid uuid;
begin
  perform assert_platform_admin();
  insert into invitations (school_id, email, role, full_name, invited_by)
  values (null, clean_email(p_email), 'platform_admin', clean_name(p_name), auth.uid()) returning id into iid;
  return iid;
end $$;

-- =====================================================================
-- SCHOOL ADMIN
-- =====================================================================

create or replace function public.school_dashboard(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public as
$$ declare d date;
begin
  perform assert_school_admin(p_school);
  d := school_today(p_school);
  return jsonb_build_object(
    'date', d,
    'children', (select count(*) from children where school_id = p_school and status = 'active'),
    'classes', (select count(*) from classes where school_id = p_school and not archived),
    'teachers', (select count(distinct user_id) from memberships where school_id = p_school and role = 'teacher' and status = 'active'),
    'parents', (select count(distinct user_id) from memberships where school_id = p_school and role = 'parent' and status = 'active'),
    'present_today', (select count(*) from attendance where school_id = p_school and date = d and status in ('present', 'late')),
    'absent_today', (select count(*) from attendance where school_id = p_school and date = d and status = 'absent'),
    'checked_out_today', (select count(*) from attendance where school_id = p_school and date = d and status = 'checked_out'),
    'diaries_today', (select count(*) from diary_entries where school_id = p_school and date = d),
    'pending_invitations', (select count(*) from invitations where school_id = p_school and accepted_at is null and revoked_at is null and expires_at > now()),
    'children_without_guardian', (select count(*) from children c where c.school_id = p_school and c.status = 'active'
                                  and not exists (select 1 from child_guardians g where g.child_id = c.id)),
    'limits', (select jsonb_build_object('plan', plan, 'status', status, 'max_children', max_children, 'max_staff', max_staff)
               from schools where id = p_school));
end $$;

create or replace function public.update_school_settings(p_school uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as
$$ declare k text;
begin
  perform assert_school_admin(p_school);
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('display_name', 'logo_path', 'accent_color', 'locale', 'modules', 'diary_fields', 'school_day_start', 'school_day_end') then
      perform bad_input(k, format('"%s" cannot be changed here', k));
    end if;
  end loop;
  if p_patch ? 'logo_path' and p_patch->>'logo_path' is not null and p_patch->>'logo_path' not like p_school::text || '/branding/%' then
    perform bad_input('logo_path', 'Logo must be uploaded to this school''s branding folder');
  end if;
  update school_settings set
    display_name     = case when p_patch ? 'display_name' then nullif(trim(p_patch->>'display_name'), '') else display_name end,
    logo_path        = case when p_patch ? 'logo_path' then p_patch->>'logo_path' else logo_path end,
    accent_color     = coalesce(p_patch->>'accent_color', accent_color),
    locale           = coalesce(p_patch->>'locale', locale),
    modules          = case when p_patch ? 'modules' then array(select jsonb_array_elements_text(p_patch->'modules')) else modules end,
    diary_fields     = case when p_patch ? 'diary_fields' then array(select jsonb_array_elements_text(p_patch->'diary_fields')) else diary_fields end,
    school_day_start = coalesce((p_patch->>'school_day_start')::time, school_day_start),
    school_day_end   = coalesce((p_patch->>'school_day_end')::time, school_day_end)
  where school_id = p_school;
exception
  when check_violation then perform bad_input('settings', 'One of the values is not allowed (colour must be #RRGGBB; modules and diary fields from the list)');
  when invalid_datetime_format or datetime_field_overflow then perform bad_input('school_day', 'Times must look like 08:30');
end $$;

-- ---------- Classes ----------
create or replace function public.create_class(p_school uuid, p_name text, p_academic_year text, p_room text default null)
returns uuid language plpgsql security definer set search_path = public as
$$ declare cid uuid;
begin
  perform assert_school_admin(p_school);
  if coalesce(trim(p_academic_year), '') = '' then perform bad_input('academic_year', 'Academic year is required, e.g. 2026-27'); end if;
  insert into classes (school_id, name, academic_year, room)
  values (p_school, clean_name(p_name), trim(p_academic_year), nullif(trim(p_room), '')) returning id into cid;
  return cid;
exception when unique_violation then
  raise exception 'A class with that name already exists for this year' using errcode = '23505', hint = 'name';
end $$;

create or replace function public.update_class(p_class uuid, p_name text default null, p_room text default null, p_archived boolean default null)
returns void language plpgsql security definer set search_path = public as
$$ declare sid uuid;
begin
  select school_id into sid from classes where id = p_class;
  perform assert_school_admin(sid);
  update classes set name = case when p_name is null then name else clean_name(p_name) end,
         room = coalesce(p_room, room), archived = coalesce(p_archived, archived)
   where id = p_class;
exception when unique_violation then
  raise exception 'A class with that name already exists for this year' using errcode = '23505', hint = 'name';
end $$;

create or replace function public.assign_teacher(p_class uuid, p_user uuid, p_is_lead boolean default false)
returns void language plpgsql security definer set search_path = public as
$$ declare sid uuid;
begin
  select school_id into sid from classes where id = p_class;
  perform assert_school_admin(sid);
  insert into class_teachers (class_id, teacher_id, school_id, is_lead) values (p_class, p_user, sid, p_is_lead)
  on conflict (class_id, teacher_id) do update set is_lead = excluded.is_lead;
exception when check_violation then
  raise exception 'That person is not a teacher at this school' using errcode = '22023', hint = 'teacher';
end $$;

create or replace function public.unassign_teacher(p_class uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as
$$ declare sid uuid;
begin
  select school_id into sid from classes where id = p_class;
  perform assert_school_admin(sid);
  delete from class_teachers where class_id = p_class and teacher_id = p_user;
end $$;

-- ---------- Children ----------
create or replace function public.add_child(
  p_school uuid, p_first_name text, p_last_name text, p_class uuid default null, p_date_of_birth date default null,
  p_photo_consent boolean default false, p_allergies text default null, p_medical_notes text default null)
returns uuid language plpgsql security definer set search_path = public as
$$ declare cid uuid;
begin
  perform assert_school_admin(p_school);
  if p_date_of_birth is not null and (p_date_of_birth > current_date or p_date_of_birth < current_date - interval '10 years') then
    perform bad_input('date_of_birth', 'Date of birth looks wrong');
  end if;
  insert into children (school_id, class_id, first_name, last_name, date_of_birth, photo_consent, allergies, medical_notes, created_by)
  values (p_school, p_class, clean_name(p_first_name, 'first_name'), clean_name(p_last_name, 'last_name'), p_date_of_birth,
          coalesce(p_photo_consent, false), nullif(trim(p_allergies), ''), nullif(trim(p_medical_notes), ''), auth.uid())
  returning id into cid;
  return cid;
exception when check_violation then
  raise exception 'That class is not in this school' using errcode = '22023', hint = 'class';
end $$;

create or replace function public.update_child(p_child uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as
$$ declare sid uuid; k text;
begin
  select school_id into sid from children where id = p_child;
  if sid is null then raise exception 'Child not found' using errcode = 'P0002'; end if;
  perform assert_school_admin(sid);
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('first_name', 'last_name', 'date_of_birth', 'class_id', 'status', 'photo_consent', 'allergies', 'medical_notes') then
      perform bad_input(k, format('"%s" cannot be changed here', k));
    end if;
  end loop;
  update children set
    first_name    = case when p_patch ? 'first_name' then clean_name(p_patch->>'first_name', 'first_name') else first_name end,
    last_name     = case when p_patch ? 'last_name' then clean_name(p_patch->>'last_name', 'last_name') else last_name end,
    date_of_birth = case when p_patch ? 'date_of_birth' then (p_patch->>'date_of_birth')::date else date_of_birth end,
    class_id      = case when p_patch ? 'class_id' then (p_patch->>'class_id')::uuid else class_id end,
    status        = case when p_patch ? 'status' then (p_patch->>'status')::child_status else status end,
    photo_consent = case when p_patch ? 'photo_consent' then (p_patch->>'photo_consent')::boolean else photo_consent end,
    allergies     = case when p_patch ? 'allergies' then nullif(trim(p_patch->>'allergies'), '') else allergies end,
    medical_notes = case when p_patch ? 'medical_notes' then nullif(trim(p_patch->>'medical_notes'), '') else medical_notes end
  where id = p_child;
exception
  when check_violation then raise exception 'That class is not in this school' using errcode = '22023', hint = 'class_id';
  when invalid_text_representation or invalid_datetime_format then perform bad_input('patch', 'One of the values has the wrong format');
end $$;

-- ---------- Invitations & members ----------
-- Shared by invite_member and the CSV imports. Merges into an open invite for the same school/email/role.
-- If the email already belongs to an active parent of this school, children are linked directly.
create or replace function public._invite(
  p_school uuid, p_email text, p_name text, p_role invite_role, p_class_ids uuid[], p_child_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as
$$ declare e text := clean_email(p_email); n text := clean_name(p_name); uid uuid; iid uuid; linked int := 0;
begin
  if p_role = 'platform_admin' then perform bad_input('role', 'Use the platform admin invite instead'); end if;
  if exists (select 1 from unnest(coalesce(p_class_ids, '{}')) x where not exists (select 1 from classes where id = x and school_id = p_school)) then
    perform bad_input('class_ids', 'One of the classes is not in this school');
  end if;
  if exists (select 1 from unnest(coalesce(p_child_ids, '{}')) x where not exists (select 1 from children where id = x and school_id = p_school)) then
    perform bad_input('child_ids', 'One of the children is not in this school');
  end if;

  select id into uid from auth.users where lower(email) = e;
  if uid is not null and exists (select 1 from memberships where user_id = uid and school_id = p_school
                                 and role = p_role::text::membership_role and status = 'active') then
    if p_role = 'parent' then
      insert into child_guardians (child_id, guardian_id, school_id) select x, uid, p_school from unnest(p_child_ids) x on conflict do nothing;
      get diagnostics linked = row_count;
      return jsonb_build_object('invitation_id', null, 'linked_children', linked, 'already_member', true);
    elsif p_role = 'teacher' then
      insert into class_teachers (class_id, teacher_id, school_id) select x, uid, p_school from unnest(p_class_ids) x on conflict do nothing;
      return jsonb_build_object('invitation_id', null, 'linked_classes', cardinality(coalesce(p_class_ids, '{}')), 'already_member', true);
    else
      raise exception '% is already a school admin here', e using errcode = '23505', hint = 'email';
    end if;
  end if;

  select id into iid from invitations
   where school_id = p_school and lower(email) = e and role = p_role and accepted_at is null and revoked_at is null and expires_at > now()
   order by created_at desc limit 1;
  if iid is not null then
    update invitations set
      class_ids = array(select distinct unnest(class_ids || coalesce(p_class_ids, '{}'))),
      child_ids = array(select distinct unnest(child_ids || coalesce(p_child_ids, '{}'))),
      expires_at = greatest(expires_at, now() + interval '14 days')
    where id = iid;
    return jsonb_build_object('invitation_id', iid, 'merged', true);
  end if;

  insert into invitations (school_id, email, role, full_name, class_ids, child_ids, invited_by)
  values (p_school, e, p_role, n, coalesce(p_class_ids, '{}'), coalesce(p_child_ids, '{}'), auth.uid())
  returning id into iid;
  return jsonb_build_object('invitation_id', iid, 'merged', false);
end $$;
revoke all on function public._invite from public, anon, authenticated;

create or replace function public.invite_member(
  p_school uuid, p_email text, p_full_name text, p_role invite_role,
  p_class_ids uuid[] default '{}', p_child_ids uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = public as
$$ begin
  perform assert_school_admin(p_school);
  return _invite(p_school, p_email, p_full_name, p_role, p_class_ids, p_child_ids);
end $$;

create or replace function public.revoke_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = public as
$$ declare sid uuid;
begin
  select school_id into sid from invitations where id = p_invitation and accepted_at is null and revoked_at is null;
  if not found then raise exception 'Invitation not found, already accepted or already revoked' using errcode = 'P0002'; end if;
  if sid is null then perform assert_platform_admin(); else perform assert_school_admin(sid); end if;
  update invitations set revoked_at = now() where id = p_invitation;
end $$;

-- New link + new expiry, and emails it again (via the invitation.resent event)
create or replace function public.resend_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = public as
$$ declare i invitations;
begin
  select * into i from invitations where id = p_invitation and accepted_at is null and revoked_at is null;
  if i.id is null then raise exception 'Invitation not found, accepted or revoked' using errcode = 'P0002'; end if;
  if i.school_id is null then perform assert_platform_admin(); else perform assert_school_admin(i.school_id); end if;
  if i.last_emailed_at > now() - interval '2 minutes' then
    raise exception 'Please wait a couple of minutes before resending' using errcode = '22023', hint = 'rate_limit';
  end if;
  update invitations set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
                         expires_at = now() + interval '14 days'
   where id = p_invitation;
  perform emit_event(i.school_id, 'invitation.resent', i.id, jsonb_build_object('id', i.id, 'role', i.role, 'school_id', i.school_id));
end $$;

create or replace function public.set_member_status(p_membership uuid, p_status membership_status) returns void
language plpgsql security definer set search_path = public as
$$ declare m memberships;
begin
  select * into m from memberships where id = p_membership;
  if m.id is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  perform assert_school_admin(m.school_id);
  if m.user_id = auth.uid() and p_status = 'suspended' then perform bad_input('status', 'You cannot suspend yourself'); end if;
  update memberships set status = p_status where id = p_membership;
end $$;

-- Removes the membership and the class / child links that came with it
create or replace function public.remove_member(p_membership uuid) returns void
language plpgsql security definer set search_path = public as
$$ declare m memberships;
begin
  select * into m from memberships where id = p_membership;
  if m.id is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  perform assert_school_admin(m.school_id);
  if m.user_id = auth.uid() then perform bad_input('membership', 'You cannot remove yourself'); end if;
  if m.role = 'teacher' then delete from class_teachers where teacher_id = m.user_id and school_id = m.school_id; end if;
  if m.role = 'parent' then delete from child_guardians where guardian_id = m.user_id and school_id = m.school_id; end if;
  delete from memberships where id = p_membership;
end $$;

create or replace function public.link_guardian(p_child uuid, p_user uuid, p_relationship text default 'parent') returns void
language plpgsql security definer set search_path = public as
$$ declare sid uuid;
begin
  select school_id into sid from children where id = p_child;
  perform assert_school_admin(sid);
  insert into child_guardians (child_id, guardian_id, school_id, relationship) values (p_child, p_user, sid, coalesce(p_relationship, 'parent'))
  on conflict (child_id, guardian_id) do update set relationship = excluded.relationship;
exception when check_violation then
  raise exception 'That person is not a parent at this school. Invite them instead.' using errcode = '22023', hint = 'guardian';
end $$;

create or replace function public.unlink_guardian(p_child uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as
$$ declare sid uuid;
begin
  select school_id into sid from children where id = p_child;
  perform assert_school_admin(sid);
  delete from child_guardians where child_id = p_child and guardian_id = p_user;
end $$;

-- School admin's member list (with emails, which RLS alone can't join from auth.users)
create or replace function public.school_members(p_school uuid)
returns table (membership_id uuid, user_id uuid, full_name text, email text, phone text, role membership_role,
               status membership_status, joined_at timestamptz, classes text[], children text[])
language plpgsql stable security definer set search_path = public as
$$ begin
  perform assert_school_admin(p_school);
  return query
  select m.id, m.user_id, p.full_name, u.email::text, p.phone, m.role, m.status, m.created_at,
    case when m.role in ('teacher', 'school_admin') then
      (select coalesce(array_agg(c.name order by c.name), '{}') from class_teachers ct join classes c on c.id = ct.class_id
        where ct.teacher_id = m.user_id and ct.school_id = p_school) else '{}' end,
    case when m.role = 'parent' then
      (select coalesce(array_agg(ch.first_name || ' ' || ch.last_name order by ch.first_name), '{}') from child_guardians g
        join children ch on ch.id = g.child_id where g.guardian_id = m.user_id and g.school_id = p_school) else '{}' end
  from memberships m join profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
  where m.school_id = p_school
  order by m.role, p.full_name;
end $$;

-- =====================================================================
-- CSV IMPORTS (the admin portal parses the CSV and sends rows as JSON)
-- Each row is validated on its own; one bad row never blocks the rest.
-- p_dry_run = true checks everything and changes nothing (for a preview screen).
-- =====================================================================

-- Rows: { first_name, last_name, date_of_birth?, class_name?, photo_consent?, allergies?, parent_email?, parent_name? }
create or replace function public.import_children(p_school uuid, p_rows jsonb, p_dry_run boolean default true)
returns jsonb language plpgsql security definer set search_path = public as
$$
declare
  r jsonb; i int := 0; created int := 0; invited int := 0; errors jsonb := '[]'; cls uuid; dob date; cid uuid;
  room int; fn text; ln text; h text;
begin
  perform assert_school_admin(p_school);
  if jsonb_typeof(p_rows) <> 'array' then perform bad_input('rows', 'Expected a list of rows'); end if;
  if jsonb_array_length(p_rows) > 2000 then perform bad_input('rows', 'Import at most 2,000 rows at a time'); end if;
  select max_children - (select count(*) from children where school_id = p_school and status = 'active') into room
    from schools where id = p_school;

  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    begin
      fn := clean_name(r->>'first_name', 'first_name');
      ln := clean_name(r->>'last_name', 'last_name');
      dob := null; cls := null;
      if nullif(trim(r->>'date_of_birth'), '') is not null then
        begin dob := (r->>'date_of_birth')::date;
        exception when others then perform bad_input('date_of_birth', 'Date of birth must look like 2022-05-31'); end;
      end if;
      if nullif(trim(r->>'class_name'), '') is not null then
        select id into cls from classes where school_id = p_school and not archived and lower(name) = lower(trim(r->>'class_name'))
         order by academic_year desc limit 1;
        if cls is null then perform bad_input('class_name', format('No class called "%s"', trim(r->>'class_name'))); end if;
      end if;
      if exists (select 1 from children where school_id = p_school and status = 'active' and lower(first_name) = lower(fn)
                 and lower(last_name) = lower(ln) and date_of_birth is not distinct from dob) then
        raise exception '% % is already in this school', fn, ln using errcode = '23505', hint = 'duplicate';
      end if;
      if nullif(trim(r->>'parent_email'), '') is not null then perform clean_email(r->>'parent_email'); end if;
      if created >= room then
        raise exception 'Plan limit reached (% more children allowed)', greatest(room, 0) using errcode = 'P0001', hint = 'plan_limit';
      end if;

      if not p_dry_run then
        insert into children (school_id, class_id, first_name, last_name, date_of_birth, photo_consent, allergies, created_by)
        values (p_school, cls, fn, ln, dob, coalesce((r->>'photo_consent')::boolean, false), nullif(trim(r->>'allergies'), ''), auth.uid())
        returning id into cid;
        if nullif(trim(r->>'parent_email'), '') is not null then
          perform _invite(p_school, r->>'parent_email', coalesce(nullif(trim(r->>'parent_name'), ''), split_part(r->>'parent_email', '@', 1)),
                          'parent', '{}', array[cid]);
          invited := invited + 1;
        end if;
      elsif nullif(trim(r->>'parent_email'), '') is not null then
        invited := invited + 1;
      end if;
      created := created + 1;
    exception when others then
      get stacked diagnostics h = pg_exception_hint;
      errors := errors || jsonb_build_object('row', i, 'field', nullif(h, ''), 'message', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('dry_run', p_dry_run, 'rows', i, 'created', created, 'parent_invites', invited, 'errors', errors);
end $$;

-- Rows: { email, full_name, role? (teacher|school_admin|parent), class_names? "KG-1; KG-2" }
create or replace function public.import_people(p_school uuid, p_rows jsonb, p_dry_run boolean default true)
returns jsonb language plpgsql security definer set search_path = public as
$$
declare r jsonb; i int := 0; ok int := 0; errors jsonb := '[]'; v_role invite_role; cls uuid[]; nm text; missing text; h text;
begin
  perform assert_school_admin(p_school);
  if jsonb_typeof(p_rows) <> 'array' then perform bad_input('rows', 'Expected a list of rows'); end if;
  if jsonb_array_length(p_rows) > 1000 then perform bad_input('rows', 'Import at most 1,000 people at a time'); end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    begin
      perform clean_email(r->>'email');
      perform clean_name(r->>'full_name', 'full_name');
      begin v_role := coalesce(nullif(lower(trim(r->>'role')), ''), 'teacher')::invite_role;
      exception when others then perform bad_input('role', 'Role must be teacher, school_admin or parent'); end;
      if v_role = 'platform_admin' then perform bad_input('role', 'Role must be teacher, school_admin or parent'); end if;
      cls := '{}';
      if nullif(trim(r->>'class_names'), '') is not null then
        foreach nm in array regexp_split_to_array(r->>'class_names', '\s*[;,]\s*') loop
          continue when trim(nm) = '';
          missing := nm;
          cls := cls || (select id from classes where school_id = p_school and not archived and lower(name) = lower(trim(nm))
                          order by academic_year desc limit 1);
          if cls[array_upper(cls, 1)] is null then perform bad_input('class_names', format('No class called "%s"', trim(missing))); end if;
        end loop;
      end if;
      if not p_dry_run then perform _invite(p_school, r->>'email', r->>'full_name', v_role, cls, '{}'); end if;
      ok := ok + 1;
    exception when others then
      get stacked diagnostics h = pg_exception_hint;
      errors := errors || jsonb_build_object('row', i, 'field', nullif(h, ''), 'message', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('dry_run', p_dry_run, 'rows', i, 'invited', ok, 'errors', errors);
end $$;

-- =====================================================================
-- Function permissions: logged-in users only (except the invite preview)
-- =====================================================================
do $$
declare f text;
begin
  foreach f in array array[
    'my_context()', 'platform_create_school(text,text,text,text,text,text,text,int,int)',
    'platform_set_school_status(uuid,school_status)', 'platform_update_plan(uuid,text,int,int,int)',
    'platform_schools_overview()', 'platform_invite_admin(text,text)', 'school_dashboard(uuid)',
    'update_school_settings(uuid,jsonb)', 'create_class(uuid,text,text,text)', 'update_class(uuid,text,text,boolean)',
    'assign_teacher(uuid,uuid,boolean)', 'unassign_teacher(uuid,uuid)',
    'add_child(uuid,text,text,uuid,date,boolean,text,text)', 'update_child(uuid,jsonb)',
    'invite_member(uuid,text,text,invite_role,uuid[],uuid[])', 'revoke_invitation(uuid)', 'resend_invitation(uuid)',
    'set_member_status(uuid,membership_status)', 'remove_member(uuid)', 'link_guardian(uuid,uuid,text)',
    'unlink_guardian(uuid,uuid)', 'school_members(uuid)', 'import_children(uuid,jsonb,boolean)', 'import_people(uuid,jsonb,boolean)',
    'claim_invitations()', 'update_child_care_info(uuid,boolean,text,text)', 'my_threads(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- the invite page is opened before sign-up
  revoke all on function public.invitation_preview(text) from public;
  grant execute on function public.invitation_preview(text) to anon, authenticated;
end $$;
