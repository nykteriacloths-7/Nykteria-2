import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ArchiveProduct, formatPriceInr } from '../../data/collection';
import { ProductImageGallery } from './ProductImageGallery';

interface ProductSpecModalProps {
  product: ArchiveProduct | null;
  onClose: () => void;
  onSaveToArchive: (product: ArchiveProduct, size: string) => void;
}

export default function ProductSpecModal({
  product,
  onClose,
  onSaveToArchive,
}: ProductSpecModalProps) {
  const [selectedSize, setSelectedSize] = useState('L');

  useEffect(() => {
    if (!product) return;
    setSelectedSize(product.sizes.includes('L') ? 'L' : product.sizes[0] ?? 'L');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const isAvailable = product.status === 'Available';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spec-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/86 p-3 sm:p-6"
    >
      <div className="relative grid max-h-[92vh] w-full max-w-3xl grid-cols-1 overflow-y-auto border border-white/[0.14] bg-[#08080a] md:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-3 right-3 z-10 inline-flex h-10 w-10 items-center justify-center border border-white/20 bg-[#050505] text-[#f5f5f4] transition-colors duration-150 hover:border-[#f5f5f4] sm:top-4 sm:right-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="aspect-[4/3] border-b border-white/[0.08] bg-[#101013] md:col-span-6 md:aspect-auto md:min-h-[420px] md:border-r md:border-b-0">
          <ProductImageGallery product={product} />
        </div>

        <div className="flex flex-col justify-between p-5 sm:p-8 md:col-span-6">
          <div>
            <div className="flex items-center justify-between gap-2 pr-12">
              <p className="font-mono text-[11px] tracking-[0.16em] text-[#a1a1aa] uppercase tabular-nums sm:text-xs">
                {product.index} · {product.edition}
              </p>
              <span className="shrink-0 font-mono text-base font-medium text-[#f5f5f4] tabular-nums">
                {formatPriceInr(product.priceInr)}
              </span>
            </div>

            <h2
              id="spec-modal-title"
              className="mt-2.5 font-display text-2xl font-medium text-[#f5f5f4] sm:text-3xl"
            >
              {product.name}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#a1a1aa] sm:mt-3">
              {product.silhouetteNote}
            </p>

            <dl className="mt-5 divide-y divide-white/[0.08] border-t border-b border-white/[0.08] text-xs sm:mt-6">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#71717a]">Availability</dt>
                <dd className="font-mono text-[#f5f5f4] uppercase">
                  {product.status}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#71717a]">Price</dt>
                <dd className="font-mono text-[#f5f5f4] tabular-nums">
                  {formatPriceInr(product.priceInr)}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#71717a]">Weight</dt>
                <dd className="font-mono text-[#f5f5f4] tabular-nums">
                  {product.fabricWeightGsm} GSM
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#71717a]">Composition</dt>
                <dd className="text-right text-[#f5f5f4]">
                  {product.composition}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#71717a]">Construction</dt>
                <dd className="text-right text-[#f5f5f4]">
                  {product.weaveStructure}
                </dd>
              </div>
            </dl>

            {isAvailable && (
              <div className="mt-5">
                <span className="block font-mono text-[11px] tracking-[0.16em] text-[#a1a1aa] uppercase">
                  Select Size
                </span>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {product.sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      aria-pressed={size === selectedSize}
                      className={`h-11 border font-mono text-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4] ${
                        size === selectedSize
                          ? 'border-[#f5f5f4] bg-[#f5f5f4] text-[#050505]'
                          : 'border-white/15 bg-[#111114] text-[#a1a1aa] hover:border-white/40 hover:text-[#f5f5f4]'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {isAvailable ? (
            <button
              type="button"
              onClick={() => {
                onSaveToArchive(product, selectedSize);
                onClose();
              }}
              className="mt-6 min-h-[44px] w-full bg-[#f5f5f4] px-5 py-3.5 text-xs font-semibold tracking-[0.15em] text-[#050505] uppercase transition-colors duration-200 hover:bg-[#d4d4d8] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
            >
              Add to Cart ({selectedSize}) · {formatPriceInr(product.priceInr)}
            </button>
          ) : (
            <div className="mt-6 flex min-h-[44px] w-full items-center justify-center border border-white/15 bg-[#111114] px-5 py-3.5 font-mono text-xs tracking-[0.14em] text-[#a1a1aa] uppercase">
              Coming Soon — Preview Only
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
