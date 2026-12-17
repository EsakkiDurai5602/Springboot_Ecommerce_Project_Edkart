import React, { useState, useRef } from 'react';
import {
  Upload,
  Link2,
  X,
  Star,
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { sellerService } from '../../services/sellerService';
import { getProductImageUrl, CATEGORY_FALLBACK_IMAGES } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';

const MAX_IMAGES = 5;
const MIN_IMAGES = 2;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
const ANGLE_LABELS = ['Main / Front', 'Side Angle', 'Back / Rear', 'Ports & Details', 'Box / Lifestyle'];

const isValidImageUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const ProductImageManager = ({
  images = [],
  onChange,
  category = 'default',
  onBrokenChange,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [localError, setLocalError] = useState('');
  const [brokenUrls, setBrokenUrls] = useState({});
  const fileInputRef = useRef(null);

  const reportBroken = (nextMap) => {
    setBrokenUrls(nextMap);
    if (onBrokenChange) {
      onBrokenChange(Object.values(nextMap).some(Boolean));
    }
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setLocalError('');

    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      setLocalError(`Maximum ${MAX_IMAGES} images allowed per product.`);
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (files.length > remaining) {
      setLocalError(`Only ${remaining} more image slot(s) available (maximum ${MAX_IMAGES}).`);
    }

    setUploading(true);
    const addedUrls = [];
    try {
      for (const file of toProcess) {
        if (!ALLOWED_MIME_TYPES.has((file.type || '').toLowerCase())) {
          setLocalError(`"${file.name}" is not a supported format. Use JPEG, JPG, PNG, or WebP.`);
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          setLocalError(`"${file.name}" exceeds the 5 MB limit.`);
          continue;
        }
        setUploadProgress(0);
        const uploadedUrl = await sellerService.uploadProductImage(file, setUploadProgress);
        if (uploadedUrl && !images.includes(uploadedUrl) && !addedUrls.includes(uploadedUrl)) {
          addedUrls.push(uploadedUrl);
        }
      }
      if (addedUrls.length > 0) {
        onChange([...images, ...addedUrls]);
      }
    } catch (err) {
      setLocalError(err?.message || 'Image upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAddUrl = () => {
    setLocalError('');
    const candidate = urlInput.trim();
    if (!candidate) {
      setLocalError('Enter an image URL before adding.');
      return;
    }
    if (images.length >= MAX_IMAGES) {
      setLocalError(`Maximum ${MAX_IMAGES} images allowed per product.`);
      return;
    }
    if (!isValidImageUrl(candidate)) {
      setLocalError('Enter a valid http:// or https:// image URL.');
      return;
    }
    if (images.includes(candidate)) {
      setLocalError('This image has already been added.');
      return;
    }
    onChange([...images, candidate]);
    setUrlInput('');
  };

  const handleRemove = (indexToRemove) => {
    setLocalError('');
    const removedUrl = images[indexToRemove];
    const nextImages = images.filter((_, idx) => idx !== indexToRemove);
    if (removedUrl && brokenUrls[removedUrl]) {
      const nextBroken = { ...brokenUrls };
      delete nextBroken[removedUrl];
      reportBroken(nextBroken);
    }
    onChange(nextImages);
  };

  const handleMove = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;
    const copy = [...images];
    [copy[index], copy[targetIndex]] = [copy[targetIndex], copy[index]];
    onChange(copy);
  };

  const handleSetPrimary = (index) => {
    if (index <= 0 || index >= images.length) return;
    const copy = [...images];
    const [picked] = copy.splice(index, 1);
    copy.unshift(picked);
    onChange(copy);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    if (event.dataTransfer?.files?.length) {
      handleFiles(event.dataTransfer.files);
    }
  };

  return (
    <div className="sm:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-4">
      {/* Header & Counter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Product Images (Minimum {MIN_IMAGES}, Maximum {MAX_IMAGES})</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Upload JPG, PNG, or WebP files (up to 5 MB each) or add image links. Image #1 appears as the primary listing photo.
          </p>
        </div>

        <span
          data-testid="image-count-badge"
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
            images.length >= MIN_IMAGES
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
          }`}
        >
          {images.length}/{MAX_IMAGES} Images
        </span>
      </div>

      {/* Drag & Drop + Browse Upload Zone */}
      <div
        onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          dragActive
            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
          data-testid="seller-image-file-input"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />

        <div className="flex flex-col items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Upload className="w-5 h-5" />
          </div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Drag and drop product photos here, or click Browse Files
          </p>
          <p className="text-[11px] text-slate-400">
            JPG, JPEG, PNG, WebP · Max 5 MB per file · Up to {MAX_IMAGES} images
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={uploading || images.length >= MAX_IMAGES}
            onClick={() => fileInputRef.current?.click()}
            leftIcon={<Upload className="w-3.5 h-3.5" />}
          >
            {uploading ? `Uploading... ${uploadProgress}%` : 'Browse Files'}
          </Button>
        </div>

        {uploading && (
          <div className="mt-3 max-w-xs mx-auto w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-indigo-600 h-full transition-all duration-200"
              style={{ width: `${Math.max(15, uploadProgress)}%` }}
            />
          </div>
        )}
      </div>

      {/* External Image URL Input */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddUrl();
              }
            }}
            placeholder="Paste external image link (https://...)"
            aria-label="Add image URL"
            disabled={images.length >= MAX_IMAGES}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={images.length >= MAX_IMAGES}
          onClick={handleAddUrl}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          Add Image URL
        </Button>
      </div>

      {localError && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{localError}</span>
        </p>
      )}

      {/* Image Preview Grid */}
      {images.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {images.map((url, idx) => {
            const isPrimary = idx === 0;
            const isBroken = !!brokenUrls[url];
            return (
              <div
                key={`${url}-${idx}`}
                className={`rounded-xl border p-2 bg-white dark:bg-slate-900 space-y-2 relative ${
                  isPrimary
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="relative aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <img
                    src={getProductImageUrl(url, 0)}
                    alt={`Product preview ${idx + 1}`}
                    onLoad={() => {
                      if (brokenUrls[url]) {
                        const next = { ...brokenUrls };
                        delete next[url];
                        reportBroken(next);
                      }
                    }}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.default;
                      reportBroken({ ...brokenUrls, [url]: true });
                    }}
                    className="w-full h-full object-cover"
                  />

                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    aria-label={`Remove image ${idx + 1}`}
                    title="Remove image"
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 text-white hover:bg-rose-600 flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>

                  {isPrimary && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                      Primary
                    </span>
                  )}

                  {isBroken && (
                    <span className="absolute bottom-1.5 left-1.5 right-1.5 px-1.5 py-0.5 rounded bg-rose-600/90 text-white text-[9px] font-bold text-center">
                      Broken image URL
                    </span>
                  )}
                </div>

                <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate text-center">
                  {ANGLE_LABELS[idx] || `Angle ${idx + 1}`}
                </p>

                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    aria-label={`Move image ${idx + 1} left`}
                    className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                    title="Move left"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>

                  {!isPrimary ? (
                    <button
                      type="button"
                      onClick={() => handleSetPrimary(idx)}
                      className="flex-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center justify-center gap-0.5"
                      title="Make primary photo"
                    >
                      <Star className="w-3 h-3" />
                      <span>Primary</span>
                    </button>
                  ) : (
                    <span className="flex-1 text-center text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      Main
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={idx === images.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    aria-label={`Move image ${idx + 1} right`}
                    className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                    title="Move right"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-center py-3 text-xs text-slate-400">
          No images added yet. Upload files or add image links (minimum {MIN_IMAGES} required).
        </p>
      )}
    </div>
  );
};
