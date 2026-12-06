import { useEffect, useMemo, useState } from 'react';
import {
  ArchiveProduct,
  getAvailableProductImageViews,
  ProductImageViewKey,
} from '../../data/collection';
import { StudioImage } from './StudioImage';

interface ProductImageGalleryProps {
  product: Pick<ArchiveProduct, 'id' | 'name' | 'imageSrc' | 'images' | 'imageAlt'>;
  loading?: 'eager' | 'lazy';
  imageClassName?: string;
  containerClassName?: string;
  overlayBadge?: React.ReactNode;
}

export function ProductImageGallery({
  product,
  loading = 'lazy',
  imageClassName = '',
  containerClassName = '',
  overlayBadge,
}: ProductImageGalleryProps) {
  const views = useMemo(
    () =>
      getAvailableProductImageViews({
        imageSrc: product.imageSrc,
        images: product.images,
      }),
    [product.imageSrc, product.images],
  );

  const [activeKey, setActiveKey] = useState<ProductImageViewKey>('front');

  useEffect(() => {
    setActiveKey((prev) =>
      views.some((v) => v.key === prev) ? prev : 'front',
    );
  }, [product.id, views]);

  const currentView =
    views.find((v) => v.key === activeKey) ?? views[0];

  const viewAlt =
    currentView.key === 'front'
      ? product.imageAlt
      : `${product.name} — ${currentView.label} view`;

  return (
    <div
      data-testid={`product-gallery-${product.id}`}
      className={`relative h-full w-full overflow-hidden bg-[#08080a] ${containerClassName}`}
    >
      <StudioImage
        key={`${product.id}-${currentView.key}-${currentView.src}`}
        src={currentView.src}
        alt={viewAlt}
        titleFallback={product.name}
        loading={loading}
        className={`transition-opacity duration-300 ${imageClassName}`}
      />

      {overlayBadge}

      {views.length > 1 && (
        <div
          role="group"
          aria-label={`${product.name} image views`}
          className="absolute right-3 bottom-3 left-3 z-10 flex items-center justify-between gap-2"
        >
          <span className="border border-white/[0.12] bg-[#050505]/92 px-2.5 py-1 font-mono text-[10px] tracking-[0.16em] text-[#a1a1aa] uppercase whitespace-nowrap">
            {currentView.label} View
          </span>

          <div className="flex items-center gap-0.5 border border-white/[0.14] bg-[#050505]/95 p-0.5">
            {views.map((view) => {
              const selected = view.key === currentView.key;
              return (
                <button
                  key={view.key}
                  type="button"
                  data-testid={`view-btn-${product.id}-${view.key}`}
                  aria-pressed={selected}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveKey(view.key);
                  }}
                  className={`min-h-[32px] px-2.5 py-1 font-mono text-[10px] tracking-[0.14em] uppercase transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f5f5f4] ${
                    selected
                      ? 'bg-[#f5f5f4] font-semibold text-[#050505]'
                      : 'text-[#a1a1aa] hover:text-[#f5f5f4]'
                  }`}
                >
                  {view.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
