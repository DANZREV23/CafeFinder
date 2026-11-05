import React, { useState, useEffect } from 'react';
import { 
  X, 
  User as UserIcon, 
  Mail, 
  Shield, 
  Lock, 
  Eye, 
  EyeOff, 
  Calendar, 
  Globe, 
  Store, 
  Heart, 
  MessageSquare, 
  Bookmark, 
  Check, 
  Copy, 
  AlertCircle, 
  Coffee,
  Sparkles,
  Sliders,
  FileText
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import { User, Role, UserStatus } from '../../types';
import { AdminStatusBadge } from './AdminStatusBadge';
import { toast } from 'react-hot-toast';
import { format } from 'date-fns';

interface UserEditModalProps {
  userId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onUserUpdated: (updatedUser: User) => void;
}

const COMMON_AMENITIES = [
  'Fast Wi-Fi',
  'Power Outlets',
  'Quiet Atmosphere',
  'Outdoor Seating',
  'Pet Friendly',
  'Specialty Coffee',
  'Food & Pastries',
  'Parking Available',
  'Air Conditioning',
  'Card Payment'
];

const COMMON_COFFEE_TYPES = [
  'Espresso',
  'Pour Over / V60',
  'Cold Brew',
  'Flat White',
  'Latte',
  'Aeropress',
  'Matcha Latte',
  'Batch Brew'
];

const COMMON_VIBES = [
  'Cozy & Warm',
  'Minimalist',
  'Industrial Chic',
  'Plant & Garden',
  'Modern & Sleek',
  'Vintage / Rustic',
  'Bustling & Social',
  'Quiet Work Focus'
];

export const UserEditModal: React.FC<UserEditModalProps> = ({
  userId,
  isOpen,
  onClose,
  onUserUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'preferences' | 'activity'>('profile');

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('USER');
  const [status, setStatus] = useState<UserStatus>('ACTIVE');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isProfilePublic, setIsProfilePublic] = useState(true);
  const [newPassword, setNewPassword] = useState('');

  // Preference Fields
  const [preferredCity, setPreferredCity] = useState('');
  const [preferredPriceRange, setPreferredPriceRange] = useState<number | null>(null);
  const [preferredAmenities, setPreferredAmenities] = useState<string[]>([]);
  const [preferredCoffeeTypes, setPreferredCoffeeTypes] = useState<string[]>([]);
  const [preferredVibes, setPreferredVibes] = useState<string[]>([]);

  // Detailed relations metadata
  const [userDetails, setUserDetails] = useState<User | null>(null);

  useEffect(() => {
    if (!isOpen || !userId) {
      setUserDetails(null);
      setError(null);
      setNewPassword('');
      return;
    }

    const fetchUserDetails = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminService.getUserById(userId);
        if (res.success && res.data) {
          const u = res.data;
          setUserDetails(u);
          setName(u.name || '');
          setEmail(u.email || '');
          setRole(u.role || 'USER');
          setStatus((u.status as UserStatus) || 'ACTIVE');
          setBio(u.bio || '');
          setAvatarUrl(u.avatarUrl || '');
          setIsProfilePublic(u.isProfilePublic !== undefined ? u.isProfilePublic : true);
          setNewPassword('');

          // Preferences
          if (u.preference) {
            setPreferredCity(u.preference.preferredCity || '');
            setPreferredPriceRange(u.preference.preferredPriceRange ?? null);
            setPreferredAmenities(u.preference.preferredAmenities || []);
            setPreferredCoffeeTypes(u.preference.preferredCoffeeTypes || []);
            setPreferredVibes(u.preference.preferredVibes || []);
          } else {
            setPreferredCity('');
            setPreferredPriceRange(null);
            setPreferredAmenities([]);
            setPreferredCoffeeTypes([]);
            setPreferredVibes([]);
          }
        } else {
          setError(res.error?.message || 'Failed to load user information');
        }
      } catch (err: any) {
        setError(err.message || 'Error loading user details');
      } finally {
        setLoading(false);
      }
    };

    fetchUserDetails();
  }, [isOpen, userId]);

  if (!isOpen) return null;

  const handleCopyId = () => {
    if (!userId) return;
    navigator.clipboard.writeText(userId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const toggleArrayItem = (list: string[], item: string, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    if (list.includes(item)) {
      setter(list.filter(x => x !== item));
    } else {
      setter([...list, item]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    if (!name.trim()) {
      toast.error('User name is required');
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      toast.error('A valid email address is required');
      return;
    }

    if (newPassword && newPassword.trim().length < 6) {
      toast.error('New password must be at least 6 characters long');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload: any = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        status,
        bio: bio.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
        isProfilePublic,
        preference: {
          preferredCity: preferredCity.trim() || null,
          preferredPriceRange,
          preferredAmenities,
          preferredCoffeeTypes,
          preferredVibes,
        }
      };

      if (newPassword && newPassword.trim().length >= 6) {
        payload.password = newPassword.trim();
      }

      const res = await adminService.updateUser(userId, payload);
      if (res.success && res.data) {
        toast.success(`User ${res.data.name} updated successfully`);
        onUserUpdated(res.data);
        onClose();
      } else {
        setError(res.error?.message || 'Failed to update user');
      }
    } catch (err: any) {
      setError(err.message || 'Error updating user');
      toast.error(err.message || 'Failed to update user');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fadeIn">
      <div 
        className="bg-white w-full max-w-3xl max-h-[92vh] rounded-2xl shadow-2xl border border-stone-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-stone-200 flex items-center justify-between bg-stone-50/70 shrink-0">
          <div className="flex items-center gap-3">
            {avatarUrl ? (
              <img 
                src={avatarUrl} 
                alt="" 
                className="w-11 h-11 rounded-full object-cover border-2 border-amber-500/20 shadow-sm"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-amber-100/70 border border-amber-200 flex items-center justify-center text-amber-800">
                <UserIcon className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-stone-900 tracking-tight">
                  {loading ? 'Loading user...' : `Edit User: ${name || 'User'}`}
                </h2>
                {userDetails && (
                  <AdminStatusBadge type="role" status={role} size="sm" />
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-stone-500 mt-0.5">
                <span>{email || 'Loading details...'}</span>
                {userId && (
                  <>
                    <span>·</span>
                    <button 
                      type="button"
                      onClick={handleCopyId}
                      className="inline-flex items-center gap-1 font-mono hover:text-amber-700 transition-colors"
                      title="Copy User ID"
                    >
                      <span>{userId.slice(0, 10)}...</span>
                      {copiedId ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-stone-400" />}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-stone-200 bg-stone-50/40 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-all flex items-center gap-1.5 border-b-2 ${
              activeTab === 'profile'
                ? 'border-amber-600 text-amber-900 bg-white shadow-sm'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            Profile & Role
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-all flex items-center gap-1.5 border-b-2 ${
              activeTab === 'security'
                ? 'border-amber-600 text-amber-900 bg-white shadow-sm'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Password & Security
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preferences')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-all flex items-center gap-1.5 border-b-2 ${
              activeTab === 'preferences'
                ? 'border-amber-600 text-amber-900 bg-white shadow-sm'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Preferences
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-all flex items-center gap-1.5 border-b-2 ${
              activeTab === 'activity'
                ? 'border-amber-600 text-amber-900 bg-white shadow-sm'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Stats & Cafes
          </button>
        </div>

        {/* Modal Body / Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-stone-500">Loading user profile details...</p>
            </div>
          ) : (
            <>
              {/* TAB 1: Profile & Role */}
              {activeTab === 'profile' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        placeholder="e.g. Maria Santos"
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        placeholder="user@example.com"
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-700 uppercase tracking-wider flex items-center justify-between">
                        <span>Account Role</span>
                      </label>
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as Role)}
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900"
                      >
                        <option value="USER">USER (Customer / Coffee Explorer)</option>
                        <option value="OWNER">OWNER (Cafe Owner / Partner)</option>
                        <option value="ADMIN">ADMIN (Platform Administrator)</option>
                      </select>
                      <p className="text-[11px] text-stone-400">
                        {role === 'ADMIN' && 'Grants full administrator privileges across platform management.'}
                        {role === 'OWNER' && 'Allows claiming cafes, managing menus, photos, events, and specials.'}
                        {role === 'USER' && 'Standard customer account with favorites, reviews, and loyalty rewards.'}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                        Account Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as UserStatus)}
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900"
                      >
                        <option value="ACTIVE">ACTIVE (Normal Access)</option>
                        <option value="INACTIVE">INACTIVE (Dormant Account)</option>
                        <option value="SUSPENDED">SUSPENDED (Access Blocked)</option>
                      </select>
                      <p className="text-[11px] text-stone-400">
                        {status === 'ACTIVE' && 'User can freely sign in and interact.'}
                        {status === 'SUSPENDED' && 'Prevents signing in and hides contributions.'}
                        {status === 'INACTIVE' && 'Account marked dormant.'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                      Avatar URL
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        placeholder="https://example.com/avatar.jpg"
                        className="flex-1 px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900"
                      />
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="px-3 py-2 text-xs text-stone-500 hover:text-red-600 border border-stone-200 rounded-xl hover:bg-stone-50 transition-all"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                        Bio / About
                      </label>
                      <span className="text-[10px] text-stone-400">{bio.length}/500 chars</span>
                    </div>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value.slice(0, 500))}
                      placeholder="Coffee lover based in Manila exploring artisanal roasters..."
                      className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900 resize-none"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-between p-3.5 bg-stone-50 border border-stone-200 rounded-xl">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-stone-900">Public Profile Visibility</div>
                      <div className="text-[11px] text-stone-500">
                        Allow other users to view their public reviews and curated collections.
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isProfilePublic}
                        onChange={(e) => setIsProfilePublic(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 2: Password & Security */}
              {activeTab === 'security' && (
                <div className="space-y-6">
                  <div className="p-4 bg-amber-50/70 border border-amber-200/60 rounded-xl space-y-2">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                      <Shield className="w-4 h-4 text-amber-700" />
                      <span>Manual Password Override</span>
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      As an administrator, you can directly set a new password for this user without sending a reset email. 
                      Leave this field blank to keep their existing credentials intact.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                      Set New Password (Optional)
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Leave blank to keep unchanged"
                        className="w-full pl-3.5 pr-10 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-mono text-stone-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {newPassword && (
                      <p className="text-xs text-stone-500">
                        Password length: {newPassword.length} characters (minimum 6 required).
                      </p>
                    )}
                  </div>

                  <div className="border-t border-stone-100 pt-4 space-y-3">
                    <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">Security Timeline</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl">
                        <div className="text-stone-400 text-[10px] uppercase font-bold">Account Created</div>
                        <div className="font-semibold text-stone-800 mt-1">
                          {userDetails?.createdAt ? format(new Date(userDetails.createdAt), 'PPP p') : 'Unknown'}
                        </div>
                      </div>
                      <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl">
                        <div className="text-stone-400 text-[10px] uppercase font-bold">Last Profile Update</div>
                        <div className="font-semibold text-stone-800 mt-1">
                          {userDetails?.updatedAt ? format(new Date(userDetails.updatedAt), 'PPP p') : 'Never'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Preferences */}
              {activeTab === 'preferences' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                        Preferred City / Region
                      </label>
                      <input
                        type="text"
                        value={preferredCity}
                        onChange={(e) => setPreferredCity(e.target.value)}
                        placeholder="e.g. Manila, Makati, Quezon City"
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                        Preferred Price Range
                      </label>
                      <select
                        value={preferredPriceRange ?? ''}
                        onChange={(e) => setPreferredPriceRange(e.target.value ? parseInt(e.target.value) : null)}
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-stone-900"
                      >
                        <option value="">No Preference</option>
                        <option value="1">₱ (Budget Friendly)</option>
                        <option value="2">₱₱ (Moderate)</option>
                        <option value="3">₱₱₱ (Upscale Specialty)</option>
                        <option value="4">₱₱₱₱ (Luxury / Reserve)</option>
                      </select>
                    </div>
                  </div>

                  {/* Amenities */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                      Preferred Amenities
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {COMMON_AMENITIES.map((amenity) => {
                        const active = preferredAmenities.includes(amenity);
                        return (
                          <button
                            type="button"
                            key={amenity}
                            onClick={() => toggleArrayItem(preferredAmenities, amenity, setPreferredAmenities)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                              active
                                ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-sm'
                                : 'bg-stone-50 text-stone-600 border border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            {amenity}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Coffee Types */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                      Favorite Coffee Types
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {COMMON_COFFEE_TYPES.map((type) => {
                        const active = preferredCoffeeTypes.includes(type);
                        return (
                          <button
                            type="button"
                            key={type}
                            onClick={() => toggleArrayItem(preferredCoffeeTypes, type, setPreferredCoffeeTypes)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                              active
                                ? 'bg-stone-800 text-stone-100 border border-stone-700 shadow-sm'
                                : 'bg-stone-50 text-stone-600 border border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            {type}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Vibes */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                      Preferred Cafe Vibes
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {COMMON_VIBES.map((vibe) => {
                        const active = preferredVibes.includes(vibe);
                        return (
                          <button
                            type="button"
                            key={vibe}
                            onClick={() => toggleArrayItem(preferredVibes, vibe, setPreferredVibes)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                              active
                                ? 'bg-amber-700 text-white shadow-sm'
                                : 'bg-stone-50 text-stone-600 border border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            {vibe}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: Activity & Relationships */}
              {activeTab === 'activity' && (
                <div className="space-y-6">
                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-center">
                      <div className="text-stone-400 text-[10px] uppercase font-bold">Owned Cafes</div>
                      <div className="text-xl font-bold text-stone-900 mt-1">
                        {userDetails?._count?.ownedCafes ?? 0}
                      </div>
                    </div>
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-center">
                      <div className="text-stone-400 text-[10px] uppercase font-bold">Reviews Written</div>
                      <div className="text-xl font-bold text-stone-900 mt-1">
                        {userDetails?._count?.reviews ?? 0}
                      </div>
                    </div>
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-center">
                      <div className="text-stone-400 text-[10px] uppercase font-bold">Favorites</div>
                      <div className="text-xl font-bold text-stone-900 mt-1">
                        {userDetails?._count?.favorites ?? 0}
                      </div>
                    </div>
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-center">
                      <div className="text-stone-400 text-[10px] uppercase font-bold">Curated Lists</div>
                      <div className="text-xl font-bold text-stone-900 mt-1">
                        {userDetails?._count?.collections ?? 0}
                      </div>
                    </div>
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-center">
                      <div className="text-stone-400 text-[10px] uppercase font-bold">Cafe Claims</div>
                      <div className="text-xl font-bold text-stone-900 mt-1">
                        {userDetails?._count?.claims ?? 0}
                      </div>
                    </div>
                    <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-center">
                      <div className="text-stone-400 text-[10px] uppercase font-bold">Inquiries</div>
                      <div className="text-xl font-bold text-stone-900 mt-1">
                        {userDetails?._count?.inquiries ?? 0}
                      </div>
                    </div>
                  </div>

                  {/* Owned Cafes List if any */}
                  {userDetails?.ownedCafes && userDetails.ownedCafes.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                        Managed Cafes ({userDetails.ownedCafes.length})
                      </div>
                      <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                        {userDetails.ownedCafes.map((c) => (
                          <div key={c.id} className="p-3 bg-white flex items-center justify-between">
                            <div>
                              <div className="text-sm font-semibold text-stone-900">{c.name}</div>
                              <div className="text-xs text-stone-500">{c.city}</div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                              {c.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-stone-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 text-xs font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-all"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || loading}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-sm transition-all flex items-center gap-2"
            >
              {saving ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <span>Save All Changes</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
