import { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import type { GiftShape } from '../types';
import { Present } from './illustrations';

function isSafeImageSrc(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface GiftThumbnailProps {
  title: string;
  shape: GiftShape;
  cachedPhotoUrl?: string | null;
  isLoading?: boolean;
  size?: 'sm' | 'md';
}

/** Product photo in a cream frame, or a drawn present for the wrapping shape. */
export function GiftThumbnail({
  title,
  shape,
  cachedPhotoUrl,
  isLoading = false,
  size = 'md',
}: GiftThumbnailProps) {
  const [externalFailed, setExternalFailed] = useState(false);

  useEffect(() => {
    setExternalFailed(false);
  }, [cachedPhotoUrl]);

  const useExternal = isSafeImageSrc(cachedPhotoUrl) && !externalFailed;
  const dims = size === 'sm' ? 'w-20 h-20' : 'w-28 h-28 sm:w-32 sm:h-32';

  if (useExternal) {
    return (
      <div
        className={`${dims} shrink-0 overflow-hidden rounded-2xl border-4 border-paper bg-white p-1 shadow-[0_8px_18px_rgb(0_0_0/0.25)] flex items-center justify-center`}
      >
        <img
          src={cachedPhotoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setExternalFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      title={title}
      className={`${dims} shrink-0 flex items-center justify-center ${isLoading ? 'animate-pulse' : ''}`}
    >
      {isLoading ? (
        <Gift className="w-8 h-8 text-paper/70" strokeWidth={1.6} />
      ) : (
        <Present shape={shape} size={size === 'sm' ? 68 : 104} />
      )}
    </div>
  );
}
