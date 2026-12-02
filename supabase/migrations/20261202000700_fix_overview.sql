-- =====================================================================
-- LittleSteps · 07 · Fix: Platform page failed on real Supabase with
-- "structure of query does not match function result type".
-- auth.users.email is varchar(255) in Supabase, but the function promises text[].
-- Safe to run more than once.
-- =====================================================================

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
    (select coalesce(array_agg(u.email::text order by u.email), '{}') from memberships m join auth.users u on u.id = m.user_id
      where m.school_id = s.id and m.role = 'school_admin' and m.status = 'active'),
    (select max(e.created_at) from events e where e.school_id = s.id)
  from schools s order by s.created_at desc;
end $$;
