import React, { useState, useEffect } from 'react';
import { X, Link2, Upload, PictureInPicture2, Trash2 } from 'lucide-react';
import { LocalMediaAsset } from '../types/prompter';
import { classifySourceAndNormalizeEmbed } from '../utils/cueParser';
import { saveMediaAsset, deleteMediaAsset } from '../utils/mediaVault';

interface CueComposerModalProps {
  isOpen: boolean;
  localAssets: LocalMediaAsset[];
  onAssetsChanged: () => void;
  onClose: () => void;
  onInsertCue: (params: {
    label: string;
    source: string;
    pipCamera: boolean;
  }) => void;
}

export const CueComposerModal: React.FC<CueComposerModalProps> = ({
  isOpen,
  localAssets,
  onAssetsChanged,
  onClose,
  onInsertCue,
}) => {
  const [sourceTab, setSourceTab] = useState<'url' | 'upload'>('url');
  const [urlInput, setUrlInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [pipCamera, setPipCamera] = useState(true);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const detected = urlInput.trim()
    ? classifySourceAndNormalizeEmbed(urlInput.trim())
    : null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setUploadError(null);
    try {
      const saved = await saveMediaAsset(file);
      onAssetsChanged();
      setSelectedAssetId(saved.id);
      if (!labelInput.trim()) {
        setLabelInput(file.name.replace(/\.[^.]+$/, '').slice(0, 32));
      }
    } catch {
      setUploadError('Could not store file in browser storage.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    await deleteMediaAsset(assetId);
    if (selectedAssetId === assetId) {
      setSelectedAssetId(null);
    }
    onAssetsChanged();
  };

  const canSubmit =
    sourceTab === 'url' ? urlInput.trim().length > 0 : Boolean(selectedAssetId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (sourceTab === 'url') {
      const cleanUrl = urlInput.trim();
      const normalized =
        /^https?:\/\//i.test(cleanUrl) || cleanUrl.startsWith('/')
          ? cleanUrl
          : `https://${cleanUrl}`;
      const label = labelInput.trim() || 'Visual cue';
      onInsertCue({ label, source: normalized, pipCamera });
    } else if (selectedAssetId) {
      const asset = localAssets.find((a) => a.id === selectedAssetId);
      const label =
        labelInput.trim() ||
        asset?.name.replace(/\.[^.]+$/, '').slice(0, 32) ||
        'Media';
      onInsertCue({
        label,
        source: `local://${selectedAssetId}`,
        pipCamera,
      });
    }

    setUrlInput('');
    setLabelInput('');
    setSelectedAssetId(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cue-composer-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <h2 id="cue-composer-title" className="font-display text-lg font-semibold text-white">
            Tag line to switch content
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white transition-colors"
            aria-label="Close cue composer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Source Type Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-black/40 p-1 border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setSourceTab('url')}
            className={`inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-colors ${
              sourceTab === 'url'
                ? 'bg-white/12 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Web link or embed
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('upload')}
            className={`inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-colors ${
              sourceTab === 'upload'
                ? 'bg-white/12 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload slide, image, or video
          </button>
        </div>

        {sourceTab === 'url' ? (
          <div className="space-y-2">
            <label htmlFor="cue-url-input" className="block text-xs font-medium text-zinc-300">
              Content link
            </label>
            <input
              id="cue-url-input"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste link to Google Slides, YouTube, Figma, image, PDF, or MP4..."
              className="w-full rounded-lg border border-white/12 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              autoFocus
            />
            {detected && (
              <p className="text-xs text-zinc-400 font-mono">
                Detected type: <span className="text-emerald-400">{detected.mediaKind}</span>
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/30 px-4 py-5 text-center cursor-pointer hover:border-emerald-500/50 transition-colors">
              <Upload className="h-5 w-5 text-emerald-400 mb-2" />
              <span className="text-sm font-medium text-zinc-200">
                {isUploading ? 'Saving to media library...' : 'Choose image, video, or PDF'}
              </span>
              <span className="text-xs text-zinc-500 mt-1">
                PNG, JPG, WebP, MP4, WebM, or PDF slides
              </span>
              <input
                type="file"
                accept="image/*,video/*,application/pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}

            {localAssets.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                <span className="block text-xs font-medium text-zinc-400">
                  Saved in local media library
                </span>
                {localAssets.map((asset) => {
                  const selected = selectedAssetId === asset.id;
                  return (
                    <div
                      key={asset.id}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                        selected
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-white'
                          : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAssetId(asset.id);
                          if (!labelInput.trim()) {
                            setLabelInput(asset.name.replace(/\.[^.]+$/, '').slice(0, 32));
                          }
                        }}
                        className="flex flex-1 items-center justify-between text-left min-w-0"
                      >
                        <span className="truncate font-medium">{asset.name}</span>
                        <span className="font-mono text-zinc-400 ml-2 shrink-0">
                          {asset.kind} · {(asset.size / (1024 * 1024)).toFixed(1)} MB
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset.id)}
                        className="ml-2 text-zinc-500 hover:text-rose-400 transition-colors shrink-0"
                        aria-label={`Remove ${asset.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Cue Label */}
        <div className="space-y-2">
          <label htmlFor="cue-label-input" className="block text-xs font-medium text-zinc-300">
            Cue label (shown in script timeline)
          </label>
          <input
            id="cue-label-input"
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="e.g. Q3 Revenue Slides"
            className="w-full rounded-lg border border-white/12 bg-black/40 px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        {/* Presenter Corner PiP Toggle */}
        <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3 cursor-pointer">
          <div className="flex items-center gap-2.5">
            <PictureInPicture2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <div>
              <span className="block text-sm font-medium text-zinc-200">
                Keep corner camera visible
              </span>
              <span className="block text-xs text-zinc-500">
                Overlays a small webcam window over the content
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={pipCamera}
            onChange={(e) => setPipCamera(e.target.checked)}
            className="h-4 w-4 accent-emerald-500"
          />
        </label>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Insert cue at cursor
          </button>
        </div>
      </form>
    </div>
  );
};
