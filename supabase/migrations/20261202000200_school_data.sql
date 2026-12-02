-- =====================================================================
-- LittleSteps · 02 · School data (tenant tables)
--
-- Rule: EVERY tenant table carries school_id. It is filled by triggers from
-- the parent row (child / class), never trusted from the client. This gives:
--   * cheap security checks and tenant-first indexes
--   * one-query export or deletion of a whole school
--   * an easy path to partitioning big tables by school later
-- =====================================================================

create type child_status       as enum ('active', 'graduated', 'withdrawn');
create type attendance_status  as enum ('present', 'absent', 'late', 'checked_out');
create type meal_amount        as enum ('all', 'most', 'some', 'none');
create type mood_type          as enum ('happy', 'calm', 'tired', 'upset', 'sick');
create type dev_area           as enum ('language', 'numbers', 'motor', 'social', 'creativity', 'behaviour');
create type submission_status  as enum ('pending', 'done');

-- ---------- Classes, teachers, children, guardians ----------
create table classes (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references schools(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  academic_year text not null,
  room          text,
  archived      boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (school_id, name, academic_year)
);

create table class_teachers (
  class_id   uuid references classes(id) on delete cascade,
  teacher_id uuid references profiles(id) on delete cascade,
  school_id  uuid not null references schools(id) on delete cascade,
  is_lead    boolean not null default false,
  primary key (class_id, teacher_id)
);
create index on class_teachers (teacher_id);

create table children (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references schools(id) on delete cascade,
  class_id       uuid references classes(id) on delete set null,
  first_name     text not null check (char_length(first_name) between 1 and 60),
  last_name      text not null check (char_length(last_name) between 1 and 60),
  date_of_birth  date,
  status         child_status not null default 'active',
  photo_consent  boolean not null default false,
  allergies      text,
  medical_notes  text,
  avatar_path    text,
  created_by     uuid references profiles(id),
  created_at     timestamptz not null default now()
);
create index on children (school_id, status);
create index on children (class_id) where status = 'active';

create table child_guardians (
  child_id     uuid references children(id) on delete cascade,
  guardian_id  uuid references profiles(id) on delete cascade,
  school_id    uuid not null references schools(id) on delete cascade,
  relationship text not null default 'parent',
  is_primary   boolean not null default false,
  primary key (child_id, guardian_id)
);
create index on child_guardians (guardian_id);

create table authorized_pickups (
  id           uuid primary key default gen_random_uuid(),
  child_id     uuid not null references children(id) on delete cascade,
  school_id    uuid not null references schools(id) on delete cascade,
  name         text not null,
  relationship text,
  phone        text,
  photo_path   text,
  active       boolean not null default true,
  created_by   uuid references profiles(id),
  created_at   timestamptz not null default now()
);
create index on authorized_pickups (child_id) where active;

-- ---------- Daily operations ----------
create table attendance (
  id             uuid primary key default gen_random_uuid(),
  child_id       uuid not null references children(id) on delete cascade,
  school_id      uuid not null references schools(id) on delete cascade,
  date           date not null default current_date,
  status         attendance_status not null,
  check_in_at    timestamptz,
  check_out_at   timestamptz,
  picked_up_by   text,
  absence_reason text,
  recorded_by    uuid references profiles(id),
  updated_at     timestamptz not null default now(),
  unique (child_id, date)
);
create index on attendance (school_id, date);

create table diary_entries (
  id           uuid primary key default gen_random_uuid(),
  child_id     uuid not null references children(id) on delete cascade,
  school_id    uuid not null references schools(id) on delete cascade,
  date         date not null default current_date,
  meal         meal_amount,
  nap_start    time,
  nap_end      time,
  mood         mood_type,
  toilet_count smallint check (toilet_count between 0 and 20),
  activities   text[] not null default '{}',
  note         text check (char_length(note) <= 2000),
  created_by   uuid references profiles(id),
  updated_at   timestamptz not null default now(),
  unique (child_id, date)
);
create index on diary_entries (school_id, date);

create table photos (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references schools(id) on delete cascade,
  class_id     uuid references classes(id) on delete set null,
  storage_path text not null unique,          -- <school>/photos/<file>
  caption      text check (char_length(caption) <= 300),
  size_bytes   bigint,
  uploaded_by  uuid references profiles(id),
  created_at   timestamptz not null default now()
);
create index on photos (school_id, created_at desc);
create index on photos (class_id, created_at desc);

create table photo_children (
  photo_id  uuid references photos(id) on delete cascade,
  child_id  uuid references children(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  primary key (photo_id, child_id)
);
create index on photo_children (child_id);

create table homework (
  id              uuid primary key default gen_random_uuid(),
  class_id        uuid not null references classes(id) on delete cascade,
  school_id       uuid not null references schools(id) on delete cascade,
  title           text not null check (char_length(title) <= 150),
  description     text,
  due_date        date,
  attachment_path text,
  created_by      uuid references profiles(id),
  created_at      timestamptz not null default now()
);
create index on homework (class_id, created_at desc);

create table homework_submissions (
  id              uuid primary key default gen_random_uuid(),
  homework_id     uuid not null references homework(id) on delete cascade,
  child_id        uuid not null references children(id) on delete cascade,
  school_id       uuid not null references schools(id) on delete cascade,
  status          submission_status not null default 'done',
  note            text,
  attachment_path text,
  submitted_by    uuid references profiles(id),
  submitted_at    timestamptz not null default now(),
  unique (homework_id, child_id)
);
create index on homework_submissions (child_id);

create table remarks (
  id         uuid primary key default gen_random_uuid(),
  child_id   uuid not null references children(id) on delete cascade,
  school_id  uuid not null references schools(id) on delete cascade,
  area       dev_area not null,
  stars      smallint not null check (stars between 1 and 5),
  body       text not null check (char_length(body) <= 2000),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index on remarks (child_id, created_at desc);

create table announcements (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references schools(id) on delete cascade,
  class_id   uuid references classes(id) on delete cascade,   -- null = whole school
  title      text not null check (char_length(title) <= 150),
  body       text not null check (char_length(body) <= 4000),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index on announcements (school_id, created_at desc);

create table learning_progress (
  id        uuid primary key default gen_random_uuid(),
  child_id  uuid not null references children(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  game      text not null check (game in ('letters', 'counting', 'colors', 'shapes')),
  correct   int not null default 0 check (correct >= 0),
  attempts  int not null default 0 check (attempts >= correct),
  played_at timestamptz not null default now()
);
create index on learning_progress (child_id, played_at desc);

-- ---------- Chat ----------
create table messages (
  id              uuid primary key default gen_random_uuid(),
  child_id        uuid not null references children(id) on delete cascade,
  school_id       uuid not null references schools(id) on delete cascade,
  sender_id       uuid not null references profiles(id) default auth.uid(),
  body            text not null check (char_length(body) between 1 and 2000),
  attachment_path text,
  created_at      timestamptz not null default now()
);
create index on messages (child_id, created_at desc);

create table message_reads (
  child_id     uuid references children(id) on delete cascade,
  user_id      uuid references profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (child_id, user_id)
);

-- =====================================================================
-- Tenant integrity triggers
-- =====================================================================

-- school_id always comes from the child, whatever the client sent
create or replace function public.trg_school_from_child() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  select school_id into new.school_id from children where id = new.child_id;
  if new.school_id is null then raise exception 'Unknown child %', new.child_id using errcode = '23503'; end if;
  return new;
end $$;

-- school_id always comes from the class
create or replace function public.trg_school_from_class() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if new.class_id is not null then
    select school_id into new.school_id from classes where id = new.class_id;
    if new.school_id is null then raise exception 'Unknown class %', new.class_id using errcode = '23503'; end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['child_guardians','authorized_pickups','attendance','diary_entries',
                           'homework_submissions','remarks','learning_progress','messages'] loop
    execute format('create trigger t_%s_school before insert or update of child_id, school_id on %I
                    for each row execute function trg_school_from_child()', t, t);
  end loop;
  foreach t in array array['class_teachers','homework'] loop
    execute format('create trigger t_%s_school before insert or update of class_id, school_id on %I
                    for each row execute function trg_school_from_class()', t, t);
  end loop;
end $$;

-- photos: class (if given) must be in the photo's school
create or replace function public.trg_photo_class_school() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if new.class_id is not null and not exists (select 1 from classes where id = new.class_id and school_id = new.school_id) then
    raise exception 'Class is not in this school' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger t_photo_class_school before insert or update on photos for each row execute function trg_photo_class_school();

-- photo tags: child must be in the photo's school AND have photo consent
create or replace function public.trg_photo_child() returns trigger
language plpgsql security definer set search_path = public as
$$ declare c children;
begin
  select * into c from children where id = new.child_id;
  select school_id into new.school_id from photos where id = new.photo_id;
  if c.id is null or c.school_id <> new.school_id then
    raise exception 'Child is not in this school' using errcode = '23514';
  end if;
  if not c.photo_consent then
    raise exception 'Child % has no photo consent', new.child_id using errcode = '42501';
  end if;
  return new;
end $$;
create trigger t_photo_child before insert on photo_children for each row execute function trg_photo_child();

-- announcements: class (if any) must be in the same school
create trigger t_announcement_class before insert or update on announcements
  for each row execute function trg_photo_class_school();

-- children: class must belong to the child's school; school can't change
create or replace function public.trg_child_integrity() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'UPDATE' and new.school_id <> old.school_id then
    raise exception 'A child cannot move between schools' using errcode = '23514';
  end if;
  if new.class_id is not null and not exists (select 1 from classes where id = new.class_id and school_id = new.school_id) then
    raise exception 'Class is not in this school' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger t_child_integrity before insert or update on children for each row execute function trg_child_integrity();

-- class_teachers: the person must be a teacher (or admin) of that school
create or replace function public.trg_teacher_member() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if not exists (select 1 from memberships where user_id = new.teacher_id and school_id = new.school_id
                 and role in ('teacher', 'school_admin') and status = 'active') then
    raise exception 'User is not a teacher at this school' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger t_teacher_member after insert or update on class_teachers for each row execute function trg_teacher_member();

-- child_guardians: the person must be a parent member of that school
create or replace function public.trg_guardian_member() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if not exists (select 1 from memberships where user_id = new.guardian_id and school_id = new.school_id
                 and role = 'parent' and status = 'active') then
    raise exception 'User is not a parent at this school' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger t_guardian_member after insert or update on child_guardians for each row execute function trg_guardian_member();

create trigger t_att_touch   before update on attendance    for each row execute function touch_updated_at();
create trigger t_diary_touch before update on diary_entries for each row execute function touch_updated_at();

-- =====================================================================
-- Plan limits (set by platform admin on schools)
-- =====================================================================
create or replace function public.trg_limit_children() returns trigger
language plpgsql security definer set search_path = public as
$$ declare lim int; n int;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then return new; end if;
  select max_children into lim from schools where id = new.school_id;
  select count(*) into n from children where school_id = new.school_id and status = 'active';
  if n >= lim then
    raise exception 'This school has reached its plan limit of % children', lim using errcode = 'P0001', hint = 'plan_limit';
  end if;
  return new;
end $$;
create trigger t_limit_children before insert or update of status on children
  for each row execute function trg_limit_children();

create or replace function public.trg_limit_staff() returns trigger
language plpgsql security definer set search_path = public as
$$ declare lim int; n int;
begin
  if new.role = 'parent' or new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' and old.role <> 'parent' then return new; end if;
  select max_staff into lim from schools where id = new.school_id;
  select count(distinct user_id) into n from memberships
   where school_id = new.school_id and role <> 'parent' and status = 'active' and user_id <> new.user_id;
  if n >= lim then
    raise exception 'This school has reached its plan limit of % staff', lim using errcode = 'P0001', hint = 'plan_limit';
  end if;
  return new;
end $$;
create trigger t_limit_staff before insert or update of status, role on memberships
  for each row execute function trg_limit_staff();

-- =====================================================================
-- Child / class access helpers (used by the security rules)
-- =====================================================================
create or replace function public.teaches_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from class_teachers ct
                  where ct.class_id = p_class and ct.teacher_id = auth.uid()
                    and has_school_role(ct.school_id, '{teacher,school_admin}')) $$;

create or replace function public.is_staff_for_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select teaches_class(p_class)
       or exists (select 1 from classes c where c.id = p_class and is_school_admin(c.school_id)) $$;

create or replace function public.is_guardian(p_child uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from child_guardians g
                  where g.child_id = p_child and g.guardian_id = auth.uid()
                    and has_school_role(g.school_id, '{parent}')) $$;

create or replace function public.is_staff_for_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from children c where c.id = p_child
                  and (is_school_admin(c.school_id) or teaches_class(c.class_id))) $$;

create or replace function public.can_see_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select is_guardian(p_child) or is_staff_for_child(p_child) $$;

create or replace function public.has_child_in_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from children c join child_guardians g on g.child_id = c.id
                  where c.class_id = p_class and g.guardian_id = auth.uid()
                    and has_school_role(c.school_id, '{parent}')) $$;

create or replace function public.can_see_photo(p_photo uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from photos p where p.id = p_photo and (
            is_school_admin(p.school_id) or is_staff_for_class(p.class_id)
            or exists (select 1 from photo_children pc where pc.photo_id = p.id and is_guardian(pc.child_id)))) $$;

-- Recipients for notifications (only active members)
create or replace function public.guardians_of(p_child uuid) returns setof uuid
language sql stable security definer set search_path = public as
$$ select g.guardian_id from child_guardians g
   join memberships m on m.user_id = g.guardian_id and m.school_id = g.school_id and m.role = 'parent' and m.status = 'active'
   where g.child_id = p_child $$;

create or replace function public.teachers_of(p_child uuid) returns setof uuid
language sql stable security definer set search_path = public as
$$ select ct.teacher_id from class_teachers ct join children c on c.class_id = ct.class_id
   join memberships m on m.user_id = ct.teacher_id and m.school_id = ct.school_id and m.role in ('teacher','school_admin') and m.status = 'active'
   where c.id = p_child $$;

create or replace function public.guardians_in_class(p_class uuid) returns setof uuid
language sql stable security definer set search_path = public as
$$ select distinct g.guardian_id from child_guardians g join children c on c.id = g.child_id
   join memberships m on m.user_id = g.guardian_id and m.school_id = g.school_id and m.role = 'parent' and m.status = 'active'
   where c.class_id = p_class and c.status = 'active' $$;

create or replace function public.guardians_in_school(p_school uuid) returns setof uuid
language sql stable security definer set search_path = public as
$$ select distinct m.user_id from memberships m where m.school_id = p_school and m.role = 'parent' and m.status = 'active' $$;

create or replace function public.child_name(p_child uuid) returns text
language sql stable security definer set search_path = public as
$$ select first_name from children where id = p_child $$;
