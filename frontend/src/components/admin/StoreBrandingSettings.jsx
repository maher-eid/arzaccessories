import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, LoaderCircle, Plus, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { Button, Panel, StatusNotice, TextField } from './AdminUi';
import { API_ORIGIN } from '../../utils/apiBase';
import { resolveImageUrl } from '../../utils/imageUrl';

const LOGO_KEYS = {
  desktop: 'branding_logo_desktop_path',
  mobile: 'branding_logo_mobile_path',
};
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function LogoField({ variant, imagePath, onUpload, onRemove, saving }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);

  useEffect(() => {
    if (!previewUrl) return undefined;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    event.target.value = '';
    setError('');
    if (!selected) return;
    if (!ALLOWED_TYPES.has(selected.type)) {
      setError('Choose a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setError('The logo must be 5 MB or smaller.');
      return;
    }
    setFile(selected);
  }

  const preview = previewUrl || imagePath;
  const label = variant === 'desktop' ? 'Desktop logo' : 'Mobile logo (optional)';

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
        <p className="mt-1 text-xs text-slate-500">JPEG, PNG, WebP, or GIF · max 5 MB</p>
      </div>
      <div className="grid min-h-28 place-items-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
        {preview ? (
          <img src={resolveImageUrl(preview, API_ORIGIN)} alt={`${variant} logo preview`} className="max-h-20 max-w-full object-contain" />
        ) : (
          <span className="flex items-center gap-2 text-xs text-slate-500"><ImagePlus size={16} />No logo uploaded</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-[#000919] hover:text-[#000919]">
          <Upload size={15} />{preview ? 'Choose replacement' : 'Choose logo'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            disabled={saving}
            onChange={chooseFile}
          />
        </label>
        {file && (
          <Button type="button" disabled={saving} onClick={async () => {
            if (await onUpload(variant, file)) setFile(null);
          }}>
            {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Upload size={15} />}
            Upload & save
          </Button>
        )}
        {imagePath && !file && (
          <Button type="button" variant="danger" disabled={saving} onClick={() => onRemove(variant)}>
            <Trash2 size={15} />Remove
          </Button>
        )}
      </div>
      {file && <p className="text-xs text-slate-600">Preview only until uploaded: {file.name}</p>}
      {error && <p role="alert" className="text-xs font-medium text-rose-700">{error}</p>}
    </div>
  );
}

function newMessageId() {
  return globalThis.crypto?.randomUUID?.() || `message-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function StoreBrandingSettings({ settings = [] }) {
  const { storeConfig, setStoreConfig } = useStoreConfig();
  const [width, setWidth] = useState(180);
  const [height, setHeight] = useState(48);
  const [logoPaths, setLogoPaths] = useState({ desktop: '', mobile: '' });
  const [messages, setMessages] = useState([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (initialized || settings.length === 0) return;
    const settingMap = new Map(settings.map((setting) => [setting.key, setting.value]));
    setWidth(Number(settingMap.get('branding_logo_width')) || 180);
    setHeight(Number(settingMap.get('branding_logo_height')) || 48);
    setLogoPaths({
      desktop: settingMap.get(LOGO_KEYS.desktop) || '',
      mobile: settingMap.get(LOGO_KEYS.mobile) || '',
    });
    setMessages(Array.isArray(settingMap.get('announcement_messages'))
      ? settingMap.get('announcement_messages').map((message, index) => ({
        ...message,
        sortOrder: Number(message.sortOrder ?? index),
      })).sort((left, right) => left.sortOrder - right.sortOrder)
      : []);
    setInitialized(true);
  }, [initialized, settings]);

  async function uploadLogo(variant, file) {
    setError('');
    setSuccess('');
    setUploading(variant);
    const body = new FormData();
    body.append('image', file);
    try {
      const response = await apiClient.post(`/admin/settings/branding/logos/${variant}`, body);
      const imagePath = response.data.branding.imagePath;
      setLogoPaths((current) => ({ ...current, [variant]: imagePath }));
      setStoreConfig((current) => ({
        ...current,
        [variant === 'desktop' ? 'logoDesktop' : 'logoMobile']: imagePath,
      }));
      setSuccess(`${variant === 'desktop' ? 'Desktop' : 'Mobile'} logo uploaded and saved.`);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setUploading('');
    }
  }

  async function removeLogo(variant) {
    setError('');
    setSuccess('');
    setUploading(variant);
    try {
      await apiClient.delete(`/admin/settings/branding/logos/${variant}`);
      setLogoPaths((current) => ({ ...current, [variant]: '' }));
      setStoreConfig((current) => ({
        ...current,
        [variant === 'desktop' ? 'logoDesktop' : 'logoMobile']: '',
      }));
      setSuccess(`${variant === 'desktop' ? 'Desktop' : 'Mobile'} logo removed.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUploading('');
    }
  }

  async function saveBranding() {
    setError('');
    setSuccess('');
    setSaving(true);
    const orderedMessages = messages.map((message, sortOrder) => ({
      ...message,
      text: message.text.trim(),
      sortOrder,
    }));
    try {
      await apiClient.put('/admin/settings', {
        settings: {
          branding_logo_width: Number(width),
          branding_logo_height: Number(height),
          announcement_messages: orderedMessages,
        },
      });
      setMessages(orderedMessages);
      setStoreConfig((current) => ({
        ...current,
        logoWidth: Number(width),
        logoHeight: Number(height),
        announcementMessages: orderedMessages,
      }));
      setSuccess('Branding and announcement changes saved.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function moveMessage(index, direction) {
    setMessages((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered.map((message, sortOrder) => ({ ...message, sortOrder }));
    });
  }

  return (
    <div className="mb-6 space-y-5">
      <Panel title="Branding" description="Logo files are verified and stored on the server. Replacing a logo keeps the previous file until the new upload is saved.">
        <StatusNotice error={error} success={success} />
        <div className="grid gap-4 md:grid-cols-2">
          <LogoField variant="desktop" imagePath={logoPaths.desktop} onUpload={uploadLogo} onRemove={removeLogo} saving={uploading !== ''} />
          <LogoField variant="mobile" imagePath={logoPaths.mobile} onUpload={uploadLogo} onRemove={removeLogo} saving={uploading !== ''} />
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <TextField
            label="Logo maximum width (40–360 px)"
            type="number"
            min="40"
            max="360"
            value={width}
            onChange={(event) => setWidth(event.target.value)}
          />
          <TextField
            label="Logo maximum height (20–96 px)"
            type="number"
            min="20"
            max="96"
            value={height}
            onChange={(event) => setHeight(event.target.value)}
          />
        </div>
      </Panel>

      <Panel title="Announcement ticker" description="Only enabled messages appear. Reorder them with the arrows, then save.">
        <div className="space-y-3">
          {messages.map((message, index) => (
            <div key={message.id} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="flex min-w-0 items-center gap-3">
                <input
                  type="checkbox"
                  aria-label={`Enable announcement ${index + 1}`}
                  checked={Boolean(message.enabled)}
                  onChange={(event) => setMessages((current) => current.map((item) => item.id === message.id ? { ...item, enabled: event.target.checked } : item))}
                  className="h-4 w-4 accent-[#000919]"
                />
                <input
                  type="text"
                  aria-label={`Announcement ${index + 1}`}
                  maxLength="180"
                  value={message.text}
                  onChange={(event) => setMessages((current) => current.map((item) => item.id === message.id ? { ...item, text: event.target.value } : item))}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#000919] focus:ring-2 focus:ring-[#000919]/10"
                />
              </div>
              <div className="flex justify-end gap-1">
                <Button type="button" variant="secondary" className="px-3" aria-label={`Move announcement ${index + 1} up`} disabled={index === 0} onClick={() => moveMessage(index, -1)}><ArrowUp size={15} /></Button>
                <Button type="button" variant="secondary" className="px-3" aria-label={`Move announcement ${index + 1} down`} disabled={index === messages.length - 1} onClick={() => moveMessage(index, 1)}><ArrowDown size={15} /></Button>
                <Button type="button" variant="danger" className="px-3" aria-label={`Delete announcement ${index + 1}`} onClick={() => setMessages((current) => current.filter((item) => item.id !== message.id))}><Trash2 size={15} /></Button>
              </div>
            </div>
          ))}
          {messages.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">No announcement messages. Add one or leave the ticker empty.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">{messages.length}/30 messages</p>
            <Button
              type="button"
              variant="secondary"
              disabled={messages.length >= 30}
              onClick={() => setMessages((current) => [...current, { id: newMessageId(), text: '', enabled: true, sortOrder: current.length }])}
            >
              <Plus size={15} />Add message
            </Button>
          </div>
          {messages.some((message) => !message.text.trim()) && (
            <p className="text-xs text-rose-700" role="alert">Fill in or delete every blank message before saving.</p>
          )}
        </div>
      </Panel>
      <div className="flex justify-end">
        <Button type="button" disabled={saving || uploading !== '' || messages.some((message) => !message.text.trim())} onClick={saveBranding}>
          {saving ? <LoaderCircle size={15} className="animate-spin" /> : null}
          Save branding and announcements
        </Button>
      </div>
    </div>
  );
}
