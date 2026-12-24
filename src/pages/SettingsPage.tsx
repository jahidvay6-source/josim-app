import React, { useEffect, useState } from 'react';
import {
  Languages,
  Sun,
  Moon,
  RefreshCw,
  CalendarRange,
  Wallet,
  Bell,
  ClipboardList,
  ShieldCheck,
  HardDriveDownload,
  LogOut,
  ChevronRight,
  Settings,
  Wifi,
  WifiOff,
  RotateCcw,
  Trash2,
  AlertTriangle,
  X,
  Loader2,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { ROLE_LABELS } from '../types/amgms';
import { PWAInstallButton } from '../components/PWAInstallButton';

export function SettingsPage() {
  const {
    lang,
    toggleLang,
    theme,
    toggleTheme,
    refreshAll,
    loadingData,
    setActivePage,
    permissions,
    isRealAdmin,
    unreadNotifCount,
    userAccount,
    effectiveRole,
    settings,
    handleLogout,
    resetAccountsData,
    factoryResetData,
    registerBackInterceptor,
  } = useAMGMS();
  const { toast } = useToast();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetStep, setResetStep] = useState<'menu' | 'accounts' | 'factory'>('menu');
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    registerBackInterceptor(() => {
      if (resetModalOpen && !resetBusy) {
        setResetModalOpen(false);
        setResetStep('menu');
        return true;
      }
      return false;
    });
    return () => registerBackInterceptor(null);
  }, [resetModalOpen, resetBusy, registerBackInterceptor]);

  const closeResetModal = () => {
    if (resetBusy) return;
    setResetModalOpen(false);
    setResetStep('menu');
  };

  const handleConfirmReset = async () => {
    if (resetStep === 'menu' || resetBusy) return;
    setResetBusy(true);
    try {
      if (resetStep === 'accounts') {
        await resetAccountsData();
      } else {
        await factoryResetData();
      }
      setResetModalOpen(false);
      setResetStep('menu');
    } catch (err) {
      toast(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'রিসেট সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
          : 'Reset failed. Please try again.',
        'error'
      );
    } finally {
      setResetBusy(false);
    }
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleRefresh = async () => {
    await refreshAll();
    toast(lang === 'bn' ? 'সব তথ্য সফলভাবে রিফ্রেশ হয়েছে।' : 'All data refreshed successfully.', 'success');
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 p-5 sm:p-6 text-white shadow-lg shadow-indigo-900/15">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/18 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0">
            <Settings className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {lang === 'bn' ? 'সেটিংস ও শর্টকাট' : 'Settings & Shortcuts'}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 truncate">
              {settings.garageName} · {userAccount?.displayName} ({ROLE_LABELS[effectiveRole][lang]})
            </p>
          </div>
        </div>
      </div>

      {/* Logged-in Google Profile */}
      <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {userAccount?.photoURL ? (
            <img
              src={userAccount.photoURL}
              alt={userAccount.displayName || 'Profile'}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border-2 border-blue-100 dark:border-blue-900 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-lg font-extrabold flex items-center justify-center shrink-0">
              {(userAccount?.displayName || userAccount?.email || 'G').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'লগইন করা Google অ্যাকাউন্ট' : 'Signed-in Google Account'}
            </p>
            <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {userAccount?.displayName}
            </p>
            <p className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 break-all">
              {userAccount?.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          {lang === 'bn' ? 'লগআউট / অন্য Gmail' : 'Sign Out / Switch Gmail'}
        </button>
      </div>

      <PWAInstallButton lang={lang} variant="card" />

      {/* App Controls (Moved here from top header bar) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
          {lang === 'bn' ? 'অ্যাপ কন্ট্রোল' : 'App Controls'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loadingData}
            className="flex items-center gap-3 p-4 rounded-2xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/25 hover:bg-blue-100/70 dark:hover:bg-blue-950/40 transition-colors cursor-pointer text-left disabled:opacity-60"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <RefreshCw className={`w-5 h-5 ${loadingData ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'ডেটা রিফ্রেশ' : 'Refresh Data'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {loadingData
                  ? lang === 'bn' ? 'সিঙ্ক হচ্ছে...' : 'Syncing...'
                  : lang === 'bn' ? 'সর্বশেষ তথ্য আনুন' : 'Sync latest records'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={toggleLang}
            className="flex items-center gap-3 p-4 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/25 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'ভাষা: বাংলা' : 'Language: English'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? 'English এ পরিবর্তন করুন' : 'বাংলায় পরিবর্তন করুন'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-3 p-4 rounded-2xl border border-violet-200/80 dark:border-violet-900/50 bg-violet-50/70 dark:bg-violet-950/25 hover:bg-violet-100/70 dark:hover:bg-violet-950/40 transition-colors cursor-pointer text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center shrink-0">
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {theme === 'dark'
                  ? lang === 'bn' ? 'ডার্ক মোড চালু' : 'Dark Mode'
                  : lang === 'bn' ? 'লাইট মোড চালু' : 'Light Mode'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {theme === 'dark'
                  ? lang === 'bn' ? 'লাইট মোডে ফিরুন' : 'Switch to Light'
                  : lang === 'bn' ? 'ডার্ক মোড চালু করুন' : 'Switch to Dark'}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Online & Offline Mode Panel (available in BOTH live app & standalone HTML/APK) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm ${
              isOnline
                ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
                : 'bg-gradient-to-br from-amber-500 to-orange-600'
            }`}
          >
            {isOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              {lang === 'bn' ? 'অনলাইন ও অফলাইন মোড' : 'Online & Offline Mode'}
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                  isOnline
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                }`}
              >
                {isOnline
                  ? lang === 'bn' ? 'অনলাইন সংযুক্ত' : 'Online'
                  : lang === 'bn' ? 'অফলাইন চালু' : 'Offline'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {lang === 'bn'
                ? 'অনলাইন ক্লাউড ও অফলাইন ক্যাশ দুটোই সক্রিয়। ইন্টারনেট না থাকলেও আপনার কাজ সংরক্ষিত থাকবে এবং সংযোগ এলেই স্বয়ংক্রিয়ভাবে Google/ক্লাউডে সিঙ্ক হবে।'
                : 'Online cloud sync and offline local cache are both active. Changes sync automatically when reconnected.'}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Menu Shortcuts (Moved here from top-bar three-dot menu) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {lang === 'bn' ? 'হিসাব ও দ্রুত মেনু' : 'Accounts & Quick Access'}
          </h2>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <button
            type="button"
            onClick={() => setActivePage('sales_list')}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer text-left"
          >
            <span className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <ClipboardList className="w-4.5 h-4.5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'বেচাকেনা লিস্ট ও পণ্য ফেরত' : 'Sales List & Returns'}
                </span>
                <span className="block text-xs text-slate-500">
                  {lang === 'bn' ? 'সাপ্তাহিক / ১ মাস / ৩ মাসের হিসাব ও কাস্টমার তালিকা' : 'Weekly, monthly & 3-month customer sales list'}
                </span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setActivePage('three_month_report')}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer text-left"
          >
            <span className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <CalendarRange className="w-4.5 h-4.5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'bn' ? '৩ মাসের হিসাব' : '3-Month History'}
                </span>
                <span className="block text-xs text-slate-500">
                  {lang === 'bn' ? 'গত ৯০ দিনের সম্পূর্ণ রিপোর্ট ও অটো-ক্লিনআপ' : 'Full 90-day report & auto-cleanup'}
                </span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          {(permissions.manageCustomers || permissions.manageSales) && (
            <button
              type="button"
              onClick={() => setActivePage('dues')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Wallet className="w-4.5 h-4.5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'বকেয়া তালিকা' : 'Due List'}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {lang === 'bn' ? 'কাস্টমারদের বাকি টাকা ও কালেকশন' : 'Track customer dues & collect payments'}
                  </span>
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setActivePage('notifications')}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer text-left"
          >
            <span className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Bell className="w-4.5 h-4.5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
                </span>
                <span className="block text-xs text-slate-500">
                  {unreadNotifCount > 0
                    ? lang === 'bn'
                      ? `${unreadNotifCount} টি নতুন অ্যালার্ট`
                      : `${unreadNotifCount} unread alerts`
                    : lang === 'bn'
                    ? 'কোনো নতুন অ্যালার্ট নেই'
                    : 'No unread alerts'}
                </span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          {permissions.manageBackup && (
            <button
              type="button"
              onClick={() => setActivePage('backup')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                  <HardDriveDownload className="w-4.5 h-4.5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'ব্যাকআপ ও রিস্টোর' : 'Backup & Restore'}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {lang === 'bn' ? 'ডেটা সংরক্ষণ ও পুনরুদ্ধার' : 'Export & restore garage data'}
                  </span>
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {(permissions.manageAdmin || isRealAdmin) && (
            <button
              type="button"
              onClick={() => setActivePage('admin')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <ShieldCheck className="w-4.5 h-4.5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'অ্যাডমিন প্যানেল ও দোকানের তথ্য' : 'Admin Panel & Garage Settings'}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {lang === 'bn' ? 'লোগো, ব্যানার, রসিদ সেটিংস, WhatsApp ও ইউজার রোল' : 'Logo, banner, receipt, WhatsApp & roles'}
                  </span>
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>
      </div>

      {/* Reset Options (Admin / Workspace Owner) */}
      {(permissions.manageAdmin || isRealAdmin) && (
        <button
          type="button"
          onClick={() => {
            setResetStep('menu');
            setResetModalOpen(true);
          }}
          className="w-full rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900 hover:bg-amber-50/70 dark:hover:bg-amber-950/25 px-5 py-4 flex items-center justify-between gap-3 shadow-sm transition-colors cursor-pointer text-left"
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'রিসেট অপশন' : 'Reset Options'}
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'হিসাব রিসেট অথবা সম্পূর্ণ ফ্যাক্টরি রিসেট করুন'
                  : 'Reset accounts only or factory reset the entire app'}
              </span>
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      )}

      {/* Sign Out */}
      <button
        type="button"
        onClick={handleLogout}
        className="w-full py-3 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/25 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
      >
        <LogOut className="w-4 h-4" />
        {lang === 'bn' ? 'লগআউট করুন' : 'Sign Out'}
      </button>

      {/* Reset Popup Modal */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-[9995] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          onClick={closeResetModal}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    resetStep === 'factory'
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {resetStep === 'menu' ? (
                    <RotateCcw className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {resetStep === 'menu'
                      ? lang === 'bn' ? 'রিসেট অপশন নির্বাচন করুন' : 'Choose Reset Option'
                      : resetStep === 'accounts'
                      ? lang === 'bn' ? 'হিসাব রিসেট নিশ্চিত করুন' : 'Confirm Account Reset'
                      : lang === 'bn' ? 'ফ্যাক্টরি রিসেট নিশ্চিত করুন' : 'Confirm Factory Reset'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {resetStep === 'menu'
                      ? lang === 'bn' ? 'আপনি কী রিসেট করতে চান বেছে নিন' : 'Select what you want to reset'
                      : lang === 'bn' ? 'এই কাজটি সম্পন্ন হলে পূর্বের ডাটা ফিরে আসবে না' : 'This action cannot be undone'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resetBusy}
                onClick={closeResetModal}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetStep === 'menu' ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setResetStep('accounts')}
                  className="w-full rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-950/45 p-4 text-left transition-colors cursor-pointer flex items-start gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {lang === 'bn' ? 'হিসাব রিসেট' : 'Account Reset'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {lang === 'bn'
                        ? 'শুধুমাত্র বিক্রয়, ক্রয়, সার্ভিস, খরচ, পেমেন্ট, বকেয়া হিসাব, বেতন ও হাজিরা মুছে যাবে। পণ্য, কাস্টমার/সাপ্লায়ার তালিকা, কর্মচারী, নোট ও সেটিংস অক্ষুণ্ণ থাকবে।'
                        : 'Clears only sales, purchases, services, expenses, payments, due balances, salaries, and attendance. Products, contacts, employees, notes, and settings stay safe.'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setResetStep('factory')}
                  className="w-full rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-950/45 p-4 text-left transition-colors cursor-pointer flex items-start gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-rose-700 dark:text-rose-400">
                      {lang === 'bn' ? 'ফ্যাক্টরি রিসেট' : 'Factory Reset'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {lang === 'bn'
                        ? 'পণ্য, কাস্টমার, সাপ্লায়ার, কর্মচারী, নোট, সব হিসাব ও সেটিংস মুছে পুরো সফটওয়্যারটি সম্পূর্ণ নতুন হয়ে যাবে (শুধু আপনার Gmail লগইন চালু থাকবে)।'
                        : 'Deletes all products, customers, suppliers, employees, notes, accounting records, and resets settings so the entire app starts completely fresh.'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={closeResetModal}
                  className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer transition-colors"
                >
                  {lang === 'bn' ? 'বাতিল করুন' : 'Cancel'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  className={`rounded-2xl border p-4 text-xs leading-relaxed ${
                    resetStep === 'factory'
                      ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200'
                      : 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {resetStep === 'accounts'
                    ? lang === 'bn'
                      ? 'আপনি কি নিশ্চিতভাবে সব হিসাব রিসেট করতে চান? আপনার সব বিক্রয়, ক্রয়, সার্ভিস, খরচ, পেমেন্ট ও বকেয়া হিসাব মুছে ০ হয়ে যাবে—তবে পণ্য, কাস্টমার/সাপ্লায়ার তালিকা, কর্মচারী, নোট ও সেটিংস থাকবে।'
                      : 'Are you sure you want to reset all accounting records? Sales, purchases, services, expenses, payments, and due balances will be cleared while products, contacts, and settings remain.'
                    : lang === 'bn'
                    ? 'আপনি কি নিশ্চিতভাবে ফ্যাক্টরি রিসেট করতে চান? আপনার সব পণ্য, কাস্টমার, সাপ্লায়ার, কর্মচারী, নোট, সব হিসাব ও সেটিংস স্থায়ীভাবে মুছে গিয়ে সফটওয়্যারটি সম্পূর্ণ নতুন হয়ে যাবে!'
                    : 'Are you sure you want to factory reset? All products, contacts, employees, notes, transactions, and settings will be permanently wiped and the app will become brand new!'}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={() => setResetStep('menu')}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    {lang === 'bn' ? 'পিছনে যান' : 'Back'}
                  </button>
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={handleConfirmReset}
                    className={`flex-1 py-2.5 rounded-xl text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm ${
                      resetStep === 'factory'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {resetBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                    {resetBusy
                      ? lang === 'bn' ? 'রিসেট হচ্ছে...' : 'Resetting...'
                      : resetStep === 'factory'
                      ? lang === 'bn' ? 'হ্যাঁ, ফ্যাক্টরি রিসেট' : 'Yes, Factory Reset'
                      : lang === 'bn' ? 'হ্যাঁ, হিসাব রিসেট' : 'Yes, Reset Accounts'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
