import React, { useEffect, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button } from '@/components/ui/Button';
import { DashboardStats } from '@/components/dashboard/DashboardStats';
import { RecentActivity } from '@/components/dashboard/RecentActivity';
import { CafeListSection } from '@/components/dashboard/CafeListSection';
import { getDashboardData, DashboardData } from '@/services/dashboardService';
import { useAuth } from '@/contexts/AuthContext';
import { Navigate, Link } from 'react-router-dom';
import { Loader2, Settings, User, FolderHeart, ChevronRight, Package, LifeBuoy, Tag, CalendarDays } from 'lucide-react';
import { PromotionalBanner } from '@/components/promotions/PromotionalBanner';

const DashboardPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const dashboardData = await getDashboardData();
        setData(dashboardData);
      } catch (err: any) {
        setError(err.response?.data?.error?.message || 'Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchDashboard();
    }
  }, [user]);

  if (authLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-coffee-600" />
        </div>
      </MainLayout>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/dashboard" />;
  }

  return (
    <MainLayout>
      <PageContainer>
        <div className="space-y-8 pb-12">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-stone-900 font-serif">Welcome back, {user.name}!</h1>
              <p className="text-stone-500 mt-1">Here's what's happening with your cafe discoveries.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link 
                to="/dashboard/orders" 
                className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-lg hover:bg-stone-200 transition-colors text-sm font-medium"
              >
                <Package className="w-4 h-4 text-brand-coffee" />
                <span>My Store Orders</span>
              </Link>
              <Link 
                to="/staff" 
                className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-lg hover:bg-stone-200 transition-colors text-sm font-medium"
              >
                <CalendarDays className="w-4 h-4 text-brand-coffee" />
                <span>Staff Workspace</span>
              </Link>
              <Link 
                to="/promotions" 
                className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-lg hover:bg-stone-200 transition-colors text-sm font-medium"
              >
                <Tag className="w-4 h-4 text-brand-coffee" />
                <span>Promotions</span>
              </Link>
              <Link 
                to="/dashboard/support" 
                className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-lg hover:bg-stone-200 transition-colors text-sm font-medium"
              >
                <LifeBuoy className="w-4 h-4 text-brand-coffee" />
                <span>Support Center</span>
              </Link>
              <Link 
                to="/profile" 
                className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-lg hover:bg-stone-200 transition-colors text-sm font-medium"
              >
                <User className="w-4 h-4 text-stone-600" />
                <span>Edit Profile</span>
              </Link>
              <Link 
                to="/profile" 
                className="flex items-center gap-2 px-4 py-2 bg-brand-coffee text-white hover:bg-brand-coffee-dark rounded-lg transition-colors text-sm font-semibold shadow-sm"
              >
                <Settings className="w-4 h-4 text-white shrink-0" />
                <span className="text-white">Discovery Preferences</span>
              </Link>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-coffee-600" />
            </div>
          ) : error ? (
            <div className="bg-red-50 text-red-600 p-4 rounded-lg border border-red-100">
              {error}
            </div>
          ) : data ? (
            <>
              {/* Stats Grid */}
              <DashboardStats stats={data.stats} />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Content (Left/Center) */}
                <div className="lg:col-span-2 space-y-12">
                  <PromotionalBanner
                    featuredOnly
                    limit={2}
                    compact
                    contained={false}
                    title="Active Deals & Coupons"
                    subtitle="Exclusive cafe store discounts and loyalty offers available right now."
                  />

                  <CafeListSection 
                    title="Recommendations for You" 
                    subtitle="Matched from your coffee taste, saved spots, and amenities"
                    cafes={data.recommendations} 
                    actionLink={{ href: '/profile', label: 'Preferences' }}
                  />

                  {/* My Collections Section */}
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-2xl font-serif font-bold text-brand-charcoal">My Collections</h2>
                        <p className="text-sm text-brand-muted">Your curated discovery boards</p>
                      </div>
                      <Link to="/dashboard/collections" className="text-xs font-bold uppercase tracking-widest text-brand-coffee hover:underline flex items-center gap-1">
                        View All <ChevronRight size={14} />
                      </Link>
                    </div>

                    {data.recentCollections && data.recentCollections.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {data.recentCollections.map((col) => (
                          <Link 
                            key={col.id} 
                            to={`/dashboard/collections/${col.slug}`}
                            className="group bg-white border border-brand-border rounded-2xl overflow-hidden hover:shadow-md transition-all flex"
                          >
                            <div className="w-24 h-24 bg-brand-cream shrink-0 overflow-hidden border-r border-brand-border">
                              {col.items?.[0]?.cafe?.photos?.[0]?.url ? (
                                <img 
                                  src={col.items[0].cafe.photos[0].url} 
                                  alt={col.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-brand-coffee/20">
                                  <FolderHeart size={24} />
                                </div>
                              )}
                            </div>
                            <div className="p-4 flex flex-col justify-center min-w-0">
                              <h4 className="font-bold text-sm text-brand-charcoal truncate group-hover:text-brand-coffee transition-colors">
                                {col.name}
                              </h4>
                              <p className="text-[10px] text-brand-muted font-bold uppercase tracking-widest mt-1">
                                {col._count?.items || 0} Cafes
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <div className="p-8 bg-brand-cream/20 border border-dashed border-brand-border rounded-2xl text-center">
                        <p className="text-sm text-brand-muted mb-4">You haven't created any collections yet.</p>
                        <Link to="/dashboard/collections">
                          <Button variant="outline" size="sm" className="rounded-full">Create Collection</Button>
                        </Link>
                      </div>
                    )}
                  </div>
                  
                  <CafeListSection 
                    title="Your Recently Viewed" 
                    cafes={data.recentViews} 
                  />

                  <CafeListSection 
                    title="Recent Favorites" 
                    cafes={data.recentFavorites}
                    viewAllLink="/favorites"
                  />
                </div>

                {/* Sidebar (Right) */}
                <div className="space-y-8">
                  <RecentActivity 
                    reviews={data.recentReviews} 
                    submissions={data.recentSubmissions} 
                  />
                  
                  {/* Notifications Summary Card */}
                  <div className="bg-coffee-900 text-cream-50 p-6 rounded-xl shadow-lg relative overflow-hidden">
                    <div className="relative z-10">
                      <h3 className="font-bold text-lg mb-2">Need help?</h3>
                      <p className="text-cream-200 text-sm mb-4">
                        Can't find your favorite cafe? Submit it to our curated database and help the community.
                      </p>
                      <Link 
                        to="/submit-cafe" 
                        className="inline-block bg-white text-coffee-900 px-4 py-2 rounded-lg text-sm font-bold hover:bg-cream-100 transition-colors shadow-sm"
                      >
                        Submit a Cafe
                      </Link>
                    </div>
                    {/* Decorative element */}
                    <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-white/10 rounded-full blur-2xl" />
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </PageContainer>
    </MainLayout>
  );
};

export default DashboardPage;
