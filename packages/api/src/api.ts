import type { SupabaseClient } from '@supabase/supabase-js';
import { toApiError } from './errors.ts';
import type {
  AddChildInput, ChildImportResult, ChildImportRow, ChildPatch, CreateSchoolInput, InvitationPreview, InviteInput,
  InviteResult, MembershipStatus, MyContext, PeopleImportResult, PeopleImportRow, SchoolDashboard, SchoolMember,
  SchoolOverview, SchoolStatus, SettingsPatch,
} from './types.ts';

/**
 * Typed wrappers for every server function. Apps never call `.rpc('…')` with raw strings;
 * if a function's signature changes, TypeScript points at every caller.
 */
export function createApi(sb: SupabaseClient) {
  async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    let res;
    try {
      res = await sb.rpc(fn, args);
    } catch (e) {
      throw toApiError(e);
    }
    if (res.error) throw toApiError(res.error);
    return res.data as T;
  }

  return {
    /** Things every signed-in user can do. */
    me: {
      context: () => call<MyContext>('my_context'),
      claimInvitations: () => call<number>('claim_invitations'),
      /** Works before sign-up (invite link page). */
      invitationPreview: (token: string) => call<InvitationPreview>('invitation_preview', { p_token: token }),
      updateCareInfo: (childId: string, v: { photoConsent: boolean; allergies: string | null; medicalNotes: string | null }) =>
        call<void>('update_child_care_info', { p_child: childId, p_photo_consent: v.photoConsent, p_allergies: v.allergies, p_medical_notes: v.medicalNotes }),
      threads: (schoolId?: string) => call<unknown[]>('my_threads', { p_school: schoolId ?? null }),
    },

    /** Super admin only. */
    platform: {
      createSchool: (i: CreateSchoolInput) =>
        call<{ school_id: string; invitation_id: string }>('platform_create_school', {
          p_name: i.name, p_slug: i.slug, p_admin_email: i.adminEmail, p_admin_name: i.adminName,
          p_timezone: i.timezone ?? 'UTC', p_country: i.country ?? null, p_plan: i.plan ?? 'starter',
          p_max_children: i.maxChildren ?? 60, p_max_staff: i.maxStaff ?? 15,
        }),
      setSchoolStatus: (schoolId: string, status: SchoolStatus) =>
        call<void>('platform_set_school_status', { p_school: schoolId, p_status: status }),
      updatePlan: (schoolId: string, plan: string, maxChildren: number, maxStaff: number, storageLimitMb?: number) =>
        call<void>('platform_update_plan', { p_school: schoolId, p_plan: plan, p_max_children: maxChildren, p_max_staff: maxStaff, p_storage_limit_mb: storageLimitMb ?? null }),
      schoolsOverview: () => call<SchoolOverview[]>('platform_schools_overview'),
      inviteAdmin: (email: string, name: string) => call<string>('platform_invite_admin', { p_email: email, p_name: name }),
    },

    /** School admin (or super admin) for one school. */
    school: (schoolId: string) => ({
      dashboard: () => call<SchoolDashboard>('school_dashboard', { p_school: schoolId }),
      updateSettings: (patch: SettingsPatch) => call<void>('update_school_settings', { p_school: schoolId, p_patch: patch }),
      members: () => call<SchoolMember[]>('school_members', { p_school: schoolId }),

      createClass: (name: string, academicYear: string, room?: string | null) =>
        call<string>('create_class', { p_school: schoolId, p_name: name, p_academic_year: academicYear, p_room: room ?? null }),
      updateClass: (classId: string, v: { name?: string; room?: string; archived?: boolean }) =>
        call<void>('update_class', { p_class: classId, p_name: v.name ?? null, p_room: v.room ?? null, p_archived: v.archived ?? null }),
      assignTeacher: (classId: string, userId: string, isLead = false) =>
        call<void>('assign_teacher', { p_class: classId, p_user: userId, p_is_lead: isLead }),
      unassignTeacher: (classId: string, userId: string) => call<void>('unassign_teacher', { p_class: classId, p_user: userId }),

      addChild: (c: AddChildInput) =>
        call<string>('add_child', {
          p_school: schoolId, p_first_name: c.firstName, p_last_name: c.lastName, p_class: c.classId ?? null,
          p_date_of_birth: c.dateOfBirth ?? null, p_photo_consent: c.photoConsent ?? false,
          p_allergies: c.allergies ?? null, p_medical_notes: c.medicalNotes ?? null,
        }),
      updateChild: (childId: string, patch: ChildPatch) => call<void>('update_child', { p_child: childId, p_patch: patch }),
      linkGuardian: (childId: string, userId: string, relationship = 'parent') =>
        call<void>('link_guardian', { p_child: childId, p_user: userId, p_relationship: relationship }),
      unlinkGuardian: (childId: string, userId: string) => call<void>('unlink_guardian', { p_child: childId, p_user: userId }),

      invite: (i: InviteInput) =>
        call<InviteResult>('invite_member', {
          p_school: schoolId, p_email: i.email, p_full_name: i.fullName, p_role: i.role,
          p_class_ids: i.classIds ?? [], p_child_ids: i.childIds ?? [],
        }),
      revokeInvitation: (invitationId: string) => call<void>('revoke_invitation', { p_invitation: invitationId }),
      resendInvitation: (invitationId: string) => call<void>('resend_invitation', { p_invitation: invitationId }),
      setMemberStatus: (membershipId: string, status: MembershipStatus) =>
        call<void>('set_member_status', { p_membership: membershipId, p_status: status }),
      removeMember: (membershipId: string) => call<void>('remove_member', { p_membership: membershipId }),

      /** Validate first with dryRun=true (nothing is saved), then run with dryRun=false. */
      importChildren: (rows: ChildImportRow[], dryRun = true) =>
        call<ChildImportResult>('import_children', { p_school: schoolId, p_rows: rows, p_dry_run: dryRun }),
      importPeople: (rows: PeopleImportRow[], dryRun = true) =>
        call<PeopleImportResult>('import_people', { p_school: schoolId, p_rows: rows, p_dry_run: dryRun }),
    }),
  };
}

export type LittleStepsApi = ReturnType<typeof createApi>;
