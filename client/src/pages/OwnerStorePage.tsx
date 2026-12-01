import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  ShoppingBag,
  Package,
  ClipboardList,
  Settings,
  BarChart3,
  Plus,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  XCircle,
  Truck,
  Store,
  AlertTriangle,
  Loader2,
  RefreshCw,
  ArrowUpDown,
  X,
  ExternalLink,
  Coffee,
  DollarSign,
  TrendingUp,
  Upload,
  Image as ImageIcon,
  Star,
  ArrowLeft,
  ArrowRight,
  Layers,
  Scale,
  Navigation,
  Clock,
  RotateCcw,
  KeyRound,
  Shield,
  MapPin,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { ownerService } from '@/services/ownerService';
import { storeService } from '@/services/storeService';
import {
  CafeProduct,
  CafeProductCategory,
  CafeOrder,
  CafeOrderStatus,
  CafeStoreSettings,
  CafeStoreAnalytics,
  CafeInventoryTransaction,
  InventoryTransactionType,
  ProductStatus,
  CafePickupWindow,
  CafeDeliveryZone,
} from '@/types/store';
import toast from 'react-hot-toast';

type StoreTab = 'orders' | 'products' | 'inventory' | 'settings' | 'analytics';

export default function OwnerStorePage() {
  const { id: routeCafeId } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const queryCafeId = searchParams.get('cafeId');
  const queryTab = searchParams.get('tab') as StoreTab | null;

  const [cafes, setCafes] = useState<any[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState<string>(routeCafeId || queryCafeId || '');
  const [loadingCafes, setLoadingCafes] = useState(true);
  const [activeTab, setActiveTab] = useState<StoreTab>(
    queryTab && ['orders', 'products', 'inventory', 'settings', 'analytics'].includes(queryTab)
      ? queryTab
      : 'orders'
  );

  // Orders state
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<CafeOrderStatus | ''>('');
  const [pendingPaymentCount, setPendingPaymentCount] = useState(0);
  const [pendingFulfillmentCount, setPendingFulfillmentCount] = useState(0);

  // Order Action Modals
  const [shippingModalOrder, setShippingModalOrder] = useState<CafeOrder | null>(null);
  const [trackingCarrier, setTrackingCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [fulfillmentNotes, setFulfillmentNotes] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const [verifyModalOrder, setVerifyModalOrder] = useState<CafeOrder | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');

  // Products state
  const [products, setProducts] = useState<CafeProduct[]>([]);
  const [categories, setCategories] = useState<CafeProductCategory[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CafeProduct | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);

  // Product Form fields
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pName, setPName] = useState('');
  const [pShortDesc, setPShortDesc] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategoryId, setPCategoryId] = useState('');
  const [pPrice, setPPrice] = useState<number>(350);
  const [pCompareAt, setPCompareAt] = useState<string>('');
  const [pStockQuantity, setPStockQuantity] = useState<number>(20);
  const [pLowStock, setPLowStock] = useState<number>(5);
  const [pTrackInventory, setPTrackInventory] = useState<boolean>(true);
  const [pWeight, setPWeight] = useState<string>('');
  const [pDimensions, setPDimensions] = useState<string>('');
  const [pStatus, setPStatus] = useState<ProductStatus>('PUBLISHED');
  const [pFeatured, setPFeatured] = useState(false);
  const [pRequiresShipping, setPRequiresShipping] = useState(true);
  const [pAvailableForPickup, setPAvailableForPickup] = useState(true);
  const [pImages, setPImages] = useState<
    Array<{ id?: string; url: string; altText: string; isCover: boolean }>
  >([]);
  const [pImageUrlInput, setPImageUrlInput] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [pVariants, setPVariants] = useState<
    Array<{
      id?: string;
      name: string;
      sku: string;
      price: number;
      compareAtPrice: string;
      stockQuantity: number;
      active: boolean;
    }>
  >([]);
  const [savingProduct, setSavingProduct] = useState(false);

  // Quick category modal
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  // Inventory state
  const [transactions, setTransactions] = useState<CafeInventoryTransaction[]>([]);
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [adjustModalProduct, setAdjustModalProduct] = useState<CafeProduct | null>(null);
  const [adjVariantId, setAdjVariantId] = useState('');
  const [adjType, setAdjType] = useState<InventoryTransactionType>('STOCK_RECEIVED');
  const [adjChange, setAdjChange] = useState<number>(10);
  const [adjReason, setAdjReason] = useState('');
  const [adjNotes, setAdjNotes] = useState('');
  const [savingAdjustment, setSavingAdjustment] = useState(false);

  // Settings state
  const [settings, setSettings] = useState<CafeStoreSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [clearWebhookSecret, setClearWebhookSecret] = useState(false);

  // Stage 46: Pickup windows & Delivery zones state
  const [pickupWindows, setPickupWindows] = useState<CafePickupWindow[]>([]);
  const [savingWindows, setSavingWindows] = useState(false);
  const [deliveryZones, setDeliveryZones] = useState<CafeDeliveryZone[]>([]);
  const [savingZone, setSavingZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneCities, setNewZoneCities] = useState('');
  const [newZoneBarangays, setNewZoneBarangays] = useState('');
  const [newZonePostals, setNewZonePostals] = useState('');
  const [newZoneFee, setNewZoneFee] = useState<number>(65);
  const [newZoneFreeOver, setNewZoneFreeOver] = useState<string>('');
  const [newZoneMinOrder, setNewZoneMinOrder] = useState<string>('');
  const [newZoneMaxRadius, setNewZoneMaxRadius] = useState<string>('');
  const [newZoneEstMinutes, setNewZoneEstMinutes] = useState<string>('45');

  // Analytics state
  const [analytics, setAnalytics] = useState<CafeStoreAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  useEffect(() => {
    loadOwnerCafes();
  }, []);

  useEffect(() => {
    if (!selectedCafeId) return;
    loadCategories();
    if (activeTab === 'orders') loadOrders();
    if (activeTab === 'products') loadProducts();
    if (activeTab === 'inventory') {
      loadProducts();
      loadInventory();
    }
    if (activeTab === 'settings') {
      loadSettings();
      loadPickupWindowsAndZones();
    }
    if (activeTab === 'analytics') loadAnalytics();
  }, [selectedCafeId, activeTab]);

  useEffect(() => {
    if (selectedCafeId && activeTab === 'orders') {
      loadOrders();
    }
  }, [orderStatusFilter]);

  const loadOwnerCafes = async () => {
    setLoadingCafes(true);
    try {
      const res = await ownerService.getCafes();
      const list = res.data || [];
      setCafes(list);
      if (list.length > 0) {
        const preferred = routeCafeId || queryCafeId;
        const found = preferred && list.find((c: any) => c.id === preferred);
        setSelectedCafeId(found ? found.id : list[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load owned cafes');
    } finally {
      setLoadingCafes(false);
    }
  };

  const loadCategories = async () => {
    try {
      const res = await storeService.getCategories(selectedCafeId);
      if (res.success && res.data) {
        setCategories(res.data);
      }
    } catch {
      // ignore
    }
  };

  const loadOrders = async () => {
    if (!selectedCafeId) return;
    setLoadingOrders(true);
    try {
      const res = await storeService.getOwnerOrders(selectedCafeId, {
        status: orderStatusFilter || undefined,
        search: orderSearch.trim() || undefined,
      });
      if (res.success && res.data) {
        setOrders(res.data.orders);
        setPendingPaymentCount(res.data.pendingPaymentCount);
        setPendingFulfillmentCount(res.data.pendingFulfillmentCount);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load orders');
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadProducts = async () => {
    if (!selectedCafeId) return;
    setLoadingProducts(true);
    try {
      const res = await storeService.getOwnerProducts(selectedCafeId);
      if (res.success && res.data) {
        setProducts(res.data.products);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load store products');
    } finally {
      setLoadingProducts(false);
    }
  };

  const loadInventory = async () => {
    if (!selectedCafeId) return;
    setLoadingInventory(true);
    try {
      const res = await storeService.getInventoryTransactions(selectedCafeId);
      if (res.success && res.data) {
        setTransactions(res.data);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load inventory history');
    } finally {
      setLoadingInventory(false);
    }
  };

  const loadSettings = async () => {
    if (!selectedCafeId) return;
    setLoadingSettings(true);
    try {
      const res = await storeService.getOwnerSettings(selectedCafeId);
      if (res.success && res.data) {
        setSettings(res.data);
        setWebhookSecretInput('');
        setClearWebhookSecret(false);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load store settings');
    } finally {
      setLoadingSettings(false);
    }
  };

  const loadPickupWindowsAndZones = async () => {
    if (!selectedCafeId) return;
    try {
      const [winRes, zoneRes] = await Promise.all([
        storeService.getPickupWindows(selectedCafeId),
        storeService.getDeliveryZones(selectedCafeId),
      ]);
      if (winRes.success && winRes.data) setPickupWindows(winRes.data);
      if (zoneRes.success && zoneRes.data) setDeliveryZones(zoneRes.data);
    } catch {
      // ignore initial empty state
    }
  };

  const loadAnalytics = async () => {
    if (!selectedCafeId) return;
    setLoadingAnalytics(true);
    try {
      const res = await storeService.getOwnerAnalytics(selectedCafeId);
      if (res.success && res.data) {
        setAnalytics(res.data);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load store analytics');
    } finally {
      setLoadingAnalytics(false);
    }
  };

  // Order Status & Payment Handlers
  const handleStatusChange = async (
    order: CafeOrder,
    nextStatus: CafeOrderStatus,
    extra?: { trackingCarrier?: string; trackingNumber?: string; fulfillmentNotes?: string; cancelReason?: string }
  ) => {
    setUpdatingOrderId(order.id);
    try {
      await storeService.updateOrderStatus(order.id, {
        status: nextStatus,
        ...extra,
      });
      toast.success(`Order ${order.orderNumber} updated to ${nextStatus.replace(/_/g, ' ')}`);
      setShippingModalOrder(null);
      await loadOrders();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update order status');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleVerifyPayment = async (approved: boolean) => {
    if (!verifyModalOrder) return;
    setUpdatingOrderId(verifyModalOrder.id);
    try {
      await storeService.verifyOrderPayment(verifyModalOrder.id, {
        approved,
        notes: verifyNotes.trim() || undefined,
      });
      toast.success(approved ? 'Payment approved & order confirmed!' : 'Payment proof rejected');
      setVerifyModalOrder(null);
      setVerifyNotes('');
      await loadOrders();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to verify payment');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Product Modal Handlers
  const openCreateProduct = () => {
    setEditingProduct(null);
    setPName('');
    setPShortDesc('');
    setPDesc('');
    setPSku('');
    setPCategoryId(categories[0]?.id || '');
    setPPrice(350);
    setPCompareAt('');
    setPStockQuantity(20);
    setPLowStock(5);
    setPTrackInventory(true);
    setPWeight('');
    setPDimensions('');
    setPStatus('PUBLISHED');
    setPFeatured(false);
    setPRequiresShipping(true);
    setPAvailableForPickup(true);
    setPImages([]);
    setPImageUrlInput('');
    setPVariants([]);
    setShowNewCat(false);
    setNewCatName('');
    setIsProductModalOpen(true);
  };

  const openEditProduct = (prod: CafeProduct) => {
    setEditingProduct(prod);
    setPName(prod.name);
    setPShortDesc(prod.shortDescription || '');
    setPDesc(prod.description || '');
    setPSku(prod.sku || '');
    setPCategoryId(prod.categoryId || prod.category?.id || '');
    setPPrice(prod.price);
    setPCompareAt(
      prod.compareAtPrice !== null && prod.compareAtPrice !== undefined
        ? String(prod.compareAtPrice)
        : ''
    );
    setPStockQuantity(prod.stockQuantity ?? 0);
    setPLowStock(prod.lowStockThreshold ?? 5);
    setPTrackInventory(prod.trackInventory ?? true);
    setPWeight(prod.weight !== null && prod.weight !== undefined ? String(prod.weight) : '');
    setPDimensions(prod.dimensions || '');
    setPStatus(prod.status);
    setPFeatured(prod.featured);
    setPRequiresShipping(prod.requiresShipping);
    setPAvailableForPickup(prod.availableForPickup);

    const existingImages = (prod.images || [])
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((img) => ({
        id: img.id,
        url: img.imageUrl || img.url || '',
        altText: img.altText || '',
        isCover: Boolean(img.isCover),
      }))
      .filter((img) => img.url.trim().length > 0);
    if (existingImages.length > 0 && !existingImages.some((i) => i.isCover)) {
      existingImages[0].isCover = true;
    }
    setPImages(existingImages);
    setPImageUrlInput('');

    setPVariants(
      (prod.variants || [])
        .slice()
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((v) => ({
          id: v.id,
          name: v.name,
          sku: v.sku || '',
          price: Number(v.price ?? prod.price),
          compareAtPrice:
            v.compareAtPrice !== null && v.compareAtPrice !== undefined
              ? String(v.compareAtPrice)
              : '',
          stockQuantity: v.stockQuantity ?? v.inventoryQuantity ?? 0,
          active: v.active ?? true,
        }))
    );
    setShowNewCat(false);
    setNewCatName('');
    setIsProductModalOpen(true);
  };

  const isValidImageUrl = (val: string) => {
    const trimmed = val.trim();
    return (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('/')
    );
  };

  const handleUploadProductImages = async (files: FileList | null) => {
    if (!files || files.length === 0 || !selectedCafeId) return;
    const remainingSlots = Math.max(0, 10 - pImages.length);
    if (remainingSlots === 0) {
      toast.error('Maximum of 10 images per product');
      return;
    }

    const selected = Array.from(files).slice(0, remainingSlots);
    setUploadingImages(true);
    try {
      const uploaded: Array<{ url: string; altText: string }> = [];
      for (const file of selected) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          toast.error(`${file.name}: Only JPG, PNG, or WebP images are supported`);
          continue;
        }
        const res = await storeService.uploadProductImage(selectedCafeId, file, pName.trim() || undefined);
        if (res.success && res.data?.url) {
          uploaded.push({
            url: res.data.url,
            altText: res.data.altText || pName.trim() || file.name.replace(/\.[^.]+$/, ''),
          });
        }
      }

      if (uploaded.length > 0) {
        setPImages((prev) => {
          const hasCover = prev.some((img) => img.isCover);
          return [
            ...prev,
            ...uploaded.map((item, idx) => ({
              url: item.url,
              altText: item.altText,
              isCover: !hasCover && idx === 0,
            })),
          ];
        });
        toast.success(
          uploaded.length === 1 ? 'Image uploaded cleanly' : `${uploaded.length} images uploaded cleanly`
        );
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload product image');
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAddImageUrl = () => {
    const url = pImageUrlInput.trim();
    if (!url) return;
    if (!isValidImageUrl(url)) {
      toast.error('Enter a valid image URL (https://..., http://..., or /uploads/...)');
      return;
    }
    if (pImages.length >= 10) {
      toast.error('Maximum of 10 images per product');
      return;
    }
    setPImages((prev) => [
      ...prev,
      {
        url,
        altText: pName.trim() || 'Product image',
        isCover: prev.length === 0 || !prev.some((i) => i.isCover),
      },
    ]);
    setPImageUrlInput('');
  };

  const handleSetCoverImage = (idx: number) => {
    setPImages((prev) => prev.map((img, i) => ({ ...img, isCover: i === idx })));
  };

  const handleMoveImage = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= pImages.length) return;
    setPImages((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleRemoveImage = (idx: number) => {
    setPImages((prev) => {
      const remaining = prev.filter((_, i) => i !== idx);
      if (remaining.length > 0 && !remaining.some((img) => img.isCover)) {
        remaining[0] = { ...remaining[0], isCover: true };
      }
      return remaining;
    });
  };

  const handleUpdateImageAlt = (idx: number, altText: string) => {
    setPImages((prev) => prev.map((img, i) => (i === idx ? { ...img, altText } : img)));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCafeId || !pName.trim()) {
      toast.error('Product name is required');
      return;
    }

    // Include typed-but-unadded URL automatically if valid
    let workingImages = [...pImages];
    const pendingUrl = pImageUrlInput.trim();
    if (pendingUrl) {
      if (!isValidImageUrl(pendingUrl)) {
        toast.error('Please enter a valid image URL or clear the image URL field');
        return;
      }
      workingImages.push({
        url: pendingUrl,
        altText: pName.trim(),
        isCover: workingImages.length === 0 || !workingImages.some((i) => i.isCover),
      });
    }

    if (workingImages.length > 0 && !workingImages.some((i) => i.isCover)) {
      workingImages[0] = { ...workingImages[0], isCover: true };
    }

    const imagesPayload = workingImages.map((img, idx) => ({
      imageUrl: img.url.trim(),
      isCover: img.isCover,
      altText: img.altText.trim() || pName.trim(),
      sortOrder: idx,
    }));

    const validVariants = pVariants
      .filter((v) => v.name.trim())
      .map((v, idx) => ({
        ...(v.id ? { id: v.id } : {}),
        name: v.name.trim(),
        sku: v.sku.trim() || null,
        price: Number(v.price),
        compareAtPrice: v.compareAtPrice.trim() ? Number(v.compareAtPrice) : null,
        stockQuantity: Math.max(0, Math.round(Number(v.stockQuantity) || 0)),
        inventoryQuantity: Math.max(0, Math.round(Number(v.stockQuantity) || 0)),
        active: v.active,
        sortOrder: idx,
      }));

    const parsedWeight = pWeight.trim() ? Math.max(0, Math.round(Number(pWeight))) : null;
    if (pWeight.trim() && (isNaN(Number(pWeight)) || Number(pWeight) < 0)) {
      toast.error('Weight must be a valid non-negative number in grams');
      return;
    }

    setSavingProduct(true);
    try {
      if (editingProduct) {
        await storeService.updateProduct(editingProduct.id, {
          name: pName.trim(),
          shortDescription: pShortDesc.trim(),
          description: pDesc.trim(),
          sku: pSku.trim() || null,
          categoryId: pCategoryId || null,
          price: Number(pPrice),
          compareAtPrice: pCompareAt.trim() ? Number(pCompareAt) : null,
          lowStockThreshold: Math.max(0, Math.round(Number(pLowStock) || 0)),
          trackInventory: pTrackInventory,
          weight: parsedWeight,
          dimensions: pDimensions.trim() || null,
          status: pStatus,
          featured: pFeatured,
          requiresShipping: pRequiresShipping,
          availableForPickup: pAvailableForPickup,
          images: imagesPayload,
          variants: validVariants,
          ...(validVariants.length === 0
            ? { stockQuantity: Math.max(0, Math.round(Number(pStockQuantity) || 0)) }
            : {}),
        });
        toast.success('Product updated');
      } else {
        const activeVariantStock = validVariants
          .filter((v) => v.active)
          .reduce((sum, v) => sum + Number(v.stockQuantity || 0), 0);

        await storeService.createProduct(selectedCafeId, {
          name: pName.trim(),
          shortDescription: pShortDesc.trim() || undefined,
          description: pDesc.trim() || undefined,
          sku: pSku.trim() || undefined,
          categoryId: pCategoryId || undefined,
          price: Number(pPrice),
          compareAtPrice: pCompareAt.trim() ? Number(pCompareAt) : null,
          initialStock:
            validVariants.length > 0
              ? activeVariantStock
              : Math.max(0, Math.round(Number(pStockQuantity) || 0)),
          lowStockThreshold: Math.max(0, Math.round(Number(pLowStock) || 0)),
          trackInventory: pTrackInventory,
          weight: parsedWeight ?? undefined,
          dimensions: pDimensions.trim() || undefined,
          status: pStatus,
          featured: pFeatured,
          requiresShipping: pRequiresShipping,
          availableForPickup: pAvailableForPickup,
          images: imagesPayload.length > 0 ? imagesPayload : undefined,
          variants: validVariants.length > 0 ? validVariants : undefined,
        });
        toast.success('Product added to cafe store');
      }
      setIsProductModalOpen(false);
      await loadProducts();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save product');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await storeService.deleteProduct(productId);
      toast.success('Product removed from catalog');
      setDeletingProductId(null);
      await loadProducts();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to delete product');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCafeId || !newCatName.trim()) return;
    setCreatingCat(true);
    try {
      const res = await storeService.createCategory(selectedCafeId, { name: newCatName.trim() });
      if (res.success && res.data) {
        toast.success(`Category "${res.data.name}" created`);
        setNewCatName('');
        setShowNewCat(false);
        await loadCategories();
        setPCategoryId(res.data.id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create category');
    } finally {
      setCreatingCat(false);
    }
  };

  // Inventory Adjustment Handler
  const openAdjustModal = (prod: CafeProduct) => {
    setAdjustModalProduct(prod);
    setAdjVariantId(prod.variants?.[0]?.id || '');
    setAdjType('STOCK_RECEIVED');
    setAdjChange(10);
    setAdjReason('');
    setAdjNotes('');
  };

  const handleAdjustInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCafeId || !adjustModalProduct) return;
    if (!adjReason.trim()) {
      toast.error('Please enter a reason for this stock adjustment');
      return;
    }
    if (!adjChange || adjChange === 0) {
      toast.error('Quantity change must be a non-zero integer');
      return;
    }

    setSavingAdjustment(true);
    try {
      await storeService.adjustInventory(selectedCafeId, adjustModalProduct.id, {
        variantId: adjVariantId || undefined,
        quantityChange: Number(adjChange),
        type: adjType,
        reason: adjReason.trim(),
        notes: adjNotes.trim() || undefined,
      });
      toast.success('Inventory updated and recorded in audit ledger');
      setAdjustModalProduct(null);
      await Promise.all([loadProducts(), loadInventory()]);
    } catch (err: any) {
      toast.error(err?.message || 'Inventory adjustment failed');
    } finally {
      setSavingAdjustment(false);
    }
  };

  // Settings Save Handler
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCafeId || !settings) return;
    setSavingSettings(true);
    try {
      const payload: Partial<CafeStoreSettings> = {
        storeEnabled: settings.storeEnabled,
        pickupEnabled: settings.pickupEnabled,
        shippingEnabled: settings.shippingEnabled,
        allowLocalDelivery: Boolean(settings.allowLocalDelivery ?? settings.localDeliveryEnabled),
        defaultShippingFee: Number(settings.defaultShippingFee || 0),
        freeShippingThreshold:
          settings.freeShippingThreshold !== null && settings.freeShippingThreshold !== undefined
            ? Number(settings.freeShippingThreshold)
            : null,
        freeDeliveryThreshold:
          settings.freeDeliveryThreshold !== null && settings.freeDeliveryThreshold !== undefined
            ? Number(settings.freeDeliveryThreshold)
            : null,
        minOrderAmount:
          settings.minOrderAmount !== null && settings.minOrderAmount !== undefined
            ? Number(settings.minOrderAmount)
            : null,
        pickupInstructions: settings.pickupInstructions || '',
        pickupSchedulingEnabled: Boolean(settings.pickupSchedulingEnabled),
        pickupPrepMinutes: Number(settings.pickupPrepMinutes ?? 30),
        pickupSlotDurationMinutes: Number(settings.pickupSlotDurationMinutes ?? 30),
        maxPickupsPerSlot:
          settings.maxPickupsPerSlot !== null && settings.maxPickupsPerSlot !== undefined
            ? Number(settings.maxPickupsPerSlot)
            : null,
        pickupAdvanceDays: Number(settings.pickupAdvanceDays ?? 7),
        pickupTimezone: settings.pickupTimezone || 'Asia/Manila',
        deliveryEstimatedMinutes:
          settings.deliveryEstimatedMinutes !== null && settings.deliveryEstimatedMinutes !== undefined
            ? Number(settings.deliveryEstimatedMinutes)
            : null,
        deliveryInstructions: settings.deliveryInstructions || '',
        deliveryProviderType: settings.deliveryProviderType || 'MANUAL',
        returnsEnabled: settings.returnsEnabled !== false,
        returnWindowDays: Number(settings.returnWindowDays ?? 7),
        returnPolicyText: settings.returnPolicyText || '',
        allowDeliveryFeeRefund: Boolean(settings.allowDeliveryFeeRefund),
        gcashNumber: settings.gcashNumber || '',
        paymentInstructionsGcash: settings.paymentInstructionsGcash || '',
        bankAccountDetails: settings.bankAccountDetails || '',
        paymentInstructionsBank: settings.paymentInstructionsBank || '',
      };

      if (clearWebhookSecret) {
        payload.deliveryWebhookSecret = null;
      } else if (webhookSecretInput.trim()) {
        payload.deliveryWebhookSecret = webhookSecretInput.trim();
      }

      const res = await storeService.updateOwnerSettings(selectedCafeId, payload);
      if (res.success && res.data) {
        setSettings(res.data);
        setWebhookSecretInput('');
        setClearWebhookSecret(false);
      }
      toast.success('Store settings saved');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save store settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePickupWindows = async () => {
    if (!selectedCafeId) return;
    setSavingWindows(true);
    try {
      const res = await storeService.replacePickupWindows(
        selectedCafeId,
        pickupWindows.map((w) => ({
          dayOfWeek: Number(w.dayOfWeek),
          startTime: w.startTime,
          endTime: w.endTime,
          maxOrders: w.maxOrders !== undefined && w.maxOrders !== null ? Number(w.maxOrders) : null,
          active: w.active !== false,
        }))
      );
      if (res.success && res.data) {
        setPickupWindows(res.data);
      }
      toast.success('Pickup windows updated');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save pickup windows');
    } finally {
      setSavingWindows(false);
    }
  };

  const handleCreateDeliveryZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCafeId || !newZoneName.trim()) {
      toast.error('Please enter a delivery zone name');
      return;
    }
    const splitCsv = (v: string) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    setSavingZone(true);
    try {
      const res = await storeService.createDeliveryZone(selectedCafeId, {
        name: newZoneName.trim(),
        cities: splitCsv(newZoneCities),
        barangays: splitCsv(newZoneBarangays),
        postalCodes: splitCsv(newZonePostals),
        fee: Number(newZoneFee || 0),
        freeDeliveryThreshold: newZoneFreeOver.trim() ? Number(newZoneFreeOver) : null,
        minOrderAmount: newZoneMinOrder.trim() ? Number(newZoneMinOrder) : null,
        maxRadiusKm: newZoneMaxRadius.trim() ? Number(newZoneMaxRadius) : null,
        estimatedMinutes: newZoneEstMinutes.trim() ? Number(newZoneEstMinutes) : null,
        active: true,
      });
      if (res.success && res.data) {
        setDeliveryZones((prev) => [...prev, res.data]);
        setNewZoneName('');
        setNewZoneCities('');
        setNewZoneBarangays('');
        setNewZonePostals('');
        setNewZoneFreeOver('');
        setNewZoneMinOrder('');
        setNewZoneMaxRadius('');
      }
      toast.success('Delivery zone added');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create delivery zone');
    } finally {
      setSavingZone(false);
    }
  };

  const handleToggleZoneActive = async (zone: CafeDeliveryZone) => {
    try {
      const res = await storeService.updateDeliveryZone(zone.id, { active: !zone.active });
      if (res.success && res.data) {
        setDeliveryZones((prev) => prev.map((z) => (z.id === zone.id ? res.data : z)));
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update delivery zone');
    }
  };

  const handleDeleteZone = async (zoneId: string) => {
    try {
      await storeService.deleteDeliveryZone(zoneId);
      setDeliveryZones((prev) => prev.filter((z) => z.id !== zoneId));
      toast.success('Delivery zone removed');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to remove delivery zone');
    }
  };

  const selectedCafe = cafes.find((c) => c.id === selectedCafeId);

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          {/* Header & Cafe Selector */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-brand-border pb-6">
            <div className="space-y-1.5">
              <Link
                to={routeCafeId ? `/owner/cafes/${routeCafeId}` : '/owner'}
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {routeCafeId ? 'Back to Cafe Details' : 'Back to Owner Dashboard'}
              </Link>
              <p className="text-xs font-bold uppercase tracking-widest text-brand-coffee">
                Owner Merchandise & E-Commerce
              </p>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold text-stone-900">
                Cafe Store &amp; Orders
              </h1>
              <p className="text-sm text-stone-600 font-medium">
                Manage retail products, audit stock movements, verify customer payments, and fulfill orders.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {loadingCafes ? (
                <div className="px-4 py-2 rounded-xl border border-brand-border bg-white text-xs text-stone-600 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-coffee" /> Loading cafes...
                </div>
              ) : cafes.length > 0 ? (
                <div className="flex items-center gap-2 bg-white border border-stone-300 rounded-xl px-3 py-2 shadow-xs">
                  <Store className="w-4 h-4 text-brand-coffee shrink-0" />
                  <select
                    value={selectedCafeId}
                    onChange={(e) => setSelectedCafeId(e.target.value)}
                    aria-label="Select managed cafe"
                    className="bg-transparent text-sm font-bold text-stone-900 focus:outline-none cursor-pointer"
                  >
                    {cafes.map((cafe) => (
                      <option key={cafe.id} value={cafe.id}>
                        {cafe.name} ({cafe.city})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <Link
                to="/owner/fulfillment"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:border-brand-coffee text-stone-900 text-xs font-bold transition whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5 text-brand-coffee" /> Fulfillment Queue
              </Link>
              <Link
                to="/owner/returns"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:border-brand-coffee text-stone-900 text-xs font-bold transition whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-brand-coffee" /> Returns &amp; Refunds
              </Link>
              {selectedCafe && (
                <Link
                  to={`/shop?cafeId=${selectedCafe.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:border-brand-coffee text-stone-900 text-xs font-bold transition whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-brand-coffee" /> View Public Store
                </Link>
              )}
            </div>
          </div>

          {!loadingCafes && cafes.length === 0 ? (
            <div className="bg-white border border-brand-border rounded-3xl p-12 text-center space-y-4">
              <Store className="w-10 h-10 text-brand-coffee mx-auto" />
              <h2 className="text-2xl font-serif font-bold text-stone-900">No Claimed Cafes Found</h2>
              <p className="text-sm text-stone-600 max-w-md mx-auto">
                Claim ownership of your cafe listing first to launch an online store for coffee beans, gear, and merchandise.
              </p>
              <Link
                to="/owner/claims"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-sm font-bold"
              >
                Manage Cafe Claims
              </Link>
            </div>
          ) : (
            <>
              {/* Navigation Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b border-brand-border pb-3">
                {[
                  {
                    key: 'orders' as StoreTab,
                    label: 'Orders & Fulfillment',
                    icon: ClipboardList,
                    badge: pendingPaymentCount + pendingFulfillmentCount,
                  },
                  { key: 'products' as StoreTab, label: 'Products Catalog', icon: ShoppingBag, badge: products.length },
                  { key: 'inventory' as StoreTab, label: 'Inventory & Ledger', icon: ArrowUpDown },
                  { key: 'settings' as StoreTab, label: 'Store Settings', icon: Settings },
                  { key: 'analytics' as StoreTab, label: 'Sales Analytics', icon: BarChart3 },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'bg-brand-coffee text-white shadow-xs'
                          : 'bg-white border border-stone-200 text-stone-800 hover:border-brand-coffee'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{tab.label}</span>
                      {tab.badge !== undefined && tab.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                            active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: ORDERS & FULFILLMENT */}
              {activeTab === 'orders' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center bg-white border border-brand-border rounded-2xl p-4">
                    <div className="flex flex-1 gap-2">
                      <div className="relative flex-1 max-w-md">
                        <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={orderSearch}
                          onChange={(e) => setOrderSearch(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && loadOrders()}
                          placeholder="Search order number, customer name, or email..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={loadOrders}
                        className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 cursor-pointer"
                      >
                        Search
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={orderStatusFilter}
                        onChange={(e) => setOrderStatusFilter(e.target.value as any)}
                        aria-label="Filter orders by status"
                        className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-bold text-stone-900"
                      >
                        <option value="">All Order Statuses</option>
                        <option value="PENDING_PAYMENT">Pending Payment</option>
                        <option value="PAYMENT_CONFIRMED">Confirmed</option>
                        <option value="PROCESSING">Processing</option>
                        <option value="READY_FOR_PICKUP">Ready for Pickup</option>
                        <option value="SHIPPED">Shipped</option>
                        <option value="COMPLETED">Completed</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>
                      <button
                        type="button"
                        onClick={loadOrders}
                        className="p-2 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 cursor-pointer"
                        aria-label="Refresh orders"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {loadingOrders ? (
                    <div className="py-16 flex justify-center">
                      <Loader2 className="w-7 h-7 animate-spin text-brand-coffee" />
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="bg-white border border-dashed border-stone-300 rounded-3xl p-12 text-center space-y-2">
                      <ClipboardList className="w-8 h-8 text-stone-400 mx-auto" />
                      <h3 className="font-serif font-bold text-lg text-stone-900">No store orders yet</h3>
                      <p className="text-xs text-stone-600">
                        Customer purchases from {selectedCafe?.name} will appear here for payment verification and fulfillment.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {orders.map((order) => {
                        const isBusy = updatingOrderId === order.id;
                        const needsVerification =
                          order.paymentStatus !== 'PAID' &&
                          order.paymentMethod !== 'MANUAL_OVER_THE_COUNTER' &&
                          order.status !== 'CANCELLED';

                        return (
                          <div
                            key={order.id}
                            className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-stone-200">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-base text-stone-900">
                                    {order.orderNumber}
                                  </span>
                                  <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">
                                    {order.status.replace(/_/g, ' ')}
                                  </span>
                                  <span
                                    className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                                      order.paymentStatus === 'PAID'
                                        ? 'bg-emerald-100 text-emerald-900'
                                        : 'bg-stone-100 text-stone-800'
                                    }`}
                                  >
                                    Payment: {order.paymentStatus} ({order.paymentMethod.replace(/_/g, ' ')})
                                  </span>
                                </div>
                                <div className="text-xs text-stone-700 font-medium">
                                  Customer: <strong className="text-stone-900">{order.customer?.name}</strong> (
                                  {order.customer?.email}) •{' '}
                                  {new Date(order.createdAt).toLocaleString('en-PH')}
                                </div>
                              </div>

                              <div className="text-right">
                                <div className="text-xs text-stone-600 font-medium">Order Total</div>
                                <div className="text-xl font-extrabold text-stone-900">
                                  ₱{order.totalAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                              <div className="space-y-1.5">
                                <div className="font-bold uppercase tracking-wider text-stone-700">
                                  Items ({order.itemsCount})
                                </div>
                                {order.items.map((it) => (
                                  <div key={it.id} className="text-stone-800 font-medium">
                                    {it.quantity} × {it.productName}
                                    {it.variantName ? ` (${it.variantName})` : ''} — ₱
                                    {it.totalPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                                  </div>
                                ))}
                                {order.customerNotes && (
                                  <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950">
                                    <strong>Customer Note:</strong> {order.customerNotes}
                                  </div>
                                )}
                              </div>

                              <div className="space-y-1.5">
                                <div className="font-bold uppercase tracking-wider text-stone-700">
                                  Fulfillment ({order.fulfillmentMethod.replace(/_/g, ' ')})
                                  {order.fulfillmentStatus && ` • ${order.fulfillmentStatus.replace(/_/g, ' ')}`}
                                </div>
                                {order.fulfillmentMethod === 'CAFE_PICKUP' ? (
                                  <div className="text-stone-700 space-y-0.5">
                                    <p>In-store barista counter pickup</p>
                                    {order.pickupSlotStart && (
                                      <p className="font-semibold text-stone-900 tabular-nums">
                                        Slot:{' '}
                                        {new Date(order.pickupSlotStart).toLocaleString('en-PH', {
                                          dateStyle: 'short',
                                          timeStyle: 'short',
                                          timeZone: order.pickupTimezone || 'Asia/Manila',
                                        })}
                                      </p>
                                    )}
                                    {order.pickupCodeHint && (
                                      <p className="font-mono text-stone-600">Code hint: {order.pickupCodeHint}</p>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-stone-700 space-y-0.5">
                                    {order.deliveryZoneName && (
                                      <div className="font-bold text-brand-coffee">
                                        Zone: {order.deliveryZoneName}
                                      </div>
                                    )}
                                    <div className="font-bold text-stone-900">
                                      {order.shippingRecipient} ({order.shippingPhone})
                                    </div>
                                    <div>
                                      {order.shippingAddressLine1}
                                      {order.shippingAddressLine2 ? `, ${order.shippingAddressLine2}` : ''}
                                    </div>
                                    <div>
                                      {order.shippingCity} {order.shippingPostalCode}
                                    </div>
                                    {order.trackingNumber && (
                                      <div className="text-sky-800 font-bold pt-1">
                                        Tracking: {order.carrierName || order.shippingCarrier} #{order.trackingNumber}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {order.latestPayment?.paymentProofUrl && (
                                  <div className="mt-2 p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-950 space-y-1">
                                    <div className="font-bold">Payment Proof Submitted:</div>
                                    <a
                                      href={order.latestPayment.paymentProofUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="underline font-semibold break-all"
                                    >
                                      {order.latestPayment.paymentProofUrl}
                                    </a>
                                    {order.latestPayment.providerReference && (
                                      <div className="font-mono">
                                        Ref: {order.latestPayment.providerReference}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons */}
                            {order.status !== 'COMPLETED' && order.status !== 'CANCELLED' && (
                              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-stone-200">
                                {needsVerification && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setVerifyModalOrder(order);
                                      setVerifyNotes('');
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Verify Payment Proof
                                  </button>
                                )}

                                {order.status === 'PAYMENT_CONFIRMED' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleStatusChange(order, 'PROCESSING')}
                                    className="px-3.5 py-2 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold cursor-pointer"
                                  >
                                    Start Preparing
                                  </button>
                                )}

                                {(order.status === 'PAYMENT_CONFIRMED' || order.status === 'PROCESSING') &&
                                  order.fulfillmentMethod === 'CAFE_PICKUP' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleStatusChange(order, 'READY_FOR_PICKUP')}
                                      className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                                    >
                                      Ready for Pickup
                                    </button>
                                  )}

                                {(order.status === 'PAYMENT_CONFIRMED' || order.status === 'PROCESSING') &&
                                  order.fulfillmentMethod !== 'CAFE_PICKUP' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setShippingModalOrder(order);
                                        setTrackingCarrier(order.shippingCarrier || 'J&T Express');
                                        setTrackingNumber(order.trackingNumber || '');
                                        setFulfillmentNotes('');
                                      }}
                                      className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                                    >
                                      <Truck className="w-3.5 h-3.5" /> Mark Shipped
                                    </button>
                                  )}

                                {(order.status === 'READY_FOR_PICKUP' || order.status === 'SHIPPED') && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleStatusChange(order, 'COMPLETED')}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Complete &amp; Award Loyalty
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleStatusChange(order, 'CANCELLED', {
                                      cancelReason: 'Cancelled by cafe management',
                                    })
                                  }
                                  className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer ml-auto"
                                >
                                  Cancel Order
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: PRODUCTS CATALOG */}
              {activeTab === 'products' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-serif font-bold text-stone-900">
                        Store Products ({products.length})
                      </h2>
                      <p className="text-xs text-stone-600">
                        Add beans, brewing tools, mugs, or gift sets. Retail products are separate from daily cafe menus.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateProduct}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold shadow cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Add New Product
                    </button>
                  </div>

                  {loadingProducts ? (
                    <div className="py-16 flex justify-center">
                      <Loader2 className="w-7 h-7 animate-spin text-brand-coffee" />
                    </div>
                  ) : products.length === 0 ? (
                    <div className="bg-white border border-dashed border-stone-300 rounded-3xl p-12 text-center space-y-4">
                      <Package className="w-10 h-10 text-brand-coffee mx-auto" />
                      <h3 className="font-serif font-bold text-xl text-stone-900">No store products yet</h3>
                      <p className="text-sm text-stone-600 max-w-md mx-auto">
                        Create your first retail item — single-origin beans, bottled cold brew, or cafe merch.
                      </p>
                      <button
                        type="button"
                        onClick={openCreateProduct}
                        className="px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold cursor-pointer"
                      >
                        + Create First Product
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {products.map((prod) => {
                        const cover =
                          prod.images?.find((i) => i.isCover)?.imageUrl || prod.images?.[0]?.imageUrl;
                        const isLow = prod.stockQuantity > 0 && prod.stockQuantity <= prod.lowStockThreshold;
                        const isOut = prod.stockQuantity <= 0 || prod.status === 'OUT_OF_STOCK';

                        return (
                          <div
                            key={prod.id}
                            className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between"
                          >
                            <div>
                              <div className="h-44 bg-brand-cream relative overflow-hidden">
                                {cover ? (
                                  <img src={cover} alt={prod.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-brand-coffee/30">
                                    <Coffee className="w-10 h-10" />
                                  </div>
                                )}
                                <div className="absolute top-3 left-3 flex gap-1.5">
                                  <span
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold shadow-xs ${
                                      prod.status === 'PUBLISHED'
                                        ? 'bg-emerald-600 text-white'
                                        : prod.status === 'OUT_OF_STOCK'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-stone-800 text-white'
                                    }`}
                                  >
                                    {prod.status}
                                  </span>
                                </div>
                              </div>

                              <div className="p-5 space-y-2">
                                <div className="flex items-center justify-between text-xs text-stone-600 font-semibold">
                                  <span>{prod.category?.name || 'General'}</span>
                                  {prod.sku && <span className="font-mono">{prod.sku}</span>}
                                </div>
                                <h3 className="font-serif font-bold text-lg text-stone-900 line-clamp-1">
                                  {prod.name}
                                </h3>
                                <div className="flex items-baseline justify-between pt-1">
                                  <span className="text-lg font-extrabold text-brand-coffee-dark">
                                    ₱{prod.price.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                                  </span>
                                  <span
                                    className={`text-xs font-bold ${
                                      isOut ? 'text-rose-700' : isLow ? 'text-amber-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {prod.stockQuantity} in stock
                                  </span>
                                </div>
                                {prod.variants && prod.variants.length > 0 && (
                                  <div className="text-[11px] text-stone-600">
                                    {prod.variants.length} variant(s)
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="px-5 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => openAdjustModal(prod)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:border-brand-coffee text-stone-800 text-xs font-bold cursor-pointer"
                              >
                                Stock
                              </button>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(prod)}
                                  className="p-2 rounded-lg text-stone-700 hover:bg-stone-200 cursor-pointer"
                                  aria-label={`Edit ${prod.name}`}
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                {deletingProductId === prod.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteProduct(prod.id)}
                                      className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingProductId(null)}
                                      className="px-2 py-1 rounded bg-stone-200 text-stone-800 text-[11px] font-bold cursor-pointer"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setDeletingProductId(prod.id)}
                                    className="p-2 rounded-lg text-stone-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    aria-label={`Delete ${prod.name}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: INVENTORY & AUDIT LEDGER */}
              {activeTab === 'inventory' && (
                <div className="space-y-6">
                  <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
                    <h2 className="text-lg font-serif font-bold text-stone-900">Quick Stock Adjustment</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {products.map((p) => (
                        <div
                          key={p.id}
                          className="p-3.5 rounded-xl border border-stone-200 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-stone-900 truncate">{p.name}</div>
                            <div className="text-xs text-stone-600">
                              Stock: <strong className="text-stone-900">{p.stockQuantity}</strong>{' '}
                              {p.stockQuantity <= p.lowStockThreshold && (
                                <span className="text-rose-600 font-bold">(Low/Out)</span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(p)}
                            className="px-3 py-1.5 rounded-lg bg-brand-coffee text-white text-xs font-bold shrink-0 cursor-pointer"
                          >
                            Adjust
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs">
                    <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
                      <h2 className="font-serif font-bold text-lg text-stone-900">
                        Auditable Inventory Movement Ledger
                      </h2>
                      <button
                        type="button"
                        onClick={loadInventory}
                        className="text-xs font-bold text-brand-coffee hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Refresh
                      </button>
                    </div>

                    {loadingInventory ? (
                      <div className="py-12 flex justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-brand-coffee" />
                      </div>
                    ) : transactions.length === 0 ? (
                      <div className="p-10 text-center text-sm text-stone-600">
                        No inventory transactions recorded yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-stone-100 border-b border-stone-200 text-stone-800 font-bold uppercase">
                            <tr>
                              <th className="px-4 py-3">Date</th>
                              <th className="px-4 py-3">Product</th>
                              <th className="px-4 py-3">Type</th>
                              <th className="px-4 py-3 text-right">Change</th>
                              <th className="px-4 py-3 text-right">After</th>
                              <th className="px-4 py-3">Reason</th>
                              <th className="px-4 py-3">Staff</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-200 text-stone-800">
                            {transactions.map((tx: any) => {
                              const change = tx.quantity ?? tx.quantityChange ?? 0;
                              return (
                                <tr key={tx.id} className="hover:bg-stone-50">
                                  <td className="px-4 py-3 whitespace-nowrap text-stone-600">
                                    {new Date(tx.createdAt).toLocaleString('en-PH', {
                                      dateStyle: 'short',
                                      timeStyle: 'short',
                                    })}
                                  </td>
                                  <td className="px-4 py-3 font-bold text-stone-900">
                                    {tx.product?.name || tx.productName}
                                    {tx.variant?.name && (
                                      <span className="block text-[11px] text-stone-600 font-normal">
                                        {tx.variant.name}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 font-mono font-semibold text-stone-700">
                                    {tx.type}
                                  </td>
                                  <td
                                    className={`px-4 py-3 text-right font-extrabold ${
                                      change > 0
                                        ? 'text-emerald-700'
                                        : change < 0
                                        ? 'text-rose-700'
                                        : 'text-stone-600'
                                    }`}
                                  >
                                    {change > 0 ? `+${change}` : change}
                                  </td>
                                  <td className="px-4 py-3 text-right font-bold text-stone-900">
                                    {tx.quantityAfter}
                                  </td>
                                  <td className="px-4 py-3 text-stone-700 max-w-xs truncate">
                                    {tx.reason || '—'}
                                  </td>
                                  <td className="px-4 py-3 text-stone-700">
                                    {tx.createdByUser?.name || tx.performedBy || 'System'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: STORE SETTINGS */}
              {activeTab === 'settings' && (
                <div className="space-y-6 max-w-4xl">
                  <div className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-8 shadow-xs">
                    {loadingSettings || !settings ? (
                      <div className="py-12 flex justify-center">
                        <Loader2 className="w-7 h-7 animate-spin text-brand-coffee" />
                      </div>
                    ) : (
                      <form onSubmit={handleSaveSettings} className="space-y-7">
                        <h2 className="text-xl font-serif font-bold text-stone-900">
                          Storefront, Fulfillment &amp; Returns Policy Settings
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <label className="p-4 rounded-2xl border border-stone-200 flex items-center justify-between cursor-pointer">
                            <span className="text-sm font-bold text-stone-900">Store Active</span>
                            <input
                              type="checkbox"
                              checked={settings.storeEnabled}
                              onChange={(e) => setSettings({ ...settings, storeEnabled: e.target.checked })}
                              className="w-4 h-4 accent-brand-coffee"
                            />
                          </label>
                          <label className="p-4 rounded-2xl border border-stone-200 flex items-center justify-between cursor-pointer">
                            <span className="text-sm font-bold text-stone-900">Allow Pickup</span>
                            <input
                              type="checkbox"
                              checked={settings.pickupEnabled}
                              onChange={(e) => setSettings({ ...settings, pickupEnabled: e.target.checked })}
                              className="w-4 h-4 accent-brand-coffee"
                            />
                          </label>
                          <label className="p-4 rounded-2xl border border-stone-200 flex items-center justify-between cursor-pointer">
                            <span className="text-sm font-bold text-stone-900">Local Delivery</span>
                            <input
                              type="checkbox"
                              checked={Boolean(settings.allowLocalDelivery ?? settings.localDeliveryEnabled)}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  allowLocalDelivery: e.target.checked,
                                  localDeliveryEnabled: e.target.checked,
                                })
                              }
                              className="w-4 h-4 accent-brand-coffee"
                            />
                          </label>
                          <label className="p-4 rounded-2xl border border-stone-200 flex items-center justify-between cursor-pointer">
                            <span className="text-sm font-bold text-stone-900">Allow Shipping</span>
                            <input
                              type="checkbox"
                              checked={settings.shippingEnabled}
                              onChange={(e) => setSettings({ ...settings, shippingEnabled: e.target.checked })}
                              className="w-4 h-4 accent-brand-coffee"
                            />
                          </label>
                        </div>

                        {/* Fees & Thresholds */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Default Shipping Fee (₱)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={settings.defaultShippingFee}
                              onChange={(e) =>
                                setSettings({ ...settings, defaultShippingFee: parseFloat(e.target.value) || 0 })
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Free Shipping Over (₱)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={settings.freeShippingThreshold ?? ''}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  freeShippingThreshold: e.target.value ? parseFloat(e.target.value) : null,
                                })
                              }
                              placeholder="Optional"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Free Delivery Over (₱)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={settings.freeDeliveryThreshold ?? ''}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  freeDeliveryThreshold: e.target.value ? parseFloat(e.target.value) : null,
                                })
                              }
                              placeholder="Optional"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Min Order Amount (₱)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={settings.minOrderAmount ?? ''}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  minOrderAmount: e.target.value ? parseFloat(e.target.value) : null,
                                })
                              }
                              placeholder="Optional"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                        </div>

                        {/* Pickup Scheduling Configuration */}
                        <div className="pt-4 border-t border-stone-200 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-serif font-bold text-stone-900 flex items-center gap-2">
                              <Clock className="w-4 h-4 text-brand-coffee" /> Pickup Scheduling &amp; Counter Rules
                            </h3>
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-900 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(settings.pickupSchedulingEnabled)}
                                onChange={(e) =>
                                  setSettings({ ...settings, pickupSchedulingEnabled: e.target.checked })
                                }
                                className="w-4 h-4 accent-brand-coffee"
                              />
                              Require Pickup Time Slot at Checkout
                            </label>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1">
                                Prep Time (min)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={settings.pickupPrepMinutes ?? 30}
                                onChange={(e) =>
                                  setSettings({ ...settings, pickupPrepMinutes: parseInt(e.target.value, 10) || 0 })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1">
                                Slot Length (min)
                              </label>
                              <input
                                type="number"
                                min={10}
                                value={settings.pickupSlotDurationMinutes ?? 30}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    pickupSlotDurationMinutes: parseInt(e.target.value, 10) || 30,
                                  })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1">
                                Max Orders / Slot
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={settings.maxPickupsPerSlot ?? ''}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    maxPickupsPerSlot: e.target.value ? parseInt(e.target.value, 10) : null,
                                  })
                                }
                                placeholder="Unlimited"
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1">
                                Advance Days
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={60}
                                value={settings.pickupAdvanceDays ?? 7}
                                onChange={(e) =>
                                  setSettings({ ...settings, pickupAdvanceDays: parseInt(e.target.value, 10) || 7 })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1">
                                Timezone (IANA)
                              </label>
                              <input
                                type="text"
                                value={settings.pickupTimezone || 'Asia/Manila'}
                                onChange={(e) => setSettings({ ...settings, pickupTimezone: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Pickup Counter Instructions
                            </label>
                            <textarea
                              rows={2}
                              value={settings.pickupInstructions || ''}
                              onChange={(e) => setSettings({ ...settings, pickupInstructions: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                        </div>

                        {/* Local Delivery & Provider Webhook */}
                        <div className="pt-4 border-t border-stone-200 space-y-4">
                          <h3 className="text-sm font-serif font-bold text-stone-900 flex items-center gap-2">
                            <Navigation className="w-4 h-4 text-brand-coffee" /> Local Delivery &amp; Dispatch Provider
                          </h3>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1.5">
                                Default Delivery ETA (Minutes)
                              </label>
                              <input
                                type="number"
                                min={5}
                                value={settings.deliveryEstimatedMinutes ?? ''}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    deliveryEstimatedMinutes: e.target.value ? parseInt(e.target.value, 10) : null,
                                  })
                                }
                                placeholder="e.g. 45"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1.5">
                                Delivery Provider Mode
                              </label>
                              <select
                                value={settings.deliveryProviderType || 'MANUAL'}
                                onChange={(e) => setSettings({ ...settings, deliveryProviderType: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
                              >
                                <option value="MANUAL">Manual Cafe Dispatch (In-House)</option>
                                <option value="WEBHOOK_CUSTOM">Custom Courier Webhook (HMAC-SHA256)</option>
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Local Delivery Instructions for Customers
                            </label>
                            <textarea
                              rows={2}
                              value={settings.deliveryInstructions || ''}
                              onChange={(e) => setSettings({ ...settings, deliveryInstructions: e.target.value })}
                              placeholder="e.g. Rider calls upon arrival at gate."
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>

                          {settings.deliveryProviderType === 'WEBHOOK_CUSTOM' && (
                            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                                  <Shield className="w-4 h-4 text-brand-coffee" /> Delivery Webhook Signing Secret
                                </span>
                                <span className="text-[11px] font-bold text-stone-600">
                                  {settings.deliveryWebhookSecretConfigured ? 'Configured (Hidden)' : 'Not configured'}
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-600 font-mono break-all">
                                Webhook Endpoint: POST /api/webhooks/delivery/{selectedCafeId}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="password"
                                  value={webhookSecretInput}
                                  onChange={(e) => {
                                    setWebhookSecretInput(e.target.value);
                                    setClearWebhookSecret(false);
                                  }}
                                  placeholder={
                                    settings.deliveryWebhookSecretConfigured
                                      ? 'Enter new secret to rotate...'
                                      : 'Enter HMAC signing secret (min 8 chars)'
                                  }
                                  className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900"
                                />
                                {settings.deliveryWebhookSecretConfigured && (
                                  <label className="text-xs text-rose-700 font-semibold inline-flex items-center gap-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={clearWebhookSecret}
                                      onChange={(e) => {
                                        setClearWebhookSecret(e.target.checked);
                                        if (e.target.checked) setWebhookSecretInput('');
                                      }}
                                    />
                                    Clear secret
                                  </label>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Customer Return Policy */}
                        <div className="pt-4 border-t border-stone-200 space-y-4">
                          <h3 className="text-sm font-serif font-bold text-stone-900 flex items-center gap-2">
                            <RotateCcw className="w-4 h-4 text-brand-coffee" /> Customer Return &amp; Refund Policy
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                            <label className="p-3.5 rounded-xl border border-stone-200 flex items-center justify-between cursor-pointer">
                              <span className="text-xs font-bold text-stone-900">Enable Returns</span>
                              <input
                                type="checkbox"
                                checked={settings.returnsEnabled !== false}
                                onChange={(e) => setSettings({ ...settings, returnsEnabled: e.target.checked })}
                                className="w-4 h-4 accent-brand-coffee"
                              />
                            </label>
                            <div>
                              <label className="block text-xs font-bold text-stone-800 mb-1">
                                Return Window (Days)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={90}
                                value={settings.returnWindowDays ?? 7}
                                onChange={(e) =>
                                  setSettings({ ...settings, returnWindowDays: parseInt(e.target.value, 10) || 0 })
                                }
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                              />
                            </div>
                            <label className="p-3.5 rounded-xl border border-stone-200 flex items-center justify-between cursor-pointer">
                              <span className="text-xs font-bold text-stone-900">Allow Delivery Fee Refund</span>
                              <input
                                type="checkbox"
                                checked={Boolean(settings.allowDeliveryFeeRefund)}
                                onChange={(e) =>
                                  setSettings({ ...settings, allowDeliveryFeeRefund: e.target.checked })
                                }
                                className="w-4 h-4 accent-brand-coffee"
                              />
                            </label>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Return Policy Text (Shown to Customers)
                            </label>
                            <textarea
                              rows={2}
                              value={settings.returnPolicyText || ''}
                              onChange={(e) => setSettings({ ...settings, returnPolicyText: e.target.value })}
                              placeholder="e.g. Damaged, wrong, or defective items may be requested for return within 7 days of delivery/pickup with photo evidence."
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-stone-200">
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              GCash Account Number
                            </label>
                            <input
                              type="text"
                              value={settings.gcashNumber || ''}
                              onChange={(e) => setSettings({ ...settings, gcashNumber: e.target.value })}
                              placeholder="09XX XXX XXXX"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              GCash Payment Instructions
                            </label>
                            <input
                              type="text"
                              value={settings.paymentInstructionsGcash || ''}
                              onChange={(e) =>
                                setSettings({ ...settings, paymentInstructionsGcash: e.target.value })
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Bank Account Details
                            </label>
                            <input
                              type="text"
                              value={settings.bankAccountDetails || ''}
                              onChange={(e) => setSettings({ ...settings, bankAccountDetails: e.target.value })}
                              placeholder="BDO / BPI Account Name & No."
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-stone-800 mb-1.5">
                              Bank Transfer Instructions
                            </label>
                            <input
                              type="text"
                              value={settings.paymentInstructionsBank || ''}
                              onChange={(e) =>
                                setSettings({ ...settings, paymentInstructionsBank: e.target.value })
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={savingSettings}
                          className="px-6 py-3 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-sm font-bold shadow cursor-pointer flex items-center gap-2"
                        >
                          {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                          Save Store Settings
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Weekly Pickup Windows Manager */}
                  <div className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-serif font-bold text-stone-900">
                          Weekly Pickup Availability Windows
                        </h3>
                        <p className="text-xs text-stone-600">
                          Optional custom pickup windows per weekday. When left empty, cafe opening hours are used automatically.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPickupWindows((prev) => [
                            ...prev,
                            { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', maxOrders: null, active: true },
                          ])
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 hover:border-brand-coffee cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Window
                      </button>
                    </div>

                    {pickupWindows.length === 0 ? (
                      <p className="text-xs text-stone-500">
                        No custom pickup windows configured — cafe opening hours apply directly.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {pickupWindows.map((win, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-center p-3 rounded-xl border border-stone-200 bg-stone-50"
                          >
                            <select
                              value={win.dayOfWeek}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                setPickupWindows((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, dayOfWeek: val } : item))
                                );
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-900"
                            >
                              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, dIdx) => (
                                <option key={d} value={dIdx}>
                                  {d}
                                </option>
                              ))}
                            </select>
                            <input
                              type="time"
                              value={win.startTime}
                              onChange={(e) =>
                                setPickupWindows((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, startTime: e.target.value } : item))
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                            />
                            <input
                              type="time"
                              value={win.endTime}
                              onChange={(e) =>
                                setPickupWindows((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, endTime: e.target.value } : item))
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                            />
                            <input
                              type="number"
                              min={1}
                              value={win.maxOrders ?? ''}
                              onChange={(e) =>
                                setPickupWindows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, maxOrders: e.target.value ? parseInt(e.target.value, 10) : null }
                                      : item
                                  )
                                )
                              }
                              placeholder="Max / slot"
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                            />
                            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                              <input
                                type="checkbox"
                                checked={win.active !== false}
                                onChange={(e) =>
                                  setPickupWindows((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, active: e.target.checked } : item))
                                  )
                                }
                              />
                              Active
                            </label>
                            <button
                              type="button"
                              onClick={() => setPickupWindows((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-xs font-bold text-rose-700 hover:underline justify-self-end cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={savingWindows}
                      onClick={handleSavePickupWindows}
                      className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-2"
                    >
                      {savingWindows && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Save Pickup Windows
                    </button>
                  </div>

                  {/* Local Delivery Zones Manager */}
                  <div className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
                    <div>
                      <h3 className="text-lg font-serif font-bold text-stone-900 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-brand-coffee" /> Configured Local Delivery Zones (
                        {deliveryZones.length})
                      </h3>
                      <p className="text-xs text-stone-600">
                        Customers choosing Local Delivery are validated against these zones on the backend. Orders outside configured zones are blocked.
                      </p>
                    </div>

                    {deliveryZones.length > 0 && (
                      <div className="space-y-2.5">
                        {deliveryZones.map((zone) => (
                          <div
                            key={zone.id}
                            className="p-4 rounded-2xl border border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="font-bold text-sm text-stone-900 flex items-center gap-2">
                                <span>{zone.name}</span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    zone.active ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-700'
                                  }`}
                                >
                                  {zone.active ? 'ACTIVE' : 'PAUSED'}
                                </span>
                              </div>
                              <div className="text-stone-600 flex flex-wrap gap-3 tabular-nums">
                                <span>Fee: ₱{zone.fee.toFixed(2)}</span>
                                {zone.freeDeliveryThreshold && (
                                  <span>Free over: ₱{zone.freeDeliveryThreshold.toFixed(0)}</span>
                                )}
                                {zone.minOrderAmount && <span>Min order: ₱{zone.minOrderAmount.toFixed(0)}</span>}
                                {zone.maxRadiusKm && <span>Radius: {zone.maxRadiusKm} km</span>}
                                {zone.estimatedMinutes && <span>ETA: ~{zone.estimatedMinutes} min</span>}
                              </div>
                              <div className="text-stone-500">
                                {zone.cities.length > 0 && `Cities: ${zone.cities.join(', ')} `}
                                {zone.barangays.length > 0 && `• Barangays: ${zone.barangays.join(', ')} `}
                                {zone.postalCodes.length > 0 && `• Postal: ${zone.postalCodes.join(', ')}`}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleZoneActive(zone)}
                                className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white font-bold text-stone-800 cursor-pointer"
                              >
                                {zone.active ? 'Pause' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteZone(zone.id)}
                                className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 font-bold text-rose-700 cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={handleCreateDeliveryZone}
                      className="p-4 rounded-2xl border border-dashed border-stone-300 space-y-3"
                    >
                      <div className="text-xs font-bold uppercase tracking-wider text-stone-800">
                        Add New Delivery Zone
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <input
                          type="text"
                          required
                          value={newZoneName}
                          onChange={(e) => setNewZoneName(e.target.value)}
                          placeholder="Zone Name * (e.g. Downtown Davao)"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                        <input
                          type="text"
                          value={newZoneCities}
                          onChange={(e) => setNewZoneCities(e.target.value)}
                          placeholder="Cities (comma-separated)"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                        <input
                          type="text"
                          value={newZoneBarangays}
                          onChange={(e) => setNewZoneBarangays(e.target.value)}
                          placeholder="Barangays (comma-separated)"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                        <input
                          type="text"
                          value={newZonePostals}
                          onChange={(e) => setNewZonePostals(e.target.value)}
                          placeholder="Postal codes (comma-separated)"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={newZoneFee}
                          onChange={(e) => setNewZoneFee(parseFloat(e.target.value) || 0)}
                          placeholder="Fee (₱) *"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                        <input
                          type="number"
                          min={0}
                          value={newZoneFreeOver}
                          onChange={(e) => setNewZoneFreeOver(e.target.value)}
                          placeholder="Free over (₱)"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                        <input
                          type="number"
                          min={0}
                          value={newZoneMinOrder}
                          onChange={(e) => setNewZoneMinOrder(e.target.value)}
                          placeholder="Min order (₱)"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                        <input
                          type="number"
                          min={0}
                          step="0.1"
                          value={newZoneMaxRadius}
                          onChange={(e) => setNewZoneMaxRadius(e.target.value)}
                          placeholder="Max km radius"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                        <input
                          type="number"
                          min={5}
                          value={newZoneEstMinutes}
                          onChange={(e) => setNewZoneEstMinutes(e.target.value)}
                          placeholder="ETA mins"
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingZone}
                        className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold hover:bg-brand-coffee-dark cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {savingZone && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <Plus className="w-3.5 h-3.5" /> Add Delivery Zone
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* TAB 5: SALES ANALYTICS */}
              {activeTab === 'analytics' && (
                <div className="space-y-6">
                  {loadingAnalytics || !analytics ? (
                    <div className="py-16 flex justify-center">
                      <Loader2 className="w-7 h-7 animate-spin text-brand-coffee" />
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                          <div className="text-xs font-bold uppercase text-stone-600 flex items-center gap-1.5">
                            <DollarSign className="w-4 h-4 text-emerald-600" /> Gross Store Sales
                          </div>
                          <div className="text-2xl font-extrabold text-stone-900 tabular-nums">
                            ₱{analytics.totalGrossSales.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-xs text-stone-600 tabular-nums">
                            {analytics.completedOrdersCount} completed orders
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                          <div className="text-xs font-bold uppercase text-stone-600 flex items-center gap-1.5">
                            <TrendingUp className="w-4 h-4 text-brand-coffee" /> Average Order
                          </div>
                          <div className="text-2xl font-extrabold text-stone-900 tabular-nums">
                            ₱{analytics.averageOrderValue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-xs text-stone-600 tabular-nums">
                            {analytics.totalOrders} total orders placed
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                          <div className="text-xs font-bold uppercase text-stone-600 flex items-center gap-1.5">
                            <Package className="w-4 h-4 text-amber-600" /> Active SKUs
                          </div>
                          <div className="text-2xl font-extrabold text-stone-900 tabular-nums">
                            {analytics.totalProductsCount}
                          </div>
                          <div className="text-xs text-stone-600 tabular-nums">
                            {analytics.pendingOrdersCount} pending fulfillment
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-1">
                          <div className="text-xs font-bold uppercase text-stone-600 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600" /> Inventory Alerts
                          </div>
                          <div className="text-2xl font-extrabold text-rose-700 tabular-nums">
                            {analytics.lowStockCount + analytics.outOfStockCount}
                          </div>
                          <div className="text-xs text-stone-600 tabular-nums">
                            {analytics.lowStockCount} low stock • {analytics.outOfStockCount} out of stock
                          </div>
                        </div>
                      </div>

                      {analytics.fulfillmentAndReturns && (
                        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                          <h3 className="font-serif font-bold text-lg text-stone-900">
                            Fulfillment Performance &amp; Returns Operations
                          </h3>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                              <div className="text-stone-500 font-bold uppercase">Pickup Completion</div>
                              <div className="text-xl font-extrabold text-stone-900 tabular-nums mt-1">
                                {analytics.fulfillmentAndReturns.pickupCompletionRate}%
                              </div>
                              <div className="text-stone-600 tabular-nums">
                                {analytics.fulfillmentAndReturns.ordersByFulfillmentMethod.CUSTOMER_PICKUP} pickup orders
                              </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                              <div className="text-stone-500 font-bold uppercase">Delivery Completion</div>
                              <div className="text-xl font-extrabold text-stone-900 tabular-nums mt-1">
                                {analytics.fulfillmentAndReturns.deliveryCompletionRate}%
                              </div>
                              <div className="text-stone-600 tabular-nums">
                                {analytics.fulfillmentAndReturns.ordersByFulfillmentMethod.LOCAL_DELIVERY} local •{' '}
                                {analytics.fulfillmentAndReturns.ordersByFulfillmentMethod.SHIPPING} shipping
                              </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                              <div className="text-stone-500 font-bold uppercase">Avg Fulfillment Time</div>
                              <div className="text-xl font-extrabold text-stone-900 tabular-nums mt-1">
                                {analytics.fulfillmentAndReturns.averageFulfillmentHours}h
                              </div>
                              <div className="text-rose-700 font-semibold tabular-nums">
                                {analytics.fulfillmentAndReturns.failedDeliveriesCount} failed
                              </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                              <div className="text-stone-500 font-bold uppercase">Returns &amp; Restock</div>
                              <div className="text-xl font-extrabold text-stone-900 tabular-nums mt-1">
                                {analytics.fulfillmentAndReturns.returnsCount} returns
                              </div>
                              <div className="text-stone-600 tabular-nums">
                                {analytics.fulfillmentAndReturns.restockedQuantities} restocked /{' '}
                                {analytics.fulfillmentAndReturns.nonRestockableQuantities} damaged
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                          <h3 className="font-serif font-bold text-lg text-stone-900">
                            Fulfillment Breakdown
                          </h3>
                          <div className="space-y-3 text-sm">
                            <div className="flex justify-between">
                              <span className="flex items-center gap-2 font-semibold text-stone-800">
                                <Store className="w-4 h-4 text-brand-coffee" /> Store Pickup Orders
                              </span>
                              <span className="font-extrabold text-stone-900 tabular-nums">
                                {analytics.fulfillmentBreakdown.pickup}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="flex items-center gap-2 font-semibold text-stone-800">
                                <Truck className="w-4 h-4 text-brand-coffee" /> Delivery &amp; Shipping Orders
                              </span>
                              <span className="font-extrabold text-stone-900 tabular-nums">
                                {analytics.fulfillmentBreakdown.shipping}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
                          <h3 className="font-serif font-bold text-lg text-stone-900">
                            Recent Stock Activity
                          </h3>
                          <div className="space-y-2 text-xs">
                            {analytics.recentInventoryTransactions.slice(0, 5).map((tx) => (
                              <div
                                key={tx.id}
                                className="flex items-center justify-between py-1.5 border-b border-stone-100 last:border-0"
                              >
                                <span className="font-semibold text-stone-900 truncate max-w-[60%]">
                                  {tx.productName} ({tx.type})
                                </span>
                                <span className="font-mono font-bold text-stone-700 tabular-nums">
                                  {tx.quantityChange > 0 ? `+${tx.quantityChange}` : tx.quantityChange} →{' '}
                                  {tx.quantityAfter}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </PageContainer>

      {/* MODAL: MARK SHIPPED */}
      {shippingModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-xl text-stone-900">
                Ship Order {shippingModalOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setShippingModalOrder(null)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Shipping Carrier</label>
                <input
                  type="text"
                  value={trackingCarrier}
                  onChange={(e) => setTrackingCarrier(e.target.value)}
                  placeholder="e.g. LBC, J&T Express, GrabExpress"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Tracking Number</label>
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Enter courier tracking code"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-mono text-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={fulfillmentNotes}
                  onChange={(e) => setFulfillmentNotes(e.target.value)}
                  placeholder="Dispatched via courier"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  handleStatusChange(shippingModalOrder, 'SHIPPED', {
                    trackingCarrier,
                    trackingNumber,
                    fulfillmentNotes,
                  })
                }
                className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Shipment
              </button>
              <button
                type="button"
                onClick={() => setShippingModalOrder(null)}
                className="px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VERIFY PAYMENT */}
      {verifyModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-xl text-stone-900">
                Verify Payment ({verifyModalOrder.orderNumber})
              </h3>
              <button
                type="button"
                onClick={() => setVerifyModalOrder(null)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1 text-stone-800">
              <div>
                Amount: <strong>₱{verifyModalOrder.totalAmount.toFixed(2)}</strong>
              </div>
              <div>
                Method: <strong>{verifyModalOrder.paymentMethod}</strong>
              </div>
              {verifyModalOrder.latestPayment?.providerReference && (
                <div>
                  Ref: <strong className="font-mono">{verifyModalOrder.latestPayment.providerReference}</strong>
                </div>
              )}
              {verifyModalOrder.latestPayment?.paymentProofUrl && (
                <div>
                  Proof:{' '}
                  <a
                    href={verifyModalOrder.latestPayment.paymentProofUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-700 underline break-all"
                  >
                    {verifyModalOrder.latestPayment.paymentProofUrl}
                  </a>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Verification Notes</label>
              <input
                type="text"
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder="Verified in merchant GCash / bank ledger"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleVerifyPayment(true)}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve Payment
              </button>
              <button
                type="button"
                onClick={() => handleVerifyPayment(false)}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <XCircle className="w-4 h-4" /> Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT PRODUCT */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 space-y-5 shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 gap-3">
              <div>
                <h3 className="font-serif font-bold text-2xl text-stone-900">
                  {editingProduct ? `Edit ${editingProduct.name}` : 'Create Store Product'}
                </h3>
                {editingProduct && (
                  <p className="text-[11px] text-stone-500 font-mono mt-0.5">
                    Slug: {editingProduct.slug}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-5">
              {/* Basic Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="e.g. Mt. Apo Single Origin Beans"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-stone-800">Category</label>
                    <button
                      type="button"
                      onClick={() => setShowNewCat(!showNewCat)}
                      className="text-[11px] font-bold text-brand-coffee hover:underline cursor-pointer"
                    >
                      + New Category
                    </button>
                  </div>
                  <select
                    value={pCategoryId}
                    onChange={(e) => setPCategoryId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {showNewCat && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="New category name..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-amber-300 text-xs text-stone-900 bg-white"
                  />
                  <button
                    type="button"
                    disabled={creatingCat}
                    onClick={handleCreateCategory}
                    className="px-3 py-1.5 rounded-lg bg-brand-coffee text-white text-xs font-bold cursor-pointer"
                  >
                    {creatingCat ? 'Saving...' : 'Add'}
                  </button>
                </div>
              )}

              {/* Product Images & Gallery Manager */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-brand-coffee" />
                    <span className="text-xs font-bold text-stone-900">
                      Product Images ({pImages.length}/10)
                    </span>
                    <span className="text-[11px] text-stone-500">
                      Upload JPG/PNG/WebP or paste image URLs
                    </span>
                  </div>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => handleUploadProductImages(e.target.files)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingImages || pImages.length >= 10}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-white border border-stone-300 hover:border-brand-coffee text-stone-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                    >
                      {uploadingImages ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-coffee" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-brand-coffee" />
                      )}
                      {uploadingImages ? 'Uploading...' : 'Upload Image(s)'}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pImageUrlInput}
                    onChange={(e) => setPImageUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddImageUrl();
                      }
                    }}
                    placeholder="https://images.unsplash.com/... or /uploads/media/..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    disabled={!pImageUrlInput.trim() || pImages.length >= 10}
                    className="px-4 py-2 rounded-xl bg-brand-cream hover:bg-stone-200 border border-stone-300 text-stone-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    + Add URL
                  </button>
                </div>

                {pImages.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                    {pImages.map((img, idx) => (
                      <div
                        key={`${img.url}-${idx}`}
                        className={`rounded-xl border bg-white p-2.5 space-y-2 transition ${
                          img.isCover ? 'border-brand-coffee ring-1 ring-brand-coffee/30' : 'border-stone-200'
                        }`}
                      >
                        <div className="relative h-28 rounded-lg bg-brand-cream overflow-hidden">
                          <img
                            src={img.url}
                            alt={img.altText || pName || 'Product preview'}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                            {img.isCover ? (
                              <span className="px-2 py-0.5 rounded-md bg-brand-coffee text-white text-[10px] font-bold flex items-center gap-1 shadow-xs">
                                <Star className="w-2.5 h-2.5 fill-current" /> Cover
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSetCoverImage(idx)}
                                className="px-2 py-0.5 rounded-md bg-white/95 hover:bg-brand-coffee hover:text-white text-stone-800 text-[10px] font-bold shadow-xs cursor-pointer"
                              >
                                Set Cover
                              </button>
                            )}
                          </div>
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveImage(idx, -1)}
                              aria-label="Move image left"
                              className="p-1 rounded-md bg-white/95 text-stone-700 hover:bg-stone-100 disabled:opacity-40 cursor-pointer shadow-xs"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === pImages.length - 1}
                              onClick={() => handleMoveImage(idx, 1)}
                              aria-label="Move image right"
                              className="p-1 rounded-md bg-white/95 text-stone-700 hover:bg-stone-100 disabled:opacity-40 cursor-pointer shadow-xs"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              aria-label="Remove product image"
                              className="p-1 rounded-md bg-white/95 text-rose-600 hover:bg-rose-50 cursor-pointer shadow-xs"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={img.altText}
                          onChange={(e) => handleUpdateImageAlt(idx, e.target.value)}
                          placeholder="Image alt text..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-800"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-stone-300 bg-white py-5 text-center text-xs text-stone-500">
                    No product images yet. Upload a photo or paste an image URL above.
                  </div>
                )}
              </div>

              {/* Pricing, SKU, Status & Inventory */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Price (₱) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={pPrice}
                    onChange={(e) => setPPrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Compare At (₱)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={pCompareAt}
                    onChange={(e) => setPCompareAt(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">SKU</label>
                  <input
                    type="text"
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    placeholder="BEAN-250G"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm font-mono text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Product Status</label>
                  <select
                    value={pStatus}
                    onChange={(e) => setPStatus(e.target.value as ProductStatus)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
                  >
                    <option value="PUBLISHED">PUBLISHED (Visible in Store)</option>
                    <option value="PENDING_REVIEW">PENDING_REVIEW</option>
                    <option value="DRAFT">DRAFT (Hidden)</option>
                    <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">
                    {editingProduct ? 'Stock Quantity' : 'Initial Stock'}
                  </label>
                  {pVariants.filter((v) => v.name.trim()).length > 0 ? (
                    <div className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-sm font-bold text-stone-700">
                      {pVariants
                        .filter((v) => v.name.trim() && v.active)
                        .reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0)}{' '}
                      <span className="text-[11px] font-normal text-stone-500">(from variants)</span>
                    </div>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      value={pStockQuantity}
                      onChange={(e) => setPStockQuantity(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Low Stock Alert</label>
                  <input
                    type="number"
                    min={0}
                    value={pLowStock}
                    onChange={(e) => setPLowStock(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                  />
                </div>
              </div>

              {/* Copy */}
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Short Tagline</label>
                <input
                  type="text"
                  value={pShortDesc}
                  onChange={(e) => setPShortDesc(e.target.value)}
                  placeholder="Washed Arabica • Caramel & Cacao Nib notes"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Full Description</label>
                <textarea
                  rows={3}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Roast profile, origin, brewing suggestions, sizing..."
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                />
              </div>

              {/* Physical Specs & Fulfillment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-stone-800 mb-1">
                    <Scale className="w-3.5 h-3.5 text-brand-coffee" />
                    Weight (grams)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pWeight}
                    onChange={(e) => setPWeight(e.target.value)}
                    placeholder="e.g. 250"
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Dimensions</label>
                  <input
                    type="text"
                    value={pDimensions}
                    onChange={(e) => setPDimensions(e.target.value)}
                    placeholder="e.g. 20 x 12 x 8 cm"
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-bold text-stone-800 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pAvailableForPickup}
                    onChange={(e) => setPAvailableForPickup(e.target.checked)}
                    className="accent-brand-coffee"
                  />
                  Available for Pickup
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pRequiresShipping}
                    onChange={(e) => setPRequiresShipping(e.target.checked)}
                    className="accent-brand-coffee"
                  />
                  Available for Shipping
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pTrackInventory}
                    onChange={(e) => setPTrackInventory(e.target.checked)}
                    className="accent-brand-coffee"
                  />
                  Track Inventory
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pFeatured}
                    onChange={(e) => setPFeatured(e.target.checked)}
                    className="accent-brand-coffee"
                  />
                  Featured Product
                </label>
              </div>

              {/* Variants Editor (Create & Edit) */}
              <div className="pt-3 border-t border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-brand-coffee" />
                    <span className="text-xs font-bold text-stone-800">
                      Product Variants (e.g. 250g / 500g, Grind, Size)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPVariants([
                        ...pVariants,
                        {
                          name: '',
                          sku: '',
                          price: pPrice,
                          compareAtPrice: '',
                          stockQuantity: 10,
                          active: true,
                        },
                      ])
                    }
                    className="text-xs font-bold text-brand-coffee hover:underline cursor-pointer"
                  >
                    + Add Variant
                  </button>
                </div>

                {pVariants.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No variants configured. Single SKU pricing and stock will apply.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {pVariants.map((v, idx) => (
                      <div
                        key={v.id || `new-${idx}`}
                        className="p-2.5 rounded-xl border border-stone-200 bg-stone-50/70 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-stone-500 mb-0.5">Name *</label>
                          <input
                            type="text"
                            value={v.name}
                            onChange={(e) => {
                              const next = [...pVariants];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setPVariants(next);
                            }}
                            placeholder="250g Whole Bean"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-stone-500 mb-0.5">SKU</label>
                          <input
                            type="text"
                            value={v.sku}
                            onChange={(e) => {
                              const next = [...pVariants];
                              next[idx] = { ...next[idx], sku: e.target.value };
                              setPVariants(next);
                            }}
                            placeholder="VAR-SKU"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-mono text-stone-900 bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-stone-500 mb-0.5">Price (₱)</label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={v.price}
                            onChange={(e) => {
                              const next = [...pVariants];
                              next[idx] = { ...next[idx], price: parseFloat(e.target.value) || 0 };
                              setPVariants(next);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-stone-500 mb-0.5">Compare At</label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={v.compareAtPrice}
                            onChange={(e) => {
                              const next = [...pVariants];
                              next[idx] = { ...next[idx], compareAtPrice: e.target.value };
                              setPVariants(next);
                            }}
                            placeholder="Optional"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white"
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <label className="block text-[10px] font-bold text-stone-500 mb-0.5">Stock</label>
                          <input
                            type="number"
                            min={0}
                            value={v.stockQuantity}
                            onChange={(e) => {
                              const next = [...pVariants];
                              next[idx] = {
                                ...next[idx],
                                stockQuantity: parseInt(e.target.value, 10) || 0,
                              };
                              setPVariants(next);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-3 sm:pt-4">
                          <label className="flex items-center gap-1 text-[11px] font-bold text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={v.active}
                              onChange={(e) => {
                                const next = [...pVariants];
                                next[idx] = { ...next[idx], active: e.target.checked };
                                setPVariants(next);
                              }}
                              className="accent-brand-coffee"
                            />
                            Active
                          </label>
                          <button
                            type="button"
                            onClick={() => setPVariants(pVariants.filter((_, i) => i !== idx))}
                            aria-label="Remove variant"
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="submit"
                  disabled={savingProduct || uploadingImages}
                  className="flex-1 py-3 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-sm font-bold shadow cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {savingProduct && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-5 py-3 rounded-xl border border-stone-300 text-stone-700 text-sm font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INVENTORY ADJUSTMENT */}
      {adjustModalProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-xl text-stone-900">
                Adjust Stock — {adjustModalProduct.name}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustModalProduct(null)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustInventory} className="space-y-3">
              {adjustModalProduct.variants && adjustModalProduct.variants.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Variant</label>
                  <select
                    value={adjVariantId}
                    onChange={(e) => setAdjVariantId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
                  >
                    {adjustModalProduct.variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} (Current: {v.stockQuantity})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Adjustment Type</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as InventoryTransactionType)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white"
                  >
                    <option value="STOCK_RECEIVED">Stock Received (+)</option>
                    <option value="MANUAL_ADJUSTMENT">Manual Adjustment (+/-)</option>
                    <option value="RETURNED">Returned (+)</option>
                    <option value="DAMAGED">Damaged / Shrinkage (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Quantity Change</label>
                  <input
                    type="number"
                    required
                    value={adjChange}
                    onChange={(e) => setAdjChange(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm font-bold text-stone-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Audit Reason *</label>
                <input
                  type="text"
                  required
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="e.g. Weekly roast batch restock or physical cycle count"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Optional Notes</label>
                <input
                  type="text"
                  value={adjNotes}
                  onChange={(e) => setAdjNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingAdjustment}
                  className="flex-1 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-2"
                >
                  {savingAdjustment && <Loader2 className="w-4 h-4 animate-spin" />}
                  Record Stock Ledger Entry
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustModalProduct(null)}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
