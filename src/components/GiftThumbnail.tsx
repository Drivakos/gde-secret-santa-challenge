import { useEffect, useState } from 'react';
import { Gift, Package, Wine, Shirt, Sparkles } from 'lucide-react';
import type { GiftShape } from '../types';

function isSafeImageSrc(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function FallbackShapeIcon({ shape }: { shape: GiftShape }) {
  if (shape === 'bottle') {
    return <Wine className="w-6 h-6 text-[#A61C24]" strokeWidth={1.6} aria-hidden="true" />;
  }
  if (shape === 'soft') {
    return <Shirt className="w-6 h-6 text-[#16302B]" strokeWidth={1.6} aria-hidden="true" />;
  }
  if (shape === 'awkward') {
    return <Sparkles className="w-6 h-6 text-[#A61C24]" strokeWidth={1.6} aria-hidden="true" />;
  }
  return <Package className="w-6 h-6 text-[#16302B]" strokeWidth={1.6} aria-hidden="true" />;
}

interface GiftThumbnailProps {
  title: string;
  shape: GiftShape;
  cachedPhotoUrl?: string | null;
  isLoading?: boolean;
  size?: 'sm' | 'md';
}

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
  const dims = size === 'sm' ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-16 h-16 sm:w-20 sm:h-20';

  if (useExternal) {
    return (
      <div
        className={`${dims} rounded-xl border border-[#E6DFD5] bg-white overflow-hidden shrink-0 flex items-center justify-center p-1`}
      >
        <img
          src={cachedPhotoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setExternalFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      title={title}
      className={`${dims} rounded-xl border border-[#E6DFD5] bg-gradient-to-br from-[#FAF8F5] to-[#EFE9DF] overflow-hidden shrink-0 flex flex-col items-center justify-center gap-1 ${
        isLoading ? 'animate-pulse' : ''
      }`}
    >
      {isLoading ? (
        <Gift className="w-5 h-5 text-[#9AA6A0]" strokeWidth={1.6} />
      ) : (
        <FallbackShapeIcon shape={shape} />
      )}
    </div>
  );
}
