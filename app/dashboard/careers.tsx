'use client';
import { useState, type ReactNode } from 'react';
import { api, useApi } from '../components/commerce-client';
type Job = { id: string; title: string; department: string; city: string; employmentType: string; description: string; requirements: string; active: boolean; createdAt: string };
type Page<T> = { items: T[]; total: number; page: number; limit: number };
const types = ['Full time', 'Part time', 'Contract', 'Internship'];
const blank = { title: '', department: '', city: '', employmentType: 'Full time', description: '', requirements: '', active: true };
function Pager({ page, total, onChange }: { page: number; total: number; onChange: (n: number) => void }) {
  return <div className="live-actions"><button disabled={page === 1} onClick={() => onChange(page - 1)}>Previous</button><span>Page {page} · {total} jobs</span><button disabled={page * 20 >= total} onClick={() => onChange(page + 1)}>Next</button></div>;
}
function Editor({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ maxHeight: '90vh', overflow: 'auto' }}><button className="modal-close" aria-label="Close dialog" onClick={onClose}>×</button><h2>{title}</h2>{children}</section></div>;
}
export function Careers() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const list = useApi<Page<Job>>(`/admin/jobs?page=${page}&search=${encodeURIComponent(search)}`);
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(active: boolean) {
    setBusy(true);
    setMessage('');
    try {
      const body = { ...draft, active };
      await api('/admin/jobs' + (editing ? '/' + editing : ''), editing ? 'PATCH' : 'POST', body);
      setEditing(null);
      list.reload();
      setMessage(editing ? 'Job saved.' : 'Job posted. It is now on the careers page.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(job: Job) {
    setBusy(true);
    setMessage('');
    try {
      await api('/admin/jobs/' + job.id, 'PATCH', { active: !job.active });
      list.reload();
      setMessage(job.active ? `“${job.title}” is hidden from the careers page.` : `“${job.title}” is open again.`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(job: Job) {
    if (!confirm(`Delete the job “${job.title}”? Applications already sent stay in the inbox.`)) return;
    setBusy(true);
    setMessage('');
    try {
      await api('/admin/jobs/' + job.id, 'DELETE');
      list.reload();
      setMessage('Job deleted.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <section className="panel">
    <div className="panel-heading"><h2>Careers</h2><button className="primary" onClick={() => { setDraft(blank); setEditing(''); setMessage(''); }}>Add job</button></div>
    <p className="muted">Open jobs appear on the storefront careers page. Applications arrive in the support inbox with the CV attached. Close a job to hide it without deleting it.</p>
    <input aria-label="Search jobs" placeholder="Search jobs by title" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
    <p role="status">{list.error || (list.loading ? 'Loading…' : '')}</p>
    <div className="table-scroll"><table><thead><tr><th>Title</th><th>Department</th><th>Location</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead><tbody>{list.data?.items.map(job => <tr key={job.id}>
      <td><b>{job.title}</b>{job.description && <div className="muted">{job.description.slice(0, 90)}{job.description.length > 90 ? '…' : ''}</div>}</td>
      <td>{job.department || <span className="muted">—</span>}</td>
      <td>{job.city || <span className="muted">—</span>}</td>
      <td>{job.employmentType}</td>
      <td>{job.active ? 'Open' : <span className="muted">Closed</span>}</td>
      <td><button onClick={() => { setDraft({ title: job.title, department: job.department, city: job.city, employmentType: job.employmentType, description: job.description, requirements: job.requirements, active: job.active }); setEditing(job.id); setMessage(''); }}>Edit</button><button disabled={busy} onClick={() => void toggle(job)}>{job.active ? 'Close' : 'Reopen'}</button><button disabled={busy} onClick={() => void remove(job)}>Delete</button></td>
    </tr>)}</tbody></table></div>
    {!list.loading && !list.data?.items.length && <p className="muted">No jobs yet. Use “Add job” to post the first role.</p>}
    <Pager page={page} total={list.data?.total || 0} onChange={setPage} />
    <p role="status">{message}</p>
    {editing !== null && <Editor title={editing ? 'Edit job' : 'Add job'} onClose={() => setEditing(null)}>
      <form onSubmit={e => { e.preventDefault(); void save(draft.active); }}>
        <label>Job title<input required maxLength={120} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Operations Executive" /></label>
        <label>Department<input maxLength={80} value={draft.department} onChange={e => setDraft({ ...draft, department: e.target.value })} placeholder="e.g. Operations" /></label>
        <label>Location<input maxLength={80} value={draft.city} onChange={e => setDraft({ ...draft, city: e.target.value })} placeholder="e.g. Lahore" /></label>
        <label>Employment type<select value={draft.employmentType} onChange={e => setDraft({ ...draft, employmentType: e.target.value })}>{types.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
        <label>Description<textarea maxLength={5000} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="What the person will do." /></label>
        <label>Requirements<textarea maxLength={5000} value={draft.requirements} onChange={e => setDraft({ ...draft, requirements: e.target.value })} placeholder="Skills and experience. Write one item per line." /></label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={draft.active} onChange={e => setDraft({ ...draft, active: e.target.checked })} style={{ width: 'auto' }} /> Show this job on the careers page</label>
        <div className="live-actions"><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save job'}</button><button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button></div>
        <p role="alert">{message}</p>
      </form>
    </Editor>}
  </section>;
}
