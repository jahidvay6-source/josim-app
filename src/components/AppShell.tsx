import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  ShoppingBag,
  Users,
  Wallet,
  Wrench,
  TrendingUp,
  Receipt,
  UserCog,
  NotebookPen,
  FileBarChart2,
  Bell,
  HardDriveDownload,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Eye,
  CalendarRange,
  ClipboardList,
  Settings,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { NAV_LABELS } from '../lib/i18n';
import { ROLE_LABELS, type AppPage } from '../types/amgms';
import { GENERATED_ASSETS, safeImageSrc } from '../lib/utils';
import { ReceiptModal } from './ReceiptModal';
import { CartDrawerModal } from './CartDrawerModal';

interface NavEntry {
  id: AppPage;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
  badge?: number;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activePage,
    setActivePage,
    settings,
    permissions,
    userAccount,
    effectiveRole,
    previewRole,
    setPreviewRole,
    unreadNotifCount,
    lang,
    handleLogout,
    activeReceipt,
    setActiveReceipt,
    posCart,
    setCartModalOpen,
    registerBackInterceptor,
  } = useAMGMS();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [transitionKey, setTransitionKey] = useState(0);

  useEffect(() => {
    registerBackInterceptor(() => {
      if (mobileMenuOpen) {
        setMobileMenuOpen(false);
        return true;
      }
      return false;
    });
    return () => registerBackInterceptor(null);
  }, [mobileMenuOpen, registerBackInterceptor]);

  const allNavItems: NavEntry[] = [
    { id: 'dashboard', icon: LayoutDashboard, visible: true },
    { id: 'sales', icon: ShoppingCart, visible: permissions.manageSales },
    { id: 'sales_list', icon: ClipboardList, visible: permissions.manageSales || permissions.viewReports || permissions.manageCustomers },
    { id: 'products', icon: Package, visible: true },
    { id: 'stock', icon: Boxes, visible: true },
    { id: 'purchases', icon: ShoppingBag, visible: permissions.managePurchases },
    { id: 'customers', icon: Users, visible: permissions.manageCustomers || permissions.manageSales },
    { id: 'dues', icon: Wallet, visible: permissions.manageCustomers || permissions.manageSales },
    { id: 'services', icon: Wrench, visible: permissions.manageServices || permissions.manageSales },
    { id: 'profit_loss', icon: TrendingUp, visible: permissions.viewProfitReport },
    { id: 'expenses', icon: Receipt, visible: permissions.manageExpenses },
    { id: 'employees', icon: UserCog, visible: permissions.manageEmployees },
    { id: 'notebook', icon: NotebookPen, visible: true },
    { id: 'three_month_report', icon: CalendarRange, visible: true },
    { id: 'reports', icon: FileBarChart2, visible: permissions.viewReports },
    { id: 'notifications', icon: Bell, visible: true, badge: unreadNotifCount },
    { id: 'backup', icon: HardDriveDownload, visible: permissions.manageBackup },
    { id: 'settings', icon: Settings, visible: true },
    { id: 'admin', icon: ShieldCheck, visible: permissions.manageAdmin },
  ];
  const navItems: NavEntry[] = allNavItems.filter((i) => i.visible);

  const prevPageRef = useRef<AppPage>(activePage);
  const directionRef = useRef<'initial' | 'next' | 'prev'>('initial');
  if (prevPageRef.current !== activePage) {
    const prevIdx = allNavItems.findIndex((i) => i.id === prevPageRef.current);
    const nextIdx = allNavItems.findIndex((i) => i.id === activePage);
    directionRef.current = prevIdx !== -1 && nextIdx !== -1 && nextIdx < prevIdx ? 'prev' : 'next';
  }

  useEffect(() => {
    if (prevPageRef.current === activePage) return;
    prevPageRef.current = activePage;
    setTransitionKey((k) => k + 1);
    window.scrollTo({ top: 0 });
  }, [activePage]);

  const pageAnimClass =
    directionRef.current === 'next'
      ? 'page-slide-next'
      : directionRef.current === 'prev'
        ? 'page-slide-prev'
        : 'page-fade-up';

  const logoSrc = safeImageSrc(settings.garageLogo) || GENERATED_ASSETS.logoEmblem;

  const goTo = (id: AppPage) => {
    setActivePage(id);
    setMobileMenuOpen(false);
  };

  const bottomNavIds: AppPage[] = ['dashboard', 'sales', 'products', 'services'];
  const bottomNav = navItems.filter((i) => bottomNavIds.includes(i.id)).slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        <div className="h-16 px-4 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800">
          <img
            src={logoSrc}
            alt={settings.garageName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl bg-black object-contain border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <span className="font-extrabold text-sm leading-tight truncate text-slate-900 dark:text-white">
            {settings.garageName}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goTo(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white shadow-md shadow-blue-600/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{NAV_LABELS[item.id][lang]}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-md ${active ? 'bg-white/20 text-white' : 'bg-rose-600 text-white'}`}>
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center gap-2.5">
            {userAccount?.photoURL ? (
              <img
                src={userAccount.photoURL}
                alt={userAccount.displayName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {(userAccount?.displayName || userAccount?.email || 'G').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{userAccount?.displayName}</p>
              <p className="text-[11px] font-mono text-blue-600 dark:text-blue-400 truncate" title={userAccount?.email}>
                {userAccount?.email}
              </p>
              <p className="text-[10px] text-slate-500 truncate">{ROLE_LABELS[effectiveRole][lang]}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {lang === 'bn' ? 'লগআউট' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[9960] lg:hidden flex">
          <div className="backdrop-fade-in fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="drawer-slide-in relative z-10 w-72 max-w-[82vw] bg-white dark:bg-slate-900 h-full flex flex-col shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src={logoSrc} alt={settings.garageName} className="w-9 h-9 rounded-xl bg-black object-contain border border-slate-200 dark:border-slate-700 shrink-0" />
                <span className="font-bold text-sm truncate">{settings.garageName}</span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-lg cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTo(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                      active ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2.5"><Icon className="w-4 h-4" />{NAV_LABELS[item.id][lang]}</span>
                    {item.badge && item.badge > 0 ? <span className="text-[11px] font-mono font-bold px-1.5 rounded bg-rose-600 text-white">{item.badge}</span> : null}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center gap-2.5">
                {userAccount?.photoURL ? (
                  <img
                    src={userAccount.photoURL}
                    alt={userAccount.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                    {(userAccount?.displayName || userAccount?.email || 'G').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{userAccount?.displayName}</p>
                  <p className="text-[11px] font-mono text-blue-600 dark:text-blue-400 break-all leading-tight">
                    {userAccount?.email}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">{ROLE_LABELS[effectiveRole][lang]}</p>
                </div>
              </div>
              <button type="button" onClick={handleLogout} className="w-full py-2.5 rounded-xl text-sm font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/30 cursor-pointer flex items-center justify-center gap-2">
                <LogOut className="w-4 h-4" /> {lang === 'bn' ? 'লগআউট' : 'Sign Out'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-40 h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span
              key={`title-${activePage}`}
              className="page-title-enter text-sm font-bold text-slate-900 dark:text-white truncate"
            >
              {NAV_LABELS[activePage][lang]}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => goTo('notifications')}
              title={lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
          </div>
          {transitionKey > 0 && (
            <span
              key={`bar-${transitionKey}`}
              aria-hidden="true"
              className="page-progress-bar pointer-events-none absolute left-0 right-0 bottom-0 h-[2.5px] bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400"
            />
          )}
        </header>

        {/* Preview Role Notice */}
        {previewRole && (
          <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="w-4 h-4" /> আপনি বর্তমানে <strong>{ROLE_LABELS[previewRole].bn}</strong> প্রিভিউ মোডে দেখছেন (ক্রয়মূল্য ও অ্যাডমিন অপশন লুকানো)
            </span>
            <button type="button" onClick={() => setPreviewRole(null)} className="underline font-bold cursor-pointer whitespace-nowrap">
              Admin মোডে ফিরুন
            </button>
          </div>
        )}

        {/* Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto overflow-x-clip">
          <div key={activePage} className={pageAnimClass}>
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation (Cart replaces Notifications in the 5th slot) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-center justify-around px-1 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
        {bottomNav.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(item.id)}
              className={`relative flex flex-col items-center justify-center flex-1 h-full text-[10px] font-bold cursor-pointer transition-colors ${
                active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4.5 h-4.5 mb-0.5" />
              <span className="truncate max-w-[64px]">{NAV_LABELS[item.id][lang]}</span>
            </button>
          );
        })}

        {/* 5th slot: Cart button replacing Notifications */}
        <button
          type="button"
          onClick={() => setCartModalOpen(true)}
          className="relative flex flex-col items-center justify-center flex-1 h-full text-[10px] font-bold cursor-pointer text-emerald-600 dark:text-emerald-400"
        >
          <span className="relative inline-flex items-center justify-center">
            <ShoppingCart className="w-4.5 h-4.5 mb-0.5" />
            {posCart.length > 0 && (
              <span className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white font-mono text-[10px] font-extrabold inline-flex items-center justify-center shadow-sm">
                {posCart.length > 99 ? '99+' : posCart.length}
              </span>
            )}
          </span>
          <span className="truncate max-w-[64px]">{lang === 'bn' ? 'কার্ট' : 'Cart'}</span>
        </button>
      </nav>

      {/* Global Cart Drawer Modal */}
      <CartDrawerModal />

      {/* Global Receipt Preview Modal */}
      <ReceiptModal receipt={activeReceipt} settings={settings} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
