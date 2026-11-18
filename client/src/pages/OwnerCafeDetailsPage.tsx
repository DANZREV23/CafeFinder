import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { 
  ArrowLeft, 
  MapPin, 
  ShieldCheck, 
  Clock, 
  Image, 
  ListChecks, 
  MessageSquare, 
  Pencil, 
  Utensils, 
  BarChart3,
  Calendar,
  ShoppingBag,
  Wallet,
  CreditCard,
  Banknote
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { MainLayout } from '../components/layout/MainLayout';
import { PageContainer } from '../components/layout/PageContainer';
import { ownerService } from '../services/ownerService';
import { ownerCafeService } from '../services/ownerCafeService';
import { CafePaymentModes } from '../components/cafe/CafePaymentModes';
import { CAFE_PAYMENT_MODES, CafePaymentModeKey, DEFAULT_CAFE_PAYMENT_MODES } from '../utils/paymentModes';

export default function OwnerCafeDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [cafe, setCafe] = useState<any>(null);
  const [error, setError] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [savingOpen247, setSavingOpen247] = useState(false);

  useEffect(() => {
    if (id) {
      ownerService.getOwnedCafe(id)
        .then(result => setCafe(result.data))
        .catch(err => setError(err.message));
    }
  }, [id]);

  const currentAcceptedPayments: string[] = Array.isArray(cafe?.acceptedPayments)
    ? cafe.acceptedPayments
    : DEFAULT_CAFE_PAYMENT_MODES;

  const handleTogglePaymentMode = async (modeKey: CafePaymentModeKey) => {
    if (!id || !cafe || savingPayment) return;
    const isEnabled = currentAcceptedPayments.includes(modeKey);
    const nextModes = isEnabled
      ? currentAcceptedPayments.filter((m) => m !== modeKey)
      : CAFE_PAYMENT_MODES.map((m) => m.key).filter(
          (k) => k === modeKey || currentAcceptedPayments.includes(k)
        );

    const previousPayments = cafe.acceptedPayments;
    setCafe((prev: any) => ({ ...prev, acceptedPayments: nextModes }));
    setSavingPayment(true);
    try {
      const res = await ownerCafeService.updatePaymentModes(id, nextModes);
      if (res.data?.acceptedPayments) {
        setCafe((prev: any) => ({ ...prev, acceptedPayments: res.data.acceptedPayments }));
      }
      const modeLabel = CAFE_PAYMENT_MODES.find((m) => m.key === modeKey)?.label || modeKey;
      toast.success(`${modeLabel} ${isEnabled ? 'disabled' : 'enabled'}`);
    } catch (err: any) {
      setCafe((prev: any) => ({ ...prev, acceptedPayments: previousPayments }));
      toast.error(err.message || 'Failed to update payment mode');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleEnableAllPaymentModes = async () => {
    if (!id || !cafe || savingPayment) return;
    const previousPayments = cafe.acceptedPayments;
    const allModes = [...DEFAULT_CAFE_PAYMENT_MODES];
    setCafe((prev: any) => ({ ...prev, acceptedPayments: allModes }));
    setSavingPayment(true);
    try {
      const res = await ownerCafeService.updatePaymentModes(id, allModes);
      if (res.data?.acceptedPayments) {
        setCafe((prev: any) => ({ ...prev, acceptedPayments: res.data.acceptedPayments }));
      }
      toast.success('All payment modes enabled');
    } catch (err: any) {
      setCafe((prev: any) => ({ ...prev, acceptedPayments: previousPayments }));
      toast.error(err.message || 'Failed to update payment modes');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleToggleOpen247 = async () => {
    if (!id || !cafe || savingOpen247) return;
    const nextValue = !Boolean(cafe.isOpen247);
    const previousValue = Boolean(cafe.isOpen247);
    setCafe((prev: any) => ({ ...prev, isOpen247: nextValue }));
    setSavingOpen247(true);
    try {
      const res = await ownerCafeService.updateBusiness(id, { isOpen247: nextValue });
      if (res.data) {
        setCafe((prev: any) => ({ ...prev, isOpen247: Boolean(res.data.isOpen247) }));
      }
      toast.success(nextValue ? 'Cafe marked as Open 24/7' : 'Open 24/7 schedule disabled');
    } catch (err: any) {
      setCafe((prev: any) => ({ ...prev, isOpen247: previousValue }));
      toast.error(err.message || 'Failed to update 24/7 status');
    } finally {
      setSavingOpen247(false);
    }
  };

  if (error) {
    return (
      <MainLayout>
        <PageContainer className="py-12 md:py-16">
          <Link to="/owner/cafes" className="inline-flex items-center gap-2 text-sm text-brand-muted hover:text-brand-coffee">
            <ArrowLeft className="w-4 h-4" /> Back to my cafes
          </Link>
          <div className="mt-10 rounded-2xl bg-red-50 p-8 text-red-700">{error}</div>
        </PageContainer>
      </MainLayout>
    );
  }

  if (!cafe) {
    return (
      <MainLayout>
        <PageContainer className="py-12 md:py-16">
          <Link to="/owner/cafes" className="inline-flex items-center gap-2 text-sm text-brand-muted hover:text-brand-coffee">
            <ArrowLeft className="w-4 h-4" /> Back to my cafes
          </Link>
          <div className="mt-10 text-brand-muted">Loading cafe...</div>
        </PageContainer>
      </MainLayout>
    );
  }

  const managementLinks = [
    { href: `/owner/cafes/${id}/edit`, label: 'Edit information', icon: Pencil },
    { href: `/owner/cafes/${id}/hours`, label: 'Hours', icon: Clock },
    { href: `/owner/cafes/${id}/amenities`, label: 'Amenities', icon: ListChecks },
    { href: `/owner/cafes/${id}/photos`, label: 'Photos', icon: Image },
    { href: `/owner/cafes/${id}/menu`, label: 'Menu', icon: Utensils },
    { href: `/owner/cafes/${id}/store`, label: 'Store & Merch Orders', icon: ShoppingBag },
    { href: `/owner/cafes/${id}/events`, label: 'Events & Specials', icon: Calendar },
    { href: `/owner/inquiries?cafeId=${id}`, label: 'Customer Inquiries', icon: MessageSquare },
    { href: `/owner/cafes/${id}/reviews`, label: 'Reviews', icon: MessageSquare },
    { href: `/owner/cafes/${id}/analytics`, label: 'Analytics', icon: BarChart3 },
    { href: `/owner/cafes/${id}/change-requests`, label: 'Change requests', icon: ShieldCheck },
  ];

  return (
    <MainLayout>
      <PageContainer className="py-12 md:py-16">
        <Link to="/owner/cafes" className="inline-flex items-center gap-2 text-sm text-brand-muted hover:text-brand-coffee">
          <ArrowLeft className="w-4 h-4" /> Back to my cafes
        </Link>

        <div className="mt-8 space-y-8">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-full md:w-64 aspect-video rounded-2xl overflow-hidden bg-brand-cream">
              {cafe.photos?.[0] && <img src={cafe.photos[0].url} alt="" className="w-full h-full object-cover" />}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-brand-coffee">Manage cafe</p>
              <h1 className="mt-2 text-4xl font-serif font-bold text-brand-charcoal">{cafe.name}</h1>
              <p className="mt-3 flex items-center gap-2 text-brand-muted">
                <MapPin className="w-4 h-4" />{cafe.address}, {cafe.city}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                {cafe.verified && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <ShieldCheck className="w-4 h-4" /> Verified by CafeFinder
                  </span>
                )}
                {cafe.isOpen247 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 font-semibold text-teal-700">
                    <Clock className="w-3.5 h-3.5" /> Open 24/7
                  </span>
                )}
                <span className="rounded-full bg-brand-cream px-3 py-1 font-semibold">{cafe.status}</span>
              </div>
              <div className="mt-4">
                <CafePaymentModes modes={cafe.acceptedPayments} variant="compact" />
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-brand-border bg-white p-5">
              <p className="text-sm text-brand-muted">Rating</p>
              <p className="mt-2 text-3xl font-bold">{Number(cafe.ratingAverage).toFixed(1)}</p>
            </div>
            <div className="rounded-2xl border border-brand-border bg-white p-5">
              <p className="text-sm text-brand-muted">Reviews</p>
              <p className="mt-2 text-3xl font-bold">{cafe.reviews?.length || 0}</p>
            </div>
            <div className="rounded-2xl border border-brand-border bg-white p-5">
              <p className="text-sm text-brand-muted">Public status</p>
              <p className="mt-2 text-xl font-bold">{cafe.status}</p>
            </div>
          </div>

          <section className="rounded-2xl border border-brand-border bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cafe.isOpen247 ? 'bg-teal-600 text-white' : 'bg-stone-100 text-stone-500'}`}>
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-brand-charcoal">Open 24/7 Schedule</h2>
                  <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cafe.isOpen247 ? 'bg-teal-100 text-teal-800' : 'bg-stone-200 text-stone-600'}`}>
                    {cafe.isOpen247 ? 'Open 24/7' : 'Standard Hours'}
                  </span>
                </div>
                <p className="text-sm text-brand-muted mt-0.5">
                  Highlight this cafe as open 24 hours a day, 7 days a week across search filters and cafe listings.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(cafe.isOpen247)}
              disabled={savingOpen247}
              onClick={handleToggleOpen247}
              className="inline-flex items-center gap-3 self-start sm:self-center cursor-pointer disabled:opacity-60"
            >
              <span className="text-xs font-semibold text-brand-charcoal">
                {Boolean(cafe.isOpen247) ? 'Enabled' : 'Disabled'}
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  cafe.isOpen247 ? 'bg-teal-600' : 'bg-stone-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    cafe.isOpen247 ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </section>

          <section className="rounded-2xl border border-brand-border bg-white p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-brand-charcoal">Accepted Payment Modes</h2>
                <p className="text-sm text-brand-muted mt-1">
                  Enable or disable the payment modes displayed for this cafe on the public directory.
                </p>
              </div>
              {currentAcceptedPayments.length < CAFE_PAYMENT_MODES.length && (
                <button
                  type="button"
                  onClick={handleEnableAllPaymentModes}
                  disabled={savingPayment}
                  className="self-start sm:self-auto rounded-xl border border-brand-border bg-brand-cream/50 px-3.5 py-2 text-xs font-semibold text-brand-coffee hover:bg-brand-cream disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Enable all modes
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CAFE_PAYMENT_MODES.map((mode) => {
                const isEnabled = currentAcceptedPayments.includes(mode.key);
                const Icon =
                  mode.key === 'ALL_EWALLETS'
                    ? Wallet
                    : mode.key === 'ALL_CARDS'
                    ? CreditCard
                    : Banknote;
                return (
                  <button
                    key={mode.key}
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    disabled={savingPayment}
                    onClick={() => handleTogglePaymentMode(mode.key)}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer disabled:opacity-60 ${
                      isEnabled
                        ? 'border-brand-coffee/50 bg-brand-cream/40 shadow-xs'
                        : 'border-brand-border bg-stone-50/70 hover:border-brand-coffee/30'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-0.5 w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isEnabled
                            ? 'bg-brand-coffee text-white'
                            : 'bg-stone-200/80 text-stone-500'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-brand-charcoal">{mode.label}</span>
                          <span
                            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              isEnabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {isEnabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                        <p className="text-xs text-brand-muted mt-1 leading-snug">
                          {mode.description}
                        </p>
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors mt-1 ${
                        isEnabled ? 'bg-emerald-600' : 'bg-stone-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                          isEnabled ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {managementLinks.map((link) => (
              <Link 
                key={link.href} 
                to={link.href} 
                className="flex items-center gap-2 rounded-xl border border-brand-border bg-white p-4 text-sm font-semibold hover:border-brand-coffee transition-all"
              >
                <link.icon className="h-4 w-4 text-brand-coffee"/>
                {link.label}
              </Link>
            ))}
          </div>

          <section className="rounded-2xl border border-brand-border bg-white p-6">
            <h2 className="text-xl font-bold">Protected by CafeFinder</h2>
            <p className="mt-3 text-brand-muted">
              Ownership, publication, verification, featured status, trending status, ratings, and review moderation remain platform-controlled.
            </p>
          </section>
        </div>
      </PageContainer>
    </MainLayout>
  );
}
