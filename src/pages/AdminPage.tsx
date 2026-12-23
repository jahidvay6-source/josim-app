import React, { useState } from 'react';
import { Settings, Users, ShieldCheck, MessageSquare, History, Lock, Upload, Trash2, Eye, RefreshCw, Languages, Sun, Moon, CalendarRange, Wallet, ClipboardList } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { ROLE_LABELS, type PaperSize, type UserRole } from '../types/amgms';
import { compressImageFile, formatDisplayDateTime, safeImageSrc } from '../lib/utils';

export function AdminPage() {
  const {
    settings,
    saveSettings,
    users,
    staffInvites,
    auditLogs,
    permissions,
    isRealAdmin,
    previewRole,
    setPreviewRole,
    saveStaffInvite,
    deleteStaffInvite,
    updateUserRole,
    lang,
    toggleLang,
    theme,
    toggleTheme,
    refreshAll,
    loadingData,
    setActivePage,
  } = useAMGMS();
  const { toast, confirm } = useToast();

  const [tab, setTab] = useState<'settings' | 'whatsapp' | 'users' | 'audit'>('settings');
  const [form, setForm] = useState({ ...settings });
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<UserRole, 'super_admin'>>('cashier');

  if (!permissions.manageAdmin && !isRealAdmin) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="mt-3 text-lg font-bold">অ্যাডমিন প্যানেল সংরক্ষিত</h2>
        <p className="mt-1 text-sm text-slate-500">এই সেকশনটি শুধুমাত্র Super Admin ও Admin ব্যবহার করতে পারবেন।</p>
      </div>
    );
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, 260, 0.8);
      setForm((p) => ({ ...p, garageLogo: url }));
      toast('লোগো যুক্ত হয়েছে। সংরক্ষণ বাটনে ক্লিক করুন।', 'success');
    } catch {
      toast('লোগো আপলোড করা যায়নি।', 'error');
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, 900, 0.72);
      setForm((p) => ({ ...p, garageBanner: url }));
      toast('ব্যানার যুক্ত হয়েছে। সংরক্ষণ বাটনে ক্লিক করুন।', 'success');
    } catch {
      toast('ব্যানার আপলোড করা যায়নি।', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSettings(form);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    await saveStaffInvite({ email: inviteEmail.trim(), displayName: inviteName.trim(), role: inviteRole, active: true });
    setInviteEmail('');
    setInviteName('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">অ্যাডমিন প্যানেল ও নিরাপত্তা</h1>
          <p className="text-sm text-slate-500">সিস্টেম সেটিংস, WhatsApp টেমপ্লেট, ইউজার রোল (RBAC) ও অডিট লগ</p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          {([
            { id: 'settings', label: 'সেটিংস', icon: Settings },
            { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
            { id: 'users', label: 'ইউজার ও রোল', icon: Users },
            { id: 'audit', label: 'অডিট লগ', icon: History },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tab === t.id ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Role Preview Banner Tool */}
      {isRealAdmin && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
            <Eye className="w-4 h-4" />
            <span>রোল প্রিভিউ (অন্য রোলগুলো কী দেখতে পাবে তা পরীক্ষা করুন):</span>
          </div>
          <select
            value={previewRole || 'super_admin'}
            onChange={(e) => {
              const val = e.target.value as UserRole;
              setPreviewRole(val === 'super_admin' ? null : val);
            }}
            className="px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs font-semibold"
          >
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r].bn} ({ROLE_LABELS[r].en})</option>
            ))}
          </select>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm">
          {/* App Controls & Shortcuts (moved from top bar) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">অ্যাপ কন্ট্রোল ও দ্রুত শর্টকাট</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <button
                type="button"
                onClick={async () => { await refreshAll(); toast('সব তথ্য রিফ্রেশ হয়েছে।', 'success'); }}
                disabled={loadingData}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
                রিফ্রেশ
              </button>
              <button
                type="button"
                onClick={toggleLang}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
              >
                <Languages className="w-4 h-4" />
                {lang === 'bn' ? 'ভাষা: বাংলা' : 'Lang: EN'}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-violet-200 dark:border-violet-900/60 bg-white dark:bg-slate-900 hover:bg-violet-50 dark:hover:bg-violet-950/30 text-violet-700 dark:text-violet-300 text-xs font-bold cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {theme === 'dark' ? 'লাইট মোড' : 'ডার্ক মোড'}
              </button>
              <button
                type="button"
                onClick={() => setActivePage('sales_list')}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer"
              >
                <ClipboardList className="w-4 h-4" />
                বেচাকেনা লিস্ট
              </button>
              <button
                type="button"
                onClick={() => setActivePage('three_month_report')}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-xs font-bold cursor-pointer"
              >
                <CalendarRange className="w-4 h-4" />
                ৩ মাসের হিসাব
              </button>
              <button
                type="button"
                onClick={() => setActivePage('dues')}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                বকেয়া তালিকা
              </button>
            </div>
          </div>

          {/* Logo & Banner Uploads for POS Header */}
          <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-50/60 via-white to-teal-50/50 dark:from-indigo-950/25 dark:via-slate-900 dark:to-teal-950/20 p-4 space-y-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                দোকানের লোগো, ব্যানার ও POS হেডার
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                এখানে লোগো, ব্যানার অথবা POS নাম যোগ করলে বিক্রয় (POS) পেজের উপরে দেখাবে — খালি রাখলে কিছুই দেখাবে না।
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Logo */}
              <div className="flex items-center gap-3.5">
                {safeImageSrc(form.garageLogo) ? (
                  <img src={form.garageLogo} alt="Logo" className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0" />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[11px] font-semibold text-slate-400 shrink-0">লোগো নেই</div>
                )}
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer hover:border-blue-400">
                    <Upload className="w-3.5 h-3.5 text-blue-600" /> লোগো আপলোড
                    <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                  </label>
                  {safeImageSrc(form.garageLogo) && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, garageLogo: '' }))}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> মুছুন
                    </button>
                  )}
                </div>
              </div>

              {/* Banner */}
              <div className="flex items-center gap-3.5">
                {safeImageSrc(form.garageBanner) ? (
                  <img src={form.garageBanner} alt="Banner" className="w-28 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0" />
                ) : (
                  <div className="w-28 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[11px] font-semibold text-slate-400 shrink-0">ব্যানার নেই</div>
                )}
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer hover:border-indigo-400">
                    <Upload className="w-3.5 h-3.5 text-indigo-600" /> ব্যানার আপলোড
                    <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
                  </label>
                  {safeImageSrc(form.garageBanner) && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, garageBanner: '' }))}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> মুছুন
                    </button>
                  )}
                </div>
              </div>
            </div>

            <label className="block max-w-md text-sm">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                POS পেজের উপরে দেখানোর দোকানের নাম (ঐচ্ছিক)
              </span>
              <input
                placeholder="খালি রাখলে নাম দেখাবে না"
                value={form.posShopName || ''}
                onChange={(e) => setForm({ ...form, posShopName: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <label><span className="text-xs font-semibold text-slate-500">গ্যারেজের নাম (রসিদের জন্য)</span><input value={form.garageName} onChange={(e) => setForm({ ...form, garageName: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
            <label><span className="text-xs font-semibold text-slate-500">ফোন নম্বর</span><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
            <label><span className="text-xs font-semibold text-slate-500">WhatsApp নম্বর</span><input value={form.whatsapp || ''} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
            <label className="sm:col-span-2"><span className="text-xs font-semibold text-slate-500">ঠিকানা</span><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
            <label><span className="text-xs font-semibold text-slate-500">ডিফল্ট রসিদ সাইজ</span><select value={form.defaultPaperSize} onChange={(e) => setForm({ ...form, defaultPaperSize: e.target.value as PaperSize })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"><option value="58mm">58mm Thermal</option><option value="80mm">80mm Thermal</option><option value="a4">A4 Invoice</option></select></label>
            <label><span className="text-xs font-semibold text-slate-500">অটো লগআউট (০ = বন্ধ)</span><input type="number" min={0} value={form.autoLogoutMinutes} onChange={(e) => setForm({ ...form, autoLogoutMinutes: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
            <label><span className="text-xs font-semibold text-slate-500">মেয়াদ অ্যালার্ট (দিন আগে)</span><input type="number" min={1} value={form.expiryAlertDays} onChange={(e) => setForm({ ...form, expiryAlertDays: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
            <label className="flex items-center gap-2 pt-5 text-xs font-semibold cursor-pointer"><input type="checkbox" checked={form.lowStockAlertEnabled} onChange={(e) => setForm({ ...form, lowStockAlertEnabled: e.target.checked })} /> লো স্টক অ্যালার্ট চালু রাখুন</label>
            <label className="sm:col-span-2 lg:col-span-3"><span className="text-xs font-semibold text-slate-500">রসিদের ধন্যবাদ বার্তা</span><input value={form.invoiceFooter} onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
          </div>
          <button type="submit" className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-bold cursor-pointer shadow-md">সেটিংস সংরক্ষণ করুন</button>
        </form>
      )}

      {tab === 'whatsapp' && (
        <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-sm">
          <p className="text-xs text-slate-500">ব্যবহারযোগ্য ভ্যারিয়েবল: <code className="font-mono">{'{customerName}'} {'{garageName}'} {'{invoiceNumber}'} {'{grandTotal}'} {'{paidAmount}'} {'{dueAmount}'} {'{bikeInfo}'} {'{date}'}</code></p>
          {([
            ['salesReceipt', 'বিক্রয় রসিদ টেমপ্লেট'],
            ['dueReminder', 'বকেয়া রিমাইন্ডার টেমপ্লেট'],
            ['paymentConfirmation', 'পেমেন্ট কনফার্মেশন টেমপ্লেট'],
            ['serviceCompletion', 'সার্ভিস সম্পন্ন মেসেজ টেমপ্লেট'],
            ['warrantyMessage', 'ওয়ারেন্টি মেসেজ টেমপ্লেট'],
          ] as const).map(([key, label]) => (
            <label key={key} className="block">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{label}</span>
              <textarea rows={3} value={form.whatsappTemplates[key]} onChange={(e) => setForm({ ...form, whatsappTemplates: { ...form.whatsappTemplates, [key]: e.target.value } })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
          ))}
          <button type="submit" className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer">টেমপ্লেট সংরক্ষণ করুন</button>
        </form>
      )}

      {tab === 'users' && (
        <div className="space-y-5">
          <form onSubmit={handleInvite} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <label className="text-xs"><span className="font-semibold">স্টাফ ইমেইল (Google)</span><input required type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="staff@gmail.com" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" /></label>
            <label className="text-xs"><span className="font-semibold">নাম</span><input value={inviteName} onChange={(e) => setInviteName(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" /></label>
            <label className="text-xs"><span className="font-semibold">রোল</span><select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as Exclude<UserRole, 'super_admin'>)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              {(['admin', 'manager', 'cashier', 'mechanic', 'inventory_staff'] as const).map((r) => <option key={r} value={r}>{ROLE_LABELS[r].bn} ({ROLE_LABELS[r].en})</option>)}
            </select></label>
            <button type="submit" className="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer">অনুমোদন যোগ করুন</button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-blue-600" /> নিবন্ধিত ইউজার ({users.length})</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {users.map((u) => (
                <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">{u.displayName}</p>
                    <p className="text-xs font-mono text-slate-500">{u.email} · শেষ লগইন: {formatDisplayDateTime(u.lastLoginAt)}</p>
                  </div>
                  <select value={u.role} disabled={u.role === 'super_admin'} onChange={(e) => updateUserRole(u.uid, e.target.value as UserRole, u.active)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold">
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r].bn}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {staffInvites.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-bold">অনুমোদিত স্টাফ তালিকা ({staffInvites.length})</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {staffInvites.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div><p className="font-mono text-xs font-bold">{inv.email}</p><p className="text-xs text-slate-500">{inv.displayName} · {ROLE_LABELS[inv.role]?.bn}</p></div>
                    <button type="button" onClick={async () => { if (await confirm({ title: 'ইনভাইট বাতিল?', message: inv.email, danger: true })) await deleteStaffInvite(inv.id); }} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold">অপরিবর্তনীয় অডিট লগ ও কার্যকলাপ ইতিহাস</h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto text-xs">
            {auditLogs.length === 0 ? (
              <p className="p-10 text-center text-slate-400">এখনো কোনো অডিট লগ নেই।</p>
            ) : (
              auditLogs.map((l) => (
                <div key={l.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{l.action} · {l.entity}</p>
                    <p className="text-slate-500 mt-0.5">{l.details}</p>
                  </div>
                  <div className="text-right font-mono text-slate-400">
                    <p>{l.userName} ({l.userRole})</p>
                    <p>{formatDisplayDateTime(l.timestamp)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
