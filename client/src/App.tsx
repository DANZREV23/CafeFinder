import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider } from './contexts/AuthContext';
import { OrganizationProvider } from './contexts/OrganizationContext';
import { CartProvider } from './contexts/CartContext';
import { MapProvider } from './components/map/MapProvider';
import { Toaster } from 'react-hot-toast';
import { Toaster as SonnerToaster } from 'sonner';
import { MainLayout } from './components/layout/MainLayout';
import { I18nProvider } from './i18n';
import ProtectedRoute from './components/auth/ProtectedRoute';
import RoleRoute from './components/auth/RoleRoute';
import { ScrollToTop } from './components/common/ScrollToTop';

// Loading Component
const PageLoading = () => {
  React.useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && !window.location.hash) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
    };
  }, []);

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
    </div>
  );
};

// Lazy Loaded Pages
const HomePage = lazy(() => import('@/pages/HomePage'));
const ExplorePage = lazy(() => import('@/pages/ExplorePage'));
const CafeProfilePage = lazy(() => import('@/pages/CafeProfilePage'));
const CafeMenuPage = lazy(() => import('@/pages/CafeMenuPage'));
const EventsPage = lazy(() => import('@/pages/EventsPage'));
const AboutPage = lazy(() => import('@/pages/AboutPage'));
const PlaceholderPage = lazy(() => import('@/pages/PlaceholderPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const FavoritesPage = lazy(() => import('@/pages/FavoritesPage'));
const FollowingPage = lazy(() => import('@/pages/FollowingPage'));
const CafeClaimPage = lazy(() => import('@/pages/CafeClaimPage'));
const OwnerDashboardPage = lazy(() => import('@/pages/OwnerDashboardPage'));
const OwnerCafesPage = lazy(() => import('@/pages/OwnerCafesPage'));
const OwnerCafeDetailsPage = lazy(() => import('@/pages/OwnerCafeDetailsPage'));
const OwnerCafeEditPage = lazy(() => import('./pages/OwnerCafeEditPage'));
const OwnerCafeLocationPage = lazy(() => import('./pages/OwnerCafeLocationPage'));
const OwnerCafeHoursPage = lazy(() => import('./pages/OwnerCafeHoursPage'));
const OwnerCafeAmenitiesPage = lazy(() => import('./pages/OwnerCafeAmenitiesPage'));
const OwnerCafePhotosPage = lazy(() => import('./pages/OwnerCafePhotosPage'));
const OwnerCafeReviewsPage = lazy(() => import('./pages/OwnerCafeReviewsPage'));
const OwnerCafeAnalyticsPage = lazy(() => import('./pages/OwnerCafeAnalyticsPage'));
const OwnerCafeMenuPage = lazy(() => import('./pages/OwnerCafeMenuPage'));
const OwnerCafeEventsPage = lazy(() => import('./pages/OwnerCafeEventsPage'));
const OwnerChangeRequestsPage = lazy(() => import('./pages/OwnerChangeRequestsPage'));
const OwnerCafeChangeRequestFormPage = lazy(() => import('./pages/OwnerCafeChangeRequestFormPage'));
const OwnerClaimsPage = lazy(() => import('./pages/OwnerClaimsPage'));
const OwnerClaimDetailsPage = lazy(() => import('./pages/OwnerClaimDetailsPage'));
const OwnerInquiriesPage = lazy(() => import('./pages/OwnerInquiriesPage'));
const OwnerInquiryDetailPage = lazy(() => import('./pages/OwnerInquiryDetailPage'));
const CustomerInquiriesPage = lazy(() => import('./pages/CustomerInquiriesPage'));
const CustomerInquiryDetailPage = lazy(() => import('./pages/CustomerInquiryDetailPage'));
const AdminInquiriesPage = lazy(() => import('./pages/admin/AdminInquiriesPage'));
const SubmitCafePage = lazy(() => import('./pages/SubmitCafePage'));
const MySubmissionsPage = lazy(() => import('./pages/MySubmissionsPage'));
const SubmissionDetailsPage = lazy(() => import('./pages/SubmissionDetailsPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const BlogListPage = lazy(() => import('./pages/blog/BlogListPage'));
const BlogPostPage = lazy(() => import('./pages/blog/BlogPostPage'));
const ListsPage = lazy(() => import('./pages/lists/ListsPage'));
const ListPage = lazy(() => import('./pages/lists/ListPage'));
const OfflinePage = lazy(() => import('./pages/OfflinePage'));

// Admin Pages
const AdminLayout = lazy(() => import('./components/admin/AdminLayout').then(m => ({ default: m.AdminLayout })));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const AdminSubmissionsPage = lazy(() => import('./pages/admin/AdminSubmissionsPage').then(m => ({ default: m.AdminSubmissionsPage })));
const AdminSubmissionDetailsPage = lazy(() => import('./pages/admin/AdminSubmissionDetailsPage').then(m => ({ default: m.AdminSubmissionDetailsPage })));
const AdminReviewsPage = lazy(() => import('./pages/admin/AdminReviewsPage'));
const AdminReviewDetailsPage = lazy(() => import('./pages/admin/AdminReviewDetailsPage').then(m => ({ default: m.AdminReviewDetailsPage })));
const AdminCafesPage = lazy(() => import('./pages/admin/AdminCafesPage').then(m => ({ default: m.AdminCafesPage })));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage').then(m => ({ default: m.AdminUsersPage })));
const AdminActivityLogPage = lazy(() => import('./pages/admin/AdminActivityLogPage').then(m => ({ default: m.AdminActivityLogPage })));
const AdminSystemPage = lazy(() => import('./pages/admin/AdminSystemPage').then(m => ({ default: m.AdminSystemPage })));
const AdminDeploymentsPage = lazy(() => import('./pages/admin/AdminDeploymentsPage').then(m => ({ default: m.AdminDeploymentsPage })));
const AdminDataIntegrityPage = lazy(() => import('./pages/admin/DataIntegrity').then(m => ({ default: m.DataIntegrity })));
const AdminMaintenanceJobsPage = lazy(() => import('./pages/admin/system/MaintenanceJobs').then(m => ({ default: m.MaintenanceJobs })));
const AdminOperationalAlertsPage = lazy(() => import('./pages/admin/system/OperationalAlerts').then(m => ({ default: m.OperationalAlerts })));
const AdminSecurityOverviewPage = lazy(() => import('./pages/admin/system/SecurityOverview').then(m => ({ default: m.SecurityOverview })));
const AdminRecommendationsPage = lazy(() => import('./pages/admin/AdminRecommendationsPage').then(m => ({ default: m.AdminRecommendationsPage })));
const AdminOwnerClaimsPage = lazy(() => import('./pages/admin/AdminOwnerClaimsPage'));
const AdminOwnerClaimDetailsPage = lazy(() => import('./pages/admin/AdminOwnerClaimDetailsPage'));
const AdminChangeRequestsPage = lazy(() => import('./pages/admin/AdminChangeRequestsPage'));
const AdminChangeRequestDetailsPage = lazy(() => import('./pages/admin/AdminChangeRequestDetailsPage'));
const AdminBlogPage = lazy(() => import('./pages/admin/AdminBlogPage'));
const AdminBlogPostEditPage = lazy(() => import('./pages/admin/AdminBlogPostEditPage'));
const AdminListsPage = lazy(() => import('./pages/admin/AdminListsPage'));
const AdminListEditPage = lazy(() => import('./pages/admin/AdminListEditPage'));
const AdminMediaLibraryPage = lazy(() => import('./pages/admin/AdminMediaLibraryPage').then(m => ({ default: m.AdminMediaLibraryPage })));
const AdminContentQualityPage = lazy(() => import('./pages/admin/AdminContentQualityPage').then(m => ({ default: m.AdminContentQualityPage })));
const AdminRedirectsPage = lazy(() => import('./pages/admin/AdminRedirectsPage').then(m => ({ default: m.AdminRedirectsPage })));
const AdminTestimonialsPage = lazy(() => import('./pages/admin/AdminTestimonialsPage').then(m => ({ default: m.AdminTestimonialsPage })));
const AdminReviewReportsPage = lazy(() => import('./pages/admin/AdminReviewReportsPage'));
const AdminCollectionsPage = lazy(() => import('./pages/admin/AdminCollectionsPage').then(m => ({ default: m.AdminCollectionsPage })));
const CollectionsPage = lazy(() => import('./pages/CollectionsPage'));
const CollectionDetailPage = lazy(() => import('./pages/CollectionDetailPage'));
const PublicCollectionPage = lazy(() => import('./pages/PublicCollectionPage'));
const PublicProfilePage = lazy(() => import('./pages/PublicProfilePage'));
const RewardsPage = lazy(() => import('./pages/RewardsPage'));
const CustomerLoyaltyPage = lazy(() => import('./pages/CustomerLoyaltyPage'));
const OwnerLoyaltyPage = lazy(() => import('./pages/OwnerLoyaltyPage'));
const AdminLoyaltyPage = lazy(() => import('./pages/admin/AdminLoyaltyPage').then(m => ({ default: m.AdminLoyaltyPage })));
const GiftCardsPage = lazy(() => import('./pages/GiftCardsPage'));
const CustomerGiftCardsPage = lazy(() => import('./pages/CustomerGiftCardsPage'));
const ClaimGiftCardPage = lazy(() => import('./pages/ClaimGiftCardPage'));
const OwnerGiftCardsPage = lazy(() => import('./pages/OwnerGiftCardsPage'));
const AdminGiftCardsPage = lazy(() => import('./pages/admin/AdminGiftCardsPage').then(m => ({ default: m.AdminGiftCardsPage })));
const ShopPage = lazy(() => import('./pages/ShopPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const CustomerOrdersPage = lazy(() => import('./pages/CustomerOrdersPage'));
const CustomerOrderDetailPage = lazy(() => import('./pages/CustomerOrderDetailPage'));
const OwnerStorePage = lazy(() => import('./pages/OwnerStorePage'));
const OwnerFulfillmentPage = lazy(() => import('./pages/OwnerFulfillmentPage'));
const OwnerReturnsPage = lazy(() => import('./pages/OwnerReturnsPage'));
const AdminStorePage = lazy(() => import('./pages/admin/AdminStorePage'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminSandboxPaymentsPage = lazy(() => import('./pages/admin/AdminSandboxPaymentsPage'));
const CustomerSupportPage = lazy(() => import('./pages/CustomerSupportPage'));
const CustomerSupportNewPage = lazy(() => import('./pages/CustomerSupportNewPage'));
const CustomerSupportDetailPage = lazy(() => import('./pages/CustomerSupportDetailPage'));
const OwnerSupportPage = lazy(() => import('./pages/OwnerSupportPage'));
const AdminSupportPage = lazy(() => import('./pages/admin/AdminSupportPage'));
const PromotionsPage = lazy(() => import('@/pages/PromotionsPage'));
const PromotionDetailPage = lazy(() => import('@/pages/PromotionDetailPage'));
const MarketingUnsubscribePage = lazy(() => import('@/pages/MarketingUnsubscribePage'));
const OwnerMarketingPage = lazy(() => import('@/pages/OwnerMarketingPage'));
const OwnerAdvertisingPage = lazy(() => import('@/pages/OwnerAdvertisingPage'));
const AdminPromotionsPage = lazy(() => import('./pages/admin/AdminPromotionsPage'));
const AdminAdvertisingPage = lazy(() => import('./pages/admin/AdminAdvertisingPage'));
const OwnerBusinessAnalyticsPage = lazy(() => import('@/pages/OwnerBusinessAnalyticsPage'));
const AdminExecutiveAnalyticsPage = lazy(() => import('./pages/admin/AdminExecutiveAnalyticsPage'));
const AdminAnalyticsDataQualityPage = lazy(() => import('./pages/admin/AdminAnalyticsDataQualityPage'));
const OrganizationDashboardPage = lazy(() => import('./pages/organization/OrganizationDashboardPage'));
const OrganizationBranchesPage = lazy(() => import('./pages/organization/OrganizationBranchesPage'));
const OrganizationMembersPage = lazy(() => import('./pages/organization/OrganizationMembersPage'));
const OrganizationProductsPage = lazy(() => import('./pages/organization/OrganizationProductsPage'));
const OrganizationInventoryPage = lazy(() => import('./pages/organization/OrganizationInventoryPage'));
const OrganizationOrdersPage = lazy(() => import('./pages/organization/OrganizationOrdersPage'));
const OrganizationMarketingPage = lazy(() => import('./pages/organization/OrganizationMarketingPage'));
const OrganizationAnalyticsPage = lazy(() => import('./pages/organization/OrganizationAnalyticsPage'));
const OrganizationSettingsPage = lazy(() => import('./pages/organization/OrganizationSettingsPage'));
const AdminOrganizationsPage = lazy(() => import('./pages/admin/AdminOrganizationsPage'));

// Staff Self-Service & Workforce Operations (Stage 52)
const StaffDashboardPage = lazy(() => import('./pages/staff/StaffDashboardPage'));
const StaffSchedulePage = lazy(() => import('./pages/staff/StaffSchedulePage'));
const StaffAttendancePage = lazy(() => import('./pages/staff/StaffAttendancePage'));
const StaffAvailabilityPage = lazy(() => import('./pages/staff/StaffAvailabilityPage'));
const StaffLeaveRequestsPage = lazy(() => import('./pages/staff/StaffLeaveRequestsPage'));
const StaffShiftSwapsPage = lazy(() => import('./pages/staff/StaffShiftSwapsPage'));
const StaffTasksPage = lazy(() => import('./pages/staff/StaffTasksPage'));
const StaffHandoversPage = lazy(() => import('./pages/staff/StaffHandoversPage'));
const StaffAnnouncementsPage = lazy(() => import('./pages/staff/StaffAnnouncementsPage'));
const OrganizationStaffPage = lazy(() => import('./pages/organization/OrganizationStaffPage'));
const OrganizationStaffSchedulePage = lazy(() => import('./pages/organization/OrganizationStaffSchedulePage'));
const OrganizationStaffAttendancePage = lazy(() => import('./pages/organization/OrganizationStaffAttendancePage'));
const OrganizationStaffAvailabilityPage = lazy(() => import('./pages/organization/OrganizationStaffAvailabilityPage'));
const OrganizationStaffLeavePage = lazy(() => import('./pages/organization/OrganizationStaffLeavePage'));
const OrganizationStaffSwapsPage = lazy(() => import('./pages/organization/OrganizationStaffSwapsPage'));
const OrganizationOperationsPage = lazy(() => import('./pages/organization/OrganizationOperationsPage'));
const OrganizationChecklistsPage = lazy(() => import('./pages/organization/OrganizationChecklistsPage'));
const OrganizationHandoversPage = lazy(() => import('./pages/organization/OrganizationHandoversPage'));
const OrganizationIncidentsPage = lazy(() => import('./pages/organization/OrganizationIncidentsPage'));

// Multi-Branch Procurement & Supplier Management (Stage 53)
const ProcurementDashboardPage = lazy(() => import('./pages/organization/procurement/ProcurementDashboardPage'));
const ProcurementSuppliersPage = lazy(() => import('./pages/organization/procurement/ProcurementSuppliersPage'));
const ProcurementSupplierDetailPage = lazy(() => import('./pages/organization/procurement/ProcurementSupplierDetailPage'));
const ProcurementCatalogPage = lazy(() => import('./pages/organization/procurement/ProcurementCatalogPage'));
const ProcurementRequestsPage = lazy(() => import('./pages/organization/procurement/ProcurementRequestsPage'));
const ProcurementRequestDetailPage = lazy(() => import('./pages/organization/procurement/ProcurementRequestDetailPage'));
const ProcurementOrdersPage = lazy(() => import('./pages/organization/procurement/ProcurementOrdersPage'));
const ProcurementOrderDetailPage = lazy(() => import('./pages/organization/procurement/ProcurementOrderDetailPage'));
const ProcurementReceivingPage = lazy(() => import('./pages/organization/procurement/ProcurementReceivingPage'));
const ProcurementReorderPlanningPage = lazy(() => import('./pages/organization/procurement/ProcurementReorderPlanningPage'));
const ProcurementReportsPage = lazy(() => import('./pages/organization/procurement/ProcurementReportsPage'));

export default function App() {
  return (
    <HelmetProvider>
      <I18nProvider>
        <BrowserRouter>
          <ScrollToTop />
          <AuthProvider>
            <OrganizationProvider>
              <CartProvider>
              <MapProvider>
              <Toaster position="top-center" toastOptions={{ duration: 4000, style: { background: '#2B2118', color: '#FFF8F0', borderRadius: '12px' } }} />
              <SonnerToaster richColors position="top-center" closeButton />
              <Suspense fallback={<PageLoading />}>
                <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/cafes/:slug" element={<CafeProfilePage />} />
                <Route path="/cafes/:slug/menu" element={<CafeMenuPage />} />
                <Route path="/cafes/:slug/claim" element={<ProtectedRoute><CafeClaimPage /></ProtectedRoute>} />
                <Route path="/claim-cafe" element={<ProtectedRoute><CafeClaimPage /></ProtectedRoute>} />
                <Route path="/claim-cafe/:slug" element={<ProtectedRoute><CafeClaimPage /></ProtectedRoute>} />
                <Route path="/about" element={<AboutPage />} />
                
                {/* Blog Routes */}
                <Route path="/blog" element={<BlogListPage />} />
                <Route path="/blog/:slug" element={<BlogPostPage />} />
                
                {/* Curated Lists Routes */}
                <Route path="/lists" element={<ListsPage />} />
                <Route path="/lists/:slug" element={<ListPage />} />

                {/* Loyalty & Rewards Public Catalog */}
                <Route path="/rewards" element={<RewardsPage />} />

                {/* Gift Cards & Digital Vouchers Public Marketplace (Stage 44) */}
                <Route path="/gift-cards" element={<GiftCardsPage />} />
                <Route path="/gift-cards/claim" element={<ClaimGiftCardPage />} />

                {/* Cafe Merchandise & Online Store (Stage 45) */}
                <Route path="/shop" element={<ShopPage />} />
                <Route path="/shop/:slug" element={<ProductDetailPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/checkout" element={<ProtectedRoute><CheckoutPage /></ProtectedRoute>} />

                {/* Events & Specials Discovery */}
                <Route path="/events" element={<EventsPage />} />
                <Route path="/specials" element={<EventsPage />} />

                {/* Promotions, Campaigns & Marketing Unsubscribe (Stage 48) */}
                <Route path="/promotions" element={<PromotionsPage />} />
                <Route path="/promotions/:slug" element={<PromotionDetailPage />} />
                <Route path="/cafes/:slug/promotions" element={<PromotionsPage />} />
                <Route path="/unsubscribe/:token" element={<MarketingUnsubscribePage />} />

                <Route path="/offline" element={<OfflinePage />} />

                <Route path="/submit-cafe" element={
                  <ProtectedRoute>
                    <SubmitCafePage />
                  </ProtectedRoute>
                } />
                <Route path="/my-submissions" element={
                  <ProtectedRoute>
                    <MySubmissionsPage />
                  </ProtectedRoute>
                } />
                <Route path="/my-submissions/:id" element={
                  <ProtectedRoute>
                    <SubmissionDetailsPage />
                  </ProtectedRoute>
                } />
                
                {/* Auth Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                
                {/* Protected Routes */}
                <Route path="/favorites" element={
                  <ProtectedRoute>
                    <FavoritesPage />
                  </ProtectedRoute>
                } />
                <Route path="/dashboard/following" element={
                  <ProtectedRoute>
                    <FollowingPage />
                  </ProtectedRoute>
                } />
                <Route path="/dashboard/inquiries" element={
                  <ProtectedRoute>
                    <CustomerInquiriesPage />
                  </ProtectedRoute>
                } />
                <Route path="/dashboard/inquiries/:id" element={
                  <ProtectedRoute>
                    <CustomerInquiryDetailPage />
                  </ProtectedRoute>
                } />
                <Route path="/profile" element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                } />
                <Route path="/dashboard/collections" element={
                  <ProtectedRoute>
                    <CollectionsPage />
                  </ProtectedRoute>
                } />
                <Route path="/dashboard/collections/:slug" element={
                  <ProtectedRoute>
                    <CollectionDetailPage />
                  </ProtectedRoute>
                } />
                <Route path="/collections/:username/:slug" element={<PublicCollectionPage />} />
                <Route path="/users/:id" element={<PublicProfilePage />} />
                
                <Route path="/dashboard" element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                } />
                
                {/* Customer Loyalty Routes */}
                <Route path="/dashboard/loyalty" element={<ProtectedRoute><CustomerLoyaltyPage /></ProtectedRoute>} />
                <Route path="/dashboard/loyalty/:programId" element={<ProtectedRoute><CustomerLoyaltyPage /></ProtectedRoute>} />
                <Route path="/dashboard/reward-redemptions" element={<ProtectedRoute><CustomerLoyaltyPage /></ProtectedRoute>} />
                
                {/* Customer Gift Cards Wallet (Stage 44) */}
                <Route path="/dashboard/gift-cards" element={<ProtectedRoute><CustomerGiftCardsPage /></ProtectedRoute>} />

                {/* Customer Store Orders (Stage 45) */}
                <Route path="/dashboard/orders" element={<ProtectedRoute><CustomerOrdersPage /></ProtectedRoute>} />
                <Route path="/dashboard/orders/:orderId" element={<ProtectedRoute><CustomerOrderDetailPage /></ProtectedRoute>} />

                {/* Customer Support & Resolution Center (Stage 47) */}
                <Route path="/dashboard/support" element={<ProtectedRoute><CustomerSupportPage /></ProtectedRoute>} />
                <Route path="/dashboard/support/new" element={<ProtectedRoute><CustomerSupportNewPage /></ProtectedRoute>} />
                <Route path="/dashboard/support/:caseId" element={<ProtectedRoute><CustomerSupportDetailPage /></ProtectedRoute>} />
                
                <Route path="/owner" element={
                  <RoleRoute allowedRoles={['OWNER', 'ADMIN']}>
                    <OwnerDashboardPage />
                  </RoleRoute>
                } />
                <Route path="/owner/cafes" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafesPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeDetailsPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/edit" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeEditPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/location" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeLocationPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/hours" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeHoursPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/amenities" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeAmenitiesPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/photos" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafePhotosPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/menu" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeMenuPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/events" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeEventsPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/reviews" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeReviewsPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/analytics" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeAnalyticsPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/change-requests" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerChangeRequestsPage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/change-requests/new" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerCafeChangeRequestFormPage /></RoleRoute>} />
                <Route path="/owner/claims" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerClaimsPage /></RoleRoute>} />
                <Route path="/owner/inquiries" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerInquiriesPage /></RoleRoute>} />
                <Route path="/owner/inquiries/:id" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerInquiryDetailPage /></RoleRoute>} />
                <Route path="/cafe-owner-claims/:id" element={<ProtectedRoute><OwnerClaimDetailsPage /></ProtectedRoute>} />
                
                {/* Owner Loyalty Routes */}
                <Route path="/owner/loyalty" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerLoyaltyPage /></RoleRoute>} />
                <Route path="/owner/loyalty/program" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerLoyaltyPage /></RoleRoute>} />
                <Route path="/owner/loyalty/rewards" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerLoyaltyPage /></RoleRoute>} />
                <Route path="/owner/loyalty/redemptions" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerLoyaltyPage /></RoleRoute>} />
                <Route path="/owner/loyalty/customers" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerLoyaltyPage /></RoleRoute>} />
                <Route path="/owner/loyalty/checkins" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerLoyaltyPage /></RoleRoute>} />
                
                {/* Owner Gift Cards Routes (Stage 44) */}
                <Route path="/owner/gift-cards" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerGiftCardsPage /></RoleRoute>} />
                <Route path="/owner/gift-cards/:tab" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerGiftCardsPage /></RoleRoute>} />

                {/* Owner Online Store & Orders (Stage 45 & Stage 46) */}
                <Route path="/owner/store" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerStorePage /></RoleRoute>} />
                <Route path="/owner/cafes/:id/store" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerStorePage /></RoleRoute>} />
                <Route path="/owner/fulfillment" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerFulfillmentPage /></RoleRoute>} />
                <Route path="/owner/returns" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerReturnsPage /></RoleRoute>} />
                <Route path="/owner/support" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerSupportPage /></RoleRoute>} />
                <Route path="/owner/marketing" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerMarketingPage /></RoleRoute>} />
                <Route path="/owner/advertising" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerAdvertisingPage /></RoleRoute>} />
                <Route path="/owner/analytics" element={<RoleRoute allowedRoles={['OWNER', 'ADMIN']}><OwnerBusinessAnalyticsPage /></RoleRoute>} />

                {/* Multi-Branch Organization Workspace (Stage 51) */}
                <Route path="/organization" element={<ProtectedRoute><OrganizationDashboardPage /></ProtectedRoute>} />
                <Route path="/organization/branches" element={<ProtectedRoute><OrganizationBranchesPage /></ProtectedRoute>} />
                <Route path="/organization/members" element={<ProtectedRoute><OrganizationMembersPage /></ProtectedRoute>} />
                <Route path="/organization/products" element={<ProtectedRoute><OrganizationProductsPage /></ProtectedRoute>} />
                <Route path="/organization/inventory" element={<ProtectedRoute><OrganizationInventoryPage /></ProtectedRoute>} />
                <Route path="/organization/orders" element={<ProtectedRoute><OrganizationOrdersPage /></ProtectedRoute>} />
                <Route path="/organization/marketing" element={<ProtectedRoute><OrganizationMarketingPage /></ProtectedRoute>} />
                <Route path="/organization/analytics" element={<ProtectedRoute><OrganizationAnalyticsPage /></ProtectedRoute>} />
                <Route path="/organization/settings" element={<ProtectedRoute><OrganizationSettingsPage /></ProtectedRoute>} />

                {/* Multi-Branch Staff Workforce & Operations Manager Routes (Stage 52) */}
                <Route path="/organization/staff" element={<ProtectedRoute><OrganizationStaffPage /></ProtectedRoute>} />
                <Route path="/organization/staff/schedule" element={<ProtectedRoute><OrganizationStaffSchedulePage /></ProtectedRoute>} />
                <Route path="/organization/staff/attendance" element={<ProtectedRoute><OrganizationStaffAttendancePage /></ProtectedRoute>} />
                <Route path="/organization/staff/availability" element={<ProtectedRoute><OrganizationStaffAvailabilityPage /></ProtectedRoute>} />
                <Route path="/organization/staff/leave-requests" element={<ProtectedRoute><OrganizationStaffLeavePage /></ProtectedRoute>} />
                <Route path="/organization/staff/shift-swaps" element={<ProtectedRoute><OrganizationStaffSwapsPage /></ProtectedRoute>} />
                <Route path="/organization/operations" element={<ProtectedRoute><OrganizationOperationsPage /></ProtectedRoute>} />
                <Route path="/organization/operations/checklists" element={<ProtectedRoute><OrganizationChecklistsPage /></ProtectedRoute>} />
                <Route path="/organization/operations/handovers" element={<ProtectedRoute><OrganizationHandoversPage /></ProtectedRoute>} />
                <Route path="/organization/operations/incidents" element={<ProtectedRoute><OrganizationIncidentsPage /></ProtectedRoute>} />

                {/* Multi-Branch Procurement & Supplier Management (Stage 53) */}
                <Route path="/organization/procurement" element={<ProtectedRoute><ProcurementDashboardPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/suppliers" element={<ProtectedRoute><ProcurementSuppliersPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/suppliers/:id" element={<ProtectedRoute><ProcurementSupplierDetailPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/catalog" element={<ProtectedRoute><ProcurementCatalogPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/requests" element={<ProtectedRoute><ProcurementRequestsPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/requests/:id" element={<ProtectedRoute><ProcurementRequestDetailPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/orders" element={<ProtectedRoute><ProcurementOrdersPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/orders/:id" element={<ProtectedRoute><ProcurementOrderDetailPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/receiving" element={<ProtectedRoute><ProcurementReceivingPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/reorder-planning" element={<ProtectedRoute><ProcurementReorderPlanningPage /></ProtectedRoute>} />
                <Route path="/organization/procurement/reports" element={<ProtectedRoute><ProcurementReportsPage /></ProtectedRoute>} />

                {/* Staff Self-Service Workspace Routes (Stage 52) */}
                <Route path="/staff" element={<ProtectedRoute><StaffDashboardPage /></ProtectedRoute>} />
                <Route path="/staff/schedule" element={<ProtectedRoute><StaffSchedulePage /></ProtectedRoute>} />
                <Route path="/staff/attendance" element={<ProtectedRoute><StaffAttendancePage /></ProtectedRoute>} />
                <Route path="/staff/availability" element={<ProtectedRoute><StaffAvailabilityPage /></ProtectedRoute>} />
                <Route path="/staff/leave-requests" element={<ProtectedRoute><StaffLeaveRequestsPage /></ProtectedRoute>} />
                <Route path="/staff/shift-swaps" element={<ProtectedRoute><StaffShiftSwapsPage /></ProtectedRoute>} />
                <Route path="/staff/tasks" element={<ProtectedRoute><StaffTasksPage /></ProtectedRoute>} />
                <Route path="/staff/handovers" element={<ProtectedRoute><StaffHandoversPage /></ProtectedRoute>} />
                <Route path="/staff/announcements" element={<ProtectedRoute><StaffAnnouncementsPage /></ProtectedRoute>} />
                
                <Route path="/admin" element={
                  <RoleRoute allowedRoles={['ADMIN']}>
                    <AdminLayout />
                  </RoleRoute>
                }>
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="inquiries" element={<AdminInquiriesPage />} />
                  <Route path="submissions" element={<AdminSubmissionsPage />} />
                  <Route path="submissions/:id" element={<AdminSubmissionDetailsPage />} />
                  <Route path="reviews" element={<AdminReviewsPage />} />
                  <Route path="reviews/:id" element={<AdminReviewDetailsPage />} />
                  <Route path="review-reports" element={<AdminReviewReportsPage />} />
                  <Route path="collections" element={<AdminCollectionsPage />} />
                  <Route path="cafes" element={<AdminCafesPage />} />
                  <Route path="organizations" element={<AdminOrganizationsPage />} />
                  <Route path="users" element={<AdminUsersPage />} />
                  <Route path="activity" element={<AdminActivityLogPage />} />
                  <Route path="system" element={<AdminSystemPage />} />
                  <Route path="system/deployments" element={<AdminDeploymentsPage />} />
                  <Route path="system/integrity" element={<AdminDataIntegrityPage />} />
                  <Route path="system/jobs" element={<AdminMaintenanceJobsPage />} />
                  <Route path="system/alerts" element={<AdminOperationalAlertsPage />} />
                  <Route path="system/security" element={<AdminSecurityOverviewPage />} />
                  <Route path="system/recommendations" element={<AdminRecommendationsPage />} />
                  <Route path="claims" element={<AdminOwnerClaimsPage />} />
                  <Route path="owner-claims" element={<AdminOwnerClaimsPage />} />
                  <Route path="claims/:id" element={<AdminOwnerClaimDetailsPage />} />
                  <Route path="owner-claims/:id" element={<AdminOwnerClaimDetailsPage />} />
                  <Route path="change-requests" element={<AdminChangeRequestsPage />} />
                  <Route path="change-requests/:id" element={<AdminChangeRequestDetailsPage />} />
                  <Route path="recommendations" element={<AdminRecommendationsPage />} />
                  <Route path="alerts" element={<AdminOperationalAlertsPage />} />
                  <Route path="jobs" element={<AdminMaintenanceJobsPage />} />
                  <Route path="deployments" element={<AdminDeploymentsPage />} />
                  <Route path="integrity" element={<AdminDataIntegrityPage />} />
                  <Route path="security" element={<AdminSecurityOverviewPage />} />
                  <Route path="quality" element={<AdminContentQualityPage />} />
                  
                  {/* Blog Management */}
                  <Route path="blog" element={<AdminBlogPage />} />
                  <Route path="blog/new" element={<AdminBlogPostEditPage />} />
                  <Route path="blog/:id" element={<AdminBlogPostEditPage />} />
                  <Route path="blog/:id/edit" element={<AdminBlogPostEditPage />} />
                  
                  {/* List Management */}
                  <Route path="lists" element={<AdminListsPage />} />
                  <Route path="lists/new" element={<AdminListEditPage />} />
                  <Route path="lists/:id" element={<AdminListEditPage />} />
                  <Route path="lists/:id/edit" element={<AdminListEditPage />} />

                  {/* New Content Management */}
                  <Route path="media" element={<AdminMediaLibraryPage />} />
                  <Route path="content/quality" element={<AdminContentQualityPage />} />
                  <Route path="redirects" element={<AdminRedirectsPage />} />
                  <Route path="testimonials" element={<AdminTestimonialsPage />} />
                  <Route path="loyalty" element={<AdminLoyaltyPage />} />
                  <Route path="gift-cards" element={<AdminGiftCardsPage />} />
                  <Route path="store" element={<AdminStorePage />} />
                  <Route path="orders" element={<AdminOrdersPage />} />
                  <Route path="support" element={<AdminSupportPage />} />
                  <Route path="promotions" element={<AdminPromotionsPage />} />
                  <Route path="advertising" element={<AdminAdvertisingPage />} />
                  <Route path="sandbox-payments" element={<AdminSandboxPaymentsPage />} />
                  <Route path="analytics/executive" element={<AdminExecutiveAnalyticsPage />} />
                  <Route path="analytics/data-quality" element={<AdminAnalyticsDataQualityPage />} />
                </Route>
                
                {/* Fallback */}
                <Route path="*" element={<PlaceholderPage title="404 - Not Found" />} />
              </Routes>
            </Suspense>
          </MapProvider>
            </CartProvider>
            </OrganizationProvider>
        </AuthProvider>
      </BrowserRouter>
      </I18nProvider>
    </HelmetProvider>
  );
}
