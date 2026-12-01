import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { useI18n } from '@/i18n';
import { SkipLink } from '../ui/SkipLink';
import { adminService } from '@/services/adminService';

const DEFAULT_APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__.replace(/^v/i, '') : '1.0.9';

export const AdminLayout: React.FC = () => {
  const { t } = useI18n();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [appVersion, setAppVersion] = useState<string>(DEFAULT_APP_VERSION);

  useEffect(() => {
    let active = true;

    const syncReleaseVersion = async () => {
      try {
        const res = await adminService.getReleaseMetadata();
        const remoteVersion = res?.data?.version;
        if (active && typeof remoteVersion === 'string' && remoteVersion.trim()) {
          setAppVersion(remoteVersion.trim().replace(/^v/i, ''));
        }
      } catch {
        // Keep compile-time __APP_VERSION__ fallback if release metadata request fails
      }
    };

    syncReleaseVersion();

    const handleVersionUpdated = (event: Event) => {
      const nextVersion = (event as CustomEvent<string | undefined>).detail;
      if (typeof nextVersion === 'string' && nextVersion.trim()) {
        setAppVersion(nextVersion.trim().replace(/^v/i, ''));
      } else {
        syncReleaseVersion();
      }
    };

    window.addEventListener('cafefinder:version-updated', handleVersionUpdated);
    return () => {
      active = false;
      window.removeEventListener('cafefinder:version-updated', handleVersionUpdated);
    };
  }, []);

  return (
    <div className="min-h-screen bg-stone-50 flex">
      <SkipLink />
      {/* Sidebar Navigation */}
      <AdminSidebar 
        isOpen={isSidebarOpen} 
        onClose={() => setIsSidebarOpen(false)} 
        appVersion={appVersion}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <AdminHeader onMenuClick={() => setIsSidebarOpen(true)} />
        
        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8" tabIndex={-1}>
          <Outlet />
        </main>
        
        <footer className="py-6 px-8 text-center border-t border-stone-200" aria-labelledby="admin-footer-heading">
          <h2 id="admin-footer-heading" className="sr-only">{t("accessibility.footer")}</h2>
          <p className="text-xs text-stone-500">
            &copy; {new Date().getFullYear()} {t("common.appName")}. All rights reserved. 
            <span className="mx-2 font-medium">|</span> 
            Moderation Dashboard v{appVersion}
          </p>
        </footer>
      </div>
    </div>
  );
};

