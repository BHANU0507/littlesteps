-- =====================================================================
-- LittleSteps · 01 · Platform layer (multi-school)
--
-- Hierarchy:
--   platform_admins  (super admins: add & manage schools)
--   schools ─┬─ school_settings (branding, modules, locale: editable by school admin)
--            └─ memberships (user × school × role)  role ∈ school_admin | teacher | parent
--
-- One person can hold several memberships (teacher at A, parent at B).
-- Platform admins are NOT a school role, so no school admin can grant it.
-- =====================================================================

create type school_status     as enum ('trial', 'active', 'suspended', 'archived');
create type membership_role   as enum ('school_admin', 'teacher', 'parent');
create type membership_status as enum ('active', 'suspended');
create type invite_role       as enum ('platform_admin', 'school_admin', 'teacher', 'parent');

-- ---------- People ----------
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  phone       text,
  avatar_path text,
  locale      text not null default 'en',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table platform_admins (
  user_id    uuid primary key references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references profiles(id)
);

-- ---------- Schools (tenants) ----------
create table schools (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 2 and 120),
  slug             text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  status           school_status not null default 'trial',
  plan             text not null default 'starter',
  -- plan limits (set by platform admins only)
  max_children     int not null default 60  check (max_children > 0),
  max_staff        int not null default 15  check (max_staff > 0),
  storage_limit_mb int not null default 2048 check (storage_limit_mb > 0),
  timezone         text not null default 'UTC',
  country          text,
  address          text,
  contact_email    text,
  contact_phone    text,
  created_by       uuid references profiles(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Things a school admin can change about their own school
create table school_settings (
  school_id         uuid primary key references schools(id) on delete cascade,
  display_name      text,                                  -- e.g. "Sunflower Kids Academy"
  logo_path         text,                                  -- <school>/branding/logo.png
  accent_color      text not null default '#6C3FC5' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  locale            text not null default 'en',
  modules           text[] not null default
                    '{attendance,diary,photos,homework,remarks,chat,learning,notices,pickups}',
  diary_fields      text[] not null default '{meal,nap,mood,toilet,activities,note}',
  school_day_start  time not null default '08:00',
  school_day_end    time not null default '15:00',
  updated_at        timestamptz not null default now(),
  constraint modules_known check (modules <@ array['attendance','diary','photos','homework','remarks','chat','learning','notices','pickups']),
  constraint diary_fields_known check (diary_fields <@ array['meal','nap','mood','toilet','activities','note'])
);

create table memberships (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references schools(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  role       membership_role not null,
  status     membership_status not null default 'active',
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (school_id, user_id, role)
);
create index on memberships (user_id) where status = 'active';
create index on memberships (school_id, role);

-- ---------- Invitations (invite-only signup) ----------
create table invitations (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid references schools(id) on delete cascade,   -- null only for platform_admin invites
  email       text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        invite_role not null,
  full_name   text not null,
  class_ids   uuid[] not null default '{}',                    -- teachers: classes to assign
  child_ids   uuid[] not null default '{}',                    -- parents: children to link
  token       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  expires_at  timestamptz not null default now() + interval '14 days',
  invited_by  uuid references profiles(id),
  accepted_at timestamptz,
  accepted_by uuid references profiles(id),
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  constraint platform_invite_has_no_school check ((role = 'platform_admin') = (school_id is null))
);
create index on invitations (lower(email)) where accepted_at is null and revoked_at is null;
create index on invitations (school_id, created_at desc);

-- ---------- updated_at helper ----------
create or replace function public.touch_updated_at() returns trigger language plpgsql as
$$ begin new.updated_at = now(); return new; end $$;

create trigger t_profiles_touch  before update on profiles        for each row execute function touch_updated_at();
create trigger t_schools_touch   before update on schools         for each row execute function touch_updated_at();
create trigger t_settings_touch  before update on school_settings for each row execute function touch_updated_at();

-- Every new school gets a settings row
create or replace function public.trg_school_defaults() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  insert into school_settings (school_id, display_name) values (new.id, new.name) on conflict do nothing;
  return new;
end $$;
create trigger t_school_defaults after insert on schools for each row execute function trg_school_defaults();

-- =====================================================================
-- Role helpers. SECURITY DEFINER so policies don't recurse; STABLE so
-- Postgres can cache them per statement. They read the memberships table
-- (always current), not the JWT, so removing a teacher takes effect at once.
-- =====================================================================
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from platform_admins where user_id = auth.uid()) $$;

-- Active membership with one of the roles, in a school that is not suspended/archived
create or replace function public.has_school_role(p_school uuid, p_roles membership_role[]) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from memberships m join schools s on s.id = m.school_id
     where m.user_id = auth.uid() and m.school_id = p_school
       and m.role = any (p_roles) and m.status = 'active'
       and s.status in ('trial', 'active'))
$$;

create or replace function public.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select has_school_role(p_school, '{school_admin}') $$;

create or replace function public.is_school_staff(p_school uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select has_school_role(p_school, '{school_admin,teacher}') $$;

create or replace function public.is_school_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select has_school_role(p_school, '{school_admin,teacher,parent}') $$;

-- Schools the caller belongs to (any role)
create or replace function public.my_school_ids() returns setof uuid
language sql stable security definer set search_path = public as
$$ select m.school_id from memberships m join schools s on s.id = m.school_id
   where m.user_id = auth.uid() and m.status = 'active' and s.status in ('trial', 'active') $$;

-- Can the caller see this person's profile? (self, platform admin, or shared school where one side is staff)
create or replace function public.can_see_profile(p_user uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select p_user = auth.uid() or is_platform_admin() or exists (
     select 1 from memberships me join memberships them on them.school_id = me.school_id
     join schools s on s.id = me.school_id
     where me.user_id = auth.uid() and them.user_id = p_user
       and me.status = 'active' and them.status = 'active' and s.status in ('trial', 'active')
       and (me.role in ('school_admin', 'teacher') or them.role in ('school_admin', 'teacher')))
$$;
