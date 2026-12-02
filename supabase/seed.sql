-- =====================================================================
-- Dev seed: two schools, so cross-school isolation can be seen and tested.
-- Sign up with any invited email below to become that person.
--
--   super@littlesteps.dev    platform (super) admin
--   anita@sunflower.dev      school admin, Sunflower Kids
--   ravi@rainbow.dev         school admin, Rainbow Preschool
--   priya@sunflower.dev      teacher at Sunflower (KG-1)  AND  parent at Rainbow (Arjun)
--   neha@family.dev          parent at Sunflower (Maya)
--   sam@rainbow.dev          teacher at Rainbow (Nursery)
-- =====================================================================

insert into schools (id, name, slug, status, plan, max_children, max_staff, timezone, country) values
  ('00000000-0000-0000-0000-000000000001', 'Sunflower Kids',    'sunflower', 'active', 'starter', 60, 15, 'America/New_York', 'US'),
  ('00000000-0000-0000-0000-000000000002', 'Rainbow Preschool', 'rainbow',   'active', 'starter', 60, 15, 'Asia/Kolkata',     'IN');

update school_settings set accent_color = '#FFB400', display_name = 'Sunflower Kids Academy'
 where school_id = '00000000-0000-0000-0000-000000000001';
update school_settings set accent_color = '#2FA4FF', modules = '{attendance,diary,photos,homework,remarks,chat,notices,pickups}'
 where school_id = '00000000-0000-0000-0000-000000000002';

insert into classes (id, school_id, name, academic_year) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000001', 'KG-1 Sunflowers', '2026-27'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000001', 'KG-2 Daisies',    '2026-27'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000002', 'Nursery Rainbows','2026-27');

insert into children (id, school_id, class_id, first_name, last_name, photo_consent, allergies) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Aarav',  'Rao',   true,  null),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Maya',   'Shah',  true,  'Peanuts'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Liam',   'Brown', true,  null),
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Zoe',    'Kim',   false, null),
  ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c2', 'Ishaan', 'Patel', true,  null),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c3', 'Arjun',  'Iyer',  true,  null),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c3', 'Mia',    'Das',   true,  null);

insert into invitations (school_id, email, role, full_name, class_ids, child_ids) values
  (null,                                   'super@littlesteps.dev', 'platform_admin', 'Prasad (Super Admin)', '{}', '{}'),
  ('00000000-0000-0000-0000-000000000001', 'anita@sunflower.dev',   'school_admin',   'Anita Menon',  '{}', '{}'),
  ('00000000-0000-0000-0000-000000000002', 'ravi@rainbow.dev',      'school_admin',   'Ravi Kumar',   '{}', '{}'),
  ('00000000-0000-0000-0000-000000000001', 'priya@sunflower.dev',   'teacher',        'Priya Iyer',   '{00000000-0000-0000-0000-0000000000c1}', '{}'),
  ('00000000-0000-0000-0000-000000000002', 'priya@sunflower.dev',   'parent',         'Priya Iyer',   '{}', '{00000000-0000-0000-0000-0000000000b1}'),
  ('00000000-0000-0000-0000-000000000001', 'neha@family.dev',       'parent',         'Neha Shah',    '{}', '{00000000-0000-0000-0000-0000000000a2}'),
  ('00000000-0000-0000-0000-000000000002', 'sam@rainbow.dev',       'teacher',        'Sam Thomas',   '{00000000-0000-0000-0000-0000000000c3}', '{}');

insert into announcements (school_id, class_id, title, body) values
  ('00000000-0000-0000-0000-000000000001', null, 'Sports Day on Friday', 'Please send comfy shoes and a water bottle.'),
  ('00000000-0000-0000-0000-000000000002', null, 'Diwali celebration',   'Kids can come in traditional clothes on Thursday.');
