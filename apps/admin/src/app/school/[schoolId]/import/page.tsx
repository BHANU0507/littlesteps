'use client';
import {
  CHILDREN_CSV_TEMPLATE, PEOPLE_CSV_TEMPLATE, childRowsFromCsv, peopleRowsFromCsv,
  type ChildImportRow, type ImportRowError, type PeopleImportRow,
} from '@littlesteps/api';
import { useState, type ChangeEvent, type DragEvent } from 'react';
import type { ChildImportResult, PeopleImportResult } from '@littlesteps/api';
import { Badge, Button, Chip, ErrorBox, Icon, PageHead, useToast } from '@/components/ui';
import { useSchool } from '@/lib/school';
import { api } from '@/lib/supabase';
import { useAction } from '@/lib/useData';

type Kind = 'children' | 'people';
type Row = ChildImportRow | PeopleImportRow;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ImportPage() {
  const school = useSchool();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>('children');
  const [dayFirst, setDayFirst] = useState(true);
  const [fileName, setFileName] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [errors, setErrors] = useState<ImportRowError[] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const { busy, error, run } = useAction();
  const s = api.school(school.id);

  const parse = (t: string, k: Kind = kind, df = dayFirst): Row[] => (k === 'children' ? childRowsFromCsv(t, { dayFirst: df }) : peopleRowsFromCsv(t));

  async function preview(t: string, k: Kind = kind, df = dayFirst) {
    const r = parse(t, k, df);
    setRows(r); setErrors(null); setDone(null);
    if (!r.length) return;
    const res = await run<ChildImportResult | PeopleImportResult>(() => (k === 'children' ? s.importChildren(r as ChildImportRow[], true) : s.importPeople(r as PeopleImportRow[], true)));
    if (res) setErrors(res.errors);
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 2_000_000) { toast('That file is too big (max 2 MB).', true); return; }
    const t = await f.text();
    setFileName(f.name); setText(t);
    await preview(t);
  }

  async function doImport() {
    const res = await run<ChildImportResult | PeopleImportResult>(() => (kind === 'children' ? s.importChildren(rows as ChildImportRow[], false) : s.importPeople(rows as PeopleImportRow[], false)));
    if (!res) return;
    setErrors(res.errors);
    const msg = 'created' in res
      ? `${plural(res.created, 'child', 'children')} added${res.parent_invites ? `, ${plural(res.parent_invites, 'parent invitation', 'parent invitations')} sent` : ''}`
      : `${plural((res as PeopleImportResult).invited, 'invitation', 'invitations')} sent`;
    setDone(msg); toast(msg);
  }

  const switchKind = (k: Kind) => { setKind(k); setRows([]); setErrors(null); setText(null); setFileName(null); setDone(null); };
  const errByRow = new Map<number, ImportRowError[]>();
  for (const e of errors ?? []) errByRow.set(e.row, [...(errByRow.get(e.row) ?? []), e]);
  const good = errors ? rows.length - errByRow.size : 0;
  const cols: { key: string; label: string }[] = kind === 'children'
    ? [{ key: 'first_name', label: 'First name' }, { key: 'last_name', label: 'Last name' }, { key: 'date_of_birth', label: 'Birth date' }, { key: 'class_name', label: 'Class' }, { key: 'parent_email', label: 'Parent email' }]
    : [{ key: 'full_name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Role' }, { key: 'class_names', label: 'Classes' }];

  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); };

  return (
    <>
      <PageHead icon="gallery" title="Import from a spreadsheet" sub="Add a whole school in minutes. Nothing is saved until you click Import." />
      <div className="chips">
        <Chip on={kind === 'children'} onClick={() => switchKind('children')}>Children &amp; parents</Chip>
        <Chip on={kind === 'people'} onClick={() => switchKind('people')}>Teachers &amp; staff</Chip>
      </div>

      <div className="grid cols-2">
        <div className="card stack">
          <h2>1. Get the template</h2>
          <p className="muted">{kind === 'children'
            ? 'One row per child. Siblings with the same parent email get one invitation. Class names must match your classes.'
            : 'One row per person. Role is teacher, school_admin or parent. Separate several classes with ";".'}</p>
          <div><Button tone="ghost" icon="pencil" onClick={() => download(kind === 'children' ? 'littlesteps-children.csv' : 'littlesteps-staff.csv', kind === 'children' ? CHILDREN_CSV_TEMPLATE : PEOPLE_CSV_TEMPLATE)}>Download template</Button></div>
          <p className="small muted">Fill it in with Excel or Google Sheets, then save as CSV.</p>
        </div>
        <label className="card stack" onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
          style={{ cursor: 'pointer', borderStyle: 'dashed', background: drag ? 'var(--ls-soft)' : undefined }}>
          <h2>2. Upload your CSV</h2>
          <div className="row"><Icon name="gallery" size={44} /><span style={{ fontWeight: 700 }}>{fileName ?? 'Drop a .csv file here or click to choose'}</span></div>
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e: ChangeEvent<HTMLInputElement>) => onFile(e.target.files?.[0])} />
          {kind === 'children' ? (
            <div className="row wrap small" onClick={(e) => e.preventDefault()}>
              <span>Dates are written</span>
              <Chip on={dayFirst} onClick={() => { setDayFirst(true); if (text) preview(text, kind, true); }}>31/12/2022</Chip>
              <Chip on={!dayFirst} onClick={() => { setDayFirst(false); if (text) preview(text, kind, false); }}>12/31/2022</Chip>
            </div>
          ) : null}
        </label>
      </div>

      {error ? <ErrorBox>{error.message}</ErrorBox> : null}

      {rows.length ? (
        <div className="card stack">
          <div className="row between wrap">
            <h2>3. Check and import</h2>
            {errors ? (
              <div className="row wrap">
                <Badge tone="leaf">{good} ready</Badge>
                {errByRow.size ? <Badge tone="tomato">{errByRow.size} need fixing</Badge> : null}
              </div>
            ) : <span className="muted">Checking…</span>}
          </div>
          {done ? <div className="alert good"><Icon name="check" size={28} />{done}.{errByRow.size ? ` ${plural(errByRow.size, 'row was', 'rows were')} skipped. Fix them in your file and upload again.` : ''}</div> : null}
          <div className="tablewrap" style={{ maxHeight: 480, overflowY: 'auto' }}>
            <table>
              <thead><tr><th>Row</th>{cols.map((c) => <th key={c.key}>{c.label}</th>)}<th>Check</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const errs = errByRow.get(i + 1);
                  return (
                    <tr key={i} className={errs ? 'bad' : ''}>
                      <td className="num">{i + 1}</td>
                      {cols.map((c) => {
                        const bad = errs?.some((e) => e.field === c.key);
                        const v = (r as unknown as Record<string, unknown>)[c.key];
                        return <td key={c.key} style={bad ? { color: 'var(--ls-tomato-dark)', fontWeight: 800 } : undefined}>{v === undefined || v === '' ? <span className="muted">—</span> : String(v)}</td>;
                      })}
                      <td>{!errors ? '…' : errs ? <span style={{ color: 'var(--ls-tomato-dark)', fontWeight: 700 }}>{errs.map((e) => e.message).join('; ')}</span> : <Badge tone="leaf">OK</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!done ? (
            <div className="row wrap">
              <Button tone="leaf" icon="check" busy={busy} disabled={!errors || good === 0} onClick={doImport}>
                Import {good} {kind === 'children' ? (good === 1 ? 'child' : 'children') : good === 1 ? 'person' : 'people'}
              </Button>
              {errByRow.size ? <span className="small muted">Rows with problems are skipped. You can fix them and upload again later.</span> : null}
            </div>
          ) : null}
        </div>
      ) : fileName ? <ErrorBox>That file has no rows under the header.</ErrorBox> : null}
    </>
  );
}
