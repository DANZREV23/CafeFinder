import React, { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  CreditCard,
  Banknote,
  Sparkles,
  Save,
  Trash2,
  Copy,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  ShieldAlert,
  Play,
  KeyRound,
  QrCode,
} from 'lucide-react';
import { clsx } from 'clsx';
import { toast } from 'react-hot-toast';
import {
  adminService,
  CafeSandboxOverviewData,
  SandboxPaymentConfig,
  SandboxPaymentRecord,
} from '../../services/adminService';
import {
  CAFE_PAYMENT_MODES,
  CafePaymentModeKey,
  DEFAULT_CAFE_PAYMENT_MODES,
  getPaymentModeLabel,
} from '../../utils/paymentModes';

interface AdminCafeSandboxPaymentPanelProps {
  cafeId: string;
  onPaymentModesUpdated?: (cafeId: string, acceptedPayments: string[]) => void;
  onDataChanged?: () => void;
}

interface ConfigFormState {
  enabled: boolean;
  providerName: string;
  merchantId: string;
  publicKey: string;
  secretKey: string;
  accountLabel: string;
  accountNumber: string;
  webhookSecret: string;
  callbackUrl: string;
  instructions: string;
  autoApproveTestPayments: boolean;
}

const EMPTY_FORM: ConfigFormState = {
  enabled: true,
  providerName: '',
  merchantId: '',
  publicKey: '',
  secretKey: '',
  accountLabel: '',
  accountNumber: '',
  webhookSecret: '',
  callbackUrl: '',
  instructions: '',
  autoApproveTestPayments: false,
};

function getMethodIcon(method: string) {
  if (method === 'ALL_EWALLETS') return Wallet;
  if (method === 'ALL_CARDS') return CreditCard;
  return Banknote;
}

export const AdminCafeSandboxPaymentPanel: React.FC<AdminCafeSandboxPaymentPanelProps> = ({
  cafeId,
  onPaymentModesUpdated,
  onDataChanged,
}) => {
  const [data, setData] = useState<CafeSandboxOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeMethod, setActiveMethod] = useState<CafePaymentModeKey>('ALL_EWALLETS');
  const [formState, setFormState] = useState<ConfigFormState>(EMPTY_FORM);
  const [savingConfig, setSavingConfig] = useState(false);
  const [generatingSetup, setGeneratingSetup] = useState(false);
  const [deletingConfig, setDeletingConfig] = useState(false);
  const [togglingMode, setTogglingMode] = useState<string | null>(null);

  // Test payment generation form state
  const [testAmount, setTestAmount] = useState<string>('350');
  const [testCurrency, setTestCurrency] = useState<string>('PHP');
  const [testStatus, setTestStatus] = useState<'PENDING' | 'PAID' | 'FAILED'>('PENDING');
  const [testCustomerName, setTestCustomerName] = useState<string>('Sandbox Test Customer');
  const [testCustomerEmail, setTestCustomerEmail] = useState<string>('sandbox@cafefinder.local');
  const [testDescription, setTestDescription] = useState<string>('');
  const [generatingPayment, setGeneratingPayment] = useState(false);
  const [updatingPaymentId, setUpdatingPaymentId] = useState<string | null>(null);

  const syncFormToMethod = useCallback(
    (overview: CafeSandboxOverviewData, methodKey: CafePaymentModeKey) => {
      const slot = overview.methods.find((m) => m.method === methodKey);
      const cfg = slot?.config;
      if (cfg) {
        setFormState({
          enabled: cfg.enabled,
          providerName: cfg.providerName,
          merchantId: cfg.merchantId,
          publicKey: cfg.publicKey,
          secretKey: cfg.secretKey,
          accountLabel: cfg.accountLabel,
          accountNumber: cfg.accountNumber,
          webhookSecret: cfg.webhookSecret || '',
          callbackUrl: cfg.callbackUrl || '',
          instructions: cfg.instructions || '',
          autoApproveTestPayments: cfg.autoApproveTestPayments,
        });
      } else {
        setFormState({ ...EMPTY_FORM });
      }
    },
    []
  );

  const fetchOverview = useCallback(
    async (preferredMethod?: CafePaymentModeKey) => {
      try {
        setLoading(true);
        const res = await adminService.getCafeSandboxPayments(cafeId);
        if (res.success && res.data) {
          setData(res.data);
          const firstEnabled = res.data.methods.find((m) => m.isMethodEnabledOnCafe)
            ?.method as CafePaymentModeKey | undefined;
          const nextMethod = preferredMethod || activeMethod || firstEnabled || 'ALL_EWALLETS';
          setActiveMethod(nextMethod);
          syncFormToMethod(res.data, nextMethod);
        }
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load cafe sandbox settings');
      } finally {
        setLoading(false);
      }
    },
    [cafeId, activeMethod, syncFormToMethod]
  );

  useEffect(() => {
    fetchOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cafeId]);

  const handleSelectMethod = (methodKey: CafePaymentModeKey) => {
    setActiveMethod(methodKey);
    if (data) {
      syncFormToMethod(data, methodKey);
    }
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  };

  const handleToggleCafePaymentMode = async (modeKey: CafePaymentModeKey) => {
    if (!data) return;
    const currentModes = Array.isArray(data.cafe.acceptedPayments)
      ? data.cafe.acceptedPayments
      : DEFAULT_CAFE_PAYMENT_MODES;
    const isEnabled = currentModes.includes(modeKey);
    const nextModes = isEnabled
      ? currentModes.filter((m) => m !== modeKey)
      : CAFE_PAYMENT_MODES.map((m) => m.key).filter((k) => k === modeKey || currentModes.includes(k));

    setTogglingMode(modeKey);
    try {
      const res = await adminService.updateCafePaymentModes(data.cafe.id, nextModes);
      if (res.success) {
        const updatedModes = res.data?.acceptedPayments || nextModes;
        toast.success(
          `${getPaymentModeLabel(modeKey)} ${isEnabled ? 'disabled' : 'enabled'} for ${data.cafe.name}`
        );
        onPaymentModesUpdated?.(data.cafe.id, updatedModes);
        await fetchOverview(activeMethod);
        onDataChanged?.();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update cafe payment mode');
    } finally {
      setTogglingMode(null);
    }
  };

  const handleGenerateSetup = async (targetMethod?: string) => {
    if (!data) return;
    setGeneratingSetup(true);
    try {
      const res = await adminService.generateCafeSandboxConfigs(data.cafe.id, targetMethod, true);
      if (res.success) {
        toast.success(res.message || 'Sandbox setup generated');
        await fetchOverview(activeMethod);
        onDataChanged?.();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate sandbox setup');
    } finally {
      setGeneratingSetup(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSavingConfig(true);
    try {
      const res = await adminService.saveCafeSandboxConfig(data.cafe.id, activeMethod, formState);
      if (res.success) {
        toast.success(`Saved sandbox configuration for ${getPaymentModeLabel(activeMethod)}`);
        await fetchOverview(activeMethod);
        onDataChanged?.();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save sandbox configuration');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDeleteConfig = async () => {
    if (!data) return;
    setDeletingConfig(true);
    try {
      const res = await adminService.deleteCafeSandboxConfig(data.cafe.id, activeMethod);
      if (res.success) {
        toast.success(`Cleared sandbox setup for ${getPaymentModeLabel(activeMethod)}`);
        await fetchOverview(activeMethod);
        onDataChanged?.();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to remove sandbox configuration');
    } finally {
      setDeletingConfig(false);
    }
  };

  const handleGeneratePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const numericAmount = Number(testAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Please enter a valid positive test amount');
      return;
    }
    setGeneratingPayment(true);
    try {
      const res = await adminService.generateCafeSandboxPayment(data.cafe.id, {
        method: activeMethod,
        amount: numericAmount,
        currency: testCurrency,
        customerName: testCustomerName,
        customerEmail: testCustomerEmail,
        description: testDescription || undefined,
        simulateStatus: testStatus,
      });
      if (res.success && res.data) {
        toast.success(
          `Generated ${res.data.payment.status} sandbox payment (${res.data.payment.referenceCode})`
        );
        setTestDescription('');
        await fetchOverview(activeMethod);
        onDataChanged?.();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate sandbox payment');
    } finally {
      setGeneratingPayment(false);
    }
  };

  const handleSimulatePaymentStatus = async (
    payment: SandboxPaymentRecord,
    nextStatus: 'PENDING' | 'PAID' | 'FAILED'
  ) => {
    setUpdatingPaymentId(payment.id);
    try {
      const res = await adminService.updateSandboxPaymentStatus(payment.id, nextStatus);
      if (res.success) {
        toast.success(`${payment.referenceCode} updated to ${nextStatus}`);
        await fetchOverview(activeMethod);
        onDataChanged?.();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update sandbox payment status');
    } finally {
      setUpdatingPaymentId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="p-10 flex items-center justify-center gap-3 text-stone-500">
        <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
        <span className="text-sm font-medium">Loading sandbox payment environment...</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-8 text-center text-sm text-stone-500">
        Unable to load sandbox payment details for this cafe.
      </div>
    );
  }

  const activeSlot = data.methods.find((m) => m.method === activeMethod) || data.methods[0];
  const ActiveIcon = getMethodIcon(activeMethod);
  const enabledCount = data.methods.filter((m) => m.isMethodEnabledOnCafe).length;

  return (
    <div className="space-y-6">
      {/* Top Cafe Summary + Enabled Payment Modes Controls */}
      <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-stone-900">{data.cafe.name}</h3>
            <span className="text-xs text-stone-500">• {data.cafe.city}</span>
            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
              {enabledCount} / {CAFE_PAYMENT_MODES.length} Modes Enabled
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] font-semibold text-stone-500 mr-1">
              Cafe Accepted Modes:
            </span>
            {CAFE_PAYMENT_MODES.map((mode) => {
              const Icon = getMethodIcon(mode.key);
              const isEnabled = data.cafe.acceptedPayments.includes(mode.key);
              const isBusy = togglingMode === mode.key;
              return (
                <button
                  key={mode.key}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleToggleCafePaymentMode(mode.key)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer',
                    isEnabled
                      ? 'bg-white border-amber-300 text-stone-900 shadow-xs hover:border-amber-500'
                      : 'bg-stone-100 border-stone-200 text-stone-400 line-through hover:text-stone-600'
                  )}
                  title={`${isEnabled ? 'Disable' : 'Enable'} ${mode.label} for this cafe`}
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  ) : (
                    <Icon
                      className={clsx(
                        'w-3.5 h-3.5',
                        isEnabled ? 'text-amber-600' : 'text-stone-400'
                      )}
                    />
                  )}
                  <span>{mode.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fetchOverview(activeMethod)}
            disabled={loading}
            className="px-3 py-2 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={clsx('w-3.5 h-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => handleGenerateSetup('ALL')}
            disabled={generatingSetup || enabledCount === 0}
            className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            {generatingSetup ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>Auto-Generate All Enabled Setups</span>
          </button>
        </div>
      </div>

      {/* Method Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {data.methods.map((slot) => {
          const Icon = getMethodIcon(slot.method);
          const isSelected = slot.method === activeMethod;
          return (
            <button
              key={slot.method}
              type="button"
              onClick={() => handleSelectMethod(slot.method as CafePaymentModeKey)}
              className={clsx(
                'text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col gap-2',
                isSelected
                  ? 'border-amber-500 bg-amber-50/50 ring-2 ring-amber-500/20'
                  : 'border-stone-200 bg-white hover:border-stone-300'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={clsx(
                      'w-8 h-8 rounded-lg flex items-center justify-center',
                      slot.isMethodEnabledOnCafe
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-stone-100 text-stone-400'
                    )}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-sm text-stone-900">{slot.label}</span>
                </div>
                {slot.isMethodEnabledOnCafe ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
                    Enabled
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-stone-100 text-stone-500">
                    Disabled
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-stone-500">
                <span>
                  {slot.configured
                    ? `MID: ${slot.config?.merchantId}`
                    : 'No sandbox setup saved'}
                </span>
                {slot.configured && (
                  <span
                    className={clsx(
                      'font-semibold',
                      slot.config?.enabled ? 'text-amber-700' : 'text-stone-400'
                    )}
                  >
                    {slot.config?.enabled ? 'Active' : 'Paused'}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Method Body */}
      {!activeSlot.isMethodEnabledOnCafe ? (
        <div className="p-6 rounded-xl border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-stone-900">
                {activeSlot.label} is currently disabled for {data.cafe.name}
              </h4>
              <p className="text-xs text-stone-600 mt-1">
                Sandbox setups and test payments can only be generated for payment methods enabled on this cafe.
                Enable <strong>{activeSlot.label}</strong> to configure credentials and run sandbox payments.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleToggleCafePaymentMode(activeMethod)}
            disabled={togglingMode === activeMethod}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Enable {activeSlot.label}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Sandbox Credential Setup Form */}
          <form
            onSubmit={handleSaveConfig}
            className="xl:col-span-7 bg-white border border-stone-200 rounded-xl p-5 space-y-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <ActiveIcon className="w-4 h-4 text-amber-600" />
                <div>
                  <h4 className="text-sm font-bold text-stone-900">
                    {activeSlot.label} — Sandbox Setup
                  </h4>
                  <p className="text-[11px] text-stone-500">
                    Configure or auto-generate sandbox gateway credentials for this payment mode.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerateSetup(activeMethod)}
                  disabled={generatingSetup}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {generatingSetup ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5" />
                  )}
                  <span>Generate Setup</span>
                </button>
                {activeSlot.configured && (
                  <button
                    type="button"
                    onClick={handleDeleteConfig}
                    disabled={deletingConfig}
                    className="p-1.5 rounded-lg border border-stone-200 text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Clear sandbox setup"
                  >
                    {deletingConfig ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Provider / Gateway Name
                </label>
                <input
                  type="text"
                  value={formState.providerName}
                  onChange={(e) => setFormState((s) => ({ ...s, providerName: e.target.value }))}
                  placeholder="Leave blank to auto-fill default"
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Sandbox Merchant ID
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={formState.merchantId}
                    onChange={(e) => setFormState((s) => ({ ...s, merchantId: e.target.value }))}
                    placeholder="sbx_..."
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                  {formState.merchantId && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(formState.merchantId, 'Merchant ID')}
                      className="px-2 bg-stone-100 hover:bg-stone-200 rounded-lg text-stone-600 cursor-pointer"
                      title="Copy Merchant ID"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Sandbox Public Key
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={formState.publicKey}
                    onChange={(e) => setFormState((s) => ({ ...s, publicKey: e.target.value }))}
                    placeholder="pk_test_..."
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                  {formState.publicKey && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(formState.publicKey, 'Public Key')}
                      className="px-2 bg-stone-100 hover:bg-stone-200 rounded-lg text-stone-600 cursor-pointer"
                      title="Copy Public Key"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Sandbox Secret Key
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={formState.secretKey}
                    onChange={(e) => setFormState((s) => ({ ...s, secretKey: e.target.value }))}
                    placeholder="sk_test_..."
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                  {formState.secretKey && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(formState.secretKey, 'Secret Key')}
                      className="px-2 bg-stone-100 hover:bg-stone-200 rounded-lg text-stone-600 cursor-pointer"
                      title="Copy Secret Key"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Account / Terminal Label
                </label>
                <input
                  type="text"
                  value={formState.accountLabel}
                  onChange={(e) => setFormState((s) => ({ ...s, accountLabel: e.target.value }))}
                  placeholder="Cafe Sandbox Account"
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  {activeMethod === 'ALL_EWALLETS'
                    ? 'Test Wallet / QRPh Number'
                    : activeMethod === 'ALL_CARDS'
                    ? 'Test Card / MID'
                    : 'Counter / POS Code'}
                </label>
                <input
                  type="text"
                  value={formState.accountNumber}
                  onChange={(e) => setFormState((s) => ({ ...s, accountNumber: e.target.value }))}
                  placeholder="e.g. 0917-000-0000 or 4242 •••• 4242"
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Webhook Secret
                </label>
                <input
                  type="text"
                  value={formState.webhookSecret}
                  onChange={(e) => setFormState((s) => ({ ...s, webhookSecret: e.target.value }))}
                  placeholder="whsec_..."
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Callback URL
                </label>
                <input
                  type="text"
                  value={formState.callbackUrl}
                  onChange={(e) => setFormState((s) => ({ ...s, callbackUrl: e.target.value }))}
                  placeholder="https://sandbox.cafefinder.local/..."
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Sandbox Payment Instructions
              </label>
              <textarea
                rows={2}
                value={formState.instructions}
                onChange={(e) => setFormState((s) => ({ ...s, instructions: e.target.value }))}
                placeholder="Instructions displayed during sandbox testing..."
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.enabled}
                    onChange={(e) => setFormState((s) => ({ ...s, enabled: e.target.checked }))}
                    className="rounded border-stone-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>Sandbox Active</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.autoApproveTestPayments}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, autoApproveTestPayments: e.target.checked }))
                    }
                    className="rounded border-stone-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>Auto-Approve Test Payments</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingConfig}
                className="px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingConfig ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save Setup</span>
              </button>
            </div>
          </form>

          {/* Right: Generate Sandbox Payment Transaction */}
          <form
            onSubmit={handleGeneratePayment}
            className="xl:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4 shadow-xs flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
                <Play className="w-4 h-4 text-amber-600" />
                <div>
                  <h4 className="text-sm font-bold text-stone-900">
                    Generate Sandbox Payment
                  </h4>
                  <p className="text-[11px] text-stone-500">
                    Create a simulated {activeSlot.label} transaction for {data.cafe.name}.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Amount & Currency
                </label>
                <div className="flex gap-2">
                  <select
                    value={testCurrency}
                    onChange={(e) => setTestCurrency(e.target.value)}
                    className="w-24 px-2.5 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs font-bold text-stone-900"
                  >
                    <option value="PHP">PHP</option>
                    <option value="USD">USD</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={testAmount}
                    onChange={(e) => setTestAmount(e.target.value)}
                    className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-sm font-bold text-stone-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['150', '350', '500', '1000', '2500'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTestAmount(preset)}
                      className={clsx(
                        'px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition',
                        testAmount === preset
                          ? 'bg-amber-100 border-amber-300 text-amber-900'
                          : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                      )}
                    >
                      {testCurrency} {Number(preset).toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Initial Simulated Outcome
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['PENDING', 'PAID', 'FAILED'] as const).map((statusOption) => (
                    <button
                      key={statusOption}
                      type="button"
                      onClick={() => setTestStatus(statusOption)}
                      className={clsx(
                        'py-2 rounded-lg border text-xs font-bold transition cursor-pointer',
                        testStatus === statusOption
                          ? statusOption === 'PAID'
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : statusOption === 'FAILED'
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                      )}
                    >
                      {statusOption}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    Test Customer Name
                  </label>
                  <input
                    type="text"
                    value={testCustomerName}
                    onChange={(e) => setTestCustomerName(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    Test Customer Email
                  </label>
                  <input
                    type="email"
                    value={testCustomerEmail}
                    onChange={(e) => setTestCustomerEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Reference Note (Optional)
                </label>
                <input
                  type="text"
                  value={testDescription}
                  onChange={(e) => setTestDescription(e.target.value)}
                  placeholder={`Test ${activeSlot.label} checkout...`}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={generatingPayment}
              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              {generatingPayment ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <QrCode className="w-4 h-4" />
              )}
              <span>Generate {activeSlot.label} Sandbox Payment</span>
            </button>
          </form>
        </div>
      )}

      {/* Generated Sandbox Payments Log */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-stone-900">
              Generated Sandbox Payments ({data.payments.length})
            </h4>
            <p className="text-[11px] text-stone-500">
              Inspect generated checkout payloads and simulate payment completion or failure.
            </p>
          </div>
        </div>

        {data.payments.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-400">
            No sandbox payments generated for {data.cafe.name} yet.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {data.payments.map((payment) => {
              const Icon = getMethodIcon(payment.method);
              const isUpdating = updatingPaymentId === payment.id;
              return (
                <div
                  key={payment.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-stone-50/60 transition"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-[11px] font-semibold">
                        <Icon className="w-3 h-3 text-amber-600" />
                        {getPaymentModeLabel(payment.method)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(payment.referenceCode, 'Reference code')}
                        className="inline-flex items-center gap-1 font-mono text-xs font-bold text-stone-900 hover:text-amber-700 cursor-pointer"
                        title="Copy reference code"
                      >
                        <span>{payment.referenceCode}</span>
                        <Copy className="w-3 h-3 text-stone-400" />
                      </button>
                      <span
                        className={clsx(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase',
                          payment.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-700'
                            : payment.status === 'FAILED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                        )}
                      >
                        {payment.status === 'PAID' && <CheckCircle2 className="w-3 h-3" />}
                        {payment.status === 'FAILED' && <XCircle className="w-3 h-3" />}
                        {payment.status === 'PENDING' && <Clock className="w-3 h-3" />}
                        {payment.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                      <span className="font-bold text-stone-900">
                        {payment.currency} {Number(payment.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      {payment.customerName && <span>Customer: {payment.customerName}</span>}
                      <span>{new Date(payment.createdAt).toLocaleString()}</span>
                    </div>

                    {payment.qrOrAuthPayload && (
                      <div className="flex items-center gap-2 text-[11px] font-mono text-stone-500 bg-stone-50 border border-stone-200 rounded-md px-2.5 py-1 max-w-full overflow-hidden">
                        <span className="truncate">{payment.qrOrAuthPayload}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(payment.qrOrAuthPayload, 'Sandbox payload')}
                          className="shrink-0 text-amber-700 hover:underline font-sans font-semibold cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isUpdating || payment.status === 'PAID'}
                      onClick={() => handleSimulatePaymentStatus(payment, 'PAID')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Mark Paid
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating || payment.status === 'FAILED'}
                      onClick={() => handleSimulatePaymentStatus(payment, 'FAILED')}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Mark Failed
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating || payment.status === 'PENDING'}
                      onClick={() => handleSimulatePaymentStatus(payment, 'PENDING')}
                      className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 text-stone-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Reset Pending
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminCafeSandboxPaymentPanel;
