import React, { useState, useEffect } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { giftCardService } from '@/services/giftCardService';
import { ownerService } from '@/services/ownerService';
import { 
  Gift, 
  QrCode, 
  Plus, 
  Settings, 
  CreditCard, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Search, 
  History, 
  Check, 
  X, 
  Loader2, 
  TrendingUp, 
  DollarSign, 
  ShieldAlert, 
  Eye, 
  RefreshCw,
  Building2,
  Calendar,
  Lock,
  Unlock
} from 'lucide-react';
import toast from 'react-hot-toast';
import { 
  CafeGiftCardProduct, 
  CafeGiftCard, 
  GiftCardValidationResult, 
  OwnerGiftCardAnalytics,
  GiftCardStatus,
  GiftCardProductStatus
} from '@/types/giftCard';

type TabType = 'pos' | 'products' | 'cards' | 'payments' | 'analytics';

export default function OwnerGiftCardsPage() {
  const [searchParams] = useSearchParams();
  const [cafes, setCafes] = useState<any[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState<string>('');
  const [loadingCafes, setLoadingCafes] = useState(true);

  // Tab State
  const [activeTab, setActiveTab] = useState<TabType>(
    (searchParams.get('tab') as TabType) || 'pos'
  );

  // Tab 1: POS Redeem State
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [validatedCard, setValidatedCard] = useState<GiftCardValidationResult | null>(null);
  const [redemptionAmount, setRedemptionAmount] = useState<number>(0);
  const [receiptRef, setReceiptRef] = useState('');
  const [staffNotes, setStaffNotes] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [lastRedemptionReceipt, setLastRedemptionReceipt] = useState<any | null>(null);

  // Tab 2: Products State
  const [products, setProducts] = useState<CafeGiftCardProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CafeGiftCardProduct | null>(null);
  // Form fields
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodIsCustom, setProdIsCustom] = useState(false);
  const [prodFixedAmt, setProdFixedAmt] = useState<number>(500);
  const [prodMinAmt, setProdMinAmt] = useState<number>(100);
  const [prodMaxAmt, setProdMaxAmt] = useState<number>(3000);
  const [prodValidity, setProdValidity] = useState<number>(365);
  const [prodTerms, setProdTerms] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Tab 3: Issued Cards State
  const [issuedCards, setIssuedCards] = useState<CafeGiftCard[]>([]);
  const [cardsTotal, setCardsTotal] = useState(0);
  const [cardsPage, setCardsPage] = useState(1);
  const [cardStatusFilter, setCardStatusFilter] = useState<string>('');
  const [cardSearch, setCardSearch] = useState('');
  const [loadingCards, setLoadingCards] = useState(false);
  const [selectedCardStatement, setSelectedCardStatement] = useState<CafeGiftCard | null>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);

  // Tab 4: Analytics State
  const [analytics, setAnalytics] = useState<OwnerGiftCardAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Initial Load: Fetch Owner's Cafes
  useEffect(() => {
    loadOwnerCafes();
  }, []);

  // When selected Cafe changes, load data for active tab
  useEffect(() => {
    if (selectedCafeId) {
      if (activeTab === 'products') loadProducts();
      if (activeTab === 'cards') loadIssuedCards();
      if (activeTab === 'analytics') loadAnalytics();
      if (activeTab === 'pos') {
        // Reset POS inputs
        setValidatedCard(null);
        setVoucherCodeInput('');
      }
    }
  }, [selectedCafeId, activeTab]);

  const loadOwnerCafes = async () => {
    setLoadingCafes(true);
    try {
      const res = await ownerService.getCafes();
      const cafeList = res.data || [];
      setCafes(cafeList);
      if (cafeList.length > 0) {
        setSelectedCafeId(cafeList[0].id);
      }
    } catch (err) {
      console.error('Failed to load owner cafes:', err);
      toast.error('Failed to load your cafes');
    } finally {
      setLoadingCafes(false);
    }
  };

  // ==========================================================================
  // POS Quick Redeem Actions
  // ==========================================================================

  const handleValidateCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!voucherCodeInput.trim()) {
      toast.error('Please enter a voucher code');
      return;
    }

    setValidating(true);
    setValidatedCard(null);
    setLastRedemptionReceipt(null);

    try {
      const res = await giftCardService.validateCode(selectedCafeId, voucherCodeInput.trim());
      if (res.success && res.data) {
        setValidatedCard(res.data);
        // Default redemption amount to full available balance
        setRedemptionAmount(res.data.currentBalance);
        toast.success(`Valid Voucher: ₱${res.data.currentBalance.toFixed(2)} balance available`);
      } else {
        toast.error('Voucher could not be validated');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Invalid or expired voucher code');
    } finally {
      setValidating(false);
    }
  };

  const handleExecuteRedemption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatedCard) return;

    if (isNaN(redemptionAmount) || redemptionAmount <= 0) {
      toast.error('Redemption amount must be greater than zero');
      return;
    }

    if (redemptionAmount > validatedCard.currentBalance) {
      toast.error(`Amount exceeds available card balance (₱${validatedCard.currentBalance.toFixed(2)})`);
      return;
    }

    setRedeeming(true);
    try {
      const res = await giftCardService.redeemGiftCard(selectedCafeId, {
        code: voucherCodeInput.trim(),
        amount: redemptionAmount,
        receiptReference: receiptRef.trim() || undefined,
        notes: staffNotes.trim() || undefined,
        idempotencyKey: `pos-redeem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      });

      if (res.success && res.data) {
        setLastRedemptionReceipt(res.data);
        toast.success(`Successfully redeemed ₱${redemptionAmount.toFixed(2)}!`);
        // Update local validated state
        setValidatedCard(prev => prev ? { ...prev, currentBalance: res.data.remainingBalance } : null);
        setVoucherCodeInput('');
        setReceiptRef('');
        setStaffNotes('');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Redemption failed');
    } finally {
      setRedeeming(false);
    }
  };

  // ==========================================================================
  // Product Management Actions
  // ==========================================================================

  const loadProducts = async () => {
    setLoadingProducts(true);
    try {
      const res = await giftCardService.getOwnerProducts(selectedCafeId);
      if (res.success && res.data) {
        setProducts(res.data);
      }
    } catch (err) {
      toast.error('Failed to load gift card products');
    } finally {
      setLoadingProducts(false);
    }
  };

  const openCreateProductModal = () => {
    setEditingProduct(null);
    setProdName('');
    setProdDesc('');
    setProdIsCustom(false);
    setProdFixedAmt(500);
    setProdMinAmt(100);
    setProdMaxAmt(3000);
    setProdValidity(365);
    setProdTerms('Valid for all handcrafted beverages and pastry items. Non-refundable.');
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) {
      toast.error('Product title is required');
      return;
    }

    setSavingProduct(true);
    try {
      const payload: any = {
        name: prodName.trim(),
        description: prodDesc.trim() || undefined,
        isCustomAmount: prodIsCustom,
        fixedAmount: !prodIsCustom ? prodFixedAmt : undefined,
        minimumAmount: prodIsCustom ? prodMinAmt : undefined,
        maximumAmount: prodIsCustom ? prodMaxAmt : undefined,
        validityDays: prodValidity,
        termsAndConditions: prodTerms.trim() || undefined,
        status: 'ACTIVE' as GiftCardProductStatus,
      };

      if (editingProduct) {
        await giftCardService.updateProduct(editingProduct.id, payload);
        toast.success('Product updated successfully');
      } else {
        await giftCardService.createProduct(selectedCafeId, payload);
        toast.success('Gift card product created');
      }

      setIsProductModalOpen(false);
      loadProducts();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save product');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductStatus = async (product: CafeGiftCardProduct) => {
    const nextStatus: GiftCardProductStatus = product.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await giftCardService.updateProduct(product.id, { status: nextStatus });
      toast.success(`Product is now ${nextStatus}`);
      loadProducts();
    } catch (err: any) {
      toast.error('Failed to update status');
    }
  };

  // ==========================================================================
  // Issued Cards & Controls
  // ==========================================================================

  const loadIssuedCards = async () => {
    setLoadingCards(true);
    try {
      const res = await giftCardService.getOwnerGiftCards(selectedCafeId, {
        status: cardStatusFilter || undefined,
        search: cardSearch || undefined,
        page: cardsPage,
        limit: 15,
      });

      if (res.success && res.data) {
        setIssuedCards(res.data.cards);
        setCardsTotal(res.data.total);
      }
    } catch (err) {
      toast.error('Failed to load issued cards');
    } finally {
      setLoadingCards(false);
    }
  };

  const handleToggleSuspend = async (card: CafeGiftCard) => {
    if (card.status === 'SUSPENDED') {
      try {
        await giftCardService.reinstateCard(card.id);
        toast.success('Gift card reinstated');
        loadIssuedCards();
      } catch (err: any) {
        toast.error(err?.message || 'Failed to reinstate');
      }
    } else {
      const reason = window.prompt('Enter reason for suspension:', 'Temporary hold by cafe manager');
      if (!reason) return;

      try {
        await giftCardService.suspendCard(card.id, reason);
        toast.success('Gift card suspended');
        loadIssuedCards();
      } catch (err: any) {
        toast.error(err?.message || 'Failed to suspend');
      }
    }
  };

  const handleConfirmPayment = async (paymentId: string) => {
    const note = window.prompt('Enter verification note or reference number:', 'Verified via merchant GCash / POS');
    if (!note) return;

    try {
      await giftCardService.confirmPayment(paymentId, note);
      toast.success('Payment verified! Gift card activated and issued.');
      loadIssuedCards();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to confirm payment');
    }
  };

  // ==========================================================================
  // Analytics
  // ==========================================================================

  const loadAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const res = await giftCardService.getOwnerAnalytics(selectedCafeId);
      if (res.success && res.data) {
        setAnalytics(res.data);
      }
    } catch (err) {
      toast.error('Failed to load financial analytics');
    } finally {
      setLoadingAnalytics(false);
    }
  };

  return (
    <MainLayout>
      <PageContainer>
        <div className="space-y-8 py-6">
          {/* Header & Cafe Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-amber-600 uppercase tracking-wider">
                <Gift className="w-4 h-4" />
                <span>Stage 44 • Management Portal</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-white mt-1">
                Gift Cards & Digital Vouchers
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                In-store POS redemptions, monetary liability tracking, and product management.
              </p>
            </div>

            {/* Cafe Selector */}
            {cafes.length > 0 && (
              <div className="flex items-center gap-2 bg-stone-100 dark:bg-stone-800/60 p-1.5 rounded-xl border border-stone-200 dark:border-stone-700">
                <Building2 className="w-4 h-4 text-stone-400 ml-2" />
                <select
                  value={selectedCafeId}
                  onChange={(e) => setSelectedCafeId(e.target.value)}
                  className="bg-transparent text-xs font-bold text-stone-900 dark:text-white pr-4 py-1.5 focus:outline-none"
                >
                  {cafes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap border-b border-stone-200 dark:border-stone-800 gap-6 text-xs sm:text-sm font-bold">
            <button
              onClick={() => setActiveTab('pos')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'pos'
                  ? 'text-amber-600 border-b-2 border-amber-600'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>POS Quick Redeem</span>
            </button>

            <button
              onClick={() => setActiveTab('products')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'products'
                  ? 'text-amber-600 border-b-2 border-amber-600'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Gift Card Products</span>
            </button>

            <button
              onClick={() => setActiveTab('cards')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'cards'
                  ? 'text-amber-600 border-b-2 border-amber-600'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Issued Cards & Ledger</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'analytics'
                  ? 'text-amber-600 border-b-2 border-amber-600'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Financial Liability & Analytics</span>
            </button>
          </div>

          {/* TAB 1: POS QUICK REDEEM */}
          {activeTab === 'pos' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
              {/* Cashier Voucher Input & Verification */}
              <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-extrabold text-stone-900 dark:text-white text-base">
                      Cashier POS Redemption Terminal
                    </h2>
                    <p className="text-xs text-stone-500">
                      Scan barcode/QR or type customer's voucher code below
                    </p>
                  </div>
                </div>

                <form onSubmit={handleValidateCode} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-400 mb-2">
                      Voucher Code (Format: GC-XXXX-XXXX-XXXX)
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="GC-9X4F-7K2M-B8WV"
                        value={voucherCodeInput}
                        onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                        className="w-full px-4 py-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-white font-mono text-base font-bold tracking-wider focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={validating || !voucherCodeInput.trim()}
                    className="w-full py-3 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 font-bold text-xs shadow transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {validating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying Security Hash...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Lookup & Verify Voucher</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Validation Info Box */}
                {validatedCard && (
                  <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 space-y-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] uppercase font-bold tracking-wider text-amber-700 dark:text-amber-400">
                          Active Digital Voucher
                        </span>
                        <h3 className="font-bold text-stone-900 dark:text-white text-base">
                          {validatedCard.recipientName}
                        </h3>
                        <p className="text-xs text-stone-500">
                          Gift from: {validatedCard.senderName}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-stone-500">Available Balance</div>
                        <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                          ₱{validatedCard.currentBalance.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {/* Execute Redemption Form */}
                    <form onSubmit={handleExecuteRedemption} className="pt-3 border-t border-amber-200/60 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                            Amount to Redeem (₱)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            max={validatedCard.currentBalance}
                            value={redemptionAmount}
                            onChange={(e) => setRedemptionAmount(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-white font-bold text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                            POS Receipt / Bill No.
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. REC-10492"
                            value={receiptRef}
                            onChange={(e) => setReceiptRef(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-white text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={redeeming || redemptionAmount <= 0}
                        className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-sm shadow transition flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {redeeming ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Processing Ledger Transaction...</span>
                          </>
                        ) : (
                          <>
                            <span>Confirm Deduct ₱{redemptionAmount.toFixed(2)}</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* Terminal Instructions & Recent Redemption Receipt */}
              <div className="space-y-6">
                {lastRedemptionReceipt && (
                  <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-4">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <h3 className="font-bold text-sm">Redemption Successful</h3>
                    </div>

                    <div className="p-4 rounded-xl bg-white dark:bg-stone-900 border border-emerald-100 dark:border-emerald-900/50 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-stone-500">Customer:</span>
                        <span className="font-bold text-stone-900 dark:text-white">
                          {lastRedemptionReceipt.recipientName}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">Amount Deducted:</span>
                        <span className="font-bold text-emerald-600">
                          -₱{Number(lastRedemptionReceipt.redeemedAmount).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">Remaining Balance:</span>
                        <span className="font-bold text-stone-900 dark:text-white">
                          ₱{Number(lastRedemptionReceipt.remainingBalance).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-stone-100 dark:border-stone-800 pt-1.5">
                        <span className="text-stone-400">Card Status:</span>
                        <span className="font-mono text-stone-600 dark:text-stone-300 font-bold">
                          {lastRedemptionReceipt.status}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Staff Guidelines Card */}
                <div className="p-6 rounded-2xl bg-stone-50 dark:bg-stone-900/50 border border-stone-200 dark:border-stone-800 space-y-3">
                  <h3 className="font-bold text-stone-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    <span>POS Staff Checklist</span>
                  </h3>
                  <ul className="text-xs text-stone-600 dark:text-stone-400 space-y-2 list-disc list-inside leading-relaxed">
                    <li>Always verify that the voucher belongs to your cafe branch before deducting.</li>
                    <li>Cards support partial redemptions. The customer keeps any remaining balance for future visits.</li>
                    <li>Every balance change is authoritatively committed to the PostgreSQL monetary ledger.</li>
                    <li>If the card has ₱0.00 balance, the transaction will be safely prevented.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRODUCTS */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-bold text-stone-900 dark:text-white">
                    Cafe Gift Card Offerings
                  </h2>
                  <p className="text-xs text-stone-500">
                    Create fixed or customizable gift voucher products that customers can buy online.
                  </p>
                </div>
                <button
                  onClick={openCreateProductModal}
                  className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow flex items-center gap-2 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Gift Product</span>
                </button>
              </div>

              {loadingProducts ? (
                <div className="py-20 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto mb-2" />
                  <p className="text-xs text-stone-500">Loading products...</p>
                </div>
              ) : products.length === 0 ? (
                <div className="p-12 text-center rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
                  <Gift className="w-10 h-10 text-stone-300 mx-auto" />
                  <h3 className="font-bold text-stone-800 dark:text-stone-200 text-sm">No Gift Card Products Yet</h3>
                  <p className="text-xs text-stone-500 max-w-sm mx-auto">
                    Start selling digital gift vouchers by adding your first product.
                  </p>
                  <button
                    onClick={openCreateProductModal}
                    className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-xs"
                  >
                    Add Product
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {products.map((p) => (
                    <div
                      key={p.id}
                      className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex justify-between items-start">
                          <h3 className="font-bold text-stone-900 dark:text-white text-base">
                            {p.name}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>

                        <p className="text-xs text-stone-500 line-clamp-2">
                          {p.description || 'Valid on all handcrafted beverages and pastry items.'}
                        </p>

                        <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-stone-400">Card Value:</span>
                            <span className="font-extrabold text-stone-900 dark:text-white">
                              {p.isCustomAmount
                                ? `₱${Number(p.minimumAmount)} – ₱${Number(p.maximumAmount)}`
                                : `₱${Number(p.fixedAmount).toFixed(2)}`}
                            </span>
                          </div>
                          {p.validityDays && (
                            <div className="flex justify-between text-stone-500 text-[11px]">
                              <span>Validity:</span>
                              <span>{p.validityDays} days</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                        <button
                          onClick={() => handleToggleProductStatus(p)}
                          className="w-1/2 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-stone-800 transition"
                        >
                          {p.status === 'ACTIVE' ? 'Pause Product' : 'Activate'}
                        </button>
                        <button
                          onClick={() => {
                            setEditingProduct(p);
                            setProdName(p.name);
                            setProdDesc(p.description || '');
                            setProdIsCustom(p.isCustomAmount);
                            setProdFixedAmt(p.fixedAmount ? Number(p.fixedAmount) : 500);
                            setProdMinAmt(p.minimumAmount ? Number(p.minimumAmount) : 100);
                            setProdMaxAmt(p.maximumAmount ? Number(p.maximumAmount) : 3000);
                            setProdValidity(p.validityDays || 365);
                            setProdTerms(p.termsAndConditions || '');
                            setIsProductModalOpen(true);
                          }}
                          className="w-1/2 py-2 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-bold transition"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ISSUED CARDS & LEDGER */}
          {activeTab === 'cards' && (
            <div className="space-y-6">
              {/* Search & Filters */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search recipient or code hint..."
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadIssuedCards()}
                    className="w-full pl-9 pr-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <select
                    value={cardStatusFilter}
                    onChange={(e) => {
                      setCardStatusFilter(e.target.value);
                      setTimeout(loadIssuedCards, 50);
                    }}
                    className="px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-700 dark:text-stone-300"
                  >
                    <option value="">All Statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="PARTIALLY_REDEEMED">Partially Redeemed</option>
                    <option value="FULLY_REDEEMED">Fully Redeemed</option>
                    <option value="PENDING_PAYMENT">Pending Payment</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="EXPIRED">Expired</option>
                  </select>

                  <button
                    onClick={loadIssuedCards}
                    className="p-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-600 transition"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {loadingCards ? (
                <div className="py-20 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto" />
                </div>
              ) : issuedCards.length === 0 ? (
                <div className="p-12 text-center rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                  <p className="text-xs text-stone-500">No gift cards found matching criteria.</p>
                </div>
              ) : (
                <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 dark:bg-stone-800/60 border-b border-stone-200 dark:border-stone-800 text-stone-500 uppercase tracking-wider font-semibold">
                        <tr>
                          <th className="py-3 px-4">Code Hint</th>
                          <th className="py-3 px-4">Recipient</th>
                          <th className="py-3 px-4">Original</th>
                          <th className="py-3 px-4">Current Balance</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Issued At</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                        {issuedCards.map((c) => {
                          const latestPay = c.payments && c.payments[0];
                          const canConfirmPayment = c.status === 'PENDING_PAYMENT' && latestPay;

                          return (
                            <tr key={c.id} className="hover:bg-stone-50/50 dark:hover:bg-stone-800/40 transition">
                              <td className="py-3.5 px-4 font-mono font-bold text-amber-700 dark:text-amber-400">
                                {c.codeHint}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-stone-900 dark:text-white">
                                  {c.recipientName}
                                </div>
                                <div className="text-[10px] text-stone-400">{c.recipientEmail}</div>
                              </td>
                              <td className="py-3.5 px-4 text-stone-600 dark:text-stone-300">
                                ₱{Number(c.originalAmount).toFixed(2)}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-stone-900 dark:text-white">
                                ₱{Number(c.currentBalance).toFixed(2)}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  c.status === 'ACTIVE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : c.status === 'PARTIALLY_REDEEMED'
                                    ? 'bg-blue-100 text-blue-800'
                                    : c.status === 'PENDING_PAYMENT'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-stone-100 text-stone-600'
                                }`}>
                                  {c.status}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-stone-400 text-[11px]">
                                {c.issuedAt ? new Date(c.issuedAt).toLocaleDateString('en-PH') : 'Pending'}
                              </td>
                              <td className="py-3.5 px-4 text-right space-x-2">
                                {canConfirmPayment && (
                                  <button
                                    onClick={() => handleConfirmPayment(latestPay.id)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-sm transition"
                                  >
                                    Verify Payment
                                  </button>
                                )}

                                <button
                                  onClick={() => handleToggleSuspend(c)}
                                  className="px-2 py-1 rounded-lg border border-stone-200 hover:bg-stone-100 text-[11px] text-stone-700 font-semibold"
                                  title={c.status === 'SUSPENDED' ? 'Reinstate Card' : 'Suspend Card'}
                                >
                                  {c.status === 'SUSPENDED' ? <Unlock className="w-3.5 h-3.5 inline" /> : <Lock className="w-3.5 h-3.5 inline" />}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: FINANCIAL ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              {loadingAnalytics ? (
                <div className="py-20 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto" />
                </div>
              ) : analytics ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                      <span className="text-xs font-semibold text-stone-400">Gross Issued Value</span>
                      <div className="text-2xl font-black text-stone-900 dark:text-white">
                        ₱{analytics.grossIssuedValue.toFixed(2)}
                      </div>
                      <span className="text-[11px] text-stone-400">{analytics.totalCardsCount} total cards issued</span>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                      <span className="text-xs font-semibold text-stone-400">Total Redeemed Value</span>
                      <div className="text-2xl font-black text-emerald-600">
                        ₱{analytics.totalRedeemedValue.toFixed(2)}
                      </div>
                      <span className="text-[11px] text-stone-400">{analytics.redeemedCount} fully spent</span>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                      <span className="text-xs font-semibold text-stone-400">Outstanding Liability</span>
                      <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                        ₱{analytics.outstandingLiability.toFixed(2)}
                      </div>
                      <span className="text-[11px] text-stone-400">{analytics.activeCount} active vouchers holding balances</span>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                      <span className="text-xs font-semibold text-stone-400">Expired Unredeemed (Breakage)</span>
                      <div className="text-2xl font-black text-stone-600">
                        ₱{analytics.expiredUnredeemedValue.toFixed(2)}
                      </div>
                      <span className="text-[11px] text-stone-400">Reconciled breakage</span>
                    </div>
                  </div>

                  {/* Recent Transactions Feed */}
                  <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-4">
                    <h3 className="text-sm font-bold text-stone-900 dark:text-white uppercase tracking-wider">
                      Recent Monetary Ledger Activity
                    </h3>

                    {analytics.recentTransactions.length === 0 ? (
                      <p className="text-xs text-stone-400">No transactions recorded yet.</p>
                    ) : (
                      <div className="space-y-2 divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                        {analytics.recentTransactions.map((tx) => (
                          <div key={tx.id} className="pt-2.5 flex justify-between items-center">
                            <div>
                              <div className="font-semibold text-stone-800 dark:text-stone-200">
                                {tx.description}
                              </div>
                              <div className="text-[10px] text-stone-400">
                                Card {tx.giftCard.codeHint} • {tx.giftCard.recipientName} • {new Date(tx.createdAt).toLocaleString('en-PH')}
                              </div>
                            </div>
                            <div className="text-right">
                              <span className={`font-bold ${tx.amount > 0 ? 'text-emerald-600' : 'text-stone-900 dark:text-white'}`}>
                                {tx.amount > 0 ? `+₱${Number(tx.amount).toFixed(2)}` : `-₱${Math.abs(Number(tx.amount)).toFixed(2)}`}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          )}

          {/* Product Create/Edit Modal */}
          {isProductModalOpen && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div 
                className="relative w-full max-w-md bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex justify-between items-center border-b border-stone-200 dark:border-stone-800 pb-3">
                  <h3 className="font-bold text-stone-900 dark:text-white text-sm">
                    {editingProduct ? 'Edit Gift Card Product' : 'Create Gift Card Product'}
                  </h3>
                  <button onClick={() => setIsProductModalOpen(false)}>
                    <X className="w-4 h-4 text-stone-400" />
                  </button>
                </div>

                <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Product Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Specialty Cold Brew & Beans Gift Voucher"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Redeemable on all handcrafted espresso drinks..."
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prodIsCustom}
                        onChange={(e) => setProdIsCustom(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span className="font-semibold text-stone-700 dark:text-stone-300">
                        Allow customer to choose custom amount
                      </span>
                    </label>
                  </div>

                  {!prodIsCustom ? (
                    <div>
                      <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                        Fixed Amount (PHP)
                      </label>
                      <input
                        type="number"
                        min="50"
                        step="50"
                        value={prodFixedAmt}
                        onChange={(e) => setProdFixedAmt(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white"
                        required
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                          Min Amount (₱)
                        </label>
                        <input
                          type="number"
                          min="50"
                          value={prodMinAmt}
                          onChange={(e) => setProdMinAmt(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                          Max Amount (₱)
                        </label>
                        <input
                          type="number"
                          min="100"
                          value={prodMaxAmt}
                          onChange={(e) => setProdMaxAmt(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white"
                          required
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Validity Period (Days after issuance)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={prodValidity}
                      onChange={(e) => setProdValidity(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white"
                    />
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsProductModalOpen(false)}
                      className="w-1/2 py-2.5 rounded-xl border border-stone-200 text-stone-600 font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingProduct}
                      className="w-1/2 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shadow"
                    >
                      {savingProduct ? 'Saving...' : 'Save Product'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
