-- =====================================================================
-- LittleSteps · 03 · Row Level Security
--
--   platform admin : schools, plans, school settings, memberships, invitations.
--                    Deliberately NO access to children, diaries, photos or chat.
--   school admin   : everything inside their own school
--   teacher        : children in the classes they teach
--   parent         : only their own children
-- A suspended or archived school locks out all of its members (has_school_role checks it).
-- =====================================================================

do $$
declare t text;
begin
  foreach t in array array['profiles','platform_admins','schools','school_settings','memberships','invitations',
    'classes','class_teachers','children','child_guardians','authorized_pickups','attendance','diary_entries',
    'photos','photo_children','homework','homework_submissions','remarks','announcements','learning_progress',
    'messages','message_reads'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- ---------- profiles ----------
create policy "see profiles you share a school with" on profiles for select using (can_see_profile(id));
create policy "edit own profile" on profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- ---------- platform_admins ----------
create policy "platform admins see each other" on platform_admins for select using (is_platform_admin());
create policy "platform admins manage platform admins" on platform_admins for all
  using (is_platform_admin()) with check (is_platform_admin());

-- ---------- schools ----------
create policy "members and platform admins see school" on schools for select
  using (is_platform_admin() or id in (select my_school_ids()));
create policy "platform admins manage schools" on schools for all
  using (is_platform_admin()) with check (is_platform_admin());

-- ---------- school_settings ----------
create policy "members see settings" on school_settings for select
  using (is_platform_admin() or school_id in (select my_school_ids()));
create policy "school admin edits settings" on school_settings for update
  using (is_school_admin(school_id) or is_platform_admin())
  with check (is_school_admin(school_id) or is_platform_admin());

-- ---------- memberships ----------
create policy "see own memberships" on memberships for select using (user_id = auth.uid());
create policy "school admin sees school members" on memberships for select using (is_school_admin(school_id));
create policy "staff see who is in their school" on memberships for select using (is_school_staff(school_id));
create policy "platform admin sees memberships" on memberships for select using (is_platform_admin());
-- New memberships are created only by accepting an invitation (or by a platform admin),
-- so a school admin can't silently pull an existing user into their school.
create policy "platform admin adds members" on memberships for insert with check (is_platform_admin());
create policy "school admin updates members" on memberships for update
  using (is_school_admin(school_id) or is_platform_admin())
  with check (is_school_admin(school_id) or is_platform_admin());
create policy "school admin removes members" on memberships for delete
  using ((is_school_admin(school_id) and user_id <> auth.uid()) or is_platform_admin());

-- ---------- invitations ----------
create policy "school admin manages school invites" on invitations for all
  using (school_id is not null and is_school_admin(school_id))
  with check (school_id is not null and is_school_admin(school_id) and role <> 'platform_admin');
create policy "platform admin manages all invites" on invitations for all
  using (is_platform_admin()) with check (is_platform_admin());

-- ---------- classes ----------
create policy "read classes" on classes for select
  using (is_school_admin(school_id) or teaches_class(id) or has_child_in_class(id));
create policy "school admin manages classes" on classes for all
  using (is_school_admin(school_id)) with check (is_school_admin(school_id));

-- ---------- class_teachers ----------
create policy "read class teachers" on class_teachers for select
  using (teacher_id = auth.uid() or is_staff_for_class(class_id) or has_child_in_class(class_id));
create policy "school admin assigns teachers" on class_teachers for all
  using (is_school_admin(school_id)) with check (is_school_admin(school_id));

-- ---------- children ----------
create policy "read visible children" on children for select using (can_see_child(id));
create policy "school admin manages children" on children for all
  using (is_school_admin(school_id)) with check (is_school_admin(school_id));
-- Parents never UPDATE children directly; they use update_child_care_info() below.

-- ---------- child_guardians ----------
create policy "read guardians" on child_guardians for select
  using (guardian_id = auth.uid() or is_staff_for_child(child_id));
create policy "school admin links guardians" on child_guardians for all
  using (is_school_admin(school_id)) with check (is_school_admin(school_id));

-- ---------- authorized_pickups ----------
create policy "read pickups" on authorized_pickups for select using (can_see_child(child_id));
create policy "guardian manages pickups" on authorized_pickups for all
  using (is_guardian(child_id)) with check (is_guardian(child_id));
create policy "school admin manages pickups" on authorized_pickups for all
  using (is_school_admin(school_id)) with check (is_school_admin(school_id));

-- ---------- attendance ----------
create policy "read attendance" on attendance for select using (can_see_child(child_id));
create policy "staff writes attendance" on attendance for all
  using (is_staff_for_child(child_id)) with check (is_staff_for_child(child_id));
create policy "guardian reports absence" on attendance for insert
  with check (is_guardian(child_id) and status = 'absent' and check_in_at is null and date >= current_date);

-- ---------- diary ----------
create policy "read diary" on diary_entries for select using (can_see_child(child_id));
create policy "staff writes diary" on diary_entries for all
  using (is_staff_for_child(child_id)) with check (is_staff_for_child(child_id));

-- ---------- photos ----------
create policy "read photos" on photos for select
  using (is_school_admin(school_id) or is_staff_for_class(class_id) or can_see_photo(id));
create policy "staff posts photos" on photos for insert
  with check (uploaded_by = auth.uid() and is_school_staff(school_id)
              and (class_id is null and is_school_admin(school_id) or is_staff_for_class(class_id)));
create policy "uploader or admin deletes photos" on photos for delete
  using ((uploaded_by = auth.uid() and is_school_staff(school_id)) or is_school_admin(school_id));

create policy "read photo tags" on photo_children for select
  using (is_staff_for_child(child_id) or is_guardian(child_id));
create policy "staff tags photos" on photo_children for insert with check (is_staff_for_child(child_id));
create policy "staff untags photos" on photo_children for delete using (is_staff_for_child(child_id));

-- ---------- homework ----------
create policy "read homework" on homework for select
  using (is_staff_for_class(class_id) or has_child_in_class(class_id));
create policy "staff manages homework" on homework for all
  using (is_staff_for_class(class_id)) with check (is_staff_for_class(class_id));

create policy "read submissions" on homework_submissions for select using (can_see_child(child_id));
create policy "guardian submits" on homework_submissions for insert
  with check (is_guardian(child_id) and submitted_by = auth.uid());
create policy "guardian updates submission" on homework_submissions for update
  using (is_guardian(child_id)) with check (is_guardian(child_id));
create policy "guardian removes submission" on homework_submissions for delete using (is_guardian(child_id));

-- ---------- remarks ----------
create policy "read remarks" on remarks for select using (can_see_child(child_id));
create policy "staff writes remarks" on remarks for all
  using (is_staff_for_child(child_id)) with check (is_staff_for_child(child_id));

-- ---------- announcements ----------
create policy "read announcements" on announcements for select
  using ((class_id is null and is_school_member(school_id))
         or (class_id is not null and (is_staff_for_class(class_id) or has_child_in_class(class_id))));
create policy "staff posts announcements" on announcements for insert
  with check (created_by = auth.uid() and
              ((class_id is null and is_school_admin(school_id)) or (class_id is not null and is_staff_for_class(class_id))));
create policy "author or admin edits announcements" on announcements for update
  using ((created_by = auth.uid() and is_school_staff(school_id)) or is_school_admin(school_id))
  with check (is_school_staff(school_id));
create policy "author or admin deletes announcements" on announcements for delete
  using ((created_by = auth.uid() and is_school_staff(school_id)) or is_school_admin(school_id));

-- ---------- learning ----------
create policy "read learning" on learning_progress for select using (can_see_child(child_id));
create policy "guardian records learning" on learning_progress for insert with check (is_guardian(child_id));

-- ---------- chat ----------
create policy "read thread" on messages for select using (can_see_child(child_id));
create policy "post to thread" on messages for insert
  with check (sender_id = auth.uid() and (is_guardian(child_id) or is_staff_for_child(child_id)));
create policy "delete own message" on messages for delete using (sender_id = auth.uid());
create policy "own read markers" on message_reads for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and can_see_child(child_id));

-- ---------- Narrow RPC for parents ----------
create or replace function public.update_child_care_info(
  p_child uuid, p_photo_consent boolean, p_allergies text, p_medical_notes text)
returns void language plpgsql security definer set search_path = public as
$$ begin
  if not (is_guardian(p_child) or is_staff_for_child(p_child)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update children set photo_consent = p_photo_consent, allergies = p_allergies, medical_notes = p_medical_notes
   where id = p_child;
end $$;

-- Chat inbox (runs with the caller's own permissions)
create or replace function public.my_threads(p_school uuid default null)
returns table (child_id uuid, school_id uuid, first_name text, last_name text, last_body text, last_at timestamptz, unread int)
language sql stable security invoker set search_path = public as
$$
  select c.id, c.school_id, c.first_name, c.last_name, m.body, m.created_at,
         (select count(*)::int from messages x
           where x.child_id = c.id and x.sender_id <> auth.uid()
             and x.created_at > coalesce((select r.last_read_at from message_reads r
                                          where r.child_id = c.id and r.user_id = auth.uid()), '-infinity'))
  from children c
  left join lateral (select body, created_at from messages where child_id = c.id order by created_at desc limit 1) m on true
  where c.status = 'active' and (p_school is null or c.school_id = p_school)
  order by m.created_at desc nulls last, c.first_name
$$;

-- =====================================================================
-- Storage: one private bucket, every path starts with the school id
--   <school>/photos/<file>               class moments            (staff upload)
--   <school>/chat/<child>/<file>         chat attachments         (staff + guardians)
--   <school>/pickups/<child>/<file>      pickup person photos     (guardians)
--   <school>/homework/<child>/<file>     homework photos          (guardians)
--   <school>/branding/<file>             logo                     (school admin; any member reads)
-- =====================================================================
create or replace function public.safe_uuid(t text) returns uuid
language plpgsql immutable as
$$ begin return t::uuid; exception when others then return null; end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;

create policy "staff upload photos and chat" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos'
    and is_school_staff(safe_uuid((storage.foldername(name))[1]))
    and ((storage.foldername(name))[2] = 'photos'
         or ((storage.foldername(name))[2] = 'chat' and is_staff_for_child(safe_uuid((storage.foldername(name))[3])))));

create policy "guardian uploads child files" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos'
    and (storage.foldername(name))[2] in ('pickups', 'homework', 'chat')
    and is_guardian(safe_uuid((storage.foldername(name))[3]))
    and safe_uuid((storage.foldername(name))[1]) = (select school_id from children where id = safe_uuid((storage.foldername(name))[3])));

create policy "school admin uploads branding" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[2] = 'branding'
    and is_school_admin(safe_uuid((storage.foldername(name))[1])));

create policy "read class photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[2] = 'photos'
    and exists (select 1 from public.photos p where p.storage_path = name and can_see_photo(p.id)));

create policy "read child files" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[2] in ('pickups', 'homework', 'chat')
    and can_see_child(safe_uuid((storage.foldername(name))[3])));

create policy "members read branding" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[2] = 'branding'
    and is_school_member(safe_uuid((storage.foldername(name))[1])));

create policy "uploader deletes own object" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and owner = auth.uid());
