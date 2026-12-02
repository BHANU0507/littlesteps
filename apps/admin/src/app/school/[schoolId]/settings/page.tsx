'use client';
import { ALL_DIARY_FIELDS, ALL_MODULES, type DiaryField, type Module, type SettingsPatch } from '@littlesteps/api';
import { ACCENT_PRESETS, readableOn, type IconName } from '@littlesteps/brand';
import { useEffect, useState } from 'react';
import { Button, Chip, ErrorBox, Icon, PageHead, TextInput, useToast } from '@/components/ui';
import { useSchool } from '@/lib/school';
import { useSession } from '@/lib/session';
import { api, PHOTO_BUCKET, supabase } from '@/lib/supabase';
import { useAction } from '@/lib/useData';

const MODULES: Record<Module, { label: string; icon: IconName; what: string }> = {
  attendance: { label: 'Attendance', icon: 'backpack', what: 'Check-in, check-out and absence reports' },
  diary: { label: 'Daily diary', icon: 'book', what: 'Meals, naps, mood and activities' },
  photos: { label: 'Photos', icon: 'camera', what: 'Private class moments for tagged families' },
  homework: { label: 'Homework', icon: 'pencil', what: 'Tasks with photo submissions' },
  remarks: { label: 'Remarks', icon: 'star', what: 'Progress notes with stars' },
  chat: { label: 'Chat', icon: 'chat', what: 'Parent and teacher messages' },
  learning: { label: 'Learning corner', icon: 'blocks', what: 'Letters, counting, colours and shapes games' },
  notices: { label: 'Notices', icon: 'megaphone', what: 'Announcements to families' },
  pickups: { label: 'Pickups', icon: 'car', what: 'Authorized adults with photos' },
};
const DIARY: Record<DiaryField, string> = { meal: 'Meals', nap: 'Nap', mood: 'Mood', toilet: 'Toilet', activities: 'Activities', note: 'Teacher note' };

export default function Settings() {
  const school = useSchool();
  const { refresh } = useSession();
  const toast = useToast();
  const { busy, error, run } = useAction();
  const st = school.settings;
  const [name, setName] = useState(st.display_name ?? '');
  const [accent, setAccent] = useState(st.accent_color);
  const [modules, setModules] = useState<Module[]>(st.modules);
  const [fields, setFields] = useState<DiaryField[]>(st.diary_fields);
  const [start, setStart] = useState(st.school_day_start.slice(0, 5));
  const [end, setEnd] = useState(st.school_day_end.slice(0, 5));
  const [logoPath, setLogoPath] = useState(st.logo_path);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!logoPath) { setLogoUrl(null); return; }
    supabase.storage.from(PHOTO_BUCKET).createSignedUrl(logoPath, 3600).then(({ data }) => setLogoUrl(data?.signedUrl ?? null));
  }, [logoPath]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const patch: SettingsPatch = {};
  if ((name || null) !== st.display_name) patch.display_name = name || null;
  if (accent !== st.accent_color) patch.accent_color = accent;
  if (modules.join() !== st.modules.join()) patch.modules = modules;
  if (fields.join() !== st.diary_fields.join()) patch.diary_fields = fields;
  if (start !== st.school_day_start.slice(0, 5)) patch.school_day_start = start;
  if (end !== st.school_day_end.slice(0, 5)) patch.school_day_end = end;
  if (logoPath !== st.logo_path) patch.logo_path = logoPath;
  const dirty = Object.keys(patch).length > 0;

  async function save() {
    const ok = await run(async () => { await api.school(school.id).updateSettings(patch); return true; });
    if (ok) { await refresh(); toast('Settings saved. The app updates for everyone on their next open'); }
  }

  async function upload(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return toast('Use a PNG, JPG or WebP image.', true);
    if (f.size > 1_000_000) return toast('Logo must be under 1 MB.', true);
    setUploading(true);
    const path = `${school.id}/branding/logo-${Date.now()}.${f.type.split('/')[1] === 'jpeg' ? 'jpg' : f.type.split('/')[1]}`;
    const { error: e } = await supabase.storage.from(PHOTO_BUCKET).upload(path, f, { contentType: f.type });
    setUploading(false);
    if (e) return toast('Upload failed. Please try again.', true);
    setLogoPath(path);
  }

  const onAccent = readableOn(accent);
  return (
    <>
      <PageHead icon="palette" title="Settings" sub="How LittleSteps looks and works for your school">
        <Button busy={busy} disabled={!dirty} icon="check" onClick={save}>Save changes</Button>
      </PageHead>
      {error ? <ErrorBox>{error.message}</ErrorBox> : null}

      <div className="grid cols-2">
        <div className="card stack">
          <h2>Branding</h2>
          <TextInput id="st-name" label="Name shown to families" placeholder={school.name} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="field">
            <span className="label">School colour</span>
            <div className="swatches">
              {ACCENT_PRESETS.map((c) => <button key={c} type="button" className="swatch" aria-label={`Colour ${c}`} aria-pressed={accent.toLowerCase() === c.toLowerCase()} style={{ background: c }} onClick={() => setAccent(c)} />)}
              <label className="swatch" style={{ background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)', position: 'relative' }} title="Custom colour">
                <input type="color" value={accent} onChange={(e) => setAccent(e.target.value.toUpperCase())} className="sr-only" aria-label="Custom colour" />
              </label>
            </div>
          </div>
          <div className="field">
            <span className="label">Logo</span>
            <div className="row">
              <div style={{ width: 72, height: 72, borderRadius: 20, background: 'var(--ls-paper)', border: '2px dashed var(--ls-border)', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
                {logoUrl ? <img src={logoUrl} alt="School logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <Icon name="camera" size={36} />}
              </div>
              <label className="btn ghost sm" style={{ cursor: 'pointer' }}>
                {uploading ? 'Uploading…' : logoPath ? 'Change logo' : 'Upload logo'}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
              </label>
              {logoPath ? <Button small tone="link" onClick={() => setLogoPath(null)}>Remove</Button> : null}
            </div>
            <span className="hint">Square PNG or JPG, under 1 MB.</span>
          </div>
        </div>

        <div className="card stack" aria-label="Preview">
          <h2>Preview</h2>
          <p className="small muted">What parents and teachers see at the top of the app.</p>
          <div style={{ background: accent, color: onAccent, borderRadius: 24, padding: '18px 20px', display: 'flex', gap: 12, alignItems: 'center' }}>
            <div style={{ width: 52, height: 52, borderRadius: 18, background: '#fff', display: 'grid', placeItems: 'center', overflow: 'hidden', transform: 'rotate(-6deg)' }}>
              {logoUrl ? <img src={logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <Icon name="sun" size={36} />}
            </div>
            <div>
              <div className="display" style={{ fontSize: 24 }}>Hi, Neha!</div>
              <div style={{ fontWeight: 700, opacity: 0.85 }}>{name || school.name}</div>
            </div>
          </div>
          <div className="row wrap">{modules.map((m) => <span key={m} className="badge" style={{ background: accent + '22' }}><Icon name={MODULES[m].icon} size={18} />{MODULES[m].label}</span>)}</div>
        </div>
      </div>

      <div className="card stack">
        <h2>Features</h2>
        <p className="muted">Switched-off features disappear from the app for everyone at your school.</p>
        <div className="grid cols-3">
          {ALL_MODULES.map((m) => (
            <label key={m} className="switch card flat" style={{ padding: 14, alignItems: 'center' }}>
              <input type="checkbox" checked={modules.includes(m)} onChange={() => setModules(ALL_MODULES.filter((x) => (x === m ? !modules.includes(m) : modules.includes(x))))} />
              <Icon name={MODULES[m].icon} size={30} />
              <span><b>{MODULES[m].label}</b><br /><span className="small muted">{MODULES[m].what}</span></span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid cols-2">
        <div className="card stack">
          <h2>Daily diary</h2>
          <p className="muted small">Which parts teachers fill in each day.</p>
          <div className="chips">{ALL_DIARY_FIELDS.map((f) => <Chip key={f} on={fields.includes(f)} onClick={() => setFields(ALL_DIARY_FIELDS.filter((x) => (x === f ? !fields.includes(f) : fields.includes(x))))}>{DIARY[f]}</Chip>)}</div>
        </div>
        <div className="card stack">
          <h2>School hours</h2>
          <div className="grid cols-2">
            <TextInput id="st-start" label="Opens" type="time" value={start} error={error?.field === 'school_day' ? error.message : null} onChange={(e) => setStart(e.target.value)} />
            <TextInput id="st-end" label="Closes" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <p className="small muted">Timezone: {school.timezone}. Ask LittleSteps to change it.</p>
        </div>
      </div>
    </>
  );
}
