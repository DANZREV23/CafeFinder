import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save, Shield, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import type {
  OrganizationAuditEventItem,
  OrganizationLoyaltyScope,
  OrganizationPolicy,
} from '@/types/organization';

export default function OrganizationSettingsPage() {
  const { activeOrg, accessibleBranches, can, refreshOrganizations } = useOrganization();

  const canManageProfile = can('MANAGE_ORG_PROFILE') && activeOrg?.status !== 'SUSPENDED';
  const canManagePolicies = can('MANAGE_ORG_POLICIES') && activeOrg?.status !== 'SUSPENDED';
  const canViewAudit = can('VIEW_AUDIT_LOG');

  // Profile form state
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [description, setDescription] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('PHP');
  const [defaultTimezone, setDefaultTimezone] = useState('Asia/Manila');
  const [savingProfile, setSavingProfile] = useState(false);

  // Policy state
  const [policy, setPolicy] = useState<Partial<OrganizationPolicy>>({
    catalogSharingEnabled: true,
    branchPriceOverrideAllowed: true,
    consolidatedInventoryVisible: true,
    crossBranchTransfersEnabled: true,
    requireTransferApproval: true,
    allowOrgWidePromotions: true,
    loyaltyScope: 'ORGANIZATION',
    allowBranchManagersInvite: false,
    allowBranchManagersExportAnalytics: false,
    allowStaffViewInventory: true,
    defaultLowStockThreshold: 5,
    allowUnscheduledAttendance: false,
    lateArrivalGraceMinutes: 10,
    earlyDepartureGraceMinutes: 10,
    dailyOvertimeThresholdHours: 8,
    weeklyOvertimeThresholdHours: 40,
    geofencingEnabled: false,
    requirePurchaseRequestApproval: true,
    requirePurchaseOrderApproval: true,
    preventSelfApproveProcurement: true,
    allowBranchManagersApprovePo: false,
    branchManagerPoApprovalLimit: null,
    financeManagerPoApprovalLimit: null,
    operationsManagerPoApprovalLimit: null,
    procurementDefaultCurrency: 'PHP',
    autoFlagOverDelivery: true,
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Audit log state
  const [auditLogs, setAuditLogs] = useState<OrganizationAuditEventItem[]>([]);
  const [auditCafeFilter, setAuditCafeFilter] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    if (!activeOrg) return;
    setName(activeOrg.name || '');
    setLegalName(activeOrg.legalName || '');
    setDescription(activeOrg.description || '');
    setEmail(activeOrg.email || '');
    setPhone(activeOrg.phone || '');
    setWebsite(activeOrg.website || '');
    setAddress(activeOrg.address || '');
    setCity(activeOrg.city || '');
    setCountry(activeOrg.country || 'Philippines');
    setDefaultCurrency(activeOrg.defaultCurrency || 'PHP');
    setDefaultTimezone(activeOrg.defaultTimezone || 'Asia/Manila');

    if (activeOrg.policy) {
      setPolicy({ ...activeOrg.policy });
    }
  }, [activeOrg]);

  const loadAuditLogs = useCallback(async () => {
    if (!activeOrg || !canViewAudit) return;
    try {
      setLoadingAudit(true);
      const logs = await organizationService.listAuditLogs(activeOrg.id, {
        cafeId: auditCafeFilter || undefined,
        action: auditActionFilter.trim() || undefined,
        limit: 50,
      });
      setAuditLogs(logs);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load audit events');
    } finally {
      setLoadingAudit(false);
    }
  }, [activeOrg, canViewAudit, auditCafeFilter, auditActionFilter]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canManageProfile) return;
    if (!name.trim()) {
      toast.error('Organization name is required.');
      return;
    }
    try {
      setSavingProfile(true);
      await organizationService.updateOrganizationProfile(activeOrg.id, {
        name: name.trim(),
        legalName: legalName.trim() || null,
        description: description.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        website: website.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        country: country.trim() || 'Philippines',
        defaultCurrency: defaultCurrency.trim() || 'PHP',
        defaultTimezone: defaultTimezone.trim() || 'Asia/Manila',
      });
      toast.success('Organization profile saved.');
      await refreshOrganizations();
      await loadAuditLogs();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canManagePolicies) return;
    try {
      setSavingPolicy(true);
      await organizationService.updateOrganizationPolicy(activeOrg.id, {
        catalogSharingEnabled: policy.catalogSharingEnabled,
        branchPriceOverrideAllowed: policy.branchPriceOverrideAllowed,
        consolidatedInventoryVisible: policy.consolidatedInventoryVisible,
        crossBranchTransfersEnabled: policy.crossBranchTransfersEnabled,
        requireTransferApproval: policy.requireTransferApproval,
        allowOrgWidePromotions: policy.allowOrgWidePromotions,
        loyaltyScope: policy.loyaltyScope,
        allowBranchManagersInvite: policy.allowBranchManagersInvite,
        allowBranchManagersExportAnalytics: policy.allowBranchManagersExportAnalytics,
        allowStaffViewInventory: policy.allowStaffViewInventory,
        defaultLowStockThreshold: Number(policy.defaultLowStockThreshold) || 5,
        allowUnscheduledAttendance: policy.allowUnscheduledAttendance,
        lateArrivalGraceMinutes: Number(policy.lateArrivalGraceMinutes) || 0,
        earlyDepartureGraceMinutes: Number(policy.earlyDepartureGraceMinutes) || 0,
        dailyOvertimeThresholdHours:
          policy.dailyOvertimeThresholdHours !== null &&
          policy.dailyOvertimeThresholdHours !== undefined &&
          String(policy.dailyOvertimeThresholdHours) !== ''
            ? Number(policy.dailyOvertimeThresholdHours)
            : undefined,
        weeklyOvertimeThresholdHours:
          policy.weeklyOvertimeThresholdHours !== null &&
          policy.weeklyOvertimeThresholdHours !== undefined &&
          String(policy.weeklyOvertimeThresholdHours) !== ''
            ? Number(policy.weeklyOvertimeThresholdHours)
            : undefined,
        geofencingEnabled: Boolean(policy.geofencingEnabled),
        requirePurchaseRequestApproval: policy.requirePurchaseRequestApproval,
        requirePurchaseOrderApproval: policy.requirePurchaseOrderApproval,
        preventSelfApproveProcurement: policy.preventSelfApproveProcurement,
        allowBranchManagersApprovePo: policy.allowBranchManagersApprovePo,
        branchManagerPoApprovalLimit:
          policy.branchManagerPoApprovalLimit !== null &&
          policy.branchManagerPoApprovalLimit !== undefined &&
          String(policy.branchManagerPoApprovalLimit) !== ''
            ? Number(policy.branchManagerPoApprovalLimit)
            : null,
        financeManagerPoApprovalLimit:
          policy.financeManagerPoApprovalLimit !== null &&
          policy.financeManagerPoApprovalLimit !== undefined &&
          String(policy.financeManagerPoApprovalLimit) !== ''
            ? Number(policy.financeManagerPoApprovalLimit)
            : null,
        operationsManagerPoApprovalLimit:
          policy.operationsManagerPoApprovalLimit !== null &&
          policy.operationsManagerPoApprovalLimit !== undefined &&
          String(policy.operationsManagerPoApprovalLimit) !== ''
            ? Number(policy.operationsManagerPoApprovalLimit)
            : null,
        procurementDefaultCurrency: (policy.procurementDefaultCurrency || 'PHP').trim().toUpperCase(),
        autoFlagOverDelivery: policy.autoFlagOverDelivery,
      });
      toast.success('Organization governance policies updated.');
      await refreshOrganizations();
      await loadAuditLogs();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update policies');
    } finally {
      setSavingPolicy(false);
    }
  };

  const togglePolicyField = (key: keyof OrganizationPolicy) => {
    setPolicy((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <OrganizationShell
      title="Policies, Profile & Audit Log"
      subtitle="Configure central business metadata, branch operational rules, loyalty scope, and review immutable organization audit events."
      hideBranchSelector
    >
      {!activeOrg ? (
        <div className="border border-stone-200 bg-white rounded-xl p-10 text-center text-sm text-stone-600">
          Select or create an organization first to configure policies.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Organization Profile */}
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-stone-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-4 border-b border-stone-200 pb-4">
              <div>
                <h2 className="text-base font-semibold text-brand-charcoal">
                  Business Organization Profile
                </h2>
                <p className="text-xs text-stone-500">
                  Central billing, contact, and regional defaults for {activeOrg.name}.
                </p>
              </div>
              {canManageProfile && (
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-brand-coffee rounded-lg hover:bg-brand-coffee-dark disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Organization Name *
                </label>
                <input
                  type="text"
                  value={name}
                  disabled={!canManageProfile}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Registered Legal Name
                </label>
                <input
                  type="text"
                  value={legalName}
                  disabled={!canManageProfile}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={email}
                  disabled={!canManageProfile}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Phone
                </label>
                <input
                  type="text"
                  value={phone}
                  disabled={!canManageProfile}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Website
                </label>
                <input
                  type="url"
                  value={website}
                  disabled={!canManageProfile}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Headquarters Address
                </label>
                <input
                  type="text"
                  value={address}
                  disabled={!canManageProfile}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  disabled={!canManageProfile}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Country
                </label>
                <input
                  type="text"
                  value={country}
                  disabled={!canManageProfile}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={defaultCurrency}
                    disabled={!canManageProfile}
                    onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
                    maxLength={5}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Timezone
                  </label>
                  <input
                    type="text"
                    value={defaultTimezone}
                    disabled={!canManageProfile}
                    onChange={(e) => setDefaultTimezone(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                  />
                </div>
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Organization Notes / Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  disabled={!canManageProfile}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
            </div>
          </form>

          {/* Governance & Operational Policies */}
          <form
            onSubmit={handleSavePolicy}
            className="bg-white border border-stone-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-4 border-b border-stone-200 pb-4">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold text-brand-charcoal">
                    Franchise &amp; Branch Governance Policies
                  </h2>
                  <p className="text-xs text-stone-500">
                    Control catalog overrides, stock transfers, permission delegation, and loyalty sharing.
                  </p>
                </div>
              </div>
              {canManagePolicies && (
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-brand-charcoal rounded-lg hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  {savingPolicy ? 'Saving...' : 'Save Policies'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  {
                    key: 'catalogSharingEnabled',
                    label: 'Enable Shared Organization Catalog',
                    help: 'Allow central catalog templates to be assigned and synced to branches.',
                  },
                  {
                    key: 'branchPriceOverrideAllowed',
                    label: 'Allow Branch Price & SKU Overrides',
                    help: 'Allow individual branches to override central catalog prices or SKUs.',
                  },
                  {
                    key: 'consolidatedInventoryVisible',
                    label: 'Consolidated Cross-Branch Inventory Visibility',
                    help: 'Show stock quantities across all branches in the consolidated inventory view.',
                  },
                  {
                    key: 'crossBranchTransfersEnabled',
                    label: 'Allow Inter-Branch Inventory Transfers',
                    help: 'Enable creating stock transfer requests between organization branches.',
                  },
                  {
                    key: 'requireTransferApproval',
                    label: 'Require Manager Approval Before Dispatch',
                    help: 'Transfers must be approved by an authorized manager before stock can be dispatched.',
                  },
                  {
                    key: 'allowOrgWidePromotions',
                    label: 'Allow Organization-Wide Promotional Campaigns',
                    help: 'Allow creating multi-branch promotions and shared coupon codes.',
                  },
                  {
                    key: 'allowBranchManagersInvite',
                    label: 'Allow Branch Managers to Invite Staff',
                    help: 'Delegate staff invitation permissions to branch managers within their branches.',
                  },
                  {
                    key: 'allowBranchManagersExportAnalytics',
                    label: 'Allow Branch Managers to Export Analytics',
                    help: 'Permit branch managers to download CSV/XLSX/PDF reports for their branches.',
                  },
                  {
                    key: 'allowStaffViewInventory',
                    label: 'Allow Staff to View Inventory Levels',
                    help: 'Grant read access on consolidated inventory levels to organization staff.',
                  },
                  {
                    key: 'allowUnscheduledAttendance',
                    label: 'Allow Unscheduled Time-Clock Check-Ins',
                    help: 'Permit staff to check in at assigned branches even without a published shift window.',
                  },
                  {
                    key: 'geofencingEnabled',
                    label: 'Enable Check-In Location Verification',
                    help: 'Record and validate GPS coordinates when staff clock in and out of branches.',
                  },
                ] as Array<{ key: keyof OrganizationPolicy; label: string; help: string }>
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 p-3.5 border border-stone-200 rounded-lg hover:bg-stone-50/50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(policy[item.key])}
                    disabled={!canManagePolicies}
                    onChange={() => togglePolicyField(item.key)}
                    className="mt-0.5 rounded border-stone-300 text-brand-coffee focus:ring-brand-coffee"
                  />
                  <div>
                    <div className="text-xs font-semibold text-brand-charcoal">{item.label}</div>
                    <div className="text-[11px] text-stone-500 mt-0.5">{item.help}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-stone-200">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Loyalty Program Scope
                </label>
                <select
                  value={policy.loyaltyScope || 'ORGANIZATION'}
                  disabled={!canManagePolicies}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      loyaltyScope: e.target.value as OrganizationLoyaltyScope,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white disabled:bg-stone-50"
                >
                  <option value="BRANCH_ONLY">Branch Only (Isolated per branch)</option>
                  <option value="SELECTED_BRANCHES">Selected Participating Branches</option>
                  <option value="ORGANIZATION">Organization-Wide (All organization branches)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Default Low-Stock Alert Threshold (units)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={policy.defaultLowStockThreshold ?? 5}
                  disabled={!canManagePolicies}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      defaultLowStockThreshold: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Late Arrival Grace Window (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={policy.lateArrivalGraceMinutes ?? 10}
                  disabled={!canManagePolicies}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      lateArrivalGraceMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Early Departure Grace Window (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={policy.earlyDepartureGraceMinutes ?? 10}
                  disabled={!canManagePolicies}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      earlyDepartureGraceMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Daily Overtime Threshold (hours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  step="0.5"
                  value={policy.dailyOvertimeThresholdHours ?? ''}
                  placeholder="8"
                  disabled={!canManagePolicies}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      dailyOvertimeThresholdHours:
                        e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Weekly Overtime Threshold (hours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  step="1"
                  value={policy.weeklyOvertimeThresholdHours ?? ''}
                  placeholder="40"
                  disabled={!canManagePolicies}
                  onChange={(e) =>
                    setPolicy((prev) => ({
                      ...prev,
                      weeklyOvertimeThresholdHours:
                        e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                />
              </div>
            </div>

            {/* Stage 53: Procurement & Approval Governance */}
            <div className="pt-5 border-t border-stone-200 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-brand-charcoal">
                  Procurement &amp; Purchase Order Approval Governance
                </h3>
                <p className="text-xs text-stone-500">
                  Server-enforced approval requirements, self-approval restrictions, branch manager delegation, and monetary limits.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    {
                      key: 'requirePurchaseRequestApproval',
                      label: 'Require Manager Approval for Purchase Requests',
                      help: 'Branch purchase requests require approval before they can convert to purchase orders.',
                    },
                    {
                      key: 'requirePurchaseOrderApproval',
                      label: 'Require Manager Approval for Purchase Orders',
                      help: 'Submitted purchase orders enter PENDING APPROVAL instead of auto-approving.',
                    },
                    {
                      key: 'preventSelfApproveProcurement',
                      label: 'Prevent Self-Approval of Requests & Orders',
                      help: 'Requester or creator cannot approve their own purchase request or purchase order.',
                    },
                    {
                      key: 'allowBranchManagersApprovePo',
                      label: 'Allow Branch Managers to Approve Branch POs',
                      help: 'Delegate PO approval authority to Branch Managers for their assigned branches.',
                    },
                    {
                      key: 'autoFlagOverDelivery',
                      label: 'Auto-Flag Over-Delivery Discrepancies on Receiving',
                      help: 'Automatically mark goods receipts when received + damaged units exceed ordered balance.',
                    },
                  ] as Array<{ key: keyof OrganizationPolicy; label: string; help: string }>
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start gap-3 p-3.5 border border-stone-200 rounded-lg hover:bg-stone-50/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(policy[item.key])}
                      disabled={!canManagePolicies}
                      onChange={() => togglePolicyField(item.key)}
                      className="mt-0.5 rounded border-stone-300 text-brand-coffee focus:ring-brand-coffee"
                    />
                    <div>
                      <div className="text-xs font-semibold text-brand-charcoal">{item.label}</div>
                      <div className="text-[11px] text-stone-500 mt-0.5">{item.help}</div>
                    </div>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Default Procurement Currency
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={policy.procurementDefaultCurrency || 'PHP'}
                    disabled={!canManagePolicies}
                    onChange={(e) =>
                      setPolicy((prev) => ({
                        ...prev,
                        procurementDefaultCurrency: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Branch Manager PO Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="No limit"
                    value={policy.branchManagerPoApprovalLimit ?? ''}
                    disabled={!canManagePolicies}
                    onChange={(e) =>
                      setPolicy((prev) => ({
                        ...prev,
                        branchManagerPoApprovalLimit: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Finance Manager PO Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="No limit"
                    value={policy.financeManagerPoApprovalLimit ?? ''}
                    disabled={!canManagePolicies}
                    onChange={(e) =>
                      setPolicy((prev) => ({
                        ...prev,
                        financeManagerPoApprovalLimit: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Operations Manager PO Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="No limit"
                    value={policy.operationsManagerPoApprovalLimit ?? ''}
                    disabled={!canManagePolicies}
                    onChange={(e) =>
                      setPolicy((prev) => ({
                        ...prev,
                        operationsManagerPoApprovalLimit: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg disabled:bg-stone-50"
                  />
                </div>
              </div>
            </div>
          </form>

          {/* Organization Audit Log */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold text-brand-charcoal">
                    Organization Audit Trail
                  </h2>
                  <p className="text-xs text-stone-500">
                    Immutable record of membership changes, catalog syncs, transfers, policy edits, and exports.
                  </p>
                </div>
              </div>

              {canViewAudit && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={auditCafeFilter}
                    onChange={(e) => setAuditCafeFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">All Branches</option>
                    {accessibleBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value)}
                    placeholder="Filter action (e.g. TRANSFER)"
                    className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={loadAuditLogs}
                    disabled={loadingAudit}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              )}
            </div>

            {!canViewAudit ? (
              <div className="p-6 text-xs text-stone-500">
                Audit log visibility requires VIEW_AUDIT_LOG permission.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Actor</th>
                      <th className="px-4 py-3 font-semibold">Branch</th>
                      <th className="px-4 py-3 font-semibold">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                          No audit events match your filter.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((ev) => (
                        <tr key={ev.id} className="hover:bg-stone-50/60">
                          <td className="px-4 py-3 font-mono text-[11px] text-stone-500 whitespace-nowrap">
                            {new Date(ev.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-mono font-medium text-brand-charcoal whitespace-nowrap">
                            {ev.action}
                          </td>
                          <td className="px-4 py-3 text-stone-700 whitespace-nowrap">
                            {ev.actorUser ? `${ev.actorUser.name} (${ev.actorUser.email})` : 'System'}
                          </td>
                          <td className="px-4 py-3 text-stone-600 whitespace-nowrap">
                            {ev.cafe?.name || 'Organization-wide'}
                          </td>
                          <td className="px-4 py-3 text-stone-600">
                            {ev.description || `${ev.entityType} ${ev.entityId || ''}`}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
