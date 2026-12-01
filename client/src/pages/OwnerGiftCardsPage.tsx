import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useLocation, useNavigate, useParams } from 'react-router-dom';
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
  Unlock,
  Copy,
  Printer,
  ExternalLink,
  FileText,
  Sparkles,
  BadgeCheck,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import { 
  CafeGiftCardProduct, 
  CafeGiftCard, 
  GiftCardValidationResult, 
  OwnerGiftCardAnalytics,
  GiftCardStatus,
  GiftCardProductStatus,
  GiftCardPaymentMethod,
  IssueOverTheCounterInput,
  IssueOverTheCounterResult
} from '@/types/giftCard';

type TabType = 'pos' | 'products' | 'cards' | 'payments' | 'analytics';

export default function OwnerGiftCardsPage() {
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const [searchParams] = useSearchParams();
  const queryTab = searchParams.get('tab') as TabType;
  const initialTab: TabType = (routeTab as TabType) || queryTab || 'pos';

  const [cafes, setCafes] = useState<any[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState<string>('');
  const [loadingCafes, setLoadingCafes] = useState(true);

  // Tab State
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);

  useEffect(() => {
    if (routeTab && ['pos', 'products', 'cards', 'payments', 'analytics'].includes(routeTab)) {
      setActiveTab(routeTab as TabType);
    }
  }, [routeTab]);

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

  // Tab: Pending Payments / Approvals State
  const [pendingCards, setPendingCards] = useState<CafeGiftCard[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loadingPending, setLoadingPending] = useState(false);
  const [pendingSearch, setPendingSearch] = useState('');
  const [pendingMethodFilter, setPendingMethodFilter] = useState<string>('ALL');

  // Verify / Confirm Payment Modal
  const [verifyingPaymentCard, setVerifyingPaymentCard] = useState<CafeGiftCard | null>(null);
  const [verificationNote, setVerificationNote] = useState('Payment received and verified over the counter');
  const [confirmingLoading, setConfirmingLoading] = useState(false);

  // Over-The-Counter Issue Modal State
  const [isOtcModalOpen, setIsOtcModalOpen] = useState(false);
  const [otcAmount, setOtcAmount] = useState<number>(500);
  const [otcCustomAmount, setOtcCustomAmount] = useState<number>(500);
  const [otcIsCustom, setOtcIsCustom] = useState(false);
  const [otcProductId, setOtcProductId] = useState<string>('');
  const [otcRecipientName, setOtcRecipientName] = useState('Walk-in Customer');
  const [otcRecipientEmail, setOtcRecipientEmail] = useState('');
  const [otcSenderName, setOtcSenderName] = useState('In-Store Counter');
  const [otcPersonalMessage, setOtcPersonalMessage] = useState('');
  const [otcPaymentMethod, setOtcPaymentMethod] = useState<GiftCardPaymentMethod>('MANUAL_OVER_THE_COUNTER');
  const [otcReceiptRef, setOtcReceiptRef] = useState('');
  const [otcNotes, setOtcNotes] = useState('');
  const [otcActivateImmediately, setOtcActivateImmediately] = useState(true);
  const [otcSubmitting, setOtcSubmitting] = useState(false);
  const [lastOtcResult, setLastOtcResult] = useState<IssueOverTheCounterResult | null>(null);
  const [copiedOtcCode, setCopiedOtcCode] = useState(false);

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
      loadPendingPurchases();
      if (activeTab === 'products') loadProducts();
      if (activeTab === 'cards') loadIssuedCards();
      if (activeTab === 'payments') loadPendingPurchases();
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
        if (typeof res.data.pendingCount === 'number') {
          setPendingCount(res.data.pendingCount);
        }
      }
    } catch (err) {
      toast.error('Failed to load issued cards');
    } finally {
      setLoadingCards(false);
    }
  };

  const loadPendingPurchases = async () => {
    if (!selectedCafeId) return;
    setLoadingPending(true);
    try {
      const res = await giftCardService.getOwnerGiftCards(selectedCafeId, {
        status: 'PENDING_PAYMENT',
        limit: 50,
      });
      if (res.success && res.data) {
        setPendingCards(res.data.cards);
        setPendingCount(res.data.total ?? res.data.pendingCount ?? res.data.cards.length);
      }
    } catch (err) {
      console.error('Failed to load pending payments:', err);
    } finally {
      setLoadingPending(false);
    }
  };

  const handleOpenVerifyModal = (card: CafeGiftCard) => {
    setVerifyingPaymentCard(card);
    const methodLabel = 
      card.paymentMethod === 'MANUAL_OVER_THE_COUNTER'
        ? 'over the counter (Cash)'
        : card.paymentMethod === 'GCASH_QR_MANUAL'
        ? 'via GCash QR transfer'
        : 'via verified transfer';
    setVerificationNote(`Payment verified received ${methodLabel}`);
  };

  const handleExecutePaymentApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingPaymentCard) return;

    const paymentId = 
      verifyingPaymentCard.paymentId || 
      (verifyingPaymentCard.payments && verifyingPaymentCard.payments[0]?.id);

    if (!paymentId) {
      toast.error('No payment record associated with this card');
      return;
    }

    setConfirmingLoading(true);
    try {
      await giftCardService.confirmPayment(paymentId, verificationNote.trim() || undefined);
      toast.success('Payment confirmed! Gift card is now active and ready for in-store redemption.');
      setVerifyingPaymentCard(null);
      loadPendingPurchases();
      loadIssuedCards();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to approve payment');
    } finally {
      setConfirmingLoading(false);
    }
  };

  const handleCancelPendingCard = async (card: CafeGiftCard) => {
    const reason = window.prompt(
      'Enter reason for cancelling / rejecting this gift card order:',
      'Payment not received over the counter'
    );
    if (!reason) return;

    try {
      await giftCardService.cancelPendingCard(card.id, reason);
      toast.success('Gift card order cancelled.');
      loadPendingPurchases();
      loadIssuedCards();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to cancel card');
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

  const handleOpenOtcModal = () => {
    setOtcAmount(500);
    setOtcCustomAmount(500);
    setOtcIsCustom(false);
    setOtcProductId(products[0]?.id || '');
    setOtcRecipientName('Walk-in Customer');
    setOtcRecipientEmail('');
    setOtcSenderName(`${cafes.find(c => c.id === selectedCafeId)?.name || 'Cafe'} Counter`);
    setOtcPersonalMessage('');
    setOtcPaymentMethod('MANUAL_OVER_THE_COUNTER');
    setOtcReceiptRef('');
    setOtcNotes('');
    setOtcActivateImmediately(true);
    setIsOtcModalOpen(true);
  };

  const handleExecuteOtcIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalAmount = otcIsCustom ? otcCustomAmount : otcAmount;
    if (isNaN(finalAmount) || finalAmount <= 0) {
      toast.error('Card amount must be greater than zero');
      return;
    }

    setOtcSubmitting(true);
    try {
      const res = await giftCardService.issueOverTheCounter(selectedCafeId, {
        productId: otcProductId || undefined,
        amount: finalAmount,
        recipientName: otcRecipientName.trim() || 'Walk-in Customer',
        recipientEmail: otcRecipientEmail.trim() || undefined,
        senderName: otcSenderName.trim() || 'In-Store Counter',
        personalMessage: otcPersonalMessage.trim() || undefined,
        paymentMethod: otcPaymentMethod,
        receiptReference: otcReceiptRef.trim() || undefined,
        notes: otcNotes.trim() || undefined,
        activateImmediately: otcActivateImmediately,
      });

      if (res.success && res.data) {
        setLastOtcResult(res.data);
        setIsOtcModalOpen(false);
        toast.success(`Successfully issued ₱${finalAmount.toFixed(2)} gift card!`);
        loadPendingPurchases();
        loadIssuedCards();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to issue over-the-counter gift card');
    } finally {
      setOtcSubmitting(false);
    }
  };

  const handleCopyOtcCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedOtcCode(true);
    toast.success('Voucher code copied to clipboard!');
    setTimeout(() => setCopiedOtcCode(false), 2000);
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

  const filteredPendingCards = pendingCards.filter((c) => {
    const q = pendingSearch.toLowerCase().trim();
    const matchesSearch = 
      !q ||
      c.recipientName?.toLowerCase().includes(q) ||
      c.recipientEmail?.toLowerCase().includes(q) ||
      c.senderName?.toLowerCase().includes(q) ||
      c.codeHint?.toLowerCase().includes(q) ||
      c.providerReference?.toLowerCase().includes(q);

    const matchesMethod = 
      pendingMethodFilter === 'ALL' || 
      c.paymentMethod === pendingMethodFilter || 
      c.latestPayment?.method === pendingMethodFilter;

    return matchesSearch && matchesMethod;
  });

  return (
    <MainLayout>
      <PageContainer>
        <div className="space-y-8 py-6">
          {/* Header & Cafe Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
            <div className="space-y-1.5">
              <Link
                to="/owner"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Owner Dashboard
              </Link>
              <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                <Gift className="w-4 h-4" />
                <span>Management Portal</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-white mt-1">
                Gift Cards & Digital Vouchers
              </h1>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">
                In-store POS redemptions, counter cash verification, and digital voucher management.
              </p>
            </div>

            {/* Cafe Selector & Quick OTC Issue */}
            <div className="flex flex-wrap items-center gap-3">
              {cafes.length > 0 && (
                <div className="flex items-center gap-2 bg-stone-100 dark:bg-stone-800/80 p-1.5 rounded-xl border border-stone-300 dark:border-stone-700">
                  <Building2 className="w-4 h-4 text-stone-600 dark:text-stone-400 ml-2" />
                  <select
                    value={selectedCafeId}
                    onChange={(e) => setSelectedCafeId(e.target.value)}
                    className="bg-transparent text-xs font-bold text-stone-900 dark:text-white pr-4 py-1.5 focus:outline-none cursor-pointer"
                  >
                    {cafes.map((c) => (
                      <option key={c.id} value={c.id} className="bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                onClick={handleOpenOtcModal}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-bold text-xs shadow-xs transition flex items-center gap-2"
                title="Issue a new card for walk-in guest at the register"
              >
                <Plus className="w-4 h-4" />
                <span>Issue Over-The-Counter</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap border-b border-stone-200 dark:border-stone-800 gap-6 text-xs sm:text-sm font-bold">
            <button
              onClick={() => setActiveTab('pos')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'pos'
                  ? 'text-amber-700 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400 font-bold'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 font-medium'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>POS Quick Redeem</span>
            </button>

            <button
              onClick={() => setActiveTab('payments')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'payments'
                  ? 'text-amber-700 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400 font-bold'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 font-medium'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Pending Approvals</span>
              {pendingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-600 text-white animate-pulse shadow-xs">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('products')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'products'
                  ? 'text-amber-700 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400 font-bold'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 font-medium'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Gift Card Products</span>
            </button>

            <button
              onClick={() => setActiveTab('cards')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'cards'
                  ? 'text-amber-700 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400 font-bold'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 font-medium'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Issued Cards & Ledger</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`pb-3 transition flex items-center gap-2 ${
                activeTab === 'analytics'
                  ? 'text-amber-700 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400 font-bold'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 font-medium'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Financial Liability & Analytics</span>
            </button>
          </div>

          {/* TAB 1: POS QUICK REDEEM */}
          {activeTab === 'pos' && (
            <div className="space-y-6">
              {pendingCount > 0 && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                        {pendingCount} Gift Card {pendingCount === 1 ? 'Purchase' : 'Purchases'} Awaiting Counter Approval
                      </h3>
                      <p className="text-xs text-stone-700 dark:text-stone-300 font-medium">
                        Customers have submitted cash OTC or GCash QR payments waiting for your in-store confirmation.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('payments')}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 shadow-xs transition flex items-center justify-center gap-1.5"
                  >
                    <span>Review Approvals ({pendingCount})</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                {/* Cashier Voucher Input & Verification */}
                <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-6">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-extrabold text-stone-900 dark:text-white text-base">
                        Cashier POS Redemption Terminal
                      </h2>
                      <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">
                        Scan barcode/QR or type customer's voucher code below
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleValidateCode} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300 mb-2">
                        Voucher Code (Format: GC-XXXX-XXXX-XXXX)
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="GC-9X4F-7K2M-B8WV"
                          value={voucherCodeInput}
                          onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                          className="w-full px-4 py-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 font-mono text-base font-bold tracking-wider focus:ring-2 focus:ring-amber-500 focus:outline-none"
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
                          <span className="text-xs uppercase font-extrabold tracking-wider text-amber-700 dark:text-amber-400">
                            Active Digital Voucher
                          </span>
                          <h3 className="font-bold text-stone-900 dark:text-white text-base">
                            {validatedCard.recipientName}
                          </h3>
                          <p className="text-xs font-medium text-stone-600 dark:text-stone-300">
                            Gift from: {validatedCard.senderName}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-semibold text-stone-600 dark:text-stone-300">Available Balance</div>
                          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                            ₱{validatedCard.currentBalance.toFixed(2)}
                          </div>
                        </div>
                      </div>

                      {/* Execute Redemption Form */}
                      <form onSubmit={handleExecuteRedemption} className="pt-3 border-t border-amber-200/60 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-stone-800 dark:text-stone-200 mb-1">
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
                            <label className="block text-xs font-bold text-stone-800 dark:text-stone-200 mb-1">
                              POS Receipt / Bill No.
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. REC-10492"
                              value={receiptRef}
                              onChange={(e) => setReceiptRef(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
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
                      <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <h3 className="font-bold text-sm">Redemption Successful</h3>
                      </div>

                      <div className="p-4 rounded-xl bg-white dark:bg-stone-900 border border-emerald-100 dark:border-emerald-900/50 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-stone-600 dark:text-stone-400 font-medium">Customer:</span>
                          <span className="font-bold text-stone-900 dark:text-white">
                            {lastRedemptionReceipt.recipientName}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-stone-600 dark:text-stone-400 font-medium">Amount Deducted:</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            -₱{Number(lastRedemptionReceipt.redeemedAmount).toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-stone-600 dark:text-stone-400 font-medium">Remaining Balance:</span>
                          <span className="font-bold text-stone-900 dark:text-white">
                            ₱{Number(lastRedemptionReceipt.remainingBalance).toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-stone-100 dark:border-stone-800 pt-1.5">
                          <span className="text-stone-600 dark:text-stone-400 font-medium">Card Status:</span>
                          <span className="font-mono text-stone-800 dark:text-stone-200 font-bold">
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
                    <ul className="text-xs text-stone-700 dark:text-stone-300 font-medium space-y-2 list-disc list-inside leading-relaxed">
                      <li>Always verify that the voucher belongs to your cafe branch before deducting.</li>
                      <li>Cards support partial redemptions. The customer keeps any remaining balance for future visits.</li>
                      <li>Every balance change is authoritatively committed to the PostgreSQL monetary ledger.</li>
                      <li>If the card has ₱0.00 balance, the transaction will be safely prevented.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: PENDING APPROVALS (COUNTER PURCHASES & GCASH) */}
          {activeTab === 'payments' && (
            <div className="space-y-6">
              {/* Filter & Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-amber-600" />
                    <span>Pending Payment Approvals</span>
                    {pendingCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-600 text-white">
                        {pendingCount}
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">
                    Review and confirm cash collected at register, GCash QR scans, or bank deposits to immediately activate vouchers.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-stone-500 dark:text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search customer, reference..."
                      value={pendingSearch}
                      onChange={(e) => setPendingSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>

                  <select
                    value={pendingMethodFilter}
                    onChange={(e) => setPendingMethodFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold text-stone-800 dark:text-stone-200 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Payment Types</option>
                    <option value="MANUAL_OVER_THE_COUNTER">Cash Register / OTC</option>
                    <option value="GCASH_QR_MANUAL">GCash QR Manual</option>
                    <option value="PROVIDER_CHECKOUT">Online / Card Gateway</option>
                  </select>

                  <button
                    onClick={loadPendingPurchases}
                    className="p-2.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 transition"
                    title="Refresh list"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {loadingPending ? (
                <div className="py-20 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto mb-2" />
                  <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">Checking pending counter payments...</p>
                </div>
              ) : filteredPendingCards.length === 0 ? (
                <div className="p-12 text-center rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="font-bold text-stone-900 dark:text-white text-base">
                      All Caught Up!
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-300 font-medium max-w-sm mx-auto mt-1">
                      No gift card purchases are currently waiting for over-the-counter or QR payment verification.
                    </p>
                  </div>
                  <div className="pt-2">
                    <button
                      onClick={handleOpenOtcModal}
                      className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition inline-flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Issue New Card Over-The-Counter</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredPendingCards.map((card) => {
                      const method = card.paymentMethod || card.latestPayment?.method || card.latestPayment?.paymentMethod;
                      const refCode = card.providerReference || card.latestPayment?.providerReference;
                      const proofUrl = card.paymentProofUrl || card.latestPayment?.paymentProofUrl;
                      const notes = card.customerNotes || card.latestPayment?.customerNotes;

                      return (
                        <div
                          key={card.id}
                          className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-amber-200/80 dark:border-amber-900/40 shadow-xs flex flex-col justify-between space-y-4"
                        >
                          <div className="space-y-3">
                            {/* Header: Amount and Payment Badge */}
                            <div className="flex justify-between items-start">
                              <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">
                                  {card.productName || 'Gift Card Order'}
                                </span>
                                <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                                  ₱{Number(card.originalAmount || 0).toFixed(2)}
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${
                                  method === 'MANUAL_OVER_THE_COUNTER'
                                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                                    : method === 'GCASH_QR_MANUAL'
                                    ? 'bg-blue-100 text-blue-900 dark:bg-blue-950/70 dark:text-blue-300'
                                    : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300'
                                }`}
                              >
                                {method === 'MANUAL_OVER_THE_COUNTER'
                                  ? 'Cash / OTC'
                                  : method === 'GCASH_QR_MANUAL'
                                  ? 'GCash QR'
                                  : 'Provider'}
                              </span>
                            </div>

                            {/* Recipient and Buyer */}
                            <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 space-y-1.5 text-xs">
                              <div className="flex justify-between">
                                <span className="text-stone-600 dark:text-stone-400 font-semibold">Recipient:</span>
                                <span className="font-bold text-stone-900 dark:text-white">
                                  {card.recipientName}
                                </span>
                              </div>
                              {card.recipientEmail && (
                                <div className="flex justify-between text-xs">
                                  <span className="text-stone-600 dark:text-stone-400 font-semibold">Email:</span>
                                  <span className="font-mono text-stone-800 dark:text-stone-200 font-medium">
                                    {card.recipientEmail}
                                  </span>
                                </div>
                              )}
                              <div className="flex justify-between">
                                <span className="text-stone-600 dark:text-stone-400 font-semibold">Buyer / Sender:</span>
                                <span className="text-stone-900 dark:text-stone-100 font-bold">
                                  {card.senderName}
                                </span>
                              </div>
                              {card.createdAt && (
                                <div className="flex justify-between text-xs pt-1.5 border-t border-stone-200/70 dark:border-stone-700/70">
                                  <span className="text-stone-600 dark:text-stone-400 font-semibold">Submitted:</span>
                                  <span className="text-stone-800 dark:text-stone-200 font-medium">
                                    {new Date(card.createdAt).toLocaleTimeString('en-PH', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                      month: 'short',
                                      day: 'numeric'
                                    })}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Reference / Proof */}
                            {(refCode || proofUrl || notes) && (
                              <div className="space-y-1 text-xs">
                                {refCode && (
                                  <div className="flex items-center justify-between text-xs bg-stone-100 dark:bg-stone-800 px-2.5 py-1.5 rounded-lg font-mono">
                                    <span className="text-stone-600 dark:text-stone-400 font-semibold">Ref Code:</span>
                                    <span className="font-bold text-stone-900 dark:text-white">{refCode}</span>
                                  </div>
                                )}
                                {proofUrl && (
                                  <a
                                    href={proofUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 underline flex items-center gap-1 font-bold pt-1"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>View Customer Proof Slip</span>
                                  </a>
                                )}
                                {notes && (
                                  <p className="text-xs text-stone-700 dark:text-stone-200 italic font-medium bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
                                    "{notes}"
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Approval Actions */}
                          <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex gap-2">
                            <button
                              onClick={() => handleCancelPendingCard(card)}
                              className="w-1/3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold transition"
                            >
                              Reject
                            </button>
                            <button
                              onClick={() => handleOpenVerifyModal(card)}
                              className="w-2/3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs shadow-xs transition flex items-center justify-center gap-1.5"
                            >
                              <BadgeCheck className="w-4 h-4" />
                              <span>Approve & Activate</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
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
                  <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">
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
                  <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">Loading products...</p>
                </div>
              ) : products.length === 0 ? (
                <div className="p-12 text-center rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3">
                  <Gift className="w-10 h-10 text-stone-400 dark:text-stone-500 mx-auto" />
                  <h3 className="font-bold text-stone-900 dark:text-white text-base">No Gift Card Products Yet</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 font-medium max-w-sm mx-auto">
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
                            className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                              p.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-300'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>

                        <p className="text-xs text-stone-600 dark:text-stone-300 font-medium line-clamp-2">
                          {p.description || 'Valid on all handcrafted beverages and pastry items.'}
                        </p>

                        <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 space-y-1.5 text-xs">
                          <div className="flex justify-between items-center">
                            <span className="text-stone-600 dark:text-stone-400 font-semibold">Card Value:</span>
                            <span className="font-extrabold text-stone-900 dark:text-white">
                              {p.isCustomAmount
                                ? `₱${Number(p.minimumAmount || 0)} – ₱${Number(p.maximumAmount || 0)}`
                                : `₱${Number(p.fixedAmount || 0).toFixed(2)}`}
                            </span>
                          </div>
                          {p.validityDays && (
                            <div className="flex justify-between text-stone-600 dark:text-stone-400 font-medium text-xs">
                              <span>Validity:</span>
                              <span className="font-semibold text-stone-800 dark:text-stone-200">{p.validityDays} days</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                        <button
                          onClick={() => handleToggleProductStatus(p)}
                          className="w-1/2 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-bold text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition"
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
                          className="w-1/2 py-2 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-bold transition hover:opacity-90"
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
                  <Search className="w-4 h-4 text-stone-500 dark:text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search recipient or code hint..."
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadIssuedCards()}
                    className="w-full pl-9 pr-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <select
                    value={cardStatusFilter}
                    onChange={(e) => {
                      setCardStatusFilter(e.target.value);
                      setTimeout(loadIssuedCards, 50);
                    }}
                    className="px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold text-stone-800 dark:text-stone-200 focus:outline-none cursor-pointer"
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
                    className="p-2.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 transition"
                    title="Refresh list"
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
                  <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">No gift cards found matching criteria.</p>
                </div>
              ) : (
                <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-100 dark:bg-stone-800/80 border-b border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 uppercase tracking-wider font-bold">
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
                          const latestPay = c.latestPayment || (c.payments && c.payments[0]);
                          const canConfirmPayment = c.status === 'PENDING_PAYMENT';

                          return (
                            <tr key={c.id} className="hover:bg-stone-50/70 dark:hover:bg-stone-800/50 transition">
                              <td className="py-3.5 px-4 font-mono font-extrabold text-amber-700 dark:text-amber-400 text-sm">
                                {c.codeHint}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-stone-900 dark:text-white">
                                  {c.recipientName}
                                </div>
                                <div className="text-xs text-stone-600 dark:text-stone-300 font-medium">{c.recipientEmail}</div>
                              </td>
                              <td className="py-3.5 px-4 text-stone-800 dark:text-stone-200 font-medium">
                                ₱{Number(c.originalAmount || 0).toFixed(2)}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-stone-900 dark:text-white">
                                ₱{Number(c.currentBalance || 0).toFixed(2)}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                                  c.status === 'ACTIVE'
                                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300'
                                    : c.status === 'PARTIALLY_REDEEMED'
                                    ? 'bg-blue-100 text-blue-900 dark:bg-blue-950/70 dark:text-blue-300'
                                    : c.status === 'PENDING_PAYMENT'
                                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300'
                                    : 'bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-300'
                                }`}>
                                  {c.status}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-stone-700 dark:text-stone-300 text-xs font-medium">
                                {c.issuedAt ? new Date(c.issuedAt).toLocaleDateString('en-PH') : 'Pending'}
                              </td>
                              <td className="py-3.5 px-4 text-right space-x-2">
                                {canConfirmPayment && (
                                  <button
                                    onClick={() => handleOpenVerifyModal(c)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition inline-flex items-center gap-1"
                                    title="Review & Confirm Payment"
                                  >
                                    <BadgeCheck className="w-3.5 h-3.5" />
                                    <span>Verify Payment</span>
                                  </button>
                                )}

                                <button
                                  onClick={() => handleToggleSuspend(c)}
                                  className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs text-stone-800 dark:text-stone-200 font-bold"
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
              ) : analytics ? (() => {
                const grossIssued = Number(analytics?.grossIssuedValue ?? (analytics as any)?.totalFaceValueIssued ?? 0);
                const totalRedeemed = Number(analytics?.totalRedeemedValue ?? 0);
                const liability = Number(analytics?.outstandingLiability ?? (analytics as any)?.totalOutstandingBalance ?? 0);
                const breakage = Number(analytics?.expiredUnredeemedValue ?? 0);
                const totalCards = Number(analytics?.totalCardsCount ?? (analytics as any)?.totalIssuedCount ?? 0);
                const redeemed = Number(analytics?.redeemedCount ?? (analytics as any)?.fullyRedeemedCount ?? 0);
                const active = Number(analytics?.activeCount ?? 0);
                const txList = Array.isArray(analytics?.recentTransactions) ? analytics.recentTransactions : [];

                return (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                      <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">Gross Issued Value</span>
                        <div className="text-2xl font-black text-stone-900 dark:text-white">
                          ₱{grossIssued.toFixed(2)}
                        </div>
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">{totalCards} total cards issued</span>
                      </div>

                      <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">Total Redeemed Value</span>
                        <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                          ₱{totalRedeemed.toFixed(2)}
                        </div>
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">{redeemed} fully spent</span>
                      </div>

                      <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">Outstanding Liability</span>
                        <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                          ₱{liability.toFixed(2)}
                        </div>
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">{active} active vouchers holding balances</span>
                      </div>

                      <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">Expired Unredeemed (Breakage)</span>
                        <div className="text-2xl font-black text-stone-700 dark:text-stone-300">
                          ₱{breakage.toFixed(2)}
                        </div>
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">Reconciled breakage</span>
                      </div>
                    </div>

                    {/* Recent Transactions Feed */}
                    <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-4">
                      <h3 className="text-sm font-extrabold text-stone-900 dark:text-white uppercase tracking-wider">
                        Recent Monetary Ledger Activity
                      </h3>

                      {txList.length === 0 ? (
                        <p className="text-xs text-stone-600 dark:text-stone-300 font-medium">No transactions recorded yet.</p>
                      ) : (
                        <div className="space-y-2 divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                          {txList.map((tx) => {
                            const txAmt = Number(tx?.amount ?? 0);
                            const codeHint = tx?.giftCard?.codeHint || 'Voucher';
                            const recipient = tx?.giftCard?.recipientName || 'Customer';
                            const dateStr = tx?.createdAt ? new Date(tx.createdAt).toLocaleString('en-PH') : '';
                            return (
                              <div key={tx.id} className="pt-2.5 flex justify-between items-center">
                                <div>
                                  <div className="font-bold text-stone-900 dark:text-white text-xs">
                                    {tx.description}
                                  </div>
                                  <div className="text-xs text-stone-600 dark:text-stone-400 font-medium">
                                    Card {codeHint} • {recipient} • {dateStr}
                                  </div>
                                </div>
                                <div className="text-right">
                                  <span className={`font-bold ${txAmt > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-900 dark:text-white'}`}>
                                    {txAmt > 0 ? `+₱${txAmt.toFixed(2)}` : `-₱${Math.abs(txAmt).toFixed(2)}`}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                );
              })() : null}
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
                  <h3 className="font-extrabold text-stone-900 dark:text-white text-sm">
                    {editingProduct ? 'Edit Gift Card Product' : 'Create Gift Card Product'}
                  </h3>
                  <button
                    onClick={() => setIsProductModalOpen(false)}
                    className="p-1 rounded-lg text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                      Product Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Specialty Cold Brew & Beans Gift Voucher"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Redeemable on all handcrafted espresso drinks..."
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:ring-2 focus:ring-amber-500 focus:outline-none"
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
                      <span className="font-bold text-stone-800 dark:text-stone-200">
                        Allow customer to choose custom amount
                      </span>
                    </label>
                  </div>

                  {!prodIsCustom ? (
                    <div>
                      <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                        Fixed Amount (PHP)
                      </label>
                      <input
                        type="number"
                        min="50"
                        step="50"
                        value={prodFixedAmt}
                        onChange={(e) => setProdFixedAmt(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        required
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                          Min Amount (₱)
                        </label>
                        <input
                          type="number"
                          min="50"
                          value={prodMinAmt}
                          onChange={(e) => setProdMinAmt(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                          Max Amount (₱)
                        </label>
                        <input
                          type="number"
                          min="100"
                          value={prodMaxAmt}
                          onChange={(e) => setProdMaxAmt(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                          required
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                      Validity Period (Days after issuance)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={prodValidity}
                      onChange={(e) => setProdValidity(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsProductModalOpen(false)}
                      className="w-1/2 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 font-bold transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingProduct}
                      className="w-1/2 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold shadow-sm transition"
                    >
                      {savingProduct ? 'Saving...' : 'Save Product'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Over-The-Counter Card Issuance Modal */}
          {isOtcModalOpen && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div
                className="relative w-full max-w-lg bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-5 my-8"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex justify-between items-center border-b border-stone-200 dark:border-stone-800 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                      <Plus className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-stone-900 dark:text-white text-sm">
                        Issue Gift Card Over-The-Counter
                      </h3>
                      <p className="text-xs text-stone-600 dark:text-stone-300 font-medium mt-0.5">
                        Create and activate an instant voucher at the register
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsOtcModalOpen(false)}
                    className="p-1 rounded-lg text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleExecuteOtcIssue} className="space-y-4 text-xs">
                  {/* Branch selector if multiple */}
                  {cafes.length > 1 && (
                    <div>
                      <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                        Cafe Branch
                      </label>
                      <select
                        value={selectedCafeId}
                        onChange={(e) => setSelectedCafeId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-bold"
                      >
                        {cafes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Card Value & Presets */}
                  <div>
                    <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1.5">
                      Card Value (₱ PHP)
                    </label>
                    <div className="flex flex-wrap gap-2 mb-2">
                      {[100, 250, 500, 1000, 2000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setOtcAmount(preset)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                            otcAmount === preset
                              ? 'bg-amber-600 text-white shadow-xs'
                              : 'bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200/80 dark:border-stone-700/60'
                          }`}
                        >
                          ₱{preset}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-stone-500 dark:text-stone-400">
                        ₱
                      </span>
                      <input
                        type="number"
                        min="50"
                        step="10"
                        value={otcAmount || ''}
                        onChange={(e) => setOtcAmount(Number(e.target.value))}
                        placeholder="Enter custom amount"
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-bold text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none placeholder:text-stone-400 dark:placeholder:text-stone-500"
                        required
                      />
                    </div>
                  </div>

                  {/* Recipient & Sender */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                        Recipient Name *
                      </label>
                      <input
                        type="text"
                        value={otcRecipientName}
                        onChange={(e) => setOtcRecipientName(e.target.value)}
                        placeholder="e.g. Walk-in Guest / Maria Santos"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none placeholder:text-stone-400 dark:placeholder:text-stone-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                        Recipient Email (Optional)
                      </label>
                      <input
                        type="email"
                        value={otcRecipientEmail}
                        onChange={(e) => setOtcRecipientEmail(e.target.value)}
                        placeholder="guest@example.com"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none placeholder:text-stone-400 dark:placeholder:text-stone-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                        Buyer / Sender Name
                      </label>
                      <input
                        type="text"
                        value={otcSenderName}
                        onChange={(e) => setOtcSenderName(e.target.value)}
                        placeholder="Counter Guest"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none placeholder:text-stone-400 dark:placeholder:text-stone-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                        POS / Register Receipt # (Optional)
                      </label>
                      <input
                        type="text"
                        value={otcReceiptRef}
                        onChange={(e) => setOtcReceiptRef(e.target.value)}
                        placeholder="e.g. POS-20419"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none placeholder:text-stone-400 dark:placeholder:text-stone-500"
                      />
                    </div>
                  </div>

                  {/* Payment Method Selector */}
                  <div>
                    <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1.5">
                      Payment Collection Method
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setOtcPaymentMethod('MANUAL_OVER_THE_COUNTER')}
                        className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition ${
                          otcPaymentMethod === 'MANUAL_OVER_THE_COUNTER'
                            ? 'border-amber-600 bg-amber-500/10 text-amber-900 dark:text-amber-200 font-bold'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 text-stone-800 dark:text-stone-200 hover:border-stone-300 dark:hover:border-stone-600'
                        }`}
                      >
                        <span className="text-[11px] font-extrabold">Cash Register</span>
                        <span className="text-[10px] text-stone-600 dark:text-stone-400 font-medium mt-0.5">In-store cash</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setOtcPaymentMethod('GCASH_QR_MANUAL')}
                        className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition ${
                          otcPaymentMethod === 'GCASH_QR_MANUAL'
                            ? 'border-blue-600 bg-blue-500/10 text-blue-900 dark:text-blue-200 font-bold'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 text-stone-800 dark:text-stone-200 hover:border-stone-300 dark:hover:border-stone-600'
                        }`}
                      >
                        <span className="text-[11px] font-extrabold">GCash QR</span>
                        <span className="text-[10px] text-stone-600 dark:text-stone-400 font-medium mt-0.5">Counter QR scan</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setOtcPaymentMethod('PROVIDER_CHECKOUT')}
                        className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition ${
                          otcPaymentMethod === 'PROVIDER_CHECKOUT'
                            ? 'border-emerald-600 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 font-bold'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 text-stone-800 dark:text-stone-200 hover:border-stone-300 dark:hover:border-stone-600'
                        }`}
                      >
                        <span className="text-[11px] font-extrabold">POS Terminal</span>
                        <span className="text-[10px] text-stone-600 dark:text-stone-400 font-medium mt-0.5">Card / Debit</span>
                      </button>
                    </div>
                  </div>

                  {/* Immediate Activation Checkbox */}
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={otcActivateImmediately}
                        onChange={(e) => setOtcActivateImmediately(e.target.checked)}
                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                      />
                      <div>
                        <span className="font-bold text-stone-900 dark:text-white text-xs">
                          Activate Immediately (Payment Collected in Full)
                        </span>
                        <p className="text-xs text-stone-700 dark:text-stone-300 font-medium mt-0.5">
                          Instantly registers the card as ACTIVE in the monetary ledger and generates an active voucher code for the guest.
                        </p>
                      </div>
                    </label>
                  </div>

                  <div className="pt-2 flex gap-3">
                    <button
                      type="button"
                      onClick={() => setIsOtcModalOpen(false)}
                      className="w-1/3 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 font-bold transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={otcSubmitting || otcAmount <= 0}
                      className="w-2/3 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {otcSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Generating Card Voucher...</span>
                        </>
                      ) : (
                        <>
                          <BadgeCheck className="w-4 h-4" />
                          <span>Issue ₱{otcAmount ? otcAmount.toFixed(2) : '0.00'} Card</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* OTC Result Voucher Slip Modal */}
          {lastOtcResult && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
              <div
                className="relative w-full max-w-md bg-white dark:bg-stone-900 rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-6 my-8 text-center"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="font-extrabold text-stone-900 dark:text-white text-lg">
                    Gift Card Successfully Issued!
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 font-medium mt-1">
                    The voucher has been created and logged in the monetary ledger.
                  </p>
                </div>

                {/* Printable Digital Card Slip */}
                <div className="p-6 rounded-2xl bg-gradient-to-br from-amber-900 via-stone-900 to-amber-950 text-white shadow-lg space-y-5 text-left border border-amber-800/40">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                        {lastOtcResult.cafeName}
                      </span>
                      <h4 className="font-extrabold text-base text-white">
                        Official Gift Voucher
                      </h4>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {lastOtcResult.status}
                    </span>
                  </div>

                  {/* Code Display */}
                  <div className="p-3.5 rounded-xl bg-black/50 border border-white/15 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-stone-300 block">
                        Voucher Security Code
                      </span>
                      <span className="font-mono text-base font-black tracking-widest text-amber-300">
                        {lastOtcResult.code}
                      </span>
                    </div>
                    <button
                      onClick={() => handleCopyOtcCode(lastOtcResult.code)}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-stone-200 transition"
                      title="Copy Code"
                    >
                      {copiedOtcCode ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-[10px] text-stone-300 uppercase font-bold block">Recipient</span>
                      <span className="font-bold text-white text-sm">{lastOtcResult.recipientName}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-stone-300 uppercase font-bold block">Card Value</span>
                      <span className="text-lg font-black text-amber-300">
                        ₱{Number(lastOtcResult.amount || 0).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {lastOtcResult.expiresAt && (
                    <div className="text-[11px] text-stone-300 border-t border-white/15 pt-2 flex justify-between font-medium">
                      <span>Valid until:</span>
                      <span className="text-amber-200 font-bold">
                        {new Date(lastOtcResult.expiresAt).toLocaleDateString('en-PH')}
                      </span>
                    </div>
                  )}
                </div>

                {/* Slip Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => window.print()}
                    className="w-1/2 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Slip</span>
                  </button>

                  <button
                    onClick={() => setLastOtcResult(null)}
                    className="w-1/2 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow transition flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>Done</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Payment Verification / Approval Modal */}
          {verifyingPaymentCard && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div
                className="relative w-full max-w-md bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-5 my-8"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex justify-between items-center border-b border-stone-200 dark:border-stone-800 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                      <BadgeCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-stone-900 dark:text-white text-sm">
                        Confirm Counter Payment
                      </h3>
                      <p className="text-xs text-stone-600 dark:text-stone-300 font-medium mt-0.5">
                        Verify customer transaction to activate voucher
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setVerifyingPaymentCard(null)}
                    className="p-1 rounded-lg text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  {/* Order Summary Box */}
                  <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/60 space-y-2 border border-stone-200/80 dark:border-stone-700/80">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">Voucher Value:</span>
                      <span className="text-xl font-black text-amber-600 dark:text-amber-400">
                        ₱{Number(verifyingPaymentCard.originalAmount || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">Recipient:</span>
                      <span className="font-bold text-stone-900 dark:text-white">
                        {verifyingPaymentCard.recipientName}
                      </span>
                    </div>
                    {verifyingPaymentCard.recipientEmail && (
                      <div className="flex justify-between text-[11px]">
                        <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">Email:</span>
                        <span className="font-mono text-stone-700 dark:text-stone-300 font-medium">
                          {verifyingPaymentCard.recipientEmail}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">Buyer / Sender:</span>
                      <span className="font-medium text-stone-900 dark:text-white">
                        {verifyingPaymentCard.senderName}
                      </span>
                    </div>
                  </div>

                  {/* Payment Details Provided by Customer */}
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">Payment Type:</span>
                      <span className="font-extrabold text-stone-900 dark:text-white">
                        {verifyingPaymentCard.paymentMethod === 'MANUAL_OVER_THE_COUNTER'
                          ? 'Cash Register / Over-The-Counter'
                          : verifyingPaymentCard.paymentMethod === 'GCASH_QR_MANUAL'
                          ? 'GCash QR (Counter Scan)'
                          : 'Online Gateway'}
                      </span>
                    </div>

                    {(verifyingPaymentCard.providerReference || verifyingPaymentCard.latestPayment?.providerReference) && (
                      <div className="flex justify-between items-center font-mono text-[11px]">
                        <span className="text-stone-600 dark:text-stone-400 font-semibold">Reference #:</span>
                        <span className="font-bold text-amber-700 dark:text-amber-400">
                          {verifyingPaymentCard.providerReference || verifyingPaymentCard.latestPayment?.providerReference}
                        </span>
                      </div>
                    )}

                    {(verifyingPaymentCard.paymentProofUrl || verifyingPaymentCard.latestPayment?.paymentProofUrl) && (
                      <div className="pt-1 border-t border-amber-500/20">
                        <a
                          href={verifyingPaymentCard.paymentProofUrl || verifyingPaymentCard.latestPayment?.paymentProofUrl || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 underline flex items-center gap-1 font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Uploaded Customer Proof Slip</span>
                        </a>
                      </div>
                    )}

                    {verifyingPaymentCard.customerNotes && (
                      <p className="text-xs text-stone-700 dark:text-stone-200 font-medium italic pt-1">
                        Note: "{verifyingPaymentCard.customerNotes}"
                      </p>
                    )}
                  </div>

                  {/* Cashier Verification Note Field */}
                  <div>
                    <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                      Staff / Register Verification Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={verificationNote}
                      onChange={(e) => setVerificationNote(e.target.value)}
                      placeholder="e.g. Cash received in full at Register 1"
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none placeholder:text-stone-400 dark:placeholder:text-stone-500"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCancelPendingCard(verifyingPaymentCard)}
                    className="w-1/3 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition"
                  >
                    Reject Order
                  </button>
                  <button
                    type="button"
                    onClick={handleExecutePaymentApproval}
                    disabled={confirmingLoading}
                    className="w-2/3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-extrabold text-xs shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {confirmingLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Activating Voucher...</span>
                      </>
                    ) : (
                      <>
                        <BadgeCheck className="w-4 h-4" />
                        <span>Confirm Payment & Activate</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
