import { useEffect, useState } from 'react';

interface StudioImageProps {
  src: string;
  alt: string;
  titleFallback: string;
  loading?: 'eager' | 'lazy';
  className?: string;
}

export function StudioImage({
  src,
  alt,
  titleFallback,
  loading = 'lazy',
  className = '',
}: StudioImageProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#141416] via-[#0b0b0c] to-[#050505] p-6 text-center ${className}`}
      >
        <span className="font-mono text-[11px] tracking-[0.2em] text-[#71717a] uppercase">
          NYKTERIA Studio Plate
        </span>
        <span className="mt-2 font-display text-xl text-[#f5f5f4]">
          {titleFallback}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={loading}
      decoding="async"
      onError={() => setHasError(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}
