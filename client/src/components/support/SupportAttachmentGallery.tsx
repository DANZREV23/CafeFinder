import React, { useEffect, useState } from 'react';
import {
  Paperclip,
  Trash2,
  Eye,
  Download,
  Loader2,
  X,
  Upload,
  Lock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { SupportCaseAttachment, SupportMessageVisibility } from '@/types/support';
import { supportService } from '@/services/supportService';

interface SupportAttachmentGalleryProps {
  caseId: string;
  attachments: SupportCaseAttachment[];
  canUpload: boolean;
  currentUserId?: string;
  isAdmin?: boolean;
  allowVisibilityChoice?: boolean;
  allowVisibilityAdminOnly?: boolean;
  onChanged: () => void;
}

export const SupportAttachmentGallery: React.FC<SupportAttachmentGalleryProps> = ({
  caseId,
  attachments,
  canUpload,
  currentUserId,
  isAdmin = false,
  allowVisibilityChoice = false,
  allowVisibilityAdminOnly = false,
  onChanged,
}) => {
  const [uploading, setUploading] = useState(false);
  const [visibilityScope, setVisibilityScope] = useState<SupportMessageVisibility>('PUBLIC');
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [previewItem, setPreviewItem] = useState<{
    attachment: SupportCaseAttachment;
    objectUrl: string;
  } | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    const loadThumbs = async () => {
      const next: Record<string, string> = {};
      for (const att of attachments) {
        try {
          const url = await supportService.fetchAuthorizedAttachmentObjectUrl(att.id);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          createdUrls.push(url);
          next[att.id] = url;
        } catch {
          // ignore unavailable preview
        }
      }
      if (!cancelled) {
        setThumbUrls(next);
      }
    };

    if (attachments.length > 0) {
      loadThumbs();
    } else {
      setThumbUrls({});
    }

    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [attachments]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      await supportService.uploadAttachment(caseId, file, {
        visibilityScope: allowVisibilityChoice ? visibilityScope : 'PUBLIC',
      });
      toast.success('Evidence uploaded securely');
      onChanged();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload attachment');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (attId: string) => {
    setBusyDeleteId(attId);
    try {
      await supportService.deleteAttachment(attId);
      toast.success('Attachment removed');
      if (previewItem?.attachment.id === attId) setPreviewItem(null);
      onChanged();
    } catch (err: any) {
      toast.error(err?.message || 'Could not remove attachment');
    } finally {
      setBusyDeleteId(null);
    }
  };

  const handleDownload = async (att: SupportCaseAttachment) => {
    try {
      const url = thumbUrls[att.id] || (await supportService.fetchAuthorizedAttachmentObjectUrl(att.id));
      const a = document.createElement('a');
      a.href = url;
      a.download = att.originalFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      toast.error('Failed to download attachment');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-charcoal">
          <Paperclip className="w-3.5 h-3.5 text-brand-coffee" />
          <span>Supporting Evidence ({attachments.length}/10)</span>
        </div>

        {canUpload && attachments.length < 10 && (
          <div className="flex flex-wrap items-center gap-2">
            {allowVisibilityChoice && (
              <select
                value={visibilityScope}
                onChange={(e) => setVisibilityScope(e.target.value as SupportMessageVisibility)}
                className="px-2.5 py-1.5 rounded-lg border border-brand-border bg-white text-xs text-brand-charcoal"
              >
                <option value="PUBLIC">Visible to All Case Participants</option>
                <option value="OWNER_AND_ADMIN">Internal (Owner &amp; Support Staff Only)</option>
                {allowVisibilityAdminOnly && (
                  <option value="ADMIN_ONLY">Confidential (Admins Only)</option>
                )}
              </select>
            )}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-coffee/40 bg-white hover:bg-brand-cream/40 text-xs font-semibold text-brand-coffee cursor-pointer transition whitespace-nowrap shrink-0">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploading ? 'Uploading...' : 'Attach Image'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        )}
      </div>

      {attachments.length === 0 ? (
        <p className="text-xs text-brand-muted">
          No attachments uploaded yet. Supported: JPEG, PNG, WebP (private authorized storage).
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {attachments.map((att) => {
            const thumb = thumbUrls[att.id];
            const canRemove = isAdmin || (currentUserId && att.uploadedByUserId === currentUserId);
            return (
              <div
                key={att.id}
                className="border border-brand-border rounded-xl bg-white overflow-hidden flex items-center gap-3 p-2.5"
              >
                <button
                  type="button"
                  onClick={() => thumb && setPreviewItem({ attachment: att, objectUrl: thumb })}
                  className="w-12 h-12 rounded-lg bg-brand-cream/60 border border-brand-border overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
                  title="Preview attachment"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={att.originalFilename}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Loader2 className="w-4 h-4 animate-spin text-brand-muted" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-brand-charcoal truncate">
                    {att.originalFilename}
                  </div>
                  <div className="text-[11px] text-brand-muted tabular-nums flex items-center gap-1.5">
                    <span>{Math.max(1, Math.round(att.sizeBytes / 1024))} KB</span>
                    {att.visibilityScope !== 'PUBLIC' && (
                      <span className="inline-flex items-center gap-0.5 text-amber-800 font-semibold">
                        <Lock className="w-2.5 h-2.5" />
                        {att.visibilityScope === 'ADMIN_ONLY' ? 'Admin' : 'Internal'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {thumb && (
                    <button
                      type="button"
                      onClick={() => setPreviewItem({ attachment: att, objectUrl: thumb })}
                      className="p-1.5 rounded-lg text-brand-muted hover:text-brand-coffee hover:bg-brand-cream/50 cursor-pointer"
                      aria-label="Preview image"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownload(att)}
                    className="p-1.5 rounded-lg text-brand-muted hover:text-brand-coffee hover:bg-brand-cream/50 cursor-pointer"
                    aria-label="Download attachment"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {canRemove && (
                    <button
                      type="button"
                      disabled={busyDeleteId === att.id}
                      onClick={() => handleDelete(att.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="Remove attachment"
                    >
                      {busyDeleteId === att.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-brand-border flex items-center justify-between">
              <div className="text-sm font-bold text-brand-charcoal truncate">
                {previewItem.attachment.originalFilename}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-lg text-brand-muted hover:text-brand-charcoal cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-stone-950 flex items-center justify-center max-h-[75vh]">
              <img
                src={previewItem.objectUrl}
                alt={previewItem.attachment.originalFilename}
                className="max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
