import { useCallback, useEffect, useState } from 'react';
import { LogOut, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import {
  AdminProductPayload,
  AuthStatusResponse,
  createAdminProduct,
  deleteAdminProduct,
  EmailDiagnostics,
  EmailSendResult,
  fetchAdminOrders,
  fetchAdminProducts,
  fetchAuthStatus,
  fetchEmailDiagnostics,
  loginOwnerAccount,
  logoutOwnerAccount,
  OrderRecord,
  retryOrderEmail,
  setupOwnerAccount,
  triggerDiagnosticEmail,
  updateAdminProduct,
  uploadAdminImage,
} from '../../data/api';
import {
  ArchiveProduct,
  formatPriceInr,
  getAvailableProductImageViews,
  normalizeProductImages,
  ProductCategory,
  ProductImageViewKey,
} from '../../data/collection';
import { StudioImage } from '../ui/StudioImage';

interface OwnerPortalModalProps {
  open: boolean;
  onClose: () => void;
  onCatalogueChanged: () => void;
}

type PortalTab = 'catalogue' | 'orders' | 'email';

const AVAILABLE_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;

const IMAGE_VIEW_SLOTS: ReadonlyArray<{
  key: ProductImageViewKey;
  label: string;
  required: boolean;
  helper: string;
}> = [
  {
    key: 'front',
    label: 'Front View',
    required: true,
    helper: 'Primary studio plate (required)',
  },
  {
    key: 'back',
    label: 'Back View',
    required: false,
    helper: 'Optional rear garment study',
  },
  {
    key: 'side',
    label: 'Side View',
    required: false,
    helper: 'Optional profile silhouette',
  },
];

const EMPTY_FORM: AdminProductPayload = {
  name: '',
  category: 'outerwear',
  categoryLabel: 'Heavyweight Fleece',
  edition: 'Chapter I · Drop',
  priceInr: 1299,
  fabricWeightGsm: 480,
  composition: '100% Combed Ring-Spun Cotton',
  weaveStructure: 'High-Density French Terry',
  silhouetteNote: '',
  imageSrc: '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
  images: {
    front: '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
    back: null,
    side: null,
  },
  imageAlt: '',
  sizes: ['S', 'M', 'L', 'XL'],
  status: 'Available',
  stockCount: 15,
  isFeatured: false,
};

export default function OwnerPortalModal({
  open,
  onClose,
  onCatalogueChanged,
}: OwnerPortalModalProps) {
  // Keep Bearer session token strictly in React memory — never in localStorage
  const [token, setToken] = useState<string | null>(null);
  const [ownerEmail, setOwnerEmail] = useState<string>('');
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authEmailInput, setAuthEmailInput] = useState('');
  const [authPasswordInput, setAuthPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<PortalTab>('catalogue');
  const [products, setProducts] = useState<ArchiveProduct[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [emailDiag, setEmailDiag] = useState<EmailDiagnostics | null>(null);
  const [emailTestResult, setEmailTestResult] =
    useState<EmailSendResult | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalNotice, setPortalNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<AdminProductPayload>(EMPTY_FORM);
  const [uploadingView, setUploadingView] =
    useState<ProductImageViewKey | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const refreshAllOwnerData = useCallback(async (activeToken: string) => {
    setLoadingData(true);
    setPortalError(null);
    try {
      const [prods, ords, diag] = await Promise.all([
        fetchAdminProducts(activeToken),
        fetchAdminOrders(activeToken),
        fetchEmailDiagnostics(activeToken),
      ]);
      setProducts(prods);
      setOrders(ords);
      setEmailDiag(diag);
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'Failed to load owner data.',
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    fetchAuthStatus()
      .then((status) => setAuthStatus(status))
      .catch(() => {
        setAuthError('Unable to verify server authentication status.');
      });
  }, [open]);

  useEffect(() => {
    if (open && token) {
      refreshAllOwnerData(token);
    }
  }, [open, token, refreshAllOwnerData]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const session = authStatus?.needsSetup
        ? await setupOwnerAccount(authEmailInput, authPasswordInput)
        : await loginOwnerAccount(authEmailInput, authPasswordInput);

      setToken(session.token);
      setOwnerEmail(session.email);
      setAuthPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await logoutOwnerAccount(token).catch(() => {});
    }
    setToken(null);
    setOwnerEmail('');
    setProducts([]);
    setOrders([]);
    setEditorOpen(false);
  };

  const openCreateForm = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      images: { ...EMPTY_FORM.images },
      sizes: [...EMPTY_FORM.sizes],
    });
    setEditorOpen(true);
    setPortalError(null);
    setPortalNotice(null);
  };

  const openEditForm = (product: ArchiveProduct) => {
    const normalizedImages = normalizeProductImages(product);
    setEditingId(product.id);
    setForm({
      name: product.name,
      category: product.category,
      categoryLabel: product.categoryLabel,
      edition: product.edition,
      priceInr: product.priceInr,
      fabricWeightGsm: product.fabricWeightGsm,
      composition: product.composition,
      weaveStructure: product.weaveStructure,
      silhouetteNote: product.silhouetteNote,
      imageSrc: normalizedImages.front,
      images: normalizedImages,
      imageAlt: product.imageAlt,
      sizes: [...product.sizes],
      status:
        (product.status as AdminProductPayload['status']) || 'Available',
      stockCount: product.stockCount ?? 15,
      isFeatured: Boolean(product.isFeatured),
    });
    setEditorOpen(true);
    setPortalError(null);
    setPortalNotice(null);
  };

  const setViewImageValue = (
    viewKey: ProductImageViewKey,
    value: string | null,
  ) => {
    setForm((prev) => {
      const nextImages = {
        ...prev.images,
        [viewKey]: viewKey === 'front' ? value ?? '' : value && value.trim() ? value : null,
      };
      return {
        ...prev,
        imageSrc: nextImages.front,
        images: nextImages,
      };
    });
  };

  const handleImageFileSelected = async (
    viewKey: ProductImageViewKey,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;
    if (file.size > 5 * 1024 * 1024) {
      setPortalError('Image exceeds 5 MB limit.');
      return;
    }

    setUploadingView(viewKey);
    setPortalError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });

      const result = await uploadAdminImage(token, dataUrl);
      setForm((prev) => {
        const nextImages = {
          ...prev.images,
          [viewKey]: result.url,
        };
        return {
          ...prev,
          imageSrc: nextImages.front,
          images: nextImages,
          imageAlt:
            prev.imageAlt || `${prev.name || 'NYKTERIA garment'} studio photograph`,
        };
      });
      setPortalNotice(
        `Uploaded ${viewKey} view (${Math.round(result.sizeBytes / 1024)} KB).`,
      );
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'Image upload failed.',
      );
    } finally {
      setUploadingView(null);
    }
  };

  const handleSaveProduct = async (
    overrideStatus?: AdminProductPayload['status'],
  ) => {
    if (!token) return;
    setSavingProduct(true);
    setPortalError(null);
    setPortalNotice(null);

    const normalizedImages = normalizeProductImages(form);
    const payload: AdminProductPayload = {
      ...form,
      imageSrc: normalizedImages.front,
      images: normalizedImages,
      status: overrideStatus ?? form.status,
      imageAlt:
        form.imageAlt.trim() || `${form.name} in NYKTERIA studio lighting`,
    };

    try {
      if (editingId) {
        await updateAdminProduct(token, editingId, payload);
        setPortalNotice(`Updated "${payload.name}" (${payload.status}).`);
      } else {
        await createAdminProduct(token, payload);
        setPortalNotice(`Created "${payload.name}" (${payload.status}).`);
      }
      setEditorOpen(false);
      await refreshAllOwnerData(token);
      onCatalogueChanged();
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'Failed to save product.',
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickStatusSwitch = async (
    product: ArchiveProduct,
    nextStatus: 'Available' | 'Coming Soon',
  ) => {
    if (!token) return;
    setPortalError(null);
    const normalizedImages = normalizeProductImages(product);
    try {
      await updateAdminProduct(token, product.id, {
        name: product.name,
        category: product.category,
        categoryLabel: product.categoryLabel,
        edition: product.edition,
        priceInr: product.priceInr,
        fabricWeightGsm: product.fabricWeightGsm,
        composition: product.composition,
        weaveStructure: product.weaveStructure,
        silhouetteNote: product.silhouetteNote,
        imageSrc: normalizedImages.front,
        images: normalizedImages,
        imageAlt: product.imageAlt,
        sizes: [...product.sizes],
        status: nextStatus,
        stockCount: product.stockCount ?? 15,
        isFeatured: Boolean(product.isFeatured),
      });
      setPortalNotice(`"${product.name}" is now marked ${nextStatus}.`);
      await refreshAllOwnerData(token);
      onCatalogueChanged();
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'Failed to update status.',
      );
    }
  };

  const handleConfirmDelete = async (id: string, name: string) => {
    if (!token) return;
    setPortalError(null);
    try {
      await deleteAdminProduct(token, id);
      setPendingDeleteId(null);
      setPortalNotice(`Deleted "${name}". Existing order records remain intact.`);
      await refreshAllOwnerData(token);
      onCatalogueChanged();
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'Failed to delete product.',
      );
    }
  };

  const handleRetryEmail = async (orderId: string) => {
    if (!token) return;
    setPortalError(null);
    try {
      const res = await retryOrderEmail(token, orderId);
      setPortalNotice(res.emailNotification.message);
      await refreshAllOwnerData(token);
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'Failed to retry email.',
      );
    }
  };

  const handleSendTestEmail = async () => {
    if (!token) return;
    setEmailTestResult(null);
    setPortalError(null);
    try {
      const result = await triggerDiagnosticEmail(token);
      setEmailTestResult(result);
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'Email diagnostic failed.',
      );
    }
  };

  const toggleSize = (size: string) => {
    setForm((prev) => {
      const exists = prev.sizes.includes(size);
      const next = exists
        ? prev.sizes.filter((s) => s !== size)
        : [...prev.sizes, size];
      return { ...prev, sizes: next };
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-portal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-2 sm:p-6"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col border border-white/15 bg-[#0b0b0c]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4 sm:px-6">
          <div>
            <p className="font-mono text-[10px] tracking-[0.2em] text-[#71717a] uppercase">
              Private Administration
            </p>
            <h2
              id="owner-portal-title"
              className="mt-0.5 font-display text-2xl font-medium text-[#f5f5f4]"
            >
              NYKTERIA Owner Studio
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {token && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[40px] items-center gap-1.5 border border-white/15 px-3 py-1.5 font-mono text-[11px] text-[#a1a1aa] uppercase transition-colors hover:border-[#f5f5f4] hover:text-[#f5f5f4]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close owner studio"
              className="inline-flex h-10 w-10 items-center justify-center border border-white/15 text-[#f5f5f4] transition-colors hover:border-[#f5f5f4]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Unauthenticated Gate */}
        {!token ? (
          <div className="overflow-y-auto p-6 sm:p-10">
            <div className="mx-auto max-w-md border border-white/10 bg-[#050505] p-6 sm:p-8">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[#a1a1aa] uppercase">
                {authStatus?.needsSetup
                  ? 'Initial Studio Claim'
                  : 'Owner Authentication'}
              </p>
              <h3 className="mt-2 font-display text-2xl text-[#f5f5f4]">
                {authStatus?.needsSetup
                  ? 'Configure Owner Credentials'
                  : 'Sign In to Manage Catalogue'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#71717a]">
                {authStatus?.needsSetup
                  ? 'Claim this installation by setting the private owner email and password (minimum 8 characters), or configure OWNER_PORTAL_PASSCODE on the server.'
                  : authStatus?.envPasscodeConfigured
                    ? 'Server OWNER_PORTAL_PASSCODE is active. Enter your passcode to unlock the studio.'
                    : 'Enter your private owner email and password to manage releases, orders, and dispatch settings.'}
              </p>

              <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
                {!authStatus?.envPasscodeConfigured && (
                  <div>
                    <label
                      htmlFor="owner-email"
                      className="block font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase"
                    >
                      Owner Email
                    </label>
                    <input
                      id="owner-email"
                      type="email"
                      required={!authStatus?.envPasscodeConfigured}
                      value={authEmailInput}
                      onChange={(e) => setAuthEmailInput(e.target.value)}
                      placeholder="owner@nykteria.com"
                      className="mt-1.5 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#52525b] focus:border-[#f5f5f4] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="owner-password"
                    className="block font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase"
                  >
                    {authStatus?.envPasscodeConfigured
                      ? 'Owner Passcode'
                      : 'Password'}
                  </label>
                  <input
                    id="owner-password"
                    type="password"
                    required
                    minLength={authStatus?.needsSetup ? 8 : 1}
                    value={authPasswordInput}
                    onChange={(e) => setAuthPasswordInput(e.target.value)}
                    placeholder="••••••••••••"
                    className="mt-1.5 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#52525b] focus:border-[#f5f5f4] focus:outline-none"
                  />
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="border border-red-400/40 bg-red-950/30 p-3 text-xs text-red-200"
                  >
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[44px] w-full bg-[#f5f5f4] px-5 py-3 text-xs font-semibold tracking-[0.14em] text-[#050505] uppercase transition-colors hover:bg-[#d4d4d8] disabled:opacity-50"
                >
                  {authBusy
                    ? 'Verifying...'
                    : authStatus?.needsSetup
                      ? 'Claim Owner Studio'
                      : 'Unlock Owner Studio'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#050505] px-4 py-2.5 sm:px-6">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['catalogue', `Catalogue (${products.length})`],
                    ['orders', `Orders (${orders.length})`],
                    ['email', 'Email Dispatch'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`min-h-[38px] border px-3 py-1.5 font-mono text-[11px] uppercase transition-colors ${
                      tab === key
                        ? 'border-[#f5f5f4] bg-[#f5f5f4] text-[#050505]'
                        : 'border-white/15 bg-[#0b0b0c] text-[#a1a1aa] hover:text-[#f5f5f4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <span className="hidden font-mono text-[11px] text-[#71717a] sm:inline">
                  Signed in: {ownerEmail}
                </span>
                <button
                  type="button"
                  onClick={() => refreshAllOwnerData(token)}
                  aria-label="Refresh owner portal data"
                  className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-[#a1a1aa] hover:border-[#f5f5f4] hover:text-[#f5f5f4]"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {portalError && (
                <div
                  role="alert"
                  className="mb-4 border border-red-400/40 bg-red-950/30 p-3 text-xs text-red-200"
                >
                  {portalError}
                </div>
              )}
              {portalNotice && (
                <div className="mb-4 border border-white/20 bg-[#141416] p-3 text-xs text-[#f5f5f4]">
                  {portalNotice}
                </div>
              )}

              {/* CATALOGUE TAB */}
              {tab === 'catalogue' && (
                <div>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl text-[#f5f5f4]">
                        Garment Releases & Status
                      </h3>
                      <p className="text-xs text-[#71717a]">
                        Changes sync immediately to the live NYKTERIA storefront.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="owner-new-product-btn"
                      onClick={openCreateForm}
                      className="inline-flex min-h-[40px] items-center gap-1.5 bg-[#f5f5f4] px-4 py-2 text-xs font-semibold tracking-[0.12em] text-[#050505] uppercase hover:bg-[#d4d4d8]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Product</span>
                    </button>
                  </div>

                  {editorOpen && (
                    <div className="mb-6 border border-white/20 bg-[#050505] p-4 sm:p-6">
                      <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                        <h4 className="font-display text-xl text-[#f5f5f4]">
                          {editingId ? 'Edit Product' : 'New Product Release'}
                        </h4>
                        <button
                          type="button"
                          onClick={() => setEditorOpen(false)}
                          className="font-mono text-[11px] text-[#71717a] uppercase hover:text-[#f5f5f4]"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                            Product Name
                          </label>
                          <input
                            type="text"
                            value={form.name}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, name: e.target.value }))
                            }
                            placeholder="NYKTERIA Heavyweight Shell"
                            className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 text-sm text-[#f5f5f4]"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                              Price (₹)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={form.priceInr}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  priceInr: Number(e.target.value) || 0,
                                }))
                              }
                              className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 font-mono text-sm text-[#f5f5f4]"
                            />
                          </div>
                          <div>
                            <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                              Status
                            </label>
                            <select
                              value={form.status}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  status: e.target
                                    .value as AdminProductPayload['status'],
                                }))
                              }
                              className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 text-sm text-[#f5f5f4]"
                            >
                              <option value="Available">Available</option>
                              <option value="Coming Soon">Coming Soon</option>
                              <option value="Draft">Draft</option>
                              <option value="Archived">Archived</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                            Category
                          </label>
                          <select
                            value={form.category}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                category: e.target.value as Exclude<
                                  ProductCategory,
                                  'all'
                                >,
                              }))
                            }
                            className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 text-sm text-[#f5f5f4]"
                          >
                            <option value="tops">Tops / Jersey</option>
                            <option value="outerwear">Outerwear / Fleece</option>
                            <option value="bottoms">Bottoms / Trousers</option>
                            <option value="accessories">Accessories</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                              Fabric Weight (GSM)
                            </label>
                            <input
                              type="number"
                              min={80}
                              max={1200}
                              value={form.fabricWeightGsm}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  fabricWeightGsm:
                                    Number(e.target.value) || 320,
                                }))
                              }
                              className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 font-mono text-sm text-[#f5f5f4]"
                            />
                          </div>
                          <div>
                            <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                              Stock Count
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={form.stockCount}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  stockCount: Number(e.target.value) || 0,
                                }))
                              }
                              className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 font-mono text-sm text-[#f5f5f4]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                            Category Label
                          </label>
                          <input
                            type="text"
                            value={form.categoryLabel}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                categoryLabel: e.target.value,
                              }))
                            }
                            className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 text-sm text-[#f5f5f4]"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                            Edition Label
                          </label>
                          <input
                            type="text"
                            value={form.edition}
                            onChange={(e) =>
                              setForm((p) => ({ ...p, edition: e.target.value }))
                            }
                            className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 text-sm text-[#f5f5f4]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                            Description
                          </label>
                          <textarea
                            rows={2}
                            value={form.silhouetteNote}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                silhouetteNote: e.target.value,
                              }))
                            }
                            placeholder="Detailed silhouette, textile density, and construction notes..."
                            className="mt-1 w-full border border-white/15 bg-[#0b0b0c] px-3 py-2 text-sm text-[#f5f5f4]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <span className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                            Available Sizes
                          </span>
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {AVAILABLE_SIZES.map((sz) => {
                              const active = form.sizes.includes(sz);
                              return (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() => toggleSize(sz)}
                                  className={`min-h-[36px] min-w-[46px] border px-2 font-mono text-xs ${
                                    active
                                      ? 'border-[#f5f5f4] bg-[#f5f5f4] text-[#050505]'
                                      : 'border-white/15 bg-[#0b0b0c] text-[#a1a1aa]'
                                  }`}
                                >
                                  {sz}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <span className="block font-mono text-[11px] text-[#a1a1aa] uppercase">
                            Garment Photographs — Front, Back &amp; Side (JPEG / PNG / WebP up to 5 MB)
                          </span>
                          <p className="mt-1 text-[11px] text-[#71717a]">
                            Front View is primary. Uploading or removing Back or Side leaves other views intact.
                          </p>

                          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                            {IMAGE_VIEW_SLOTS.map((slot) => {
                              const currentVal =
                                slot.key === 'front'
                                  ? form.images.front
                                  : form.images[slot.key] ?? '';
                              const isBusy = uploadingView === slot.key;

                              return (
                                <div
                                  key={slot.key}
                                  data-testid={`owner-view-panel-${slot.key}`}
                                  className="flex flex-col justify-between border border-white/15 bg-[#0b0b0c] p-3"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-mono text-[11px] font-medium text-[#f5f5f4] uppercase">
                                        {slot.label}
                                      </span>
                                      {!slot.required && currentVal && (
                                        <button
                                          type="button"
                                          data-testid={`owner-remove-${slot.key}`}
                                          onClick={() =>
                                            setViewImageValue(slot.key, null)
                                          }
                                          className="font-mono text-[10px] text-[#a1a1aa] uppercase hover:text-red-300"
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-[10px] text-[#71717a]">
                                      {slot.helper}
                                    </p>

                                    <div className="mt-2.5 aspect-[4/3] w-full overflow-hidden border border-white/10 bg-[#141416]">
                                      {currentVal ? (
                                        <StudioImage
                                          src={currentVal}
                                          alt={`${form.name || 'Garment'} ${slot.label}`}
                                          titleFallback={slot.label}
                                        />
                                      ) : (
                                        <div className="flex h-full w-full items-center justify-center p-3 text-center font-mono text-[10px] text-[#52525b] uppercase">
                                          Not Uploaded
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="mt-2.5 space-y-2">
                                    <label className="flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 border border-white/20 bg-[#050505] px-2.5 py-1.5 font-mono text-[10px] text-[#f5f5f4] uppercase hover:border-[#f5f5f4]">
                                      <Upload
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        {isBusy
                                          ? 'Uploading...'
                                          : currentVal
                                            ? `Replace ${slot.key}`
                                            : `Upload ${slot.key}`}
                                      </span>
                                      <input
                                        type="file"
                                        data-testid={`owner-upload-input-${slot.key}`}
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(e) =>
                                          handleImageFileSelected(slot.key, e)
                                        }
                                        className="hidden"
                                      />
                                    </label>

                                    <input
                                      type="text"
                                      data-testid={`owner-url-input-${slot.key}`}
                                      value={currentVal}
                                      onChange={(e) =>
                                        setViewImageValue(
                                          slot.key,
                                          e.target.value,
                                        )
                                      }
                                      placeholder={
                                        slot.required
                                          ? '/uploads/... or /src/assets/images/...'
                                          : `Optional ${slot.key} path/URL`
                                      }
                                      className="w-full border border-white/10 bg-[#050505] px-2 py-1 font-mono text-[10px] text-[#a1a1aa]"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-[#a1a1aa] sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={form.isFeatured}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                isFeatured: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 accent-[#f5f5f4]"
                          />
                          <span>
                            Set as Featured Release (displays in Featured & 3D
                            Studio Reveal)
                          </span>
                        </label>
                      </div>

                      <div className="mt-5 flex flex-wrap justify-end gap-2.5 border-t border-white/10 pt-4">
                        <button
                          type="button"
                          disabled={savingProduct || uploadingView !== null}
                          onClick={() => handleSaveProduct('Draft')}
                          className="min-h-[40px] border border-white/20 px-4 py-2 font-mono text-xs text-[#f5f5f4] uppercase hover:border-[#f5f5f4]"
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          data-testid="owner-save-product-btn"
                          disabled={savingProduct || uploadingView !== null}
                          onClick={() => handleSaveProduct()}
                          className="min-h-[40px] bg-[#f5f5f4] px-5 py-2 font-mono text-xs font-semibold text-[#050505] uppercase hover:bg-[#d4d4d8]"
                        >
                          {savingProduct
                            ? 'Saving...'
                            : editingId
                              ? 'Save Changes'
                              : 'Save Product'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Product List */}
                  <div className="divide-y divide-white/10 border border-white/10 bg-[#050505]">
                    {products.map((prod) => {
                      const viewCount = getAvailableProductImageViews(prod).length;
                      return (
                        <div
                          key={prod.id}
                          data-testid={`owner-product-${prod.id}`}
                          className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="flex items-center gap-4">
                            <div className="h-16 w-20 shrink-0 overflow-hidden border border-white/10 bg-[#141416]">
                              <StudioImage
                                src={prod.imageSrc}
                                alt={prod.imageAlt}
                                titleFallback={prod.name}
                              />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tracking-[0.12em] uppercase">
                                <span className="text-[#f5f5f4]">
                                  {prod.status}
                                </span>
                                {prod.isFeatured && (
                                  <>
                                    <span className="text-[#52525b]" aria-hidden="true">·</span>
                                    <span className="text-[#d4d4d8]">
                                      Featured
                                    </span>
                                  </>
                                )}
                                <span className="text-[#52525b]" aria-hidden="true">·</span>
                                <span className="text-[#a1a1aa]">
                                  {viewCount} {viewCount === 1 ? 'View' : 'Views'}
                                </span>
                                <span className="text-[#52525b]" aria-hidden="true">·</span>
                                <span className="text-xs text-[#f5f5f4] tabular-nums">
                                  {formatPriceInr(prod.priceInr)}
                                </span>
                              </div>
                              <h4 className="mt-1 font-display text-lg text-[#f5f5f4]">
                                {prod.name}
                              </h4>
                              <p className="font-mono text-[11px] text-[#71717a]">
                                {prod.categoryLabel} · {prod.fabricWeightGsm} GSM ·
                                Stock: {prod.stockCount ?? 0}
                              </p>
                            </div>
                          </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickStatusSwitch(
                                prod,
                                prod.status === 'Coming Soon'
                                  ? 'Available'
                                  : 'Coming Soon',
                              )
                            }
                            className="min-h-[36px] border border-white/15 px-3 py-1.5 font-mono text-[11px] text-[#a1a1aa] uppercase hover:border-[#f5f5f4] hover:text-[#f5f5f4]"
                          >
                            {prod.status === 'Coming Soon'
                              ? 'Mark Available'
                              : 'Mark Coming Soon'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditForm(prod)}
                            className="min-h-[36px] border border-white/15 px-3 py-1.5 font-mono text-[11px] text-[#f5f5f4] uppercase hover:border-[#f5f5f4]"
                          >
                            Edit
                          </button>

                          {pendingDeleteId === prod.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleConfirmDelete(prod.id, prod.name)
                                }
                                className="min-h-[36px] border border-red-400/50 bg-red-950/50 px-3 py-1.5 font-mono text-[11px] text-red-100 uppercase hover:bg-red-900/60"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(null)}
                                className="min-h-[36px] border border-white/15 px-2.5 py-1.5 font-mono text-[11px] text-[#a1a1aa] uppercase"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(prod.id)}
                              aria-label={`Delete ${prod.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-[#71717a] hover:border-red-400/50 hover:text-red-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ORDERS TAB */}
              {tab === 'orders' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display text-xl text-[#f5f5f4]">
                      Customer Orders & Dispatch Log
                    </h3>
                    <p className="text-xs text-[#71717a]">
                      Historical order items remain preserved even if products are
                      edited or deleted later.
                    </p>
                  </div>

                  {orders.length === 0 ? (
                    <div className="border border-white/10 bg-[#050505] p-8 text-center text-sm text-[#71717a]">
                      No orders have been placed yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {orders.map((order) => (
                        <div
                          key={order.id}
                          data-testid={`owner-order-${order.id}`}
                          className="border border-white/15 bg-[#050505] p-4 sm:p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tracking-[0.12em] uppercase">
                              <span className="text-sm font-medium text-[#f5f5f4]">
                                {order.id}
                              </span>
                              {order.isTestOrder && (
                                <>
                                  <span className="text-[#52525b]" aria-hidden="true">·</span>
                                  <span className="text-[#f5f5f4]">
                                    TEST ORDER
                                  </span>
                                </>
                              )}
                              <span className="text-[#52525b]" aria-hidden="true">·</span>
                              <span className="text-[#a1a1aa]">
                                {order.paymentStatus}
                              </span>
                            </div>
                            <span className="font-mono text-base font-medium text-[#f5f5f4] tabular-nums">
                              {formatPriceInr(order.totalInr)}
                            </span>
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                            <div>
                              <p className="text-[#f5f5f4]">
                                {order.customerName} · {order.customerPhone}
                              </p>
                              <p className="text-[#a1a1aa]">
                                {order.customerEmail}
                              </p>
                              <p className="mt-1 text-[#71717a]">
                                {order.deliveryAddress}
                              </p>
                            </div>
                            <div className="sm:text-right">
                              <p className="font-mono text-[11px] text-[#a1a1aa] uppercase">
                                Email Dispatch: {order.emailStatus}
                              </p>
                              {order.emailProviderId && (
                                <p className="font-mono text-[11px] text-[#71717a]">
                                  Resend ID: {order.emailProviderId}
                                </p>
                              )}
                              {order.emailError && (
                                <p className="mt-1 text-[11px] text-amber-300/90">
                                  {order.emailError}
                                </p>
                              )}
                              {order.emailStatus !== 'sent' && (
                                <button
                                  type="button"
                                  onClick={() => handleRetryEmail(order.id)}
                                  className="mt-2 min-h-[34px] border border-white/20 px-3 py-1 font-mono text-[10px] text-[#f5f5f4] uppercase hover:border-[#f5f5f4]"
                                >
                                  Retry Owner Email
                                </button>
                              )}
                            </div>
                          </div>

                          <ul className="mt-3 divide-y divide-white/10 border-t border-white/10 pt-2 text-xs">
                            {order.items.map((item) => (
                              <li
                                key={item.id}
                                className="flex justify-between py-1.5 text-[#d4d4d8]"
                              >
                                <span>
                                  {item.productName} · Size {item.selectedSize} ×{' '}
                                  {item.quantity}
                                </span>
                                <span className="font-mono tabular-nums">
                                  {formatPriceInr(item.lineTotalInr)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* EMAIL DISPATCH TAB */}
              {tab === 'email' && (
                <div className="space-y-5">
                  <div className="border border-white/15 bg-[#050505] p-5">
                    <h3 className="font-display text-xl text-[#f5f5f4]">
                      Resend Server Configuration Status
                    </h3>
                    <p className="mt-1 text-xs text-[#71717a]">
                      API keys and recipient addresses are read strictly from
                      server environment variables.
                    </p>

                    {emailDiag && (
                      <dl className="mt-4 divide-y divide-white/10 border-t border-b border-white/10 text-xs">
                        <div className="flex justify-between py-2.5">
                          <dt className="text-[#71717a]">RESEND_API_KEY</dt>
                          <dd className="font-mono text-[#f5f5f4] uppercase">
                            {emailDiag.apiKeyConfigured
                              ? 'Configured'
                              : 'Missing on Server'}
                          </dd>
                        </div>
                        <div className="flex justify-between py-2.5">
                          <dt className="text-[#71717a]">
                            OWNER_NOTIFICATION_EMAIL
                          </dt>
                          <dd className="font-mono text-[#f5f5f4] uppercase">
                            {emailDiag.recipientConfigured
                              ? 'Configured'
                              : 'Missing on Server'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4 py-2.5">
                          <dt className="text-[#71717a]">Sender Address</dt>
                          <dd className="text-right font-mono text-[#d4d4d8]">
                            {emailDiag.fromAddress}
                            {!emailDiag.usingCustomDomain && ' (Resend Default)'}
                          </dd>
                        </div>
                      </dl>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        data-testid="send-test-email-btn"
                        onClick={handleSendTestEmail}
                        className="min-h-[40px] bg-[#f5f5f4] px-4 py-2 font-mono text-xs font-semibold text-[#050505] uppercase hover:bg-[#d4d4d8]"
                      >
                        Send Test Notification Email
                      </button>
                    </div>

                    {emailTestResult && (
                      <div className="mt-4 border border-white/15 bg-[#0b0b0c] p-3.5 text-xs">
                        <p className="font-mono text-[#f5f5f4] uppercase">
                          Result: {emailTestResult.status}
                        </p>
                        <p className="mt-1 text-[#a1a1aa]">
                          {emailTestResult.message}
                        </p>
                        {emailTestResult.error && (
                          <p className="mt-1 font-mono text-[11px] text-amber-300/90">
                            {emailTestResult.error}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
