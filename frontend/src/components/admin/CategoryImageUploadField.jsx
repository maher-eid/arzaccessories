import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, LoaderCircle, Trash2, Upload } from 'lucide-react';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const UPLOAD_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '')
  .replace(/\/api\/?$/, '')
  .replace(/\/+$/, '');

function resolveImageHref(path) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  return `${UPLOAD_ORIGIN}${path}`;
}

export function CategoryImageUploadField({
  existingImagePath = '',
  pendingFile = null,
  markedForRemoval = false,
  uploading = false,
  disabled = false,
  onSelectFile,
  onRemoveImage,
}) {
  const [validationError, setValidationError] = useState('');

  const pendingPreviewUrl = useMemo(
    () => (pendingFile ? URL.createObjectURL(pendingFile) : ''),
    [pendingFile]
  );

  useEffect(() => {
    if (!pendingPreviewUrl) return undefined;
    return () => URL.revokeObjectURL(pendingPreviewUrl);
  }, [pendingPreviewUrl]);

  const activePreview = pendingPreviewUrl
    || (!markedForRemoval && existingImagePath ? resolveImageHref(existingImagePath) : '');

  function handleFileChange(event) {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    setValidationError('');
    if (!file) return;

    if (!ALLOWED_TYPES.has(String(file.type || '').toLowerCase())) {
      setValidationError('Unsupported format. Please choose a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setValidationError('Image is too large. Maximum allowed size is 5 MB.');
      return;
    }
    onSelectFile?.(file);
  }

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-700">Category image (optional)</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            JPEG, PNG, WebP, or GIF · max 5 MB · saved securely on the server after you save.
          </p>
        </div>
        {uploading && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#000919]">
            <LoaderCircle size={14} className="animate-spin" />
            Uploading image…
          </span>
        )}
      </div>

      <div className="flex flex-col gap-4 pt-1 sm:flex-row sm:items-center">
        <div className="relative h-24 w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {activePreview ? (
            <img
              src={activePreview}
              alt="Category preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
              <ImagePlus size={20} strokeWidth={1.6} />
              <span className="text-[10px] font-medium">No image</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-[#000919] hover:text-[#000919] ${disabled || uploading ? 'pointer-events-none opacity-50' : ''}`}
          >
            <Upload size={14} />
            <span>{activePreview ? 'Replace image' : 'Upload image'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={disabled || uploading}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {activePreview && (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => {
                setValidationError('');
                onRemoveImage?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              <Trash2 size={14} />
              Remove image
            </button>
          )}
        </div>
      </div>

      {pendingFile && (
        <p className="text-[11px] font-medium text-slate-600">
          Selected: <span className="font-semibold text-[#000919]">{pendingFile.name}</span> ({(pendingFile.size / 1024).toFixed(0)} KB) — ready to upload on save.
        </p>
      )}
      {markedForRemoval && !pendingFile && existingImagePath && (
        <p className="text-[11px] font-medium text-amber-700">
          Current image will be removed when you save changes.
        </p>
      )}
      {validationError && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {validationError}
        </p>
      )}
    </div>
  );
}
