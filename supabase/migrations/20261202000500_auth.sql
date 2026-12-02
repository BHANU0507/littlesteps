-- =====================================================================
-- LittleSteps · 05 · Sign-up, invitations, login token claims
-- =====================================================================

-- Accept one invitation for a user (shared by sign-up and "claim" for existing users)
create or replace function public.accept_invitation_row(inv invitations, p_user uuid)
returns void language plpgsql security definer set search_path = public as
$$
begin
  if inv.role = 'platform_admin' then
    insert into platform_admins (user_id, created_by) values (p_user, inv.invited_by) on conflict do nothing;
  else
    insert into memberships (school_id, user_id, role, created_by)
    values (inv.school_id, p_user, inv.role::text::membership_role, inv.invited_by)
    on conflict (school_id, user_id, role) do update set status = 'active';

    if inv.role in ('teacher', 'school_admin') and cardinality(inv.class_ids) > 0 then
      insert into class_teachers (class_id, teacher_id, school_id)
      select c.id, p_user, c.school_id from classes c
      where c.id = any (inv.class_ids) and c.school_id = inv.school_id      -- never cross schools
      on conflict do nothing;
    elsif inv.role = 'parent' and cardinality(inv.child_ids) > 0 then
      insert into child_guardians (child_id, guardian_id, school_id, is_primary)
      select ch.id, p_user, ch.school_id, true from children ch
      where ch.id = any (inv.child_ids) and ch.school_id = inv.school_id
      on conflict do nothing;
    end if;
  end if;
  update invitations set accepted_at = now(), accepted_by = p_user where id = inv.id;
end $$;
revoke all on function public.accept_invitation_row from public, anon, authenticated;

-- Invite-only sign-up: a new auth user must have at least one open invitation
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$
declare inv invitations; n int := 0; first_name text;
begin
  select full_name into first_name from invitations
   where lower(email) = lower(new.email) and accepted_at is null and revoked_at is null and expires_at > now()
   order by created_at limit 1;
  if first_name is null then
    raise exception 'No invitation found for this email. Ask your school to invite you.' using errcode = '42501';
  end if;

  insert into profiles (id, full_name) values (new.id, first_name);

  for inv in select * from invitations
             where lower(email) = lower(new.email) and accepted_at is null and revoked_at is null and expires_at > now()
             order by created_at loop
    perform accept_invitation_row(inv, new.id);
    n := n + 1;
  end loop;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Existing users: accept any new invitations sent to their email (e.g. teacher at A, invited as parent at B)
create or replace function public.claim_invitations() returns int
language plpgsql security definer set search_path = public as
$$
declare inv invitations; n int := 0; my_email text;
begin
  select email into my_email from auth.users where id = auth.uid();
  if my_email is null then raise exception 'not signed in' using errcode = '42501'; end if;
  for inv in select * from invitations
             where lower(email) = lower(my_email) and accepted_at is null and revoked_at is null and expires_at > now()
             order by created_at loop
    perform accept_invitation_row(inv, auth.uid());
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.claim_invitations from public, anon;
grant execute on function public.claim_invitations to authenticated;

-- Memberships: who and where never change; only role/status
create or replace function public.trg_membership_immutable() returns trigger language plpgsql as
$$ begin
  if new.user_id <> old.user_id or new.school_id <> old.school_id then
    raise exception 'Membership user and school cannot change' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger t_membership_immutable before update on memberships for each row execute function trg_membership_immutable();

-- A school must keep at least one active school admin
create or replace function public.trg_keep_one_admin() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if old.role = 'school_admin' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'school_admin' or new.status <> 'active')
     and exists (select 1 from schools where id = old.school_id)
     and not exists (select 1 from memberships where school_id = old.school_id and role = 'school_admin'
                     and status = 'active' and id <> old.id) then
    raise exception 'A school needs at least one active admin' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger t_keep_one_admin before update or delete on memberships for each row execute function trg_keep_one_admin();

-- =====================================================================
-- Login token claims (Supabase "Custom Access Token" hook)
-- Adds  app_access: { platform_admin: bool, schools: [{id, role}] }
-- The apps use it to route and to show a school switcher with no extra query.
-- Security rules still read the memberships table, so revoking access is instant.
-- Enable: Dashboard → Authentication → Hooks → Custom Access Token → public.custom_access_token_hook
-- =====================================================================
create or replace function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable as
$$
declare uid uuid := (event->>'user_id')::uuid; claims jsonb := coalesce(event->'claims', '{}');
begin
  claims := jsonb_set(claims, '{app_access}', jsonb_build_object(
    'platform_admin', exists (select 1 from public.platform_admins where user_id = uid),
    'schools', coalesce((select jsonb_agg(jsonb_build_object('id', m.school_id, 'role', m.role) order by m.created_at)
                         from public.memberships m join public.schools s on s.id = m.school_id
                         where m.user_id = uid and m.status = 'active' and s.status in ('trial', 'active')), '[]'::jsonb)));
  return jsonb_set(event, '{claims}', claims);
end $$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook from authenticated, anon, public;
grant select on public.platform_admins, public.memberships, public.schools to supabase_auth_admin;
create policy "auth hook reads platform admins" on public.platform_admins as permissive for select to supabase_auth_admin using (true);
create policy "auth hook reads memberships"     on public.memberships     as permissive for select to supabase_auth_admin using (true);
create policy "auth hook reads schools"         on public.schools         as permissive for select to supabase_auth_admin using (true);
