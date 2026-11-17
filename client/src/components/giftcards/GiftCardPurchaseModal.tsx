import React, { useState, useEffect } from 'react';
import { 
  X, 
  Gift, 
  CreditCard, 
  QrCode, 
  Building2, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Calendar
} from 'lucide-react';
import { CafeGiftCardProduct, GiftCardPaymentMethod } from '../../types/giftCard';
import { giftCardService } from '../../services/giftCardService';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

interface GiftCardPurchaseModalProps {
  product: CafeGiftCardProduct;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const GiftCardPurchaseModal: React.FC<GiftCardPurchaseModalProps> = ({
  product,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'FORM' | 'CONFIRMATION'>('FORM');
  const [deliveryType, setDeliveryType] = useState<'GIFT' | 'SELF'>('GIFT');
  
  // Amount state
  const defaultAmount = product.fixedAmount 
    ? Number(product.fixedAmount) 
    : product.minimumAmount 
    ? Number(product.minimumAmount) 
    : 500;
  const [amount, setAmount] = useState<number>(defaultAmount);

  // Form fields
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [senderName, setSenderName] = useState('');
  const [personalMessage, setPersonalMessage] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<GiftCardPaymentMethod>(
    'GCASH_QR_MANUAL'
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Confirmation payload
  const [purchaseResult, setPurchaseResult] = useState<{
    giftCardId: string;
    amount: number;
    currency: string;
    payment: {
      paymentId: string;
      instructions: string;
      accountDetails?: {
        accountName: string;
        accountNumber: string;
        bankOrProvider: string;
      };
    };
  } | null>(null);

  useEffect(() => {
    if (user) {
      setSenderName(user.name || '');
      if (deliveryType === 'SELF') {
        setRecipientName(user.name || '');
        setRecipientEmail(user.email || '');
      }
    }
  }, [user, deliveryType]);

  if (!isOpen) return null;

  const minAmt = product.minimumAmount ? Number(product.minimumAmount) : 100;
  const maxAmt = product.maximumAmount ? Number(product.maximumAmount) : 10000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (product.isCustomAmount) {
      if (amount < minAmt || amount > maxAmt) {
        setError(`Amount must be between ₱${minAmt.toLocaleString()} and ₱${maxAmt.toLocaleString()}`);
        return;
      }
    }

    if (!recipientName.trim()) {
      setError('Please provide a recipient name');
      return;
    }
    if (!recipientEmail.trim() || !recipientEmail.includes('@')) {
      setError('Please provide a valid recipient email');
      return;
    }
    if (!senderName.trim()) {
      setError('Please provide your name');
      return;
    }

    setSubmitting(true);
    try {
      const res = await giftCardService.purchaseGiftCard({
        productId: product.id,
        customAmount: product.isCustomAmount ? amount : undefined,
        recipientName: recipientName.trim(),
        recipientEmail: recipientEmail.trim(),
        senderName: senderName.trim(),
        personalMessage: personalMessage.trim() || undefined,
        deliveryMethod: deliveryType === 'SELF' ? 'SELF' : 'EMAIL',
        paymentMethod,
        idempotencyKey: `gift-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      });

      if (res.success && res.data) {
        setPurchaseResult(res.data);
        setStep('CONFIRMATION');
        if (onSuccess) onSuccess();
      } else {
        setError(res.message || 'Failed to initiate purchase');
      }
    } catch (err: any) {
      setError(err?.message || 'An unexpected error occurred. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div 
        className={`relative w-full ${step === 'FORM' ? 'max-w-4xl' : 'max-w-xl'} bg-white dark:bg-stone-900 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden my-4 sm:my-6 transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative px-5 sm:px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-white">
                {step === 'FORM' ? 'Send a Digital Cafe Gift Card' : 'Order Placed — Payment Instructions'}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {product.cafe?.name || 'CafeFinder Davao'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-2.5 text-red-700 dark:text-red-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'FORM' ? (
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6 items-start">
                {/* LEFT COLUMN: Card Info, Amount & Recipient */}
                <div className="space-y-4">
                  {/* Product Summary Banner */}
                  <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-stone-900 dark:text-white text-xs truncate">
                        {product.name}
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                        {product.description || 'Valid on all handcrafted beverages and bakery goods.'}
                      </p>
                      {product.validityDays && (
                        <div className="flex items-center gap-1 mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          <Calendar className="w-3 h-3" />
                          <span>Valid for {product.validityDays} days after activation</span>
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] uppercase font-bold text-stone-500 dark:text-stone-400">Card Value</div>
                      <div className="text-base font-black text-amber-600 dark:text-amber-400">
                        ₱{amount.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Amount Selection (if Custom Amount) */}
                  {product.isCustomAmount && (
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                          Card Value (PHP)
                        </label>
                        <span className="text-[10px] text-stone-500">
                          ₱{minAmt.toLocaleString()} – ₱{maxAmt.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 font-bold text-xs">
                            ₱
                          </span>
                          <input
                            type="number"
                            min={minAmt}
                            max={maxAmt}
                            step="50"
                            value={amount}
                            onChange={(e) => setAmount(Number(e.target.value))}
                            className="w-full pl-7 pr-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white font-bold text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                            required
                          />
                        </div>
                        {/* Quick preset buttons */}
                        <div className="flex gap-1 shrink-0">
                          {[250, 500, 1000, 1500].filter(v => v >= minAmt && v <= maxAmt).map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setAmount(val)}
                              className={`px-2 py-1 text-xs rounded-lg border font-bold transition ${
                                amount === val
                                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                                  : 'border-stone-200 dark:border-stone-700 hover:border-amber-500 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              ₱{val}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Delivery option */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300 mb-1.5">
                      Who is this card for?
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDeliveryType('GIFT')}
                        className={`p-2 rounded-xl border text-left transition flex items-center gap-2.5 ${
                          deliveryType === 'GIFT'
                            ? 'border-amber-500 bg-amber-500/10 text-amber-900 dark:text-amber-200 shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 hover:border-stone-300 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <div>
                          <div className="text-xs font-bold leading-tight">Gift for someone else</div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">Sent via email</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryType('SELF')}
                        className={`p-2 rounded-xl border text-left transition flex items-center gap-2.5 ${
                          deliveryType === 'SELF'
                            ? 'border-amber-500 bg-amber-500/10 text-amber-900 dark:text-amber-200 shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 hover:border-stone-300 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <div>
                          <div className="text-xs font-bold leading-tight">Keep for myself</div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">Added to my wallet</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Sender & Recipient Information */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Your Name (Sender)
                      </label>
                      <input
                        type="text"
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="e.g. Maria Santos"
                        className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Recipient Name
                      </label>
                      <input
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="e.g. Juan dela Cruz"
                        className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Recipient Email (Where to send the digital card)
                    </label>
                    <input
                      type="email"
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="recipient@example.com"
                      className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      required
                    />
                  </div>

                  {deliveryType === 'GIFT' && (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                        Personal Greeting / Message (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={personalMessage}
                        onChange={(e) => setPersonalMessage(e.target.value)}
                        placeholder="Enjoy your coffee on me! Happy birthday!"
                        className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none resize-none"
                      />
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Payment Option & Checkout Confirmation */}
                <div className="space-y-3.5 bg-stone-50/70 dark:bg-stone-800/40 p-4 rounded-xl border border-stone-200 dark:border-stone-800">
                  {/* Payment Method Selection */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-800 dark:text-stone-200">
                        Select Payment Option
                      </label>
                      <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        Direct to cafe
                      </span>
                    </div>

                    <div className="space-y-2">
                      <label
                        className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition ${
                          paymentMethod === 'GCASH_QR_MANUAL'
                            ? 'border-amber-500 bg-amber-500/10 shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/60 hover:border-stone-300 dark:hover:border-stone-600'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="GCASH_QR_MANUAL"
                            checked={paymentMethod === 'GCASH_QR_MANUAL'}
                            onChange={() => setPaymentMethod('GCASH_QR_MANUAL')}
                            className="text-amber-600 focus:ring-amber-500"
                          />
                          <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          <div>
                            <div className="text-xs font-bold text-stone-900 dark:text-white leading-tight">
                              GCash QR / Mobile Wallet
                            </div>
                            <div className="text-[10px] text-stone-500 dark:text-stone-400">
                              Scan or send to cafe's merchant number
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300">
                          Popular
                        </span>
                      </label>

                      <label
                        className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition ${
                          paymentMethod === 'BANK_TRANSFER_VERIFIED'
                            ? 'border-amber-500 bg-amber-500/10 shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/60 hover:border-stone-300 dark:hover:border-stone-600'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="BANK_TRANSFER_VERIFIED"
                            checked={paymentMethod === 'BANK_TRANSFER_VERIFIED'}
                            onChange={() => setPaymentMethod('BANK_TRANSFER_VERIFIED')}
                            className="text-amber-600 focus:ring-amber-500"
                          />
                          <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <div>
                            <div className="text-xs font-bold text-stone-900 dark:text-white leading-tight">
                              Bank Transfer (BDO / BPI / UB)
                            </div>
                            <div className="text-[10px] text-stone-500 dark:text-stone-400">
                              Online bank deposit with reference
                            </div>
                          </div>
                        </div>
                      </label>

                      <label
                        className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition ${
                          paymentMethod === 'MANUAL_OVER_THE_COUNTER'
                            ? 'border-amber-500 bg-amber-500/10 shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/60 hover:border-stone-300 dark:hover:border-stone-600'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="MANUAL_OVER_THE_COUNTER"
                            checked={paymentMethod === 'MANUAL_OVER_THE_COUNTER'}
                            onChange={() => setPaymentMethod('MANUAL_OVER_THE_COUNTER')}
                            className="text-amber-600 focus:ring-amber-500"
                          />
                          <CreditCard className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          <div>
                            <div className="text-xs font-bold text-stone-900 dark:text-white leading-tight">
                              In-Store Counter Payment (Cash)
                            </div>
                            <div className="text-[10px] text-stone-500 dark:text-stone-400">
                              Pay at barista register to activate
                            </div>
                          </div>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Order Summary Box */}
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700/80 space-y-1.5 text-xs">
                    <div className="flex justify-between items-center text-stone-600 dark:text-stone-400 text-[11px]">
                      <span>Selected Item:</span>
                      <span className="font-semibold text-stone-900 dark:text-white truncate max-w-[180px]">
                        {product.name}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-stone-600 dark:text-stone-400 text-[11px]">
                      <span>Delivery Method:</span>
                      <span className="font-semibold text-stone-900 dark:text-white">
                        {deliveryType === 'GIFT' ? 'Email Gift Card' : 'Save to My Wallet'}
                      </span>
                    </div>
                    <div className="pt-2 mt-1 border-t border-stone-100 dark:border-stone-700 flex justify-between items-baseline">
                      <span className="font-bold text-stone-800 dark:text-stone-200 text-xs">Total Due:</span>
                      <span className="text-lg font-black text-amber-600 dark:text-amber-400">
                        ₱{amount.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Security Notice */}
                  <div className="p-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-[11px] text-stone-600 dark:text-stone-400 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Safe & Audited:</strong> Generated safely in pending state and activated upon verification.
                    </span>
                  </div>

                  {/* Submit Button */}
                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Creating Order...</span>
                        </>
                      ) : (
                        <>
                          <span>Proceed to Payment (₱{amount.toLocaleString()})</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            /* Confirmation & Payment Instructions */
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-emerald-900 dark:text-emerald-200 text-sm">
                    Gift Card Order Placed!
                  </h4>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-1">
                    Your gift card order for <strong>₱{purchaseResult?.amount.toLocaleString()}</strong> has been safely created. Complete your payment using the details below.
                  </p>
                </div>
              </div>

              {/* Payment Instructions Card */}
              <div className="p-5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/50 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                  Payment Instructions
                </h4>

                {purchaseResult?.payment.accountDetails && (
                  <div className="p-3.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-stone-500">Method:</span>
                      <span className="font-semibold text-stone-900 dark:text-white">
                        {purchaseResult.payment.accountDetails.bankOrProvider}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Account Name:</span>
                      <span className="font-semibold text-stone-900 dark:text-white">
                        {purchaseResult.payment.accountDetails.accountName}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Account / Mobile No:</span>
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                        {purchaseResult.payment.accountDetails.accountNumber}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-stone-100 dark:border-stone-800">
                      <span className="text-stone-500">Amount Due:</span>
                      <span className="font-bold text-stone-900 dark:text-white">
                        ₱{purchaseResult.amount.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}

                <div className="text-xs text-stone-600 dark:text-stone-400 whitespace-pre-line leading-relaxed">
                  {purchaseResult?.payment.instructions}
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/dashboard/gift-cards');
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow transition text-center"
                >
                  View in My Gift Card Wallet
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 px-4 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold transition"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
