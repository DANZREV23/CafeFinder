import React, { useState, useEffect } from 'react';
import { 
  Gift, 
  Sparkles, 
  CreditCard, 
  QrCode, 
  Clock, 
  MapPin, 
  Copy, 
  Check, 
  AlertCircle, 
  ChevronRight, 
  Loader2, 
  Eye, 
  EyeOff, 
  ArrowUpRight,
  ShieldCheck,
  Send,
  X,
  RefreshCw,
  LifeBuoy,
} from 'lucide-react';
import { CafeGiftCard, CafeGiftCardTransaction } from '../types/giftCard';
import { giftCardService } from '../services/giftCardService';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';

export const CustomerGiftCardsPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'RECEIVED' | 'PURCHASED'>('RECEIVED');
  const [receivedCards, setReceivedCards] = useState<CafeGiftCard[]>([]);
  const [purchasedCards, setPurchasedCards] = useState<CafeGiftCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Voucher Reveal Modal state
  const [revealingCard, setRevealingCard] = useState<CafeGiftCard | null>(null);
  const [revealedCode, setRevealedCode] = useState<string | null>(null);
  const [revealingLoading, setRevealingLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);

  // Selected card detail for transactions
  const [selectedCardDetail, setSelectedCardDetail] = useState<CafeGiftCard | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Payment proof submission state
  const [proofPaymentId, setProofPaymentId] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);
  const [proofSuccess, setProofSuccess] = useState(false);

  useEffect(() => {
    loadCards();
  }, []);

  const loadCards = async () => {
    setLoading(true);
    try {
      const res = await giftCardService.getMyGiftCards();
      if (res.success && res.data) {
        setReceivedCards(res.data.receivedCards);
        setPurchasedCards(res.data.purchasedCards);
      }
    } catch (err) {
      console.error('Failed to load customer cards:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadCards();
    setRefreshing(false);
  };

  const handleRevealCode = async (card: CafeGiftCard) => {
    setRevealingCard(card);
    setRevealedCode(null);
    setRevealError(null);
    setRevealingLoading(true);

    try {
      const res = await giftCardService.revealCode(card.id);
      if (res.success && res.data?.code) {
        setRevealedCode(res.data.code);
      } else {
        setRevealError('Unable to reveal code at this time.');
      }
    } catch (err: any) {
      setRevealError(err?.message || 'Failed to retrieve gift card code.');
    } finally {
      setRevealingLoading(false);
    }
  };

  const handleViewDetail = async (cardId: string) => {
    setDetailLoading(true);
    try {
      const res = await giftCardService.getCardDetails(cardId);
      if (res.success && res.data) {
        setSelectedCardDetail(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch card details:', err);
    } finally {
      setDetailLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofPaymentId || !proofUrl.trim()) return;

    setSubmittingProof(true);
    try {
      const res = await giftCardService.submitPaymentProof(proofPaymentId, proofUrl.trim(), proofNotes.trim());
      if (res.success) {
        setProofSuccess(true);
        setTimeout(() => {
          setProofPaymentId(null);
          setProofUrl('');
          setProofNotes('');
          setProofSuccess(false);
          loadCards();
        }, 1800);
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to submit proof');
    } finally {
      setSubmittingProof(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Active / Ready
          </span>
        );
      case 'PARTIALLY_REDEEMED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
            Partially Spent
          </span>
        );
      case 'FULLY_REDEEMED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400">
            Fully Redeemed
          </span>
        );
      case 'PENDING_PAYMENT':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Pending Payment
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300">
            Expired
          </span>
        );
      case 'SUSPENDED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            Suspended
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-700">
            {status}
          </span>
        );
    }
  };

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 uppercase tracking-wider">
              <Gift className="w-4 h-4" />
              <span>Customer Digital Wallet</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-white mt-1">
              My Cafe Gift Cards
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Manage your digital vouchers, check remaining balances, and show redemption codes in store.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="p-2.5 rounded-xl border border-stone-200 dark:border-stone-800 hover:bg-white dark:hover:bg-stone-900 text-stone-600 dark:text-stone-300 transition text-xs font-medium flex items-center gap-2"
              title="Refresh balances"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-amber-600' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Link
              to="/gift-cards"
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm transition flex items-center gap-2"
            >
              <Gift className="w-4 h-4" />
              <span>Buy or Send Gift</span>
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-stone-200 dark:border-stone-800 gap-6 text-sm font-bold">
          <button
            onClick={() => setActiveTab('RECEIVED')}
            className={`pb-3 transition relative flex items-center gap-2 ${
              activeTab === 'RECEIVED'
                ? 'text-amber-600 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400'
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-300'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>My Cards & Vouchers</span>
            <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-stone-100 dark:bg-stone-800 font-medium">
              {receivedCards.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('PURCHASED')}
            className={`pb-3 transition relative flex items-center gap-2 ${
              activeTab === 'PURCHASED'
                ? 'text-amber-600 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400'
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-300'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>Sent / Purchased Gifts</span>
            <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-stone-100 dark:bg-stone-800 font-medium">
              {purchasedCards.length}
            </span>
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="py-24 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto mb-3" />
            <p className="text-xs text-stone-500">Loading your gift cards...</p>
          </div>
        ) : activeTab === 'RECEIVED' ? (
          /* Received Cards View */
          receivedCards.length === 0 ? (
            <div className="py-20 text-center rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-8 space-y-4">
              <Gift className="w-12 h-12 text-stone-300 dark:text-stone-600 mx-auto" />
              <div>
                <h3 className="font-bold text-stone-900 dark:text-white text-base">
                  No Gift Cards Yet
                </h3>
                <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1">
                  When someone sends you a digital cafe voucher or you purchase one for yourself, it will appear here.
                </p>
              </div>
              <Link
                to="/gift-cards"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 transition"
              >
                <span>Browse Davao Cafe Gift Cards</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {receivedCards.map((card) => {
                const bal = Number(card.currentBalance);
                const orig = Number(card.originalAmount);
                const pct = orig > 0 ? (bal / orig) * 100 : 0;
                const isSpendable = card.status === 'ACTIVE' || card.status === 'PARTIALLY_REDEEMED';

                return (
                  <div
                    key={card.id}
                    className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      {/* Card Graphic Header */}
                      <div className="p-5 bg-gradient-to-br from-amber-800 to-stone-900 text-white relative">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <span className="text-[10px] uppercase font-bold tracking-wider text-amber-300">
                              {card.cafe?.name || 'Cafe Gift Card'}
                            </span>
                            <h3 className="text-lg font-bold text-white mt-0.5">
                              {card.product?.name || 'Specialty Voucher'}
                            </h3>
                          </div>
                          <div>{getStatusBadge(card.status)}</div>
                        </div>

                        {/* Balance display */}
                        <div className="mt-4 flex items-baseline justify-between">
                          <div>
                            <div className="text-[11px] text-amber-200/80">Available Balance</div>
                            <div className="text-2xl font-extrabold text-white">
                              ₱{bal.toFixed(2)}
                            </div>
                          </div>
                          <div className="text-right text-[11px] text-amber-200/80">
                            <div>Original: ₱{orig.toFixed(2)}</div>
                            <div className="font-mono text-stone-300 text-xs mt-0.5">{card.codeHint}</div>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full bg-black/30 h-1.5 rounded-full overflow-hidden mt-3">
                          <div
                            className="bg-amber-400 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(5, pct)}%` }}
                          />
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="p-5 space-y-3 text-xs">
                        {card.personalMessage && (
                          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/50 dark:border-amber-900/40 text-stone-700 dark:text-stone-300 italic">
                            "{card.personalMessage}"
                            <div className="text-[10px] font-bold text-amber-800 dark:text-amber-400 mt-1 not-italic">
                              — From {card.senderName}
                            </div>
                          </div>
                        )}

                        <div className="space-y-1.5 text-stone-500 dark:text-stone-400">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span className="truncate">{card.cafe?.city || 'Davao City'} • {card.cafe?.address || 'Participating branch'}</span>
                          </div>
                          {card.expiresAt && (
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                              <span>Expires: {new Date(card.expiresAt).toLocaleDateString('en-PH')}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="p-5 pt-0 grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleRevealCode(card)}
                        disabled={!isSpendable}
                        className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 disabled:opacity-40 text-white font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Redeem Code</span>
                      </button>

                      <button
                        onClick={() => handleViewDetail(card.id)}
                        className="py-2.5 px-3 rounded-xl border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold text-xs transition flex items-center justify-center gap-1"
                      >
                        <span>History</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Purchased Cards View */
          purchasedCards.length === 0 ? (
            <div className="py-20 text-center rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-8 space-y-4">
              <Send className="w-12 h-12 text-stone-300 dark:text-stone-600 mx-auto" />
              <div>
                <h3 className="font-bold text-stone-900 dark:text-white text-base">
                  No Purchased Gifts
                </h3>
                <p className="text-xs text-stone-500 max-w-sm mx-auto mt-1">
                  Surprise a friend with coffee! Send a digital gift card to their email address.
                </p>
              </div>
              <Link
                to="/gift-cards"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 transition"
              >
                <span>Browse Gift Cards</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {purchasedCards.map((card) => {
                const latestPay = card.latestPayment;
                const isPendingPay = card.status === 'PENDING_PAYMENT';

                return (
                  <div
                    key={card.id}
                    className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-stone-900 dark:text-white text-sm">
                          {card.product?.name || 'Gift Card'}
                        </span>
                        <span className="text-xs text-stone-400">•</span>
                        <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
                          {card.cafe?.name}
                        </span>
                        {getStatusBadge(card.status)}
                      </div>

                      <div className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap gap-x-4 gap-y-1">
                        <span>Recipient: <strong>{card.recipientName}</strong> ({card.recipientEmail})</span>
                        <span>Amount: <strong>₱{Number(card.originalAmount).toFixed(2)}</strong></span>
                        <span>Hint: <code className="font-mono">{card.codeHint}</code></span>
                        <span>Ordered: {new Date(card.createdAt).toLocaleDateString('en-PH')}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isPendingPay && latestPay && (
                        <button
                          onClick={() => setProofPaymentId(latestPay.id)}
                          className="px-3 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-xs transition border border-amber-500/30"
                        >
                          Submit Proof / Reference
                        </button>
                      )}

                      <button
                        onClick={() => handleViewDetail(card.id)}
                        className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold text-xs transition"
                      >
                        View Details
                      </button>

                      <Link
                        to={`/dashboard/support/new?category=GIFT_CARD_ISSUE&referenceType=GIFT_CARD&referenceId=${card.id}${card.cafeId ? `&cafeId=${card.cafeId}` : ''}&subject=${encodeURIComponent(`Gift Card Support (${card.codeHint || card.id})`)}`}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800 text-amber-700 dark:text-amber-400 font-semibold text-xs transition"
                      >
                        <LifeBuoy className="w-3.5 h-3.5" /> Support
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* Voucher Code Reveal Modal */}
        {revealingCard && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div 
              className="relative w-full max-w-md bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden p-6 space-y-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-stone-900 dark:text-white text-sm">
                      In-Store Digital Voucher
                    </h3>
                    <p className="text-[11px] text-stone-500">{revealingCard.cafe?.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => setRevealingCard(null)}
                  className="p-1.5 text-stone-400 hover:text-stone-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {revealingLoading ? (
                <div className="py-12 text-center space-y-3">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto" />
                  <p className="text-xs text-stone-500">Decrypting secure voucher code...</p>
                </div>
              ) : revealError ? (
                <div className="p-4 rounded-xl bg-red-50 text-red-700 text-xs">
                  {revealError}
                </div>
              ) : (
                <div className="space-y-5 text-center">
                  {/* Visual QR / Barcode Card */}
                  <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 space-y-4">
                    <div className="inline-block p-4 bg-white rounded-xl shadow-sm border border-stone-100">
                      {/* Stylized QR placeholder with clean visual representation */}
                      <QrCode className="w-36 h-36 text-stone-900 mx-auto" />
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                        Voucher Code (Show to Barista)
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-2">
                        <span className="font-mono text-lg font-extrabold tracking-wider text-amber-700 dark:text-amber-300">
                          {revealedCode}
                        </span>
                        <button
                          onClick={() => revealedCode && copyToClipboard(revealedCode)}
                          className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-white dark:hover:bg-stone-800 text-stone-500 hover:text-stone-900 transition"
                          title="Copy Code"
                        >
                          {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Balance reminder */}
                  <div className="flex justify-between items-center text-xs px-2">
                    <span className="text-stone-500">Remaining Balance:</span>
                    <span className="font-extrabold text-stone-900 dark:text-white text-sm">
                      ₱{Number(revealingCard.currentBalance).toFixed(2)}
                    </span>
                  </div>

                  <p className="text-[11px] text-stone-400">
                    The barista will input or scan this code on their POS register to verify and apply your credit.
                  </p>

                  <button
                    onClick={() => setRevealingCard(null)}
                    className="w-full py-2.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-bold text-xs"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Card Detail & Transaction History Modal */}
        {selectedCardDetail && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div 
              className="relative w-full max-w-lg bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden p-6 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
                <h3 className="font-bold text-stone-900 dark:text-white text-sm">
                  Gift Card Statement & Ledger
                </h3>
                <button
                  onClick={() => setSelectedCardDetail(null)}
                  className="p-1.5 text-stone-400 hover:text-stone-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Summary */}
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-stone-400">Cafe:</span>
                  <div className="font-semibold text-stone-900 dark:text-white">{selectedCardDetail.cafe?.name}</div>
                </div>
                <div>
                  <span className="text-stone-400">Current Balance:</span>
                  <div className="font-extrabold text-amber-600 dark:text-amber-400 text-sm">
                    ₱{Number(selectedCardDetail.currentBalance).toFixed(2)}
                  </div>
                </div>
                <div>
                  <span className="text-stone-400">Original Amount:</span>
                  <div className="font-semibold text-stone-700 dark:text-stone-300">
                    ₱{Number(selectedCardDetail.originalAmount).toFixed(2)}
                  </div>
                </div>
                <div>
                  <span className="text-stone-400">Status:</span>
                  <div className="mt-0.5">{getStatusBadge(selectedCardDetail.status)}</div>
                </div>
              </div>

              {/* Ledger Transactions */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Transaction History (Authoritative Ledger)
                </h4>

                {(!selectedCardDetail.transactions || selectedCardDetail.transactions.length === 0) ? (
                  <p className="text-xs text-stone-400 py-3 text-center">No transactions recorded yet.</p>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-2 divide-y divide-stone-100 dark:divide-stone-800">
                    {selectedCardDetail.transactions.map((tx) => (
                      <div key={tx.id} className="pt-2 flex justify-between items-start text-xs">
                        <div>
                          <div className="font-semibold text-stone-800 dark:text-stone-200">
                            {tx.description}
                          </div>
                          <div className="text-[10px] text-stone-400">
                            {new Date(tx.createdAt).toLocaleString('en-PH')}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className={`font-bold ${tx.amount > 0 ? 'text-emerald-600' : 'text-stone-900 dark:text-stone-100'}`}>
                            {tx.amount > 0 ? `+₱${Number(tx.amount).toFixed(2)}` : `-₱${Math.abs(Number(tx.amount)).toFixed(2)}`}
                          </div>
                          <div className="text-[10px] text-stone-400">
                            Bal: ₱{Number(tx.balanceAfter).toFixed(2)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <Link
                  to={`/dashboard/support/new?category=GIFT_CARD_ISSUE&referenceType=GIFT_CARD&referenceId=${selectedCardDetail.id}${selectedCardDetail.cafeId ? `&cafeId=${selectedCardDetail.cafeId}` : ''}&subject=${encodeURIComponent(`Gift Card Issue (${selectedCardDetail.codeHint || selectedCardDetail.id})`)}`}
                  className="w-1/2 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-900 flex items-center justify-center gap-1.5 transition"
                >
                  <LifeBuoy className="w-3.5 h-3.5" /> Report Gift Card Issue
                </Link>
                <button
                  onClick={() => setSelectedCardDetail(null)}
                  className="w-1/2 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-50 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Payment Proof Submission Modal */}
        {proofPaymentId && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div 
              className="relative w-full max-w-md bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
                <h3 className="font-bold text-stone-900 dark:text-white text-sm">
                  Submit Payment Reference / Receipt
                </h3>
                <button
                  onClick={() => setProofPaymentId(null)}
                  className="p-1.5 text-stone-400 hover:text-stone-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {proofSuccess ? (
                <div className="py-8 text-center space-y-2 text-emerald-600">
                  <Check className="w-10 h-10 mx-auto" />
                  <p className="font-bold text-sm">Proof Submitted Successfully!</p>
                  <p className="text-xs text-stone-500">The cafe staff will verify and activate your card.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmitProof} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Payment Reference / Transaction No. or Screenshot URL
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. GCash Ref: 10293848123 or https://..."
                      value={proofUrl}
                      onChange={(e) => setProofUrl(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Additional Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Paid via GCash account Maria S."
                      value={proofNotes}
                      onChange={(e) => setProofNotes(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none resize-none"
                    />
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setProofPaymentId(null)}
                      className="w-1/2 py-2.5 rounded-xl border border-stone-200 text-stone-600 font-semibold text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingProof}
                      className="w-1/2 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow transition disabled:opacity-50"
                    >
                      {submittingProof ? 'Submitting...' : 'Submit Proof'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
        </div>
      </PageContainer>
    </MainLayout>
  );
};

export default CustomerGiftCardsPage;
