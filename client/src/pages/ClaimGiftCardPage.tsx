import React, { useState, useEffect } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { 
  Gift, 
  Sparkles, 
  QrCode, 
  Coffee, 
  MapPin, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Copy, 
  Check, 
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import { giftCardService } from '../services/giftCardService';
import { CafeGiftCard } from '../types/giftCard';
import { useAuth } from '../contexts/AuthContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';

export const ClaimGiftCardPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const token = searchParams.get('token') || '';
  const cardId = searchParams.get('id') || searchParams.get('cardId') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voucher, setVoucher] = useState<(CafeGiftCard & { code?: string; isClaimed: boolean }) | null>(null);
  const [copied, setCopied] = useState(false);
  const [claimedNotice, setClaimedNotice] = useState(false);

  useEffect(() => {
    if (!token || !cardId) {
      setError('Missing gift card claim credentials. Please check the link in your email.');
      setLoading(false);
      return;
    }

    claimVoucher();
  }, [token, cardId]);

  const claimVoucher = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await giftCardService.claimByToken(cardId, token);
      if (res.success && res.data) {
        setVoucher(res.data);
        if (res.data.isClaimed) {
          setClaimedNotice(true);
        }
      } else {
        setError(res.message || 'Unable to claim this gift card.');
      }
    } catch (err: any) {
      setError(err?.message || 'Invalid or expired gift card claim link.');
    } finally {
      setLoading(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <MainLayout>
      <PageContainer className="py-12 flex items-center justify-center min-h-[60vh]">
        <div className="w-full max-w-xl space-y-6">
        {loading ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xl space-y-4">
            <Loader2 className="w-10 h-10 animate-spin text-amber-600 mx-auto" />
            <h2 className="text-base font-bold text-stone-900 dark:text-white">
              Retrieving Your Gift Card...
            </h2>
            <p className="text-xs text-stone-500">
              Verifying cryptographic delivery token and checking voucher status.
            </p>
          </div>
        ) : error ? (
          <div className="p-8 text-center rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xl space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900 dark:text-white">
                Unable to Claim Gift Card
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-md mx-auto">
                {error}
              </p>
            </div>
            <div className="pt-2 flex justify-center gap-3">
              <Link
                to="/gift-cards"
                className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 transition"
              >
                Browse Cafe Gift Cards
              </Link>
            </div>
          </div>
        ) : voucher ? (
          <div className="rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden space-y-0">
            {/* Celebratory Banner */}
            <div className="relative p-8 bg-gradient-to-br from-amber-800 via-amber-900 to-stone-900 text-white text-center space-y-3 overflow-hidden">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 text-amber-300 flex items-center justify-center mx-auto shadow-inner">
                <Gift className="w-6 h-6" />
              </div>

              <div>
                <span className="text-[11px] uppercase font-bold tracking-wider text-amber-300">
                  You've Received a Gift!
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                  ₱{Number(voucher.currentBalance).toFixed(2)} Coffee Voucher
                </h1>
                <p className="text-xs text-amber-200/90 mt-1">
                  Valid for handcrafted drinks and food at <strong>{voucher.cafe?.name}</strong>
                </p>
              </div>

              {claimedNotice && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Linked to your CafeFinder account</span>
                </div>
              )}
            </div>

            {/* Body */}
            <div className="p-6 sm:p-8 space-y-6">
              {/* Personal message */}
              {voucher.personalMessage && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 text-stone-800 dark:text-stone-200 text-xs sm:text-sm italic text-center space-y-1">
                  <p>"{voucher.personalMessage}"</p>
                  <p className="not-italic font-bold text-amber-800 dark:text-amber-400 text-xs">
                    — From {voucher.senderName}
                  </p>
                </div>
              )}

              {/* Digital Voucher Code Box */}
              <div className="p-6 rounded-2xl border-2 border-dashed border-amber-500/40 bg-stone-50 dark:bg-stone-800/50 text-center space-y-3">
                <div className="flex items-center justify-center gap-2 text-stone-500 text-xs uppercase font-bold tracking-wider">
                  <QrCode className="w-4 h-4 text-amber-600" />
                  <span>Present This Code to Barista</span>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <div className="font-mono text-xl sm:text-2xl font-extrabold tracking-widest text-amber-700 dark:text-amber-300 px-4 py-2 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-700 shadow-sm">
                    {voucher.code || voucher.codeHint}
                  </div>
                  {voucher.code && (
                    <button
                      onClick={() => voucher.code && copyCode(voucher.code)}
                      className="p-3 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-white dark:hover:bg-stone-900 text-stone-500 hover:text-stone-900 transition"
                      title="Copy Voucher Code"
                    >
                      {copied ? <Check className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5" />}
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-stone-400">
                  Can be partially redeemed across multiple visits until balance reaches ₱0.00.
                </p>
              </div>

              {/* Location & Details */}
              <div className="space-y-2 text-xs text-stone-600 dark:text-stone-400 border-t border-stone-100 dark:border-stone-800 pt-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-stone-500">
                    <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Redeemable at:</span>
                  </span>
                  <span className="font-semibold text-stone-900 dark:text-white">
                    {voucher.cafe?.name} ({voucher.cafe?.city || 'Davao City'})
                  </span>
                </div>

                {voucher.expiresAt && (
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-stone-500">
                      <Clock className="w-4 h-4 text-stone-400 shrink-0" />
                      <span>Expiration:</span>
                    </span>
                    <span className="font-semibold text-stone-900 dark:text-white">
                      {new Date(voucher.expiresAt).toLocaleDateString('en-PH')}
                    </span>
                  </div>
                )}
              </div>

              {/* Account Wallet Callout */}
              {!user ? (
                <div className="p-4 rounded-xl bg-stone-100 dark:bg-stone-800/80 text-xs text-stone-600 dark:text-stone-300 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-stone-900 dark:text-white">Save this card to your account</div>
                    <div className="text-[11px] text-stone-500">Log in or sign up to access it anytime in your wallet.</div>
                  </div>
                  <Link
                    to="/login"
                    className="px-3.5 py-2 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-900 font-bold text-xs shrink-0"
                  >
                    Log In
                  </Link>
                </div>
              ) : (
                <Link
                  to="/dashboard/gift-cards"
                  className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow transition flex items-center justify-center gap-2"
                >
                  <span>Go to My Gift Card Wallet</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        ) : null}
        </div>
      </PageContainer>
    </MainLayout>
  );
};

export default ClaimGiftCardPage;
