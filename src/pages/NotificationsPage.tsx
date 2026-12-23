import React, { useState } from 'react';
import { Bell, CheckCheck, AlertTriangle, XCircle, Wallet, Wrench, CalendarClock, HardDriveDownload, ArrowRight } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { formatDisplayDateTime } from '../lib/utils';
import type { NotificationItem } from '../types/amgms';

export function NotificationsPage() {
  const { notifications, unreadNotifCount, markNotificationRead, markAllNotificationsRead, setActivePage } = useAMGMS();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const list = filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const iconFor = (type: NotificationItem['type']) => {
    switch (type) {
      case 'out_of_stock': return <XCircle className="w-5 h-5 text-rose-600" />;
      case 'low_stock': return <AlertTriangle className="w-5 h-5 text-amber-600" />;
      case 'customer_due':
      case 'supplier_due':
      case 'salary_due': return <Wallet className="w-5 h-5 text-orange-600" />;
      case 'service': return <Wrench className="w-5 h-5 text-blue-600" />;
      case 'expiry': return <CalendarClock className="w-5 h-5 text-rose-500" />;
      case 'backup': return <HardDriveDownload className="w-5 h-5 text-indigo-600" />;
      default: return <Bell className="w-5 h-5 text-emerald-600" />;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">নোটিফিকেশন সেন্টার</h1>
          <p className="text-sm text-slate-500">মোট {notifications.length} টি · অপঠিত {unreadNotifCount} টি</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            <button type="button" onClick={() => setFilter('all')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${filter === 'all' ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-500'}`}>সব</button>
            <button type="button" onClick={() => setFilter('unread')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${filter === 'unread' ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-500'}`}>অপঠিত ({unreadNotifCount})</button>
          </div>
          {unreadNotifCount > 0 && (
            <button type="button" onClick={markAllNotificationsRead} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
              <CheckCheck className="w-4 h-4" /> সব পঠিত
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {list.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-slate-400">
            কোনো নোটিফিকেশন নেই।
          </div>
        ) : (
          list.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex items-start gap-3.5 transition-colors ${
                n.read
                  ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-75'
                  : 'border-blue-200 dark:border-blue-800/80 bg-blue-50/40 dark:bg-blue-950/20'
              }`}
            >
              <div className="shrink-0 mt-0.5">{iconFor(n.type)}</div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                <p className="text-[11px] text-slate-400 mt-1">{formatDisplayDateTime(n.date)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.actionPage && (
                  <button type="button" onClick={() => { markNotificationRead(n, true); setActivePage(n.actionPage!); }} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer">
                    দেখুন <ArrowRight className="w-3 h-3" />
                  </button>
                )}
                <button type="button" onClick={() => markNotificationRead(n, !n.read)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer">
                  {n.read ? 'অপঠিত' : 'পঠিত'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
