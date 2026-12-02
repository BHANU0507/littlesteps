/** 'admin' = school admin working in staff mode (sees every class of the school). */
export type Role = 'admin' | 'teacher' | 'parent';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'checked_out';
export type Meal = 'all' | 'most' | 'some' | 'none';
export type Mood = 'happy' | 'calm' | 'tired' | 'upset' | 'sick';
export type DevArea = 'language' | 'numbers' | 'motor' | 'social' | 'creativity' | 'behaviour';
export type Game = 'letters' | 'counting' | 'colors' | 'shapes';

/** The signed-in person *as seen in the active workspace* (one school + one role). */
export interface Profile {
  id: string;
  school_id: string;
  role: Role;
  full_name: string;
  phone: string | null;
  avatar_path: string | null;
}

export interface ClassRow {
  id: string;
  school_id: string;
  name: string;
  academic_year: string;
  room: string | null;
  archived: boolean;
}

export interface Child {
  id: string;
  school_id: string;
  class_id: string | null;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  status: 'active' | 'graduated' | 'withdrawn';
  photo_consent: boolean;
  allergies: string | null;
  medical_notes: string | null;
}

export interface Attendance {
  id: string;
  child_id: string;
  date: string;
  status: AttendanceStatus;
  check_in_at: string | null;
  check_out_at: string | null;
  picked_up_by: string | null;
  absence_reason: string | null;
}

export interface DiaryEntry {
  id?: string;
  child_id: string;
  date: string;
  meal: Meal | null;
  nap_start: string | null;
  nap_end: string | null;
  mood: Mood | null;
  toilet_count: number | null;
  activities: string[];
  note: string | null;
}

export interface Photo {
  id: string;
  storage_path: string;
  caption: string | null;
  created_at: string;
  url?: string;
}

export interface Homework {
  id: string;
  class_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  created_at: string;
  homework_submissions?: { child_id: string; status: 'pending' | 'done'; attachment_path: string | null }[];
}

export interface Remark {
  id: string;
  child_id: string;
  area: DevArea;
  stars: number;
  body: string;
  created_at: string;
  author?: { full_name: string } | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  created_at: string;
}
