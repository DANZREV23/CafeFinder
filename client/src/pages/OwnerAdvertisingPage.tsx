import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Edit3,
  Eye,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  Megaphone,
  MousePointerClick,
  PauseCircle,
  PlayCircle,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  ShieldAlert,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { advertisingApiService } from '@/services/advertisingService';
import { CreativePreviewCard } from '@/components/advertising/CreativePreviewCard';
import type {
  AdCampaignType,
  AdCreativeFormat,
  AdPlacement,
  AdPlacementType,
  AdPricingModel,
  AdvertisingCampaignDTO,
  AdvertisingInvoiceDTO,
  AdvertisingLedgerDTO,
  AdvertisingPaymentDTO,
} from '@/types/advertising';
import { formatInstantForZonedInput, zonedInputToIso } from '@/utils/zonedDateTime';
import { cn } from '@/lib/utils';

type OwnerAdTab = 'campaigns' | 'placements' | 'billing';

interface OwnedCafeSummary {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: string;
  advertiserSettings?: {
    status: string;
    suspensionReason?: string | null;
    maxActiveCampaigns?: number;
  } | null;
  products: Array<{
    id: string;
    name: string;
    slug: string;
    price: number;
    currency: string;
    coverImageUrl?: string | null;
  }>;
}

interface OwnerOverviewResponse {
  cafes: OwnedCafeSummary[];
  placements: AdPlacement[];
  campaigns: AdvertisingCampaignDTO[];
  invoices: AdvertisingInvoiceDTO[];
  payments: AdvertisingPaymentDTO[];
  ledger: AdvertisingLedgerDTO[];
  summary: {
    totalCampaigns: number;
    activeCampaigns: number;
    pendingReviewCount: number;
    totalBudget: number;
    totalSpend: number;
    verifiedImpressions: number;
    verifiedClicks: number;
    ctrPercent: number;
    conversions: number;
  };
}

const TIMEZONE_OPTIONS = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Tokyo',
  'UTC',
  'America/Los_Angeles',
  'America/New_York',
];

function statusTagClass(status: string): string {
  switch (status) {
    case 'ACTIVE':
    case 'APPROVED':
    case 'PAID':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'PENDING_REVIEW':
    case 'PROCESSING':
    case 'SCHEDULED':
    case 'ISSUED':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'PAUSED':
    case 'DRAFT':
    case 'CHANGES_REQUESTED':
    case 'PARTIALLY_REFUNDED':
      return 'bg-stone-100 text-stone-700 border-stone-200';
    case 'REJECTED':
    case 'FAILED':
    case 'SUSPENDED':
    case 'CANCELLED':
    case 'REFUNDED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
  }
}

function formatPhp(val: number): string {
  return `₱${Number(val || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function OwnerAdvertisingPage() {
  const [tab, setTab] = useState<OwnerAdTab>('campaigns');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<OwnerOverviewResponse | null>(null);
  const [selectedCafeFilter, setSelectedCafeFilter] = useState('');

  // Builder / Edit state
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteResult, setQuoteResult] = useState<{
    durationDays: number;
    unitRate: number;
    totalAmount: number;
    currency: string;
    lineItemDescription: string;
  } | null>(null);

  // Campaign Form Fields
  const [formCafeId, setFormCafeId] = useState('');
  const [formPlacementKey, setFormPlacementKey] = useState<AdPlacementType>('HOMEPAGE_FEATURED');
  const [formCampaignType, setFormCampaignType] = useState<AdCampaignType>('SPONSORED_CAFE');
  const [formPricingModel, setFormPricingModel] = useState<AdPricingModel>('FIXED_DURATION');
  const [formProductId, setFormProductId] = useState('');
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formTimezone, setFormTimezone] = useState('Asia/Manila');
  const [formStartLocal, setFormStartLocal] = useState('');
  const [formEndLocal, setFormEndLocal] = useState('');
  const [formBudgetAmount, setFormBudgetAmount] = useState('1500');
  const [formDailyBudgetCap, setFormDailyBudgetCap] = useState('');
  const [formFreqCap, setFormFreqCap] = useState('3');
  const [formTargetCities, setFormTargetCities] = useState('');
  const [formTargetCategories, setFormTargetCategories] = useState('');
  const [formTargetKeywords, setFormTargetKeywords] = useState('');
  const [formPaymentMethod, setFormPaymentMethod] = useState('GCASH_QR_MANUAL');

  // Creative Form Fields
  const [formFormat, setFormFormat] = useState<AdCreativeFormat>('CAFE_CARD');
  const [formHeadline, setFormHeadline] = useState('');
  const [formSubheadline, setFormSubheadline] = useState('');
  const [formBodyText, setFormBodyText] = useState('');
  const [formCtaText, setFormCtaText] = useState('Explore Cafe');
  const [formDestinationUrl, setFormDestinationUrl] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formMobileImageUrl, setFormMobileImageUrl] = useState('');
  const [formAltText, setFormAltText] = useState('');

  // Analytics Drawer State
  const [analyticsCampaignId, setAnalyticsCampaignId] = useState<string | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<any>(null);

  // Payment Proof Modal State
  const [activePaymentForProof, setActivePaymentForProof] = useState<AdvertisingPaymentDTO | null>(null);
  const [proofMethod, setProofMethod] = useState('GCASH_QR_MANUAL');
  const [proofRef, setProofRef] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);

  const loadOverview = async (cafeId?: string) => {
    setLoading(true);
    try {
      const res = await advertisingApiService.getOwnerOverview(cafeId || undefined);
      setOverview(res);
      if (res.cafes?.length > 0 && !formCafeId) {
        const firstCafe = res.cafes[0];
        setFormCafeId(firstCafe.id);
        setFormDestinationUrl(`/cafes/${firstCafe.slug}`);
        setFormTargetCities(firstCafe.city || '');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load advertising overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview(selectedCafeFilter || undefined);
  }, [selectedCafeFilter]);

  useEffect(() => {
    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 86400_000);
    setFormStartLocal(formatInstantForZonedInput(now, formTimezone));
    setFormEndLocal(formatInstantForZonedInput(inSevenDays, formTimezone));
  }, []);

  const selectedPlacement = useMemo(
    () => overview?.placements?.find((p) => p.key === formPlacementKey) || overview?.placements?.[0],
    [overview?.placements, formPlacementKey]
  );

  const selectedCafe = useMemo(
    () => overview?.cafes?.find((c) => c.id === formCafeId) || overview?.cafes?.[0],
    [overview?.cafes, formCafeId]
  );

  // Sync allowed campaign type / pricing / format when placement changes
  useEffect(() => {
    if (!selectedPlacement || editingCampaignId) return;
    if (!selectedPlacement.allowedCampaignTypes.includes(formCampaignType)) {
      setFormCampaignType(selectedPlacement.allowedCampaignTypes[0]);
    }
    if (!selectedPlacement.supportedPricingModels.includes(formPricingModel)) {
      setFormPricingModel(selectedPlacement.defaultPricingModel || selectedPlacement.supportedPricingModels[0]);
    }
    if (!selectedPlacement.allowedCreativeFormats.includes(formFormat)) {
      setFormFormat(selectedPlacement.allowedCreativeFormats[0]);
    }
    setFormFreqCap(String(selectedPlacement.defaultFreqCapPerSession || 3));
  }, [selectedPlacement?.key, editingCampaignId]);

  // Live quote preview calculation
  useEffect(() => {
    if (!showBuilder || !selectedPlacement || !formStartLocal || !formEndLocal || editingCampaignId) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const startIso = zonedInputToIso(formStartLocal, formTimezone);
        const endIso = zonedInputToIso(formEndLocal, formTimezone);
        if (new Date(endIso) <= new Date(startIso)) {
          setQuoteResult(null);
          return;
        }
        setQuoteLoading(true);
        const q = await advertisingApiService.calculateQuote({
          placementKey: selectedPlacement.key,
          campaignType: formCampaignType,
          pricingModel: formPricingModel,
          creativeFormat: formFormat,
          startAt: startIso,
          endAt: endIso,
          budgetAmount: Number(formBudgetAmount || selectedPlacement.minBudget),
        });
        setQuoteResult(q);
      } catch {
        setQuoteResult(null);
      } finally {
        setQuoteLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [
    showBuilder,
    editingCampaignId,
    selectedPlacement?.key,
    formCampaignType,
    formPricingModel,
    formFormat,
    formStartLocal,
    formEndLocal,
    formTimezone,
    formBudgetAmount,
  ]);

  const resetBuilder = (presetPlacementKey?: AdPlacementType) => {
    setEditingCampaignId(null);
    const defaultCafe = overview?.cafes[0];
    if (defaultCafe) {
      setFormCafeId(defaultCafe.id);
      setFormDestinationUrl(`/cafes/${defaultCafe.slug}`);
      setFormTargetCities(defaultCafe.city || '');
    }
    if (presetPlacementKey) setFormPlacementKey(presetPlacementKey);
    setFormProductId('');
    setFormName('');
    setFormDescription('');
    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 86400_000);
    setFormStartLocal(formatInstantForZonedInput(now, formTimezone));
    setFormEndLocal(formatInstantForZonedInput(inSevenDays, formTimezone));
    setFormBudgetAmount('1500');
    setFormDailyBudgetCap('');
    setFormTargetCategories('');
    setFormTargetKeywords('');
    setFormHeadline('');
    setFormSubheadline('');
    setFormBodyText('');
    setFormCtaText('Explore Cafe');
    setFormImageUrl('');
    setFormMobileImageUrl('');
    setFormAltText('');
    setShowBuilder(true);
    setTab('campaigns');
  };

  const openEditCampaign = (camp: AdvertisingCampaignDTO) => {
    setEditingCampaignId(camp.id);
    setFormCafeId(camp.cafeId);
    setFormPlacementKey(camp.placementType);
    setFormCampaignType(camp.campaignType);
    setFormPricingModel(camp.pricingModel);
    setFormProductId(camp.productId || '');
    setFormName(camp.name);
    setFormDescription(camp.description || '');
    const tz = camp.timezone || 'Asia/Manila';
    setFormTimezone(tz);
    setFormStartLocal(formatInstantForZonedInput(new Date(camp.startAt), tz));
    setFormEndLocal(formatInstantForZonedInput(new Date(camp.endAt), tz));
    setFormBudgetAmount(String(camp.budgetAmount));
    setFormDailyBudgetCap(camp.dailyBudgetCap ? String(camp.dailyBudgetCap) : '');
    setFormFreqCap(String(camp.frequencyCapPerSession || 3));
    setFormTargetCities((camp.targetCities || []).join(', '));
    setFormTargetCategories((camp.targetCategories || []).join(', '));
    setFormTargetKeywords((camp.targetKeywords || []).join(', '));
    const creative = camp.creatives?.[0];
    if (creative) {
      setFormFormat(creative.format);
      setFormHeadline(creative.headline);
      setFormSubheadline(creative.subheadline || '');
      setFormBodyText(creative.bodyText || '');
      setFormCtaText(creative.ctaText || 'Explore Cafe');
      setFormDestinationUrl(creative.destinationUrl);
      setFormImageUrl(creative.imageUrl || '');
      setFormMobileImageUrl(creative.mobileImageUrl || '');
      setFormAltText(creative.altText || '');
    }
    setShowBuilder(true);
    setTab('campaigns');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'desktop' | 'mobile') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await advertisingApiService.uploadCreativeImage(file);
      const url = uploaded.imageUrl || uploaded.url;
      if (target === 'desktop') setFormImageUrl(url);
      else setFormMobileImageUrl(url);
      toast.success('Creative image uploaded & optimized');
    } catch (err: any) {
      toast.error(err?.message || 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveCampaign = async (saveAsDraft: boolean) => {
    if (!formCafeId || !formName.trim() || !formHeadline.trim() || !formDestinationUrl.trim()) {
      toast.error('Please fill campaign name, creative headline, and destination URL');
      return;
    }

    const startIso = zonedInputToIso(formStartLocal, formTimezone);
    const endIso = zonedInputToIso(formEndLocal, formTimezone);
    if (new Date(endIso) <= new Date(startIso)) {
      toast.error('End date/time must be after start date/time');
      return;
    }

    setSubmitting(true);
    try {
      const targetCities = formTargetCities.split(',').map((s) => s.trim()).filter(Boolean);
      const targetCategories = formTargetCategories.split(',').map((s) => s.trim()).filter(Boolean);
      const targetKeywords = formTargetKeywords.split(',').map((s) => s.trim()).filter(Boolean);

      if (editingCampaignId) {
        await advertisingApiService.updateOwnerCampaign(editingCampaignId, {
          name: formName.trim(),
          description: formDescription.trim() || undefined,
          startAt: startIso,
          endAt: endIso,
          timezone: formTimezone,
          targetCities,
          targetCategories,
          targetKeywords,
          dailyBudgetCap: formDailyBudgetCap ? Number(formDailyBudgetCap) : null,
          frequencyCapPerSession: Number(formFreqCap) || 3,
          creative: {
            headline: formHeadline.trim(),
            subheadline: formSubheadline.trim() || undefined,
            bodyText: formBodyText.trim() || undefined,
            ctaText: formCtaText.trim() || 'Explore Cafe',
            imageUrl: formImageUrl.trim() || null,
            mobileImageUrl: formMobileImageUrl.trim() || null,
            altText: formAltText.trim() || formHeadline.trim(),
            destinationUrl: formDestinationUrl.trim(),
          },
        });
        toast.success('Campaign updated successfully');
      } else {
        await advertisingApiService.createOwnerCampaign({
          cafeId: formCafeId,
          productId: formProductId || null,
          placementKey: formPlacementKey,
          campaignType: formCampaignType,
          pricingModel: formPricingModel,
          name: formName.trim(),
          description: formDescription.trim() || undefined,
          startAt: startIso,
          endAt: endIso,
          timezone: formTimezone,
          targetCities,
          targetCategories,
          targetKeywords,
          budgetAmount: Number(formBudgetAmount || selectedPlacement?.minBudget || 500),
          dailyBudgetCap: formDailyBudgetCap ? Number(formDailyBudgetCap) : null,
          frequencyCapPerSession: Number(formFreqCap) || 3,
          saveAsDraft,
          currency: 'PHP',
          paymentMethod: formPaymentMethod,
          creative: {
            format: formFormat,
            headline: formHeadline.trim(),
            subheadline: formSubheadline.trim() || undefined,
            bodyText: formBodyText.trim() || undefined,
            ctaText: formCtaText.trim() || 'Explore Cafe',
            imageUrl: formImageUrl.trim() || null,
            mobileImageUrl: formMobileImageUrl.trim() || null,
            altText: formAltText.trim() || formHeadline.trim(),
            destinationUrl: formDestinationUrl.trim(),
          },
        });
        toast.success(
          saveAsDraft
            ? 'Draft campaign saved with invoice'
            : 'Campaign submitted for admin moderation & billing verification'
        );
      }

      setShowBuilder(false);
      setEditingCampaignId(null);
      await loadOverview(selectedCafeFilter || undefined);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to save advertising campaign');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStateAction = async (
    campaignId: string,
    action: 'SUBMIT' | 'PAUSE' | 'RESUME' | 'CANCEL'
  ) => {
    try {
      await advertisingApiService.changeOwnerCampaignState(campaignId, action);
      toast.success(`Campaign updated (${action.toLowerCase()})`);
      await loadOverview(selectedCafeFilter || undefined);
    } catch (err: any) {
      toast.error(err?.message || `Failed to ${action.toLowerCase()} campaign`);
    }
  };

  const openCampaignAnalytics = async (campaignId: string) => {
    setAnalyticsCampaignId(campaignId);
    setAnalyticsLoading(true);
    try {
      const res = await advertisingApiService.getCampaignAnalytics(campaignId);
      setAnalyticsData(res);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load campaign analytics');
      setAnalyticsCampaignId(null);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePaymentForProof || !proofRef.trim()) {
      toast.error('Please enter your payment reference number');
      return;
    }
    setSubmittingProof(true);
    try {
      await advertisingApiService.submitPaymentProof(activePaymentForProof.id, {
        paymentMethod: proofMethod,
        providerReference: proofRef.trim(),
        paymentProofUrl: proofUrl.trim() || undefined,
        customerNotes: proofNotes.trim() || undefined,
        idempotencyKey: `proof-${activePaymentForProof.id}-${proofRef.trim()}`,
      });
      toast.success('Payment proof submitted for admin verification');
      setActivePaymentForProof(null);
      setProofRef('');
      setProofUrl('');
      setProofNotes('');
      await loadOverview(selectedCafeFilter || undefined);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit payment proof');
    } finally {
      setSubmittingProof(false);
    }
  };

  const summary = overview?.summary;

  return (
    <MainLayout>
      <PageContainer className="py-10 space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-brand-border pb-6">
          <div className="space-y-2">
            <Link
              to="/owner"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-muted hover:text-brand-coffee"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Owner Dashboard
            </Link>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-coffee text-white flex items-center justify-center shadow-xs">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-3xl font-serif font-bold text-brand-charcoal">
                  Advertising &amp; Sponsored Marketplace
                </h1>
                <p className="text-sm text-brand-muted">
                  Promote your cafes &amp; products on Homepage, Explore, Search, Category, Location &amp; Store placements.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {overview && (overview.cafes?.length ?? 0) > 1 && (
              <select
                value={selectedCafeFilter}
                onChange={(e) => setSelectedCafeFilter(e.target.value)}
                aria-label="Filter by cafe"
                className="h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-semibold text-brand-charcoal"
              >
                <option value="">All Owned Cafes</option>
                {(overview.cafes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.city})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => loadOverview(selectedCafeFilter || undefined)}
              className="h-10 px-3.5 rounded-xl border border-brand-border bg-white text-xs font-semibold text-brand-charcoal hover:border-brand-coffee inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              type="button"
              disabled={!overview?.cafes?.length}
              onClick={() => resetBuilder()}
              className="h-10 px-4 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Campaign
            </button>
          </div>
        </header>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Active Campaigns', value: summary?.activeCampaigns ?? 0, icon: Activity },
            { label: 'Total Budget', value: formatPhp(summary?.totalBudget ?? 0), icon: DollarSign },
            { label: 'Verified Spend', value: formatPhp(summary?.totalSpend ?? 0), icon: Receipt },
            { label: 'Visible Impressions', value: (summary?.verifiedImpressions ?? 0).toLocaleString(), icon: Eye },
            {
              label: `Clicks (${(summary?.ctrPercent ?? 0).toFixed(2)}% CTR)`,
              value: (summary?.verifiedClicks ?? 0).toLocaleString(),
              icon: MousePointerClick,
            },
            { label: 'Conversions', value: (summary?.conversions ?? 0).toLocaleString(), icon: TrendingUp },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl border border-brand-border bg-white p-4 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-brand-muted">
                <span className="text-[11px] font-bold uppercase tracking-wider">{kpi.label}</span>
                <kpi.icon className="w-4 h-4 text-brand-coffee" />
              </div>
              <p className="text-xl font-extrabold text-brand-charcoal tabular-nums">
                {loading && !overview ? '...' : kpi.value}
              </p>
            </div>
          ))}
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-brand-border pb-3">
          {(
            [
              { id: 'campaigns', label: 'Campaigns & Builder', icon: Megaphone },
              { id: 'placements', label: 'Placement Rate Cards', icon: Layers },
              { id: 'billing', label: 'Billing, Invoices & Ledger', icon: CreditCard },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                tab === item.id
                  ? 'bg-brand-charcoal text-white'
                  : 'bg-white border border-brand-border text-brand-charcoal hover:border-brand-coffee'
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </div>

        {loading && !overview ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
            <p className="text-sm text-brand-muted">Loading advertising workspace...</p>
          </div>
        ) : overview && (overview.cafes?.length ?? 0) === 0 ? (
          <div className="rounded-2xl border border-dashed border-brand-border bg-white p-12 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
            <h2 className="text-xl font-serif font-bold text-brand-charcoal">No Owned Cafes Found</h2>
            <p className="text-sm text-brand-muted max-w-md mx-auto">
              You need at least one claimed and published cafe before launching sponsored advertisements.
            </p>
            <Link
              to="/owner/claims"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold"
            >
              Claim a Cafe Listing
            </Link>
          </div>
        ) : null}

        {/* TAB 1: CAMPAIGNS & BUILDER */}
        {overview && (overview.cafes?.length ?? 0) > 0 && tab === 'campaigns' && (
          <div className="space-y-8">
            {showBuilder && (
              <section className="rounded-2xl border border-brand-border bg-white p-6 md:p-8 shadow-sm space-y-6">
                <div className="flex items-center justify-between gap-4 border-b border-brand-border pb-4">
                  <div>
                    <h2 className="text-xl font-serif font-bold text-brand-charcoal">
                      {editingCampaignId ? 'Edit Advertising Campaign' : 'New Advertising Campaign'}
                    </h2>
                    <p className="text-xs text-brand-muted">
                      {editingCampaignId
                        ? 'Updating creative copy or URLs automatically routes active campaigns back through moderation.'
                        : 'Configure targeting, schedule, pricing, and creative preview. Paid placement activates only after verification.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBuilder(false);
                      setEditingCampaignId(null);
                    }}
                    className="p-2 rounded-lg text-brand-muted hover:text-brand-charcoal hover:bg-brand-cream/50 cursor-pointer"
                    aria-label="Close builder"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Left: Form Inputs */}
                  <div className="lg:col-span-7 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Cafe Account
                        </label>
                        <select
                          value={formCafeId}
                          disabled={Boolean(editingCampaignId)}
                          onChange={(e) => {
                            const cId = e.target.value;
                            setFormCafeId(cId);
                            const found = overview.cafes.find((c) => c.id === cId);
                            if (found) {
                              setFormDestinationUrl(`/cafes/${found.slug}`);
                              setFormTargetCities(found.city || '');
                            }
                          }}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-sm"
                        >
                          {overview.cafes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.status})
                            </option>
                          ))}
                        </select>
                        {selectedCafe?.status !== 'PUBLISHED' && (
                          <p className="text-[11px] text-rose-600 mt-1 font-medium">
                            Cafe must be PUBLISHED before creating campaigns.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Advertising Placement
                        </label>
                        <select
                          value={formPlacementKey}
                          disabled={Boolean(editingCampaignId)}
                          onChange={(e) => setFormPlacementKey(e.target.value as AdPlacementType)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-sm"
                        >
                          {overview.placements.map((p) => (
                            <option key={p.id} value={p.key} disabled={!p.isActive}>
                              {p.name} {!p.isActive ? '(Disabled)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Campaign Type
                        </label>
                        <select
                          value={formCampaignType}
                          disabled={Boolean(editingCampaignId)}
                          onChange={(e) => setFormCampaignType(e.target.value as AdCampaignType)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-semibold"
                        >
                          {(selectedPlacement?.allowedCampaignTypes || []).map((t) => (
                            <option key={t} value={t}>
                              {t.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Pricing Model
                        </label>
                        <select
                          value={formPricingModel}
                          disabled={Boolean(editingCampaignId)}
                          onChange={(e) => setFormPricingModel(e.target.value as AdPricingModel)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-semibold"
                        >
                          {(selectedPlacement?.supportedPricingModels || []).map((pm) => (
                            <option key={pm} value={pm}>
                              {pm.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Creative Format
                        </label>
                        <select
                          value={formFormat}
                          disabled={Boolean(editingCampaignId)}
                          onChange={(e) => setFormFormat(e.target.value as AdCreativeFormat)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-semibold"
                        >
                          {(selectedPlacement?.allowedCreativeFormats || []).map((fmt) => (
                            <option key={fmt} value={fmt}>
                              {fmt.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {(formCampaignType === 'SPONSORED_PRODUCT' || formPlacementKey === 'PRODUCT_DISCOVERY') && (
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Promoted Store Product
                        </label>
                        <select
                          value={formProductId}
                          disabled={Boolean(editingCampaignId)}
                          onChange={(e) => {
                            const pId = e.target.value;
                            setFormProductId(pId);
                            const prod = selectedCafe?.products.find((p) => p.id === pId);
                            if (prod) {
                              setFormDestinationUrl(`/shop/${prod.slug}`);
                              if (!formHeadline) setFormHeadline(prod.name);
                              if (!formImageUrl && prod.coverImageUrl) setFormImageUrl(prod.coverImageUrl);
                            }
                          }}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-sm"
                        >
                          <option value="">Select published store product...</option>
                          {(selectedCafe?.products || []).map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              {prod.name} (₱{prod.price.toFixed(2)})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Campaign Name *
                        </label>
                        <input
                          type="text"
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          placeholder="e.g. Weekend Pour-Over Spotlight"
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Timezone
                        </label>
                        <select
                          value={formTimezone}
                          onChange={(e) => setFormTimezone(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-sm"
                        >
                          {TIMEZONE_OPTIONS.map((tz) => (
                            <option key={tz} value={tz}>
                              {tz}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Start Date &amp; Time *
                        </label>
                        <input
                          type="datetime-local"
                          value={formStartLocal}
                          onChange={(e) => setFormStartLocal(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          End Date &amp; Time *
                        </label>
                        <input
                          type="datetime-local"
                          value={formEndLocal}
                          onChange={(e) => setFormEndLocal(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {(formPricingModel === 'COST_PER_CLICK' ||
                        formPricingModel === 'COST_PER_THOUSAND_IMPRESSIONS') && (
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                            Total Budget (₱ PHP) *
                          </label>
                          <input
                            type="number"
                            min={selectedPlacement?.minBudget || 200}
                            step="50"
                            disabled={Boolean(editingCampaignId)}
                            value={formBudgetAmount}
                            onChange={(e) => setFormBudgetAmount(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm tabular-nums"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Daily Spend Cap (₱)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="10"
                          value={formDailyBudgetCap}
                          onChange={(e) => setFormDailyBudgetCap(e.target.value)}
                          placeholder="Optional"
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Session Freq Cap
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={formFreqCap}
                          onChange={(e) => setFormFreqCap(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Target Cities
                        </label>
                        <input
                          type="text"
                          value={formTargetCities}
                          onChange={(e) => setFormTargetCities(e.target.value)}
                          placeholder="Davao City, Tagum"
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Target Categories
                        </label>
                        <input
                          type="text"
                          value={formTargetCategories}
                          onChange={(e) => setFormTargetCategories(e.target.value)}
                          placeholder="wifi, 24-hours, study"
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Target Keywords
                        </label>
                        <input
                          type="text"
                          value={formTargetKeywords}
                          onChange={(e) => setFormTargetKeywords(e.target.value)}
                          placeholder="matcha, pour-over, espresso"
                          className="w-full h-10 px-3 rounded-xl border border-brand-border text-xs"
                        />
                      </div>
                    </div>

                    {/* Creative Section */}
                    <div className="pt-4 border-t border-brand-border space-y-4">
                      <h3 className="text-sm font-bold text-brand-charcoal">Ad Creative Copy &amp; Media</h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                            Headline *
                          </label>
                          <input
                            type="text"
                            value={formHeadline}
                            onChange={(e) => setFormHeadline(e.target.value)}
                            placeholder="Single-Origin Pour Over & Quiet Workspace"
                            className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                            Call to Action Button
                          </label>
                          <input
                            type="text"
                            value={formCtaText}
                            onChange={(e) => setFormCtaText(e.target.value)}
                            placeholder="Visit Cafe"
                            className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                            Subheadline
                          </label>
                          <input
                            type="text"
                            value={formSubheadline}
                            onChange={(e) => setFormSubheadline(e.target.value)}
                            placeholder="Open until midnight with fiber Wi-Fi"
                            className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                            Destination URL *
                          </label>
                          <input
                            type="text"
                            value={formDestinationUrl}
                            onChange={(e) => setFormDestinationUrl(e.target.value)}
                            placeholder="/cafes/your-cafe-slug"
                            className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal mb-1.5">
                          Body Copy
                        </label>
                        <textarea
                          rows={2}
                          value={formBodyText}
                          onChange={(e) => setFormBodyText(e.target.value)}
                          placeholder="Short descriptive copy highlighting your signature drinks or merchandise..."
                          className="w-full p-3 rounded-xl border border-brand-border text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                            Desktop Creative Image
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={formImageUrl}
                              onChange={(e) => setFormImageUrl(e.target.value)}
                              placeholder="/uploads/media/... or https://..."
                              className="flex-1 h-10 px-3 rounded-xl border border-brand-border text-xs"
                            />
                            <label className="h-10 px-3 rounded-xl border border-brand-border bg-brand-cream/40 hover:border-brand-coffee text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                              {uploadingImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                              Upload
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleImageUpload(e, 'desktop')}
                              />
                            </label>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                            Mobile Image (Optional)
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={formMobileImageUrl}
                              onChange={(e) => setFormMobileImageUrl(e.target.value)}
                              placeholder="Optional mobile crop URL"
                              className="flex-1 h-10 px-3 rounded-xl border border-brand-border text-xs"
                            />
                            <label className="h-10 px-3 rounded-xl border border-brand-border bg-brand-cream/40 hover:border-brand-coffee text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                              <ImagePlus className="w-3.5 h-3.5" />
                              Upload
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleImageUpload(e, 'mobile')}
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Live Quote + Live Creative Preview */}
                  <div className="lg:col-span-5 space-y-5">
                    <CreativePreviewCard
                      format={formFormat}
                      headline={formHeadline}
                      subheadline={formSubheadline}
                      bodyText={formBodyText}
                      ctaText={formCtaText}
                      imageUrl={formImageUrl}
                      mobileImageUrl={formMobileImageUrl}
                      cafeName={selectedCafe?.name || 'Your Cafe'}
                      city={selectedCafe?.city || 'City'}
                    />

                    {!editingCampaignId && (
                      <div className="rounded-xl border border-brand-border bg-amber-50/60 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                            Estimated Billing Quote
                          </span>
                          {quoteLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-coffee" />}
                        </div>
                        {quoteResult ? (
                          <div className="space-y-1.5 text-xs">
                            <p className="font-semibold text-brand-charcoal">{quoteResult.lineItemDescription}</p>
                            <div className="flex justify-between text-brand-muted">
                              <span>Schedule Window:</span>
                              <span className="tabular-nums font-semibold">{quoteResult.durationDays} day(s)</span>
                            </div>
                            <div className="flex justify-between text-brand-muted">
                              <span>Unit Rate:</span>
                              <span className="tabular-nums font-semibold">{formatPhp(quoteResult.unitRate)}</span>
                            </div>
                            <div className="flex justify-between text-sm font-extrabold text-brand-charcoal pt-2 border-t border-amber-200">
                              <span>Invoice Total ({quoteResult.currency}):</span>
                              <span className="tabular-nums">{formatPhp(quoteResult.totalAmount)}</span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-brand-muted">
                            Adjust schedule or budget to calculate verified pricing.
                          </p>
                        )}

                        <div className="pt-2">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-charcoal mb-1">
                            Preferred Payment Method
                          </label>
                          <select
                            value={formPaymentMethod}
                            onChange={(e) => setFormPaymentMethod(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-amber-200 bg-white text-xs font-semibold"
                          >
                            <option value="GCASH_QR_MANUAL">GCash QR Manual Verification</option>
                            <option value="BANK_TRANSFER_MANUAL">Bank Transfer Manual Verification</option>
                            <option value="PAYMAYA_MANUAL">Maya QR Manual Verification</option>
                            <option value="STORE_CASH">In-Person / Direct Invoice</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2">
                      {!editingCampaignId && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSaveCampaign(true)}
                          className="flex-1 h-11 rounded-xl border border-brand-border bg-white hover:border-brand-coffee text-brand-charcoal text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Save as Draft
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSaveCampaign(false)}
                        className="flex-1 h-11 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        {editingCampaignId ? 'Save Changes' : 'Submit for Moderation'}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Campaigns List */}
            <section className="rounded-2xl border border-brand-border bg-white shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
                <h2 className="text-lg font-serif font-bold text-brand-charcoal">Your Advertising Campaigns</h2>
                <span className="text-xs font-semibold text-brand-muted tabular-nums">
                  {overview.campaigns?.length ?? 0} campaign{(overview.campaigns?.length ?? 0) === 1 ? '' : 's'}
                </span>
              </div>

              {(overview.campaigns?.length ?? 0) === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <Megaphone className="w-10 h-10 text-brand-coffee/40 mx-auto" />
                  <h3 className="font-serif text-lg font-bold text-brand-charcoal">No Advertising Campaigns Yet</h3>
                  <p className="text-xs text-brand-muted max-w-md mx-auto">
                    Launch your first sponsored cafe placement or promoted coffee product to reach local customers.
                  </p>
                  <button
                    type="button"
                    onClick={() => resetBuilder()}
                    className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold cursor-pointer"
                  >
                    Create First Campaign
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-brand-border">
                  {(overview.campaigns || []).map((camp) => {
                    const remaining = Math.max(0, camp.budgetAmount - camp.spentAmount);
                    const canSubmit = camp.status === 'DRAFT' || camp.status === 'REJECTED';
                    const canPause = camp.status === 'ACTIVE' || camp.status === 'SCHEDULED';
                    const canResume = camp.status === 'PAUSED';
                    const canCancel =
                      camp.status !== 'CANCELLED' && camp.status !== 'COMPLETED' && camp.status !== 'EXPIRED';

                    return (
                      <div key={camp.id} className="p-5 sm:p-6 space-y-4">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold text-brand-charcoal">{camp.name}</span>
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider',
                                  statusTagClass(camp.status)
                                )}
                              >
                                {camp.status.replace(/_/g, ' ')}
                              </span>
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider',
                                  statusTagClass(camp.moderationStatus)
                                )}
                              >
                                Mod: {camp.moderationStatus.replace(/_/g, ' ')}
                              </span>
                              <span
                                className={cn(
                                  'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider',
                                  statusTagClass(camp.adminCompApproved ? 'PAID' : camp.paymentStatus)
                                )}
                              >
                                {camp.adminCompApproved ? 'COMPED BY ADMIN' : `Pay: ${camp.paymentStatus}`}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-brand-muted">
                              <span className="font-semibold text-brand-coffee">{camp.cafe?.name}</span>
                              <span>&middot; {camp.placement?.name || camp.placementType}</span>
                              <span>&middot; {camp.pricingModel.replace(/_/g, ' ')}</span>
                              {camp.product && <span>&middot; Product: {camp.product.name}</span>}
                              <span>
                                &middot; {new Date(camp.startAt).toLocaleDateString()} –{' '}
                                {new Date(camp.endAt).toLocaleDateString()} ({camp.timezone})
                              </span>
                            </div>

                            {(camp.rejectionReason || camp.moderationNotes) && (
                              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                <span className="font-bold">Moderation Feedback: </span>
                                {camp.rejectionReason || camp.moderationNotes}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openCampaignAnalytics(camp.id)}
                              className="px-3 py-1.5 rounded-lg border border-brand-border bg-white hover:border-brand-coffee text-xs font-bold text-brand-charcoal inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <BarChart3 className="w-3.5 h-3.5 text-brand-coffee" /> Analytics
                            </button>
                            {camp.status !== 'COMPLETED' &&
                              camp.status !== 'CANCELLED' &&
                              camp.status !== 'EXPIRED' && (
                                <button
                                  type="button"
                                  onClick={() => openEditCampaign(camp)}
                                  className="px-3 py-1.5 rounded-lg border border-brand-border bg-white hover:border-brand-coffee text-xs font-semibold text-brand-charcoal inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> Edit
                                </button>
                              )}
                            {canSubmit && (
                              <button
                                type="button"
                                onClick={() => handleStateAction(camp.id, 'SUBMIT')}
                                className="px-3 py-1.5 rounded-lg bg-brand-coffee text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" /> Submit Review
                              </button>
                            )}
                            {canPause && (
                              <button
                                type="button"
                                onClick={() => handleStateAction(camp.id, 'PAUSE')}
                                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <PauseCircle className="w-3.5 h-3.5" /> Pause
                              </button>
                            )}
                            {canResume && (
                              <button
                                type="button"
                                onClick={() => handleStateAction(camp.id, 'RESUME')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <PlayCircle className="w-3.5 h-3.5" /> Resume
                              </button>
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() => handleStateAction(camp.id, 'CANCEL')}
                                className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Cancel
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-2 border-t border-brand-border/60 text-xs">
                          <div>
                            <span className="text-brand-muted block">Budget</span>
                            <span className="font-bold text-brand-charcoal tabular-nums">
                              {formatPhp(camp.budgetAmount)}
                            </span>
                          </div>
                          <div>
                            <span className="text-brand-muted block">Spent</span>
                            <span className="font-bold text-brand-charcoal tabular-nums">
                              {formatPhp(camp.spentAmount)}
                            </span>
                          </div>
                          <div>
                            <span className="text-brand-muted block">Remaining</span>
                            <span className="font-bold text-emerald-700 tabular-nums">
                              {formatPhp(remaining)}
                            </span>
                          </div>
                          <div>
                            <span className="text-brand-muted block">Verified Impressions</span>
                            <span className="font-bold text-brand-charcoal tabular-nums">
                              {camp.impressionCount.toLocaleString()}
                            </span>
                          </div>
                          <div>
                            <span className="text-brand-muted block">Clicks (CTR)</span>
                            <span className="font-bold text-brand-charcoal tabular-nums">
                              {camp.clickCount.toLocaleString()} ({(camp.ctrPercent ?? 0).toFixed(2)}%)
                            </span>
                          </div>
                          <div>
                            <span className="text-brand-muted block">Conversions</span>
                            <span className="font-bold text-brand-charcoal tabular-nums">
                              {camp.conversionCount.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: PLACEMENT RATE CARDS */}
        {overview && tab === 'placements' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(overview.placements || []).map((pl) => (
              <div
                key={pl.id}
                className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-wider text-brand-coffee font-bold">
                        {pl.key}
                      </span>
                      <h3 className="text-xl font-serif font-bold text-brand-charcoal">{pl.name}</h3>
                    </div>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                        pl.isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-stone-100 text-stone-600 border-stone-200'
                      )}
                    >
                      {pl.isActive ? 'Available' : 'Paused'}
                    </span>
                  </div>
                  {pl.description && <p className="text-xs text-brand-muted leading-relaxed">{pl.description}</p>}

                  <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                    <div className="rounded-xl bg-brand-background/70 border border-brand-border/60 p-3">
                      <span className="text-brand-muted block">Fixed Daily Rate</span>
                      <span className="font-extrabold text-brand-charcoal tabular-nums">
                        {formatPhp(pl.fixedDailyRate)} / day
                      </span>
                    </div>
                    <div className="rounded-xl bg-brand-background/70 border border-brand-border/60 p-3">
                      <span className="text-brand-muted block">Fixed Package Rate</span>
                      <span className="font-extrabold text-brand-charcoal tabular-nums">
                        {formatPhp(pl.fixedPlacementRate)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-brand-background/70 border border-brand-border/60 p-3">
                      <span className="text-brand-muted block">Cost Per Click (CPC)</span>
                      <span className="font-extrabold text-brand-charcoal tabular-nums">
                        {formatPhp(pl.cpcRate)} / click
                      </span>
                    </div>
                    <div className="rounded-xl bg-brand-background/70 border border-brand-border/60 p-3">
                      <span className="text-brand-muted block">CPM (1,000 Views)</span>
                      <span className="font-extrabold text-brand-charcoal tabular-nums">
                        {formatPhp(pl.cpmRate)}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-brand-muted flex flex-wrap gap-4 pt-1">
                    <span>
                      Min Budget: <strong className="text-brand-charcoal tabular-nums">{formatPhp(pl.minBudget)}</strong>
                    </span>
                    <span>
                      Slots/Page: <strong className="text-brand-charcoal tabular-nums">{pl.maxSlotsPerPage}</strong>
                    </span>
                    <span>
                      Attribution: <strong className="text-brand-charcoal tabular-nums">{pl.attributionWindowDays}d</strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!pl.isActive || (overview.cafes?.length ?? 0) === 0}
                  onClick={() => resetBuilder(pl.key)}
                  className="w-full h-10 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  Promote in {pl.name}
                </button>
              </div>
            ))}
          </section>
        )}

        {/* TAB 3: BILLING, INVOICES & LEDGER */}
        {overview && tab === 'billing' && (
          <div className="space-y-8">
            {/* Payments Requiring Proof / Verification */}
            <section className="rounded-2xl border border-brand-border bg-white shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-brand-border">
                <h2 className="text-lg font-serif font-bold text-brand-charcoal">
                  Advertising Payments &amp; Manual Proofs
                </h2>
                <p className="text-xs text-brand-muted">
                  Submit payment reference details after transferring via GCash, Maya, or Bank Transfer. Paid placement activates only after verification.
                </p>
              </div>
              {(overview.payments?.length ?? 0) === 0 ? (
                <div className="p-8 text-center text-xs text-brand-muted">No advertising payment records yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-brand-background/70 border-b border-brand-border text-brand-muted uppercase tracking-wider">
                      <tr>
                        <th className="px-5 py-3">Invoice</th>
                        <th className="px-5 py-3">Campaign</th>
                        <th className="px-5 py-3">Method</th>
                        <th className="px-5 py-3">Amount</th>
                        <th className="px-5 py-3">Reference</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-border">
                      {(overview.payments || []).map((pay) => (
                        <tr key={pay.id}>
                          <td className="px-5 py-3 font-mono font-bold text-brand-charcoal">
                            {pay.invoice?.invoiceNumber || pay.invoiceId}
                          </td>
                          <td className="px-5 py-3 font-semibold text-brand-charcoal">
                            {pay.campaign?.name || pay.campaignId}
                          </td>
                          <td className="px-5 py-3 text-brand-muted">{pay.paymentMethod.replace(/_/g, ' ')}</td>
                          <td className="px-5 py-3 font-bold tabular-nums text-brand-charcoal">
                            {formatPhp(pay.amount)}
                            {pay.refundedAmount > 0 && (
                              <span className="block text-[11px] text-rose-600">
                                Refunded: {formatPhp(pay.refundedAmount)}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3 font-mono text-brand-muted">
                            {pay.providerReference || '—'}
                            {pay.failureReason && (
                              <span className="block text-[11px] text-rose-600 font-sans">{pay.failureReason}</span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                                statusTagClass(pay.status)
                              )}
                            >
                              {pay.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right">
                            {(pay.status === 'PENDING' || pay.status === 'FAILED') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActivePaymentForProof(pay);
                                  setProofMethod(pay.paymentMethod || 'GCASH_QR_MANUAL');
                                  setProofRef(pay.providerReference || '');
                                  setProofUrl(pay.paymentProofUrl || '');
                                  setProofNotes(pay.customerNotes || '');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-brand-coffee text-white text-xs font-bold cursor-pointer"
                              >
                                Submit Proof
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Invoices */}
            <section className="rounded-2xl border border-brand-border bg-white shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-brand-border flex items-center gap-2">
                <FileText className="w-4 h-4 text-brand-coffee" />
                <h2 className="text-lg font-serif font-bold text-brand-charcoal">Billing Invoices</h2>
              </div>
              {(overview.invoices?.length ?? 0) === 0 ? (
                <div className="p-8 text-center text-xs text-brand-muted">No invoices generated yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-brand-background/70 border-b border-brand-border text-brand-muted uppercase tracking-wider">
                      <tr>
                        <th className="px-5 py-3">Invoice #</th>
                        <th className="px-5 py-3">Cafe &amp; Campaign</th>
                        <th className="px-5 py-3">Line Item</th>
                        <th className="px-5 py-3">Total</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Issued</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-border">
                      {(overview.invoices || []).map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-5 py-3 font-mono font-bold text-brand-charcoal">{inv.invoiceNumber}</td>
                          <td className="px-5 py-3">
                            <span className="font-semibold text-brand-charcoal block">{inv.campaign?.name}</span>
                            <span className="text-brand-muted">{inv.cafe?.name}</span>
                          </td>
                          <td className="px-5 py-3 text-brand-muted">
                            {inv.lineItemsJson?.[0]?.description || 'Advertising placement'}
                          </td>
                          <td className="px-5 py-3 font-bold tabular-nums text-brand-charcoal">
                            {formatPhp(inv.totalAmount)}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                                statusTagClass(inv.status)
                              )}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-brand-muted tabular-nums">
                            {new Date(inv.issuedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Budget Ledger */}
            <section className="rounded-2xl border border-brand-border bg-white shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-brand-border">
                <h2 className="text-lg font-serif font-bold text-brand-charcoal">Budget Spend &amp; Credit Ledger</h2>
              </div>
              {(overview.ledger?.length ?? 0) === 0 ? (
                <div className="p-8 text-center text-xs text-brand-muted">No budget ledger entries recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-brand-background/70 border-b border-brand-border text-brand-muted uppercase tracking-wider">
                      <tr>
                        <th className="px-5 py-3">Timestamp</th>
                        <th className="px-5 py-3">Campaign</th>
                        <th className="px-5 py-3">Entry Type</th>
                        <th className="px-5 py-3">Description</th>
                        <th className="px-5 py-3 text-right">Amount</th>
                        <th className="px-5 py-3 text-right">Balance After</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-border">
                      {(overview.ledger || []).map((entry) => (
                        <tr key={entry.id}>
                          <td className="px-5 py-3 text-brand-muted tabular-nums">
                            {new Date(entry.createdAt).toLocaleString()}
                          </td>
                          <td className="px-5 py-3 font-semibold text-brand-charcoal">
                            {entry.campaign?.name || entry.campaignId}
                          </td>
                          <td className="px-5 py-3 font-mono text-[11px] text-brand-coffee">{entry.entryType}</td>
                          <td className="px-5 py-3 text-brand-muted">{entry.description}</td>
                          <td
                            className={cn(
                              'px-5 py-3 text-right font-bold tabular-nums',
                              entry.amount < 0 ? 'text-rose-700' : 'text-emerald-700'
                            )}
                          >
                            {entry.amount >= 0 ? `+${formatPhp(entry.amount)}` : `-${formatPhp(Math.abs(entry.amount))}`}
                          </td>
                          <td className="px-5 py-3 text-right font-bold tabular-nums text-brand-charcoal">
                            {formatPhp(entry.balanceAfter)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Payment Proof Modal */}
        {activePaymentForProof && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-brand-border max-w-md w-full p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-serif font-bold text-brand-charcoal">
                  Submit Payment Proof ({activePaymentForProof.invoice?.invoiceNumber})
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePaymentForProof(null)}
                  className="p-1.5 rounded-lg text-brand-muted hover:text-brand-charcoal cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSubmitProof} className="space-y-4 text-xs">
                <div className="rounded-xl bg-brand-background/70 p-3 flex justify-between font-bold text-brand-charcoal">
                  <span>Amount Due:</span>
                  <span className="tabular-nums">{formatPhp(activePaymentForProof.amount)}</span>
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-brand-charcoal mb-1">
                    Payment Method
                  </label>
                  <select
                    value={proofMethod}
                    onChange={(e) => setProofMethod(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-semibold"
                  >
                    <option value="GCASH_QR_MANUAL">GCash QR Manual</option>
                    <option value="BANK_TRANSFER_MANUAL">Bank Transfer Manual</option>
                    <option value="PAYMAYA_MANUAL">PayMaya / Maya Manual</option>
                    <option value="STORE_CASH">Direct Settlement</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-brand-charcoal mb-1">
                    Transaction / Reference Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={proofRef}
                    onChange={(e) => setProofRef(e.target.value)}
                    placeholder="e.g. GCASH-9812345678"
                    className="w-full h-10 px-3 rounded-xl border border-brand-border text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-brand-charcoal mb-1">
                    Receipt Screenshot URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={proofUrl}
                    onChange={(e) => setProofUrl(e.target.value)}
                    placeholder="/uploads/media/receipt.webp or https://..."
                    className="w-full h-10 px-3 rounded-xl border border-brand-border text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-brand-charcoal mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={proofNotes}
                    onChange={(e) => setProofNotes(e.target.value)}
                    placeholder="Account sender name or transfer timestamp"
                    className="w-full p-2.5 rounded-xl border border-brand-border text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActivePaymentForProof(null)}
                    className="px-4 py-2 rounded-xl border border-brand-border text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingProof}
                    className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {submittingProof ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Submit for Verification
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Campaign Analytics Modal (Zero Visitor PII) */}
        {analyticsCampaignId && (
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-brand-border max-w-4xl w-full p-6 md:p-8 space-y-6 shadow-2xl my-8">
              <div className="flex items-start justify-between gap-4 border-b border-brand-border pb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-coffee">
                    Aggregated Performance Analytics (Zero Visitor PII)
                  </span>
                  <h3 className="text-2xl font-serif font-bold text-brand-charcoal">
                    {analyticsData?.campaign?.name || 'Loading Analytics...'}
                  </h3>
                  {analyticsData?.campaign && (
                    <p className="text-xs text-brand-muted">
                      {analyticsData.campaign.cafeName} &middot; {analyticsData.campaign.placementName} &middot;{' '}
                      {analyticsData.campaign.pricingModel.replace(/_/g, ' ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAnalyticsCampaignId(null);
                    setAnalyticsData(null);
                  }}
                  className="p-2 rounded-lg text-brand-muted hover:text-brand-charcoal cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {analyticsLoading || !analyticsData ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-7 h-7 animate-spin text-brand-coffee" />
                  <p className="text-xs text-brand-muted">Aggregating verified impressions, clicks &amp; conversions...</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {[
                      { label: 'Visible Impressions', value: analyticsData.metrics.impressions.toLocaleString() },
                      { label: 'Unique Visitors', value: analyticsData.metrics.uniqueImpressions.toLocaleString() },
                      { label: 'Verified Clicks', value: analyticsData.metrics.clicks.toLocaleString() },
                      { label: 'CTR %', value: `${analyticsData.metrics.ctrPercent}%` },
                      { label: 'Attributed Conversions', value: analyticsData.metrics.conversions.toLocaleString() },
                      { label: 'Paid Store Orders', value: analyticsData.metrics.paidOrdersCount.toLocaleString() },
                      { label: 'Attributed Paid Revenue', value: formatPhp(analyticsData.metrics.attributedPaidRevenue) },
                      { label: 'Campaign Spend', value: formatPhp(analyticsData.metrics.totalSpend) },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl border border-brand-border bg-brand-background/50 p-3">
                        <span className="text-brand-muted block text-[11px]">{item.label}</span>
                        <span className="text-base font-extrabold text-brand-charcoal tabular-nums">{item.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-brand-border p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-brand-charcoal">Daily Verified Activity Trend</span>
                      <span className="text-brand-muted">
                        Filtered Invalid: {analyticsData.metrics.duplicateFilteredCount} duplicate /{' '}
                        {analyticsData.metrics.suspiciousFilteredCount} suspicious blocked
                      </span>
                    </div>
                    {analyticsData.timeSeries?.length > 0 ? (
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={analyticsData.timeSeries}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd3" />
                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Area
                              type="monotone"
                              dataKey="impressions"
                              stroke="#6F4E37"
                              fill="#6F4E37"
                              fillOpacity={0.18}
                              name="Impressions"
                            />
                            <Area
                              type="monotone"
                              dataKey="clicks"
                              stroke="#D97706"
                              fill="#D97706"
                              fillOpacity={0.22}
                              name="Clicks"
                            />
                            <Area
                              type="monotone"
                              dataKey="conversions"
                              stroke="#059669"
                              fill="#059669"
                              fillOpacity={0.2}
                              name="Conversions"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <p className="text-xs text-brand-muted py-8 text-center">
                        No verified impression or click events recorded in the selected date window yet.
                      </p>
                    )}
                  </div>

                  {Object.keys(analyticsData.metrics.conversionByType || {}).length > 0 && (
                    <div className="rounded-xl border border-brand-border p-4 space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-brand-charcoal block">
                        Attributed Conversion Breakdown
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        {Object.entries(analyticsData.metrics.conversionByType).map(([k, v]) => (
                          <div key={k} className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2">
                            <span className="block text-[10px] font-bold text-emerald-800">{k.replace(/_/g, ' ')}</span>
                            <span className="text-sm font-extrabold text-emerald-950 tabular-nums">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-brand-muted pt-2 border-t border-brand-border">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-brand-coffee" />
                      Privacy Protected: Only anonymized event totals are surfaced.
                    </span>
                    <span className="tabular-nums font-semibold">
                      Avg CPC: {formatPhp(analyticsData.metrics.averageCpc)} &middot; Effective eCPM:{' '}
                      {formatPhp(analyticsData.metrics.effectiveCpm)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </PageContainer>
    </MainLayout>
  );
}
