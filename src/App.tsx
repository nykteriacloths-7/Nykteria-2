import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { HeroSection } from './components/sections/HeroSection';
import { FabricSceneSection } from './components/three/FabricSceneSection';
import { FullPageFabricBackdrop } from './components/three/FullPageFabricBackdrop';
import { FeaturedProductSection } from './components/sections/FeaturedProductSection';
import { ComingSoonSection } from './components/sections/ComingSoonSection';
import { SavedArchiveEntry } from './components/ui/ArchiveDrawer';
import { fetchPublicProducts } from './data/api';
import {
  ArchiveProduct,
  COLLECTION_PRODUCTS,
  FEATURED_PRODUCT,
} from './data/collection';
import {
  addArchiveEntry,
  countArchiveEntries,
  removeArchiveEntry,
  updateArchiveEntryQuantity,
} from './data/archiveState';

const CollectionSection = lazy(
  () => import('./components/sections/CollectionSection'),
);
const AboutSection = lazy(() => import('./components/sections/AboutSection'));
const ProductSpecModal = lazy(
  () => import('./components/ui/ProductSpecModal'),
);
const ArchiveDrawer = lazy(() => import('./components/ui/ArchiveDrawer'));
const OwnerPortalModal = lazy(
  () => import('./components/admin/OwnerPortalModal'),
);

export default function App() {
  const [products, setProducts] = useState<readonly ArchiveProduct[]>(
    COLLECTION_PRODUCTS,
  );
  const [inspectedProduct, setInspectedProduct] =
    useState<ArchiveProduct | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ownerPortalOpen, setOwnerPortalOpen] = useState(() =>
    typeof window !== 'undefined' && window.location.hash === '#owner',
  );
  const [savedArchive, setSavedArchive] = useState<SavedArchiveEntry[]>([]);
  const [main3DActive, setMain3DActive] = useState(false);

  const reloadCatalogue = useCallback(() => {
    fetchPublicProducts()
      .then((loaded) => {
        if (Array.isArray(loaded) && loaded.length > 0) {
          setProducts(loaded);
        } else {
          setProducts([]);
        }
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('nykteria:layout-updated'));
        });
      })
      .catch(() => {
        // Keep initial bundled defaults if server is unavailable
      });
  }, []);

  useEffect(() => {
    reloadCatalogue();
  }, [reloadCatalogue]);

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#owner') {
        setOwnerPortalOpen(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const availableProducts = useMemo(
    () => products.filter((p) => p.status === 'Available'),
    [products],
  );

  const comingSoonProducts = useMemo(
    () => products.filter((p) => p.status === 'Coming Soon'),
    [products],
  );

  const featuredProduct = useMemo(
    () =>
      availableProducts.find((p) => p.isFeatured) ??
      availableProducts[1] ??
      availableProducts[0] ??
      FEATURED_PRODUCT,
    [availableProducts],
  );

  const handleSaveToArchive = useCallback(
    (product: ArchiveProduct, size: string) => {
      if (product.status !== 'Available') return;
      setSavedArchive((prev) => addArchiveEntry(prev, product, size));
    },
    [],
  );

  const handleUpdateQuantity = useCallback(
    (productId: string, size: string, delta: number) => {
      setSavedArchive((prev) =>
        updateArchiveEntryQuantity(prev, productId, size, delta),
      );
    },
    [],
  );

  const handleRemoveItem = useCallback((productId: string, size: string) => {
    setSavedArchive((prev) => removeArchiveEntry(prev, productId, size));
  }, []);

  const handleOrderComplete = useCallback(() => {
    setSavedArchive([]);
    reloadCatalogue();
  }, [reloadCatalogue]);

  const handleOpenDrawer = useCallback(() => setDrawerOpen(true), []);
  const handleCloseDrawer = useCallback(() => setDrawerOpen(false), []);
  const handleCloseModal = useCallback(() => setInspectedProduct(null), []);
  const handleMain3DVisibilityChange = useCallback((visible: boolean) => {
    setMain3DActive(visible);
  }, []);

  const handleOpenOwnerPortal = useCallback(() => {
    setOwnerPortalOpen(true);
  }, []);

  const handleCloseOwnerPortal = useCallback(() => {
    setOwnerPortalOpen(false);
    if (window.location.hash === '#owner') {
      window.history.replaceState(null, '', '#top');
    }
  }, []);

  return (
    <div className="relative min-h-screen bg-transparent text-[#f5f5f4]">
      <FullPageFabricBackdrop paused={main3DActive} />

      <div className="relative z-10">
        <Navbar
          savedCount={countArchiveEntries(savedArchive)}
          onOpenArchive={handleOpenDrawer}
        />

        <main>
          <HeroSection />

          <FabricSceneSection
            onVisibilityChange={handleMain3DVisibilityChange}
            featuredImageSrc={featuredProduct.imageSrc}
          />

          <FeaturedProductSection
            product={featuredProduct}
            onInspectProduct={setInspectedProduct}
            onSaveToArchive={handleSaveToArchive}
          />

          <Suspense
            fallback={
              <section
                id="collection"
                className="border-b border-white/10 bg-[#050505]/70 py-20 text-center font-mono text-xs text-[#71717a] uppercase"
              >
                Loading Chapter I Collection...
              </section>
            }
          >
            <CollectionSection
              products={availableProducts}
              onInspectProduct={setInspectedProduct}
              onSaveToArchive={handleSaveToArchive}
            />
          </Suspense>

          <ComingSoonSection
            products={comingSoonProducts}
            onInspectProduct={setInspectedProduct}
          />

          <Suspense fallback={null}>
            <AboutSection />
          </Suspense>
        </main>

        <Footer onOpenOwnerPortal={handleOpenOwnerPortal} />
      </div>

      {inspectedProduct && (
        <Suspense fallback={null}>
          <ProductSpecModal
            product={inspectedProduct}
            onClose={handleCloseModal}
            onSaveToArchive={handleSaveToArchive}
          />
        </Suspense>
      )}

      {drawerOpen && (
        <Suspense fallback={null}>
          <ArchiveDrawer
            open={drawerOpen}
            items={savedArchive}
            onClose={handleCloseDrawer}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onOrderComplete={handleOrderComplete}
          />
        </Suspense>
      )}

      {ownerPortalOpen && (
        <Suspense fallback={null}>
          <OwnerPortalModal
            open={ownerPortalOpen}
            onClose={handleCloseOwnerPortal}
            onCatalogueChanged={reloadCatalogue}
          />
        </Suspense>
      )}
    </div>
  );
}
