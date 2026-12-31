import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Save, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Button, Panel, StatusNotice, TextField } from './AdminUi';
import { API_ORIGIN } from '../../utils/apiBase';
import { resolveImageUrl } from '../../utils/imageUrl';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function makePreview(file) {
  return file ? URL.createObjectURL(file) : '';
}

function BannerCard({ banner, index, count, onSave, onDelete, onMove, saving }) {
  const [form, setForm] = useState(banner);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const previewUrl = useMemo(() => makePreview(file), [file]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    if (!selected) return;
    if (!ACCEPTED_TYPES.has(selected.type) || selected.size > MAX_FILE_BYTES) {
      setError('Choose a JPEG, PNG, WebP, or GIF image no larger than 5 MB.');
      return;
    }
    setError('');
    setFile(selected);
  }

  async function saveBanner() {
    if (await onSave(banner.id, form, file)) setFile(null);
  }

  return (
    <article className="grid gap-4 rounded-xl border border-slate-200 p-4 md:grid-cols-[minmax(220px,.8fr)_1.2fr]">
      <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        {previewUrl || banner.imagePath ? (
          <img src={resolveImageUrl(previewUrl || banner.imagePath, API_ORIGIN)} alt={form.title || `Homepage banner ${index + 1}`} className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-slate-400"><ImagePlus size={28} /></div>
        )}
        <label className="absolute bottom-2 end-2 cursor-pointer rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow">
          <Upload size={14} className="me-1 inline" />Replace image
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={chooseFile} />
        </label>
      </div>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Title" value={form.title || ''} onChange={(event) => update('title', event.target.value)} />
          <TextField label="Button text" value={form.buttonText || ''} onChange={(event) => update('buttonText', event.target.value)} />
        </div>
        <label className="block space-y-1.5 text-xs font-medium text-slate-600">
          Subtitle
          <textarea maxLength="500" rows="2" value={form.subtitle || ''} onChange={(event) => update('subtitle', event.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900" />
        </label>
        <TextField label="Button link (relative path or HTTPS URL)" value={form.buttonUrl || ''} onChange={(event) => update('buttonUrl', event.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={Boolean(form.isActive)} onChange={(event) => update('isActive', event.target.checked)} />
            Enabled on storefront
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" disabled={index === 0 || saving} onClick={() => onMove(index, -1)} aria-label={`Move banner ${index + 1} up`}><ArrowUp size={15} /></Button>
            <Button type="button" variant="secondary" disabled={index === count - 1 || saving} onClick={() => onMove(index, 1)} aria-label={`Move banner ${index + 1} down`}><ArrowDown size={15} /></Button>
            <Button type="button" disabled={saving} onClick={saveBanner}><Save size={15} />Save</Button>
            <Button type="button" variant="danger" disabled={saving} onClick={() => onDelete(banner)} aria-label={`Delete banner ${index + 1}`}><Trash2 size={15} /></Button>
          </div>
          {error && <p className="text-xs text-rose-700" role="alert">{error}</p>}
        </div>
      </div>
    </article>
  );
}

export function HomepageBannerSettings() {
  const [banners, setBanners] = useState([]);
  const [newBanner, setNewBanner] = useState({ title: '', subtitle: '', buttonText: '', buttonUrl: '', isActive: true });
  const [newFile, setNewFile] = useState(null);
  const newPreviewUrl = useMemo(() => makePreview(newFile), [newFile]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get('/admin/settings/banners');
      setBanners(response.data.banners || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);
  useEffect(() => () => {
    if (newPreviewUrl) URL.revokeObjectURL(newPreviewUrl);
  }, [newPreviewUrl]);

  function buildBannerFormData(banner, file) {
    const formData = new FormData();
    formData.append('title', banner.title || '');
    formData.append('subtitle', banner.subtitle || '');
    formData.append('buttonText', banner.buttonText || '');
    formData.append('buttonUrl', banner.buttonUrl || '');
    formData.append('isActive', String(Boolean(banner.isActive)));
    if (file) formData.append('image', file);
    return formData;
  }

  async function perform(action, message) {
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await action();
      setSuccess(message);
      await load();
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function create(event) {
    event.preventDefault();
    if (!newFile) {
      setError('Choose a banner image before adding it.');
      return;
    }
    const saved = await perform(
      () => apiClient.post('/admin/settings/banners', buildBannerFormData(newBanner, newFile)),
      'Homepage banner added.'
    );
    if (saved) {
      setNewBanner({ title: '', subtitle: '', buttonText: '', buttonUrl: '', isActive: true });
      setNewFile(null);
    }
  }

  async function save(id, form, file) {
    return perform(
      () => apiClient.put(`/admin/settings/banners/${id}`, buildBannerFormData(form, file)),
      'Homepage banner saved.'
    );
  }

  async function move(index, direction) {
    const next = [...banners];
    const target = index + direction;
    [next[index], next[target]] = [next[target], next[index]];
    const saved = await perform(
      () => apiClient.patch('/admin/settings/banners/reorder', { orderedIds: next.map((banner) => banner.id) }),
      'Banner order saved.'
    );
    if (saved) setBanners(next);
  }

  async function remove(banner) {
    if (!window.confirm('Delete this homepage banner and its uploaded banner image?')) return;
    await perform(
      () => apiClient.delete(`/admin/settings/banners/${banner.id}`),
      'Homepage banner deleted.'
    );
  }

  function chooseNewFile(event) {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    if (!selected) return;
    if (!ACCEPTED_TYPES.has(selected.type) || selected.size > MAX_FILE_BYTES) {
      setError('Choose a JPEG, PNG, WebP, or GIF image no larger than 5 MB.');
      setNewFile(null);
      return;
    }
    setError('');
    setNewFile(selected);
  }

  return (
    <Panel title="Homepage banners" description="Upload up to four persistent hero images. Existing files are replaced or removed only when you choose those actions.">
      <StatusNotice error={error} success={success} />
      {loading ? <p className="text-sm text-slate-500">Loading homepage banners…</p> : (
        <div className="space-y-4">
          {banners.map((banner, index) => (
            <BannerCard
              key={banner.id}
              banner={banner}
              index={index}
              count={banners.length}
              saving={saving}
              onSave={save}
              onDelete={remove}
              onMove={move}
            />
          ))}
          {banners.length >= 4 ? (
            <p className="rounded-lg border border-slate-200 p-3 text-sm text-slate-600">Four banners are already configured. Delete one before adding another.</p>
          ) : (
            <form onSubmit={create} className="space-y-4 rounded-xl border border-dashed border-slate-300 p-4">
              <h3 className="text-sm font-semibold text-slate-800">Add homepage banner</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Title" value={newBanner.title} onChange={(event) => setNewBanner((current) => ({ ...current, title: event.target.value }))} />
                <TextField label="Button text" value={newBanner.buttonText} onChange={(event) => setNewBanner((current) => ({ ...current, buttonText: event.target.value }))} />
                <TextField label="Subtitle" value={newBanner.subtitle} onChange={(event) => setNewBanner((current) => ({ ...current, subtitle: event.target.value }))} />
                <TextField label="Button link (relative path or HTTPS URL)" value={newBanner.buttonUrl} onChange={(event) => setNewBanner((current) => ({ ...current, buttonUrl: event.target.value }))} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">
                  <ImagePlus size={16} />{newFile?.name || 'Choose banner image'}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={chooseNewFile} />
                </label>
                <Button type="submit" disabled={saving}><Plus size={15} />Add banner</Button>
              </div>
              {newPreviewUrl && <img src={resolveImageUrl(newPreviewUrl, API_ORIGIN)} alt="New banner preview" className="aspect-video max-h-60 w-full rounded-lg border border-slate-200 object-cover" />}
            </form>
          )}
        </div>
      )}
    </Panel>
  );
}
