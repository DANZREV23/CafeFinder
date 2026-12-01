import React from 'react';
import { GitBranch } from 'lucide-react';
import { useOrganization } from '@/contexts/OrganizationContext';

interface BranchSelectorProps {
  allowAll?: boolean;
  value?: string;
  onChange?: (branchId: string) => void;
  className?: string;
}

export const BranchSelector: React.FC<BranchSelectorProps> = ({
  allowAll = true,
  value,
  onChange,
  className = '',
}) => {
  const { activeOrg, accessibleBranches, selectedBranchId, setSelectedBranchId } = useOrganization();

  const effectiveValue = value ?? selectedBranchId;
  const handleChange = (next: string) => {
    if (onChange) onChange(next);
    else setSelectedBranchId(next);
  };

  if (!activeOrg || accessibleBranches.length === 0) {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-2 text-xs text-stone-500 border border-stone-200 rounded-lg bg-stone-50 whitespace-nowrap shrink-0">
        <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
        <span>No branches linked</span>
      </div>
    );
  }

  const showAllOption = allowAll && (activeOrg.allBranchesAccess || accessibleBranches.length > 1);

  return (
    <div className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      <label htmlFor="org-branch-selector" className="sr-only">
        Active Branch Scope
      </label>
      <div className="relative flex items-center">
        <GitBranch
          className="w-3.5 h-3.5 text-stone-500 absolute left-3 pointer-events-none"
          aria-hidden="true"
        />
        <select
          id="org-branch-selector"
          value={effectiveValue}
          onChange={(e) => handleChange(e.target.value)}
          className="pl-8 pr-8 py-2 text-xs font-medium text-brand-charcoal bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee whitespace-nowrap"
        >
          {showAllOption && (
            <option value="ALL">All Accessible Branches ({accessibleBranches.length})</option>
          )}
          {accessibleBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.branchCode ? `[${b.branchCode}] ` : ''}
              {b.name} — {b.city}
              {b.isFlagship ? ' (Flagship)' : ''}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
