import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getStoredToken } from '@/services/api';

interface ProtectedEvidenceImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const ProtectedEvidenceImage: React.FC<ProtectedEvidenceImageProps> = ({
  src,
  alt,
  className = 'w-20 h-20 object-cover rounded-lg border border-stone-200',
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!src) {
      setFailed(true);
      return;
    }

    // If standard public asset, use directly
    if (!src.startsWith('/api/')) {
      setObjectUrl(src);
      return;
    }

    const load = async () => {
      try {
        const token = getStoredToken();
        const orgId = typeof window !== 'undefined' ? localStorage.getItem('cafefinder_active_org_id') : null;
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
          headers['x-auth-token'] = token;
        }
        if (orgId) {
          headers['x-organization-id'] = orgId;
        }
        const resp = await fetch(src, { headers, credentials: 'include' });
        if (!resp.ok) throw new Error('Image fetch failed');
        const blob = await resp.blob();
        createdUrl = URL.createObjectURL(blob);
        if (active) {
          setObjectUrl(createdUrl);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    };

    load();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-stone-100 text-stone-400 ${className}`}
        aria-label={alt}
      >
        <ImageOff className="w-4 h-4" aria-hidden="true" />
      </div>
    );
  }

  if (!objectUrl) {
    return <div className={`bg-stone-100 animate-pulse ${className}`} aria-label={alt} />;
  }

  return (
    <a href={objectUrl} target="_blank" rel="noreferrer" className="inline-block shrink-0">
      <img
        src={objectUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        className={className}
        onError={() => setFailed(true)}
      />
    </a>
  );
};

export default ProtectedEvidenceImage;
