import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { organizationService } from '../services/organizationService';
import type {
  MyOrganizationSummary,
  OrgBranchSummary,
  OrganizationPermission,
  PendingOrganizationInvitation,
  StandaloneCafeOption,
} from '../types/organization';

const STORAGE_ACTIVE_ORG = 'cafefinder_active_org_id';
const STORAGE_ACTIVE_BRANCH = 'cafefinder_active_org_branch_id';

interface OrganizationContextValue {
  organizations: MyOrganizationSummary[];
  pendingInvitations: PendingOrganizationInvitation[];
  standaloneOwnedCafes: StandaloneCafeOption[];
  activeOrg: MyOrganizationSummary | null;
  activeOrgId: string | null;
  selectedBranchId: string; // 'ALL' or specific cafeId
  selectedBranch: OrgBranchSummary | null;
  accessibleBranches: OrgBranchSummary[];
  loading: boolean;
  error: string | null;
  setActiveOrgId: (orgId: string | null) => void;
  setSelectedBranchId: (branchId: string) => void;
  can: (permission: OrganizationPermission) => boolean;
  refreshOrganizations: () => Promise<void>;
}

const OrganizationContext = createContext<OrganizationContextValue | undefined>(undefined);

export const OrganizationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [organizations, setOrganizations] = useState<MyOrganizationSummary[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<PendingOrganizationInvitation[]>([]);
  const [standaloneOwnedCafes, setStandaloneOwnedCafes] = useState<StandaloneCafeOption[]>([]);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_ORG);
    } catch {
      return null;
    }
  });
  const [selectedBranchId, setSelectedBranchIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_BRANCH) || 'ALL';
    } catch {
      return 'ALL';
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshOrganizations = useCallback(async () => {
    if (!isAuthenticated) {
      setOrganizations([]);
      setPendingInvitations([]);
      setStandaloneOwnedCafes([]);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const data = await organizationService.listMyOrganizations();
      setOrganizations(data.organizations || []);
      setPendingInvitations(data.pendingInvitations || []);
      setStandaloneOwnedCafes(data.standaloneOwnedCafes || []);

      setActiveOrgIdState((prev) => {
        if (prev && data.organizations.some((o) => o.id === prev)) {
          return prev;
        }
        const first = data.organizations[0]?.id || null;
        try {
          if (first) localStorage.setItem(STORAGE_ACTIVE_ORG, first);
          else localStorage.removeItem(STORAGE_ACTIVE_ORG);
        } catch {}
        return first;
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshOrganizations();
  }, [refreshOrganizations, user?.id]);

  const setActiveOrgId = useCallback((orgId: string | null) => {
    setActiveOrgIdState(orgId);
    setSelectedBranchIdState('ALL');
    try {
      if (orgId) localStorage.setItem(STORAGE_ACTIVE_ORG, orgId);
      else localStorage.removeItem(STORAGE_ACTIVE_ORG);
      localStorage.setItem(STORAGE_ACTIVE_BRANCH, 'ALL');
    } catch {}
  }, []);

  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) || organizations[0] || null,
    [organizations, activeOrgId]
  );

  const accessibleBranches = useMemo(
    () => activeOrg?.accessibleBranches || [],
    [activeOrg]
  );

  useEffect(() => {
    if (!activeOrg) return;
    if (selectedBranchId !== 'ALL') {
      const valid = accessibleBranches.some((b) => b.id === selectedBranchId);
      if (!valid) {
        const fallback = accessibleBranches.length === 1 ? accessibleBranches[0].id : 'ALL';
        setSelectedBranchIdState(fallback);
        try {
          localStorage.setItem(STORAGE_ACTIVE_BRANCH, fallback);
        } catch {}
      }
    } else if (!activeOrg.allBranchesAccess && accessibleBranches.length === 1) {
      setSelectedBranchIdState(accessibleBranches[0].id);
    }
  }, [activeOrg, accessibleBranches, selectedBranchId]);

  const setSelectedBranchId = useCallback(
    (branchId: string) => {
      if (branchId !== 'ALL' && !accessibleBranches.some((b) => b.id === branchId)) {
        return;
      }
      setSelectedBranchIdState(branchId);
      try {
        localStorage.setItem(STORAGE_ACTIVE_BRANCH, branchId);
      } catch {}
    },
    [accessibleBranches]
  );

  const selectedBranch = useMemo(
    () =>
      selectedBranchId === 'ALL'
        ? null
        : accessibleBranches.find((b) => b.id === selectedBranchId) || null,
    [accessibleBranches, selectedBranchId]
  );

  const can = useCallback(
    (permission: OrganizationPermission) => {
      if (!activeOrg) return false;
      return activeOrg.permissions.includes(permission);
    },
    [activeOrg]
  );

  const value = useMemo<OrganizationContextValue>(
    () => ({
      organizations,
      pendingInvitations,
      standaloneOwnedCafes,
      activeOrg,
      activeOrgId: activeOrg?.id || null,
      selectedBranchId,
      selectedBranch,
      accessibleBranches,
      loading,
      error,
      setActiveOrgId,
      setSelectedBranchId,
      can,
      refreshOrganizations,
    }),
    [
      organizations,
      pendingInvitations,
      standaloneOwnedCafes,
      activeOrg,
      selectedBranchId,
      selectedBranch,
      accessibleBranches,
      loading,
      error,
      setActiveOrgId,
      setSelectedBranchId,
      can,
      refreshOrganizations,
    ]
  );

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
};

export function useOrganization() {
  const ctx = useContext(OrganizationContext);
  if (!ctx) {
    throw new Error('useOrganization must be used within OrganizationProvider');
  }
  return ctx;
}
