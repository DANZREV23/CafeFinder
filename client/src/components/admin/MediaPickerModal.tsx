import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Upload, 
  Search, 
  Image as ImageIcon, 
  Check, 
  Loader2, 
  Globe, 
  FolderOpen, 
  Sparkles, 
  ExternalLink,
  Plus
} from 'lucide-react';
import { fetchApi } from '@/services/api';
import { toast } from 'react-hot-toast';
import { Button } from '@/components/ui/Button';

export interface SelectedMedia {
  url: string;
  altText?: string;
  id?: string;
}

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (media: SelectedMedia) => void;
  title?: string;
  currentUrl?: string;
}

interface MediaAssetItem {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  thumbnailUrl?: string;
  altText?: string;
  caption?: string;
  createdAt: string;
}

const CURATED_COFFEE_IMAGES = [
  {
    title: 'Espresso Extraction & Crema',
    url: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&q=80&w=1200',
    alt: 'Golden crema on fresh espresso shot',
  },
  {
    title: 'Artisan Latte Art in Ceramic Cup',
    url: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=1200',
    alt: 'Smooth microfoam rosette latte art',
  },
  {
    title: 'Precision Pour-Over Brew V60',
    url: 'https://images.unsplash.com/photo-1518832553480-cd0e625ed3e6?auto=format&fit=crop&q=80&w=1200',
    alt: 'Barista pouring water over coffee grounds in V60',
  },
  {
    title: 'Modern Bright Cafe Workspace',
    url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&q=80&w=1200',
    alt: 'Lush natural sunlight in specialty cafe with patrons',
  },
  {
    title: 'Single-Origin Roasted Coffee Beans',
    url: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&q=80&w=1200',
    alt: 'Freshly roasted whole bean coffee',
  },
  {
    title: 'Iced Cold Brew on Wooden Table',
    url: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&q=80&w=1200',
    alt: 'Cold brew coffee with condensation and ice',
  },
];

export const MediaPickerModal: React.FC<MediaPickerModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  title = 'Select Featured Cover Media',
  currentUrl = '',
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'library' | 'url' | 'curated'>('upload');
  
  // Library state
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  
  // Upload state
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<{ url: string; id: string; altText: string } | null>(null);
  const [uploadAltText, setUploadAltText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Online URL state
  const [customUrl, setCustomUrl] = useState(currentUrl || '');
  const [customAlt, setCustomAlt] = useState('');
  const [urlValid, setUrlValid] = useState<boolean | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchLibraryAssets();
      if (currentUrl) {
        setCustomUrl(currentUrl);
      }
    }
  }, [isOpen]);

  const fetchLibraryAssets = async () => {
    setLoadingAssets(true);
    try {
      const res = await fetchApi<any>(`/admin/media?limit=40&search=${encodeURIComponent(search)}`);
      if (res.success && res.data) {
        setAssets(res.data.assets || []);
      }
    } catch (err: any) {
      console.error('Failed to load media assets', err);
    } finally {
      setLoadingAssets(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLibraryAssets();
  };

  const handleFileUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (JPEG, PNG, WebP)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds maximum size of 10MB');
      return;
    }

    const defaultAlt = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
    setUploadAltText(defaultAlt);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('altText', defaultAlt);

    setUploading(true);
    try {
      const res = await fetchApi<any>('/admin/media/upload', {
        method: 'POST',
        body: formData,
      });

      if (res.success && res.data) {
        toast.success('Image uploaded and saved to Media Library!');
        setUploadedPreview({
          url: res.data.url,
          id: res.data.id,
          altText: res.data.altText || defaultAlt,
        });
        // Refresh library in background
        fetchLibraryAssets();
      } else {
        toast.error(res.error?.message || 'Failed to upload image');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error uploading image');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileUpload(file);
  };

  const handleConfirmUploaded = () => {
    if (uploadedPreview) {
      onSelect({
        url: uploadedPreview.url,
        altText: uploadAltText || uploadedPreview.altText,
        id: uploadedPreview.id,
      });
      onClose();
    }
  };

  const handleConfirmLibrarySelect = () => {
    const asset = assets.find((a) => a.id === selectedAssetId);
    if (asset) {
      onSelect({
        url: asset.url,
        altText: asset.altText || asset.originalName,
        id: asset.id,
      });
      onClose();
    }
  };

  const handleConfirmCustomUrl = () => {
    if (!customUrl.trim()) {
      toast.error('Please provide a valid image URL');
      return;
    }
    onSelect({
      url: customUrl.trim(),
      altText: customAlt.trim() || undefined,
    });
    onClose();
  };

  const handleSelectCurated = (item: typeof CURATED_COFFEE_IMAGES[0]) => {
    onSelect({
      url: item.url,
      altText: item.alt,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-stone-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-stone-50/80">
          <div>
            <h2 className="text-lg font-serif font-bold text-stone-900 flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-amber-700" />
              {title}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Upload local photos (saved to Media Library), browse existing library media, or use web image URLs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 px-6 pt-3 pb-2 border-b border-stone-200 bg-white overflow-x-auto text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all ${
              activeTab === 'upload'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Upload className="w-4 h-4" />
            Upload Local Image
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('library');
              fetchLibraryAssets();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all ${
              activeTab === 'library'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            Browse Media Library ({assets.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('url')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all ${
              activeTab === 'url'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Globe className="w-4 h-4" />
            Online Image URL
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('curated')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all ${
              activeTab === 'curated'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Curated Stock Photos
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-stone-50/40">
          {/* TAB 1: UPLOAD LOCAL FILE */}
          {activeTab === 'upload' && (
            <div className="space-y-6">
              {!uploadedPreview ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center transition-all ${
                    dragOver
                      ? 'border-amber-600 bg-amber-50/70'
                      : 'border-stone-300 hover:border-amber-500 bg-white'
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload(file);
                    }}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                  />

                  <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto mb-4 shadow-xs">
                    {uploading ? (
                      <Loader2 className="w-8 h-8 animate-spin" />
                    ) : (
                      <Upload className="w-8 h-8" />
                    )}
                  </div>

                  <h3 className="text-base font-bold text-stone-900 mb-1">
                    {uploading ? 'Uploading and Registering in Media Library...' : 'Upload Featured Cover Photo'}
                  </h3>
                  <p className="text-xs text-stone-500 max-w-md mx-auto mb-5">
                    Drag and drop your image here, or browse from your computer. Uploaded images are automatically stored in <strong className="text-stone-700 font-semibold">/admin/media</strong> for reuse across blog posts and collections.
                  </p>

                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="bg-amber-700 hover:bg-amber-800 text-white gap-2 px-6"
                  >
                    <Plus className="w-4 h-4" />
                    Browse Files
                  </Button>

                  <div className="mt-4 text-[11px] text-stone-400">
                    Supports JPG, PNG, WebP up to 10MB
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-6 border border-stone-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" /> Upload Complete & Saved to Media Library
                    </span>
                    <button
                      type="button"
                      onClick={() => setUploadedPreview(null)}
                      className="text-xs text-stone-500 hover:text-stone-800 underline"
                    >
                      Upload a different file
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl overflow-hidden border border-stone-200 aspect-video bg-stone-100">
                      <img
                        src={uploadedPreview.url}
                        alt="Uploaded preview"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Image Alt Text (Accessibility & SEO)
                        </label>
                        <input
                          type="text"
                          value={uploadAltText}
                          onChange={(e) => setUploadAltText(e.target.value)}
                          placeholder="Describe the image content..."
                          className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                        />
                      </div>

                      <div className="p-3 bg-stone-50 rounded-xl text-xs text-stone-600 space-y-1 font-mono">
                        <div><strong>Path:</strong> {uploadedPreview.url}</div>
                        <div><strong>Asset ID:</strong> {uploadedPreview.id}</div>
                      </div>

                      <div className="pt-2">
                        <Button
                          type="button"
                          onClick={handleConfirmUploaded}
                          className="w-full bg-amber-700 hover:bg-amber-800 text-white gap-2"
                        >
                          <Check className="w-4 h-4" />
                          Use as Featured Cover Image
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BROWSE MEDIA LIBRARY */}
          {activeTab === 'library' && (
            <div className="space-y-4">
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by filename, title, or alt text..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <Button type="submit" variant="outline" size="sm">
                  Search
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    fetchLibraryAssets();
                  }}
                >
                  Reset
                </Button>
              </form>

              {loadingAssets ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 py-8">
                  {[...Array(8)].map((_, i) => (
                    <div key={i} className="aspect-video bg-stone-200 animate-pulse rounded-xl" />
                  ))}
                </div>
              ) : assets.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-stone-200 p-6">
                  <FolderOpen className="w-10 h-10 text-stone-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-stone-700">No media assets found</p>
                  <p className="text-xs text-stone-500 mt-1 mb-4">
                    Switch to the "Upload Local Image" tab to upload your first image.
                  </p>
                  <Button
                    type="button"
                    onClick={() => setActiveTab('upload')}
                    size="sm"
                    className="bg-amber-700 hover:bg-amber-800 text-white"
                  >
                    Upload Now
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[380px] overflow-y-auto p-1">
                  {assets.map((asset) => {
                    const isSelected = selectedAssetId === asset.id;
                    return (
                      <div
                        key={asset.id}
                        onClick={() => setSelectedAssetId(asset.id)}
                        className={`group relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all aspect-video bg-stone-100 ${
                          isSelected
                            ? 'border-amber-600 ring-2 ring-amber-500/30 shadow-md'
                            : 'border-stone-200 hover:border-amber-400'
                        }`}
                      >
                        <img
                          src={asset.thumbnailUrl || asset.url}
                          alt={asset.altText || asset.originalName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        {isSelected && (
                          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-700 text-white flex items-center justify-center shadow-md">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2 text-[10px] text-white truncate">
                          {asset.altText || asset.originalName}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedAssetId && (
                <div className="flex items-center justify-between pt-3 border-t border-stone-200 bg-white p-3 rounded-xl">
                  <div className="text-xs text-stone-600">
                    Selected asset: <strong className="text-stone-900">{assets.find((a) => a.id === selectedAssetId)?.originalName}</strong>
                  </div>
                  <Button
                    type="button"
                    onClick={handleConfirmLibrarySelect}
                    className="bg-amber-700 hover:bg-amber-800 text-white gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Use Selected Image
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ONLINE IMAGE URL */}
          {activeTab === 'url' && (
            <div className="bg-white rounded-2xl p-6 border border-stone-200 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Online Image Web URL *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customUrl}
                    onChange={(e) => {
                      setCustomUrl(e.target.value);
                      setUrlValid(null);
                    }}
                    placeholder="https://images.unsplash.com/photo-... or https://example.com/cover.jpg"
                    className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <p className="text-[11px] text-stone-400 mt-1">
                  Enter any direct HTTPS image link (Unsplash, Pexels, AWS S3, Cloudinary, etc.)
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Image Alt Text (Optional)
                </label>
                <input
                  type="text"
                  value={customAlt}
                  onChange={(e) => setCustomAlt(e.target.value)}
                  placeholder="e.g. Specialty pour-over coffee bar setup"
                  className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              {customUrl && (
                <div className="rounded-xl overflow-hidden border border-stone-200 aspect-video bg-stone-100 max-w-md mx-auto">
                  <img
                    src={customUrl}
                    alt={customAlt || 'Preview'}
                    className="w-full h-full object-cover"
                    onLoad={() => setUrlValid(true)}
                    onError={() => setUrlValid(false)}
                  />
                </div>
              )}

              {urlValid === false && (
                <p className="text-xs text-red-600 text-center">
                  Unable to load image from this URL. Please verify the link.
                </p>
              )}

              <div className="flex justify-end pt-3">
                <Button
                  type="button"
                  onClick={handleConfirmCustomUrl}
                  disabled={!customUrl.trim() || urlValid === false}
                  className="bg-amber-700 hover:bg-amber-800 text-white gap-2"
                >
                  <Check className="w-4 h-4" />
                  Apply Online Image
                </Button>
              </div>
            </div>
          )}

          {/* TAB 4: CURATED STOCK PHOTOS */}
          {activeTab === 'curated' && (
            <div className="space-y-4">
              <p className="text-xs text-stone-500">
                Click any of these high-resolution coffee aesthetics to apply it immediately:
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {CURATED_COFFEE_IMAGES.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => handleSelectCurated(item)}
                    className="group relative rounded-xl overflow-hidden border border-stone-200 hover:border-amber-500 cursor-pointer transition-all aspect-video bg-stone-100 shadow-xs"
                  >
                    <img
                      src={item.url}
                      alt={item.alt}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-xs font-bold text-white bg-amber-700/90 px-3 py-1 rounded-full shadow-xs">
                        Use This Image
                      </span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2 text-[11px] font-medium text-white truncate">
                      {item.title}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-stone-200 bg-stone-50/80">
          <span className="text-xs text-stone-400">
            Selected image will appear on the article hero header and directory cards.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
