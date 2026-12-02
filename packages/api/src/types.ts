/** Types for the LittleSteps API layer (mirror of supabase/migrations/*_api.sql). */

export type MembershipRole = 'school_admin' | 'teacher' | 'parent';
export type InviteRole = MembershipRole | 'platform_admin';
export type SchoolStatus = 'trial' | 'active' | 'suspended' | 'archived';
export type MembershipStatus = 'active' | 'suspended';
export type ChildStatus = 'active' | 'graduated' | 'withdrawn';
export type Module = 'attendance' | 'diary' | 'photos' | 'homework' | 'remarks' | 'chat' | 'learning' | 'notices' | 'pickups';
export type DiaryField = 'meal' | 'nap' | 'mood' | 'toilet' | 'activities' | 'note';

export const ALL_MODULES: Module[] = ['attendance', 'diary', 'photos', 'homework', 'remarks', 'chat', 'learning', 'notices', 'pickups'];
export const ALL_DIARY_FIELDS: DiaryField[] = ['meal', 'nap', 'mood', 'toilet', 'activities', 'note'];

export interface SchoolSettings {
  display_name: string | null;
  logo_path: string | null;
  accent_color: string;
  locale: string;
  modules: Module[];
  diary_fields: DiaryField[];
  school_day_start: string; // "08:00:00"
  school_day_end: string;
}

export interface MySchool {
  id: string;
  name: string;
  slug: string;
  status: SchoolStatus;
  timezone: string;
  roles: MembershipRole[];
  settings: SchoolSettings;
}

export interface MyContext {
  profile: { id: string; full_name: string; phone: string | null; avatar_path: string | null; locale: string } | null;
  platform_admin: boolean;
  schools: MySchool[];
  pending_invitations: number;
}

export interface InvitationPreview {
  valid: boolean;
  reason: 'not_found' | 'accepted' | 'revoked' | 'expired' | null;
  role?: InviteRole;
  full_name?: string;
  email_hint?: string;
  school_name?: string;
  accent_color?: string;
  expires_at?: string;
}

export interface SchoolOverview {
  id: string;
  name: string;
  slug: string;
  status: SchoolStatus;
  plan: string;
  created_at: string;
  children: number;
  max_children: number;
  staff: number;
  max_staff: number;
  parents: number;
  pending_invites: number;
  admin_emails: string[];
  last_activity_at: string | null;
}

export interface CreateSchoolInput {
  name: string;
  slug: string;
  adminEmail: string;
  adminName: string;
  timezone?: string;
  country?: string | null;
  plan?: string;
  maxChildren?: number;
  maxStaff?: number;
}

export interface SchoolDashboard {
  date: string;
  children: number;
  classes: number;
  teachers: number;
  parents: number;
  present_today: number;
  absent_today: number;
  checked_out_today: number;
  diaries_today: number;
  pending_invitations: number;
  children_without_guardian: number;
  limits: { plan: string; status: SchoolStatus; max_children: number; max_staff: number };
}

export interface SchoolMember {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: MembershipRole;
  status: MembershipStatus;
  joined_at: string;
  classes: string[];
  children: string[];
}

export interface AddChildInput {
  firstName: string;
  lastName: string;
  classId?: string | null;
  dateOfBirth?: string | null; // YYYY-MM-DD
  photoConsent?: boolean;
  allergies?: string | null;
  medicalNotes?: string | null;
}

export type ChildPatch = Partial<{
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  class_id: string | null;
  status: ChildStatus;
  photo_consent: boolean;
  allergies: string | null;
  medical_notes: string | null;
}>;

export interface InviteInput {
  email: string;
  fullName: string;
  role: MembershipRole;
  classIds?: string[];
  childIds?: string[];
}

export interface InviteResult {
  invitation_id: string | null;
  merged?: boolean;
  already_member?: boolean;
  linked_children?: number;
  linked_classes?: number;
}

export interface ChildImportRow {
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  class_name?: string;
  photo_consent?: boolean;
  allergies?: string;
  parent_email?: string;
  parent_name?: string;
}

export interface PeopleImportRow {
  email: string;
  full_name: string;
  role?: MembershipRole;
  class_names?: string; // "KG-1; KG-2"
}

export interface ImportRowError { row: number; field: string | null; message: string }

export interface ChildImportResult { dry_run: boolean; rows: number; created: number; parent_invites: number; errors: ImportRowError[] }
export interface PeopleImportResult { dry_run: boolean; rows: number; invited: number; errors: ImportRowError[] }

export type SettingsPatch = Partial<{
  display_name: string | null;
  logo_path: string | null;
  accent_color: string;
  locale: string;
  modules: Module[];
  diary_fields: DiaryField[];
  school_day_start: string; // "08:30"
  school_day_end: string;
}>;
