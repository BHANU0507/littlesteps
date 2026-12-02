// Builds docs/api/openapi.json: the OpenAPI 3.1 spec for the LittleSteps API layer.
// Every server function is exposed by Supabase (PostgREST) at POST /rest/v1/rpc/<name>.
// Run: npm run docs:build   ·   Checked against the real database by: npm run test:openapi
import fs from 'fs';

const uuid = { type: 'string', format: 'uuid' };
const str = (description, example) => ({ type: 'string', ...(description && { description }), ...(example !== undefined && { example }) });
const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
const arr = (items) => ({ type: 'array', items });

const S1 = '00000000-0000-0000-0000-000000000001';
const C1 = '00000000-0000-0000-0000-0000000000c1';
const KID = '00000000-0000-0000-0000-0000000000a2';

// ---------- Endpoint definitions ----------
// who: which roles may call it (shown in Swagger and enforced in the database)
const fns = [
  // Everyone
  { name: 'my_context', tag: 'Me', who: 'Any signed-in user', summary: 'Who am I? Schools, roles, branding',
    description: 'Call once after login. Returns your profile, whether you are a super admin, every school you belong to with your roles and that school\'s settings (colour, logo, modules switched on, diary fields, school hours), and how many invitations are waiting for you.',
    params: {}, returns: ref('MyContext') },
  { name: 'claim_invitations', tag: 'Me', who: 'Any signed-in user', summary: 'Accept invitations sent to my email',
    description: 'For people who already have an account and were invited somewhere new (e.g. a teacher invited as a parent at another school). Returns how many invitations were accepted.',
    params: {}, returns: { type: 'integer', example: 1 } },
  { name: 'invitation_preview', tag: 'Me', who: 'Anyone, no login needed', public: true, summary: 'Preview an invitation link',
    description: 'Used by the invite page before sign-up. Never reveals the full email address.',
    params: { p_token: { ...str('Token from the invitation link', 'a3f9…64 hex characters'), required: true } }, returns: ref('InvitationPreview') },
  { name: 'update_child_care_info', tag: 'Me', who: 'Parent of the child, or the child\'s staff', summary: 'Update allergies, medical notes, photo consent',
    params: { p_child: { ...uuid, required: true, example: KID }, p_photo_consent: { type: 'boolean', required: true, example: true },
      p_allergies: { ...str(null, 'Peanuts'), required: true, nullable: true }, p_medical_notes: { ...str(null, ''), required: true, nullable: true } },
    returns: null },
  { name: 'my_threads', tag: 'Me', who: 'Any signed-in user', summary: 'Chat inbox (one thread per child)',
    params: { p_school: { ...uuid, description: 'Only this school (optional)', example: S1 } }, returns: arr(ref('Thread')) },

  // Super admin
  { name: 'platform_create_school', tag: 'Super admin', who: 'Super admin', summary: 'Create a school and invite its first admin',
    description: 'The school starts on **trial**. The admin invitation email is sent automatically (send-email function).',
    params: {
      p_name: { ...str('School name (2–120 chars)', 'Lotus Montessori'), required: true },
      p_slug: { ...str('Short name: 3–40 lowercase letters, numbers, dashes. Unique.', 'lotus'), required: true },
      p_admin_email: { ...str(null, 'lata@lotus.example'), format: 'email', required: true },
      p_admin_name: { ...str(null, 'Lata Rao'), required: true },
      p_timezone: str('IANA timezone', 'Asia/Kolkata'), p_country: str('ISO country code', 'IN'),
      p_plan: str(null, 'starter'), p_max_children: { type: 'integer', minimum: 1, example: 60 }, p_max_staff: { type: 'integer', minimum: 1, example: 15 },
    },
    returns: { type: 'object', properties: { school_id: uuid, invitation_id: uuid } }, errors: ['invalid', 'duplicate', 'forbidden'] },
  { name: 'platform_set_school_status', tag: 'Super admin', who: 'Super admin', summary: 'Activate, suspend or archive a school',
    description: 'Suspending locks every member of the school out immediately.',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_status: { type: 'string', enum: ['trial', 'active', 'suspended', 'archived'], required: true, example: 'active' } },
    returns: null, errors: ['not_found', 'forbidden'] },
  { name: 'platform_update_plan', tag: 'Super admin', who: 'Super admin', summary: 'Change a school\'s plan and limits',
    description: 'Limits cannot be set below what the school already uses.',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_plan: { ...str(null, 'growth'), required: true },
      p_max_children: { type: 'integer', minimum: 1, required: true, example: 120 }, p_max_staff: { type: 'integer', minimum: 1, required: true, example: 25 },
      p_storage_limit_mb: { type: 'integer', example: 4096 } },
    returns: null, errors: ['invalid', 'not_found', 'forbidden'] },
  { name: 'platform_schools_overview', tag: 'Super admin', who: 'Super admin', summary: 'All schools with usage counts',
    description: 'Counts only. Super admins never see children\'s records.', params: {}, returns: arr(ref('SchoolOverview')) },
  { name: 'platform_invite_admin', tag: 'Super admin', who: 'Super admin', summary: 'Invite another super admin',
    params: { p_email: { ...str(null, 'cofounder@example.com'), format: 'email', required: true }, p_name: { ...str(null, 'Co Founder'), required: true } },
    returns: { ...uuid, description: 'Invitation id' } },

  // School admin
  { name: 'school_dashboard', tag: 'School admin', who: 'School admin', summary: 'Today\'s numbers for a school',
    description: '"Today" is the school\'s local date.', params: { p_school: { ...uuid, required: true, example: S1 } }, returns: ref('SchoolDashboard') },
  { name: 'update_school_settings', tag: 'School admin', who: 'School admin', summary: 'Branding, modules, diary fields, hours',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_patch: { ...ref('SettingsPatch'), required: true } }, returns: null, errors: ['invalid', 'forbidden'] },
  { name: 'school_members', tag: 'School admin', who: 'School admin', summary: 'Everyone in the school, with email and links',
    params: { p_school: { ...uuid, required: true, example: S1 } }, returns: arr(ref('SchoolMember')) },
  { name: 'create_class', tag: 'Classes', who: 'School admin', summary: 'Create a class',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_name: { ...str(null, 'KG-3 Tulips'), required: true },
      p_academic_year: { ...str(null, '2026-27'), required: true }, p_room: str(null, 'Room 4') },
    returns: { ...uuid, description: 'New class id' }, errors: ['invalid', 'duplicate', 'forbidden'] },
  { name: 'update_class', tag: 'Classes', who: 'School admin', summary: 'Rename, change room, archive',
    description: 'Fields left null stay unchanged.',
    params: { p_class: { ...uuid, required: true, example: C1 }, p_name: str(null, 'KG-1 Sunflowers'), p_room: str(null, 'Room 2'), p_archived: { type: 'boolean', example: false } },
    returns: null, errors: ['duplicate', 'forbidden'] },
  { name: 'assign_teacher', tag: 'Classes', who: 'School admin', summary: 'Assign a teacher to a class',
    params: { p_class: { ...uuid, required: true, example: C1 }, p_user: { ...uuid, required: true }, p_is_lead: { type: 'boolean', example: true } },
    returns: null, errors: ['invalid', 'forbidden'] },
  { name: 'unassign_teacher', tag: 'Classes', who: 'School admin', summary: 'Remove a teacher from a class',
    params: { p_class: { ...uuid, required: true, example: C1 }, p_user: { ...uuid, required: true } }, returns: null },
  { name: 'add_child', tag: 'Children', who: 'School admin', summary: 'Add a child',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_first_name: { ...str(null, 'Rohan'), required: true }, p_last_name: { ...str(null, 'Gupta'), required: true },
      p_class: { ...uuid, example: C1 }, p_date_of_birth: { type: 'string', format: 'date', example: '2022-03-14' }, p_photo_consent: { type: 'boolean', example: true },
      p_allergies: str(null, 'Eggs'), p_medical_notes: str(null, '') },
    returns: { ...uuid, description: 'New child id' }, errors: ['invalid', 'plan_limit', 'forbidden'] },
  { name: 'update_child', tag: 'Children', who: 'School admin', summary: 'Edit, move class, graduate or withdraw',
    params: { p_child: { ...uuid, required: true, example: KID }, p_patch: { ...ref('ChildPatch'), required: true } }, returns: null, errors: ['invalid', 'not_found', 'forbidden'] },
  { name: 'link_guardian', tag: 'Children', who: 'School admin', summary: 'Link an existing parent to a child',
    description: 'The person must already be a parent at this school. Otherwise use invite_member.',
    params: { p_child: { ...uuid, required: true, example: KID }, p_user: { ...uuid, required: true }, p_relationship: str(null, 'mother') }, returns: null, errors: ['invalid', 'forbidden'] },
  { name: 'unlink_guardian', tag: 'Children', who: 'School admin', summary: 'Unlink a parent from a child',
    params: { p_child: { ...uuid, required: true, example: KID }, p_user: { ...uuid, required: true } }, returns: null },
  { name: 'invite_member', tag: 'Invitations & members', who: 'School admin', summary: 'Invite a teacher, parent or admin',
    description: 'Inviting the same email again **merges** into the open invitation. Inviting someone who is already a parent at this school **links the children immediately** (no email). The invitation email is sent automatically.',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_email: { ...str(null, 'meera@example.com'), format: 'email', required: true },
      p_full_name: { ...str(null, 'Meera Pillai'), required: true }, p_role: { type: 'string', enum: ['school_admin', 'teacher', 'parent'], required: true, example: 'teacher' },
      p_class_ids: { ...arr(uuid), description: 'Teachers: classes to assign', example: [C1] }, p_child_ids: { ...arr(uuid), description: 'Parents: children to link', example: [] } },
    returns: ref('InviteResult'), errors: ['invalid', 'duplicate', 'forbidden'] },
  { name: 'revoke_invitation', tag: 'Invitations & members', who: 'School admin (super admin for super-admin invites)', summary: 'Cancel an invitation',
    params: { p_invitation: { ...uuid, required: true } }, returns: null, errors: ['not_found', 'forbidden'] },
  { name: 'resend_invitation', tag: 'Invitations & members', who: 'School admin (super admin for super-admin invites)', summary: 'Resend with a fresh link',
    description: 'Creates a new link (the old one stops working), extends expiry to 14 days and emails it again. Limited to once every 2 minutes.',
    params: { p_invitation: { ...uuid, required: true } }, returns: null, errors: ['invalid', 'not_found', 'forbidden'] },
  { name: 'set_member_status', tag: 'Invitations & members', who: 'School admin', summary: 'Suspend or restore someone',
    description: 'Takes effect immediately. You cannot suspend yourself; the last admin cannot be suspended.',
    params: { p_membership: { ...uuid, required: true }, p_status: { type: 'string', enum: ['active', 'suspended'], required: true, example: 'suspended' } }, returns: null, errors: ['invalid', 'not_found', 'forbidden'] },
  { name: 'remove_member', tag: 'Invitations & members', who: 'School admin', summary: 'Remove someone from the school',
    description: 'Also removes their class assignments (teachers) or child links (parents).',
    params: { p_membership: { ...uuid, required: true } }, returns: null, errors: ['invalid', 'not_found', 'forbidden'] },
  { name: 'import_children', tag: 'CSV import', who: 'School admin', summary: 'Bulk import children (with parent invites)',
    description: 'Send `p_dry_run: true` first to preview: nothing is saved and every row is checked. Then send `false` to import. One bad row never blocks the others. Siblings with the same parent email get one invitation. Max 2,000 rows.',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_rows: { ...arr(ref('ChildImportRow')), required: true }, p_dry_run: { type: 'boolean', example: true } },
    returns: ref('ChildImportResult'), errors: ['invalid', 'forbidden'] },
  { name: 'import_people', tag: 'CSV import', who: 'School admin', summary: 'Bulk invite teachers, admins and parents',
    params: { p_school: { ...uuid, required: true, example: S1 }, p_rows: { ...arr(ref('PeopleImportRow')), required: true }, p_dry_run: { type: 'boolean', example: true } },
    returns: ref('PeopleImportResult'), errors: ['invalid', 'forbidden'] },
];

// ---------- Schemas ----------
const settings = {
  type: 'object', properties: {
    display_name: { type: ['string', 'null'] }, logo_path: { type: ['string', 'null'] }, accent_color: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$', example: '#FFB400' },
    locale: { type: 'string', example: 'en' },
    modules: arr({ type: 'string', enum: ['attendance', 'diary', 'photos', 'homework', 'remarks', 'chat', 'learning', 'notices', 'pickups'] }),
    diary_fields: arr({ type: 'string', enum: ['meal', 'nap', 'mood', 'toilet', 'activities', 'note'] }),
    school_day_start: { type: 'string', example: '08:00:00' }, school_day_end: { type: 'string', example: '15:00:00' },
  },
};
const importError = { type: 'object', properties: { row: { type: 'integer', example: 5 }, field: { type: ['string', 'null'], example: 'class_name' }, message: { type: 'string', example: 'No class called "Moon Class"' } } };

const schemas = {
  Error: { type: 'object', description: 'PostgREST error. `code` is the SQLSTATE; `hint` names the field for invalid input.',
    properties: { code: { type: 'string', example: '22023' }, message: { type: 'string', example: 'Enter a valid email address' }, hint: { type: ['string', 'null'], example: 'email' }, details: { type: ['string', 'null'] } } },
  SchoolSettings: settings,
  SettingsPatch: { ...settings, description: 'Send only the fields to change. Unknown keys are rejected.', example: { accent_color: '#14B8A6', modules: ['attendance', 'diary', 'photos', 'chat'], school_day_start: '08:30' } },
  MySchool: { type: 'object', properties: { id: uuid, name: { type: 'string' }, slug: { type: 'string' }, status: { type: 'string', enum: ['trial', 'active'] }, timezone: { type: 'string' },
    roles: arr({ type: 'string', enum: ['school_admin', 'teacher', 'parent'] }), settings: ref('SchoolSettings') } },
  MyContext: { type: 'object', properties: {
    profile: { type: ['object', 'null'], properties: { id: uuid, full_name: { type: 'string' }, phone: { type: ['string', 'null'] }, avatar_path: { type: ['string', 'null'] }, locale: { type: 'string' } } },
    platform_admin: { type: 'boolean' }, schools: arr(ref('MySchool')), pending_invitations: { type: 'integer' } } },
  InvitationPreview: { type: 'object', properties: { valid: { type: 'boolean' }, reason: { type: ['string', 'null'], enum: ['not_found', 'accepted', 'revoked', 'expired', null] },
    role: { type: 'string', enum: ['platform_admin', 'school_admin', 'teacher', 'parent'] }, full_name: { type: 'string' }, email_hint: { type: 'string', example: 'ri•••@mail.com' },
    school_name: { type: 'string' }, accent_color: { type: 'string' }, expires_at: { type: 'string', format: 'date-time' } } },
  Thread: { type: 'object', properties: { child_id: uuid, school_id: uuid, first_name: { type: 'string' }, last_name: { type: 'string' },
    last_body: { type: ['string', 'null'] }, last_at: { type: ['string', 'null'], format: 'date-time' }, unread: { type: 'integer' } } },
  SchoolOverview: { type: 'object', properties: { id: uuid, name: { type: 'string' }, slug: { type: 'string' }, status: { type: 'string' }, plan: { type: 'string' },
    created_at: { type: 'string', format: 'date-time' }, children: { type: 'integer' }, max_children: { type: 'integer' }, staff: { type: 'integer' }, max_staff: { type: 'integer' },
    parents: { type: 'integer' }, pending_invites: { type: 'integer' }, admin_emails: arr({ type: 'string' }), last_activity_at: { type: ['string', 'null'], format: 'date-time' } } },
  SchoolDashboard: { type: 'object', properties: Object.fromEntries([
    ['date', { type: 'string', format: 'date' }],
    ...['children', 'classes', 'teachers', 'parents', 'present_today', 'absent_today', 'checked_out_today', 'diaries_today', 'pending_invitations', 'children_without_guardian'].map((k) => [k, { type: 'integer' }]),
    ['limits', { type: 'object', properties: { plan: { type: 'string' }, status: { type: 'string' }, max_children: { type: 'integer' }, max_staff: { type: 'integer' } } }]]) },
  SchoolMember: { type: 'object', properties: { membership_id: uuid, user_id: uuid, full_name: { type: 'string' }, email: { type: 'string' }, phone: { type: ['string', 'null'] },
    role: { type: 'string', enum: ['school_admin', 'teacher', 'parent'] }, status: { type: 'string', enum: ['active', 'suspended'] }, joined_at: { type: 'string', format: 'date-time' },
    classes: arr({ type: 'string' }), children: arr({ type: 'string' }) } },
  ChildPatch: { type: 'object', description: 'Only these fields can be changed.', properties: {
    first_name: { type: 'string' }, last_name: { type: 'string' }, date_of_birth: { type: ['string', 'null'], format: 'date' }, class_id: { ...uuid, type: ['string', 'null'] },
    status: { type: 'string', enum: ['active', 'graduated', 'withdrawn'] }, photo_consent: { type: 'boolean' }, allergies: { type: ['string', 'null'] }, medical_notes: { type: ['string', 'null'] } },
    example: { class_id: C1, allergies: 'Eggs, milk' } },
  InviteResult: { type: 'object', properties: { invitation_id: { ...uuid, type: ['string', 'null'] }, merged: { type: 'boolean' }, already_member: { type: 'boolean' },
    linked_children: { type: 'integer' }, linked_classes: { type: 'integer' } } },
  ChildImportRow: { type: 'object', required: ['first_name', 'last_name'], properties: {
    first_name: { type: 'string', example: 'Anya' }, last_name: { type: 'string', example: 'Sen' }, date_of_birth: { type: 'string', format: 'date', example: '2022-01-05' },
    class_name: { type: 'string', example: 'KG-1 Sunflowers' }, photo_consent: { type: 'boolean', example: true }, allergies: { type: 'string' },
    parent_email: { type: 'string', format: 'email', example: 'ritu.sen@example.com' }, parent_name: { type: 'string', example: 'Ritu Sen' } } },
  ChildImportResult: { type: 'object', properties: { dry_run: { type: 'boolean' }, rows: { type: 'integer' }, created: { type: 'integer' }, parent_invites: { type: 'integer' }, errors: arr(importError) } },
  PeopleImportRow: { type: 'object', required: ['email', 'full_name'], properties: {
    email: { type: 'string', format: 'email', example: 'leela@example.com' }, full_name: { type: 'string', example: 'Leela Das' },
    role: { type: 'string', enum: ['teacher', 'school_admin', 'parent'], example: 'teacher' }, class_names: { type: 'string', example: 'KG-1 Sunflowers; KG-2 Daisies' } } },
  PeopleImportResult: { type: 'object', properties: { dry_run: { type: 'boolean' }, rows: { type: 'integer' }, invited: { type: 'integer' }, errors: arr(importError) } },
};

const errorDocs = {
  forbidden: ['403', 'Not allowed (SQLSTATE 42501): wrong role or wrong school', { code: '42501', message: "Only this school's admins can do this", hint: null, details: null }],
  invalid: ['400', 'Invalid input (SQLSTATE 22023); `hint` names the field', { code: '22023', message: 'Enter a valid email address', hint: 'email', details: null }],
  duplicate: ['409', 'Already exists (SQLSTATE 23505)', { code: '23505', message: 'That short name is already taken', hint: 'slug', details: null }],
  not_found: ['404', 'Not found (SQLSTATE P0002)', { code: 'P0002', message: 'Invitation not found, already accepted or already revoked', hint: null, details: null }],
  plan_limit: ['400', 'Plan limit reached (SQLSTATE P0001, hint "plan_limit")', { code: 'P0001', message: 'This school has reached its plan limit of 60 children', hint: 'plan_limit', details: null }],
};
const errContent = (example) => ({ 'application/json': { schema: ref('Error'), example } });

// ---------- Build paths ----------
const paths = {};
for (const f of fns) {
  const required = Object.entries(f.params).filter(([, v]) => v.required).map(([k]) => k);
  const props = Object.fromEntries(Object.entries(f.params).map(([k, v]) => {
    const { required: _r, nullable, ...rest } = v;
    return [k, nullable ? { ...rest, type: [rest.type ?? 'string', 'null'] } : rest];
  }));
  const example = Object.fromEntries(Object.entries(f.params).filter(([, v]) => v.example !== undefined || v.required).map(([k, v]) => [k, v.example ?? (v.format === 'uuid' ? '00000000-0000-0000-0000-000000000000' : '')]));
  const responses = {
    [f.returns ? '200' : '204']: f.returns ? { description: 'OK', content: { 'application/json': { schema: f.returns } } } : { description: 'Done (no content)' },
    ...(f.public ? {} : { 401: { description: 'Not signed in (missing or expired JWT)', content: errContent({ code: 'PGRST301', message: 'JWT expired', hint: null, details: null }) } }),
  };
  for (const e of new Set([...(f.errors ?? []), ...(f.public ? [] : ['forbidden'])])) {
    const [status, desc, example] = errorDocs[e];
    responses[status] = responses[status]
      ? { ...responses[status], description: `${responses[status].description}; or ${desc}` }
      : { description: desc, content: errContent(example) };
  }
  paths[`/rpc/${f.name}`] = {
    post: {
      operationId: f.name, tags: [f.tag], summary: f.summary,
      description: `**Who can call:** ${f.who}\n\n${f.description ?? ''}`.trim(),
      ...(f.public ? { security: [{ apikey: [] }] } : {}),
      requestBody: { required: true, content: { 'application/json': {
        schema: { type: 'object', properties: props, ...(required.length && { required }), additionalProperties: false }, example } } },
      responses,
    },
  };
}

// Sign-in helper endpoint (Supabase Auth) so "Try it out" can get a token
const authPaths = {
  '/auth/v1/token': { post: {
    operationId: 'sign_in', tags: ['Sign in'], summary: 'Get an access token (email + password)',
    description: 'Copy `access_token` from the response, click **Authorize** and paste it into **bearerAuth**. Uses the auth server, not /rest/v1.',
    servers: [{ url: 'https://{project}.supabase.co', variables: { project: { default: 'your-project-ref' } } }],
    security: [{ apikey: [] }],
    parameters: [{ name: 'grant_type', in: 'query', required: true, schema: { type: 'string', enum: ['password'], default: 'password' } }],
    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'],
      properties: { email: { type: 'string', format: 'email', example: 'anita@sunflower.dev' }, password: { type: 'string', format: 'password', example: 'your-password' } } } } } },
    responses: { 200: { description: 'Signed in', content: { 'application/json': { schema: { type: 'object', properties: { access_token: { type: 'string' }, expires_in: { type: 'integer' }, user: { type: 'object' } } } } } },
      400: { description: 'Wrong email or password' } },
  } },
};

const spec = {
  openapi: '3.1.0',
  info: {
    title: 'LittleSteps API',
    version: '0.2.0',
    description: [
      'Server functions for the LittleSteps kindergarten platform (super admin → school admin → teachers → parents).',
      '',
      '**How to try it:** set the server to your Supabase project ref, click **Authorize**, and paste your project\'s **anon key** into `apikey`. Then use **Sign in** to get an access token and paste it into `bearerAuth`. Every call runs as that user: the database checks permissions, so a parent can\'t call admin functions.',
      '',
      'Day-to-day reads and writes (attendance, diary, photos, chat) use the auto-generated table endpoints (`/rest/v1/<table>`), protected by Row Level Security. See `docs/DATABASE.md`. Apps should use the typed client in `packages/api` instead of calling these URLs by hand.',
    ].join('\n'),
  },
  servers: [{ url: 'https://{project}.supabase.co/rest/v1', variables: { project: { default: 'your-project-ref' } }, description: 'Your Supabase project (ref from Settings → General)' },
    { url: 'http://127.0.0.1:54321/rest/v1', description: 'Local Supabase (npx supabase start)' }],
  security: [{ apikey: [], bearerAuth: [] }],
  tags: [
    { name: 'Sign in', description: 'Get a token for "Try it out"' },
    { name: 'Me', description: 'Any signed-in user' },
    { name: 'Super admin', description: 'Platform owners: schools and plans' },
    { name: 'School admin', description: 'One school: dashboard, settings, members' },
    { name: 'Classes' }, { name: 'Children' },
    { name: 'Invitations & members', description: 'Invites are emailed automatically by the send-email function' },
    { name: 'CSV import', description: 'Preview with dry run, then import' },
  ],
  paths: {},
  components: {
    securitySchemes: {
      apikey: { type: 'apiKey', in: 'header', name: 'apikey', description: 'Your project\'s anon (public) key: Supabase → Settings → API' },
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'access_token from Sign in' },
    },
    schemas,
  },
};
// Sign-in first, then the RPCs in definition order
Object.assign(spec.paths, authPaths, paths);

fs.mkdirSync('docs/api', { recursive: true });
fs.writeFileSync('docs/api/openapi.json', JSON.stringify(spec, null, 2) + '\n');
console.log(`docs/api/openapi.json: ${fns.length} functions + sign-in, ${Object.keys(schemas).length} schemas`);
export { fns };
