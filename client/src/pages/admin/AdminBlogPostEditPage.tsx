import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Save, 
  Loader2, 
  Image as ImageIcon, 
  ExternalLink, 
  Calendar, 
  Eye,
  Upload,
  FolderOpen,
  Trash2,
  Globe,
  Sparkles,
  Check,
  Plus
} from 'lucide-react';
import { adminBlogService } from '../../services/adminBlogService';
import { BlogPost, PostStatus } from '../../types';
import { Button } from '../../components/ui/Button';
import { toast } from 'react-hot-toast';
import { WysiwygEditor } from '../../components/admin/WysiwygEditor';
import { fetchApi } from '../../services/api';
import { MediaPickerModal, SelectedMedia } from '../../components/admin/MediaPickerModal';

export default function AdminBlogPostEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEdit = id && id !== 'new';

  const [loading, setLoading] = useState(isEdit ? true : false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState<Partial<BlogPost>>({
    title: '',
    slug: '',
    content: '',
    excerpt: '',
    coverImage: '',
    coverImageAlt: '',
    coverImageId: '',
    category: '',
    tags: [],
    status: 'DRAFT',
    metaTitle: '',
    metaDescription: '',
    canonicalUrl: '',
  });

  const [tagsInput, setTagsInput] = useState('');
  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverFileInputRef = React.useRef<HTMLInputElement>(null);

  const handleDirectCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (JPEG, PNG, WebP)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds maximum size of 10MB');
      return;
    }

    const defaultAlt = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');

    const uploadData = new FormData();
    uploadData.append('file', file);
    uploadData.append('altText', defaultAlt);

    setUploadingCover(true);
    try {
      const res = await fetchApi<any>('/admin/media/upload', {
        method: 'POST',
        body: uploadData,
      });

      if (res.success && res.data) {
        toast.success('Image uploaded and saved to Media Library!');
        setFormData((prev) => ({
          ...prev,
          coverImage: res.data.url,
          coverImageId: res.data.id,
          coverImageAlt: prev.coverImageAlt || defaultAlt,
        }));
      } else {
        toast.error(res.error?.message || 'Failed to upload image');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error uploading image');
    } finally {
      setUploadingCover(false);
      if (coverFileInputRef.current) coverFileInputRef.current.value = '';
    }
  };

  const handleSelectMedia = (selected: SelectedMedia) => {
    setFormData((prev) => ({
      ...prev,
      coverImage: selected.url,
      coverImageId: selected.id || prev.coverImageId,
      coverImageAlt: selected.altText || prev.coverImageAlt,
    }));
    toast.success('Cover image updated');
  };

  useEffect(() => {
    if (isEdit) {
      loadPost();
    }
  }, [id]);

  const loadPost = async () => {
    try {
      const response = await adminBlogService.getById(id!);
      if (response.success && response.data) {
        setFormData(response.data);
        if (response.data.tags && Array.isArray(response.data.tags)) {
          setTagsInput(response.data.tags.join(', '));
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load post');
    } finally {
      setLoading(false);
    }
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const title = e.target.value;
    if (!isEdit && !formData.slug) {
      const slug = title
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      setFormData((prev) => ({ ...prev, title, slug }));
    } else {
      setFormData((prev) => ({ ...prev, title }));
    }
  };

  const handleSave = async (statusOverride?: PostStatus) => {
    if (!formData.title?.trim()) {
      toast.error('Title is required');
      return;
    }
    if (!formData.content?.trim()) {
      toast.error('Content is required');
      return;
    }

    setSaving(true);
    setError(null);

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      ...formData,
      tags,
      status: statusOverride || formData.status || 'DRAFT',
    };

    try {
      if (isEdit) {
        await adminBlogService.update(id!, payload);
        toast.success('Blog post updated successfully');
      } else {
        await adminBlogService.create(payload);
        toast.success('Blog post created successfully');
      }
      navigate('/admin/blog');
    } catch (err: any) {
      const msg = err.message || 'Failed to save blog post';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <Link
            to="/admin/blog"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-800 transition-colors mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Blog Posts
          </Link>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 tracking-tight">
            {isEdit ? 'Edit Blog Post' : 'Create New Blog Post'}
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Craft rich articles with WYSIWYG formatting, images, callout tips, and SEO meta tags.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {isEdit && formData.slug && (
            <a
              href={`/blog/${formData.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview Live
            </a>
          )}
          <Button
            variant="outline"
            onClick={() => handleSave('DRAFT')}
            disabled={saving}
          >
            Save Draft
          </Button>
          <Button
            onClick={() => handleSave(formData.status === 'PUBLISHED' ? 'PUBLISHED' : 'PUBLISHED')}
            disabled={saving}
            className="gap-2 bg-amber-700 hover:bg-amber-800 text-white"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {formData.status === 'PUBLISHED' ? 'Update Published' : 'Publish Post'}
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 border border-red-200 rounded-xl text-sm font-medium flex items-center justify-between gap-4">
          <span>{error}</span>
          <Link
            to="/admin/blog/new"
            className="px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-800 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors"
          >
            Create as New Post Instead
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content Area */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1">
                Post Title *
              </label>
              <input
                type="text"
                required
                value={formData.title || ''}
                onChange={handleTitleChange}
                placeholder="e.g. The Best Specialty Roasters in Downtown"
                className="w-full text-xl font-bold rounded-xl border border-stone-200 p-3 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1">
                URL Slug *
              </label>
              <div className="flex items-center rounded-xl border border-stone-200 overflow-hidden focus-within:ring-2 focus-within:ring-amber-500/20">
                <span className="bg-stone-50 text-stone-400 px-3 py-2.5 text-sm font-mono border-r border-stone-200">
                  /blog/
                </span>
                <input
                  type="text"
                  required
                  value={formData.slug || ''}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  placeholder="post-slug"
                  className="w-full p-2.5 text-sm font-mono focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1">
                Excerpt / Summary
              </label>
              <textarea
                rows={2}
                value={formData.excerpt || ''}
                onChange={(e) => setFormData({ ...formData, excerpt: e.target.value })}
                placeholder="Short teaser shown in cards and preview listings..."
                className="w-full text-sm rounded-xl border border-stone-200 p-3 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-500">
                  Article Body (WYSIWYG Editor) *
                </label>
                <span className="text-[11px] text-stone-400">
                  Visual formatting, headers, links, callouts & images supported
                </span>
              </div>
              <WysiwygEditor
                value={formData.content || ''}
                onChange={(content) => setFormData((prev) => ({ ...prev, content }))}
                placeholder="Write your article body here with rich formatting, headings, bullet lists, blockquotes, and visuals..."
              />
            </div>
          </div>

          {/* SEO Metadata Box */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="font-semibold text-stone-900 text-sm">SEO & Social Meta</h3>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Meta Title</label>
              <input
                type="text"
                value={formData.metaTitle || ''}
                onChange={(e) => setFormData({ ...formData, metaTitle: e.target.value })}
                placeholder={formData.title || 'Page title in Google search results'}
                className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Meta Description</label>
              <textarea
                rows={2}
                value={formData.metaDescription || ''}
                onChange={(e) => setFormData({ ...formData, metaDescription: e.target.value })}
                placeholder={formData.excerpt || 'Brief description for search engines'}
                className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">Canonical URL (Optional)</label>
              <input
                type="url"
                value={formData.canonicalUrl || ''}
                onChange={(e) => setFormData({ ...formData, canonicalUrl: e.target.value })}
                placeholder="https://..."
                className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>
        </div>

        {/* Sidebar Settings */}
        <div className="space-y-6">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="font-semibold text-stone-900 text-sm">Publishing Options</h3>

            <div>
              <label className="block text-xs text-stone-500 mb-1">Publication Status</label>
              <select
                value={formData.status || 'DRAFT'}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as PostStatus })}
                className="w-full rounded-xl border border-stone-200 p-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-stone-500 mb-1">Category</label>
              <input
                type="text"
                value={formData.category || ''}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder="e.g. Guides, Culture, Roasting"
                className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-xs text-stone-500 mb-1">Tags (comma-separated)</label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="espresso, filter, travel, workspace"
                className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-stone-900 text-sm">Featured Cover Media</h3>
                <p className="text-[11px] text-stone-500">Upload, select from library, or use an online URL</p>
              </div>
              <Link
                to="/admin/media"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-medium text-amber-700 hover:text-amber-800 flex items-center gap-1 transition-colors"
                title="View all media in library"
              >
                Media Library <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            {/* Hidden file input for direct local upload */}
            <input
              type="file"
              ref={coverFileInputRef}
              onChange={handleDirectCoverUpload}
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
            />

            {/* Action buttons: Upload Local Image & Browse Library */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => coverFileInputRef.current?.click()}
                disabled={uploadingCover}
                className="flex items-center justify-center gap-1.5 p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 rounded-xl text-xs font-semibold transition-all shadow-2xs disabled:opacity-50"
              >
                {uploadingCover ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploadingCover ? 'Uploading...' : 'Upload Image'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsMediaModalOpen(true)}
                className="flex items-center justify-center gap-1.5 p-2.5 bg-stone-50 hover:bg-stone-100 text-stone-700 border border-stone-200 rounded-xl text-xs font-semibold transition-all shadow-2xs"
              >
                <FolderOpen className="w-3.5 h-3.5 text-stone-600" />
                <span>Browse Library</span>
              </button>
            </div>

            {/* Cover Preview Card if set */}
            {formData.coverImage ? (
              <div className="space-y-3 pt-1">
                <div className="relative rounded-xl overflow-hidden border border-stone-200 aspect-video bg-stone-100 group shadow-xs">
                  <img
                    src={formData.coverImage}
                    alt={formData.coverImageAlt || 'Cover preview'}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsMediaModalOpen(true)}
                      className="px-3 py-1.5 bg-white/90 hover:bg-white text-stone-800 rounded-lg text-xs font-semibold shadow-xs transition-colors"
                    >
                      Change Media
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          coverImage: '',
                          coverImageId: null,
                        }));
                      }}
                      className="px-3 py-1.5 bg-red-600/90 hover:bg-red-600 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
                    >
                      Remove
                    </button>
                  </div>

                  {formData.coverImage.startsWith('/uploads/') ? (
                    <span className="absolute bottom-2 left-2 bg-emerald-900/80 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Check className="w-3 h-3 text-emerald-400" /> Stored in Media Library
                    </span>
                  ) : (
                    <span className="absolute bottom-2 left-2 bg-black/70 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Globe className="w-3 h-3 text-amber-400" /> Online URL
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setIsMediaModalOpen(true)}
                    className="text-amber-700 hover:text-amber-900 font-semibold text-xs transition-colors"
                  >
                    Change Cover Image
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        coverImage: '',
                        coverImageId: null,
                      }));
                    }}
                    className="text-stone-400 hover:text-red-600 transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            ) : (
              /* Dropzone placeholder when no image is selected */
              <div
                onClick={() => coverFileInputRef.current?.click()}
                className="border-2 border-dashed border-stone-200 hover:border-amber-400 rounded-xl p-5 text-center cursor-pointer transition-colors bg-stone-50/50 hover:bg-amber-50/20"
              >
                <ImageIcon className="w-8 h-8 text-stone-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-stone-700">Click to upload local cover</p>
                <p className="text-[11px] text-stone-400 mt-0.5">JPG, PNG, WebP up to 10MB</p>
              </div>
            )}

            {/* Online Image URL input */}
            <div>
              <label className="block text-xs text-stone-500 mb-1">
                Online Image URL (or paste external link)
              </label>
              <div className="relative">
                <input
                  type="url"
                  value={formData.coverImage || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      coverImage: e.target.value,
                      coverImageId: e.target.value.startsWith('/uploads/') ? formData.coverImageId : undefined,
                    })
                  }
                  placeholder="https://images.unsplash.com/..."
                  className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20 pr-8"
                />
                {formData.coverImage && (
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        coverImage: '',
                        coverImageId: null,
                      }))
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Image Alt Text */}
            <div>
              <label className="block text-xs text-stone-500 mb-1">Image Alt Text (SEO)</label>
              <input
                type="text"
                value={formData.coverImageAlt || ''}
                onChange={(e) => setFormData({ ...formData, coverImageAlt: e.target.value })}
                placeholder="Descriptive text for accessibility & Google Image search"
                className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Media Picker Modal */}
      <MediaPickerModal
        isOpen={isMediaModalOpen}
        onClose={() => setIsMediaModalOpen(false)}
        onSelect={handleSelectMedia}
        currentUrl={formData.coverImage || ''}
        title="Select or Upload Featured Cover Media"
      />
    </div>
  );
}
