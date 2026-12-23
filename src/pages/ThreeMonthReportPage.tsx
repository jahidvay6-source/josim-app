import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CalendarRange,
  ShoppingCart,
  ShoppingBag,
  Wrench,
  Receipt,
  TrendingUp,
  Wallet,
  Boxes,
  Trash2,
  Download,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import {
  exportRowsToCSV,
  formatBDT,
  formatDisplayDate,
  formatDisplayDateTime,
  formatNumber,
  getCutoffDateISO,
  isOlderThanDays,
  isSameMonth,
  isWithinLastDays,
} from '../lib/utils';

type TabId = 'sales' | 'purchases' | 'services' | 'expenses' | 'payments' | 'stock';

export function ThreeMonthReportPage() {
  const {
    sales,
    saleProfitSnapshots,
    purchases,
    services,
    expenses,
    customerPayments,
    supplierPayments,
    stockMovements,
    salaries,
    attendance,
    permissions,
    isRealAdmin,
    purgeOldRecords,
    setActiveReceipt,
  } = useAMGMS();
  const { toast, confirm } = useToast();

  const [tab, setTab] = useState<TabId>('sales');
  const [purging, setPurging] = useState(false);

  const rangeStart = getCutoffDateISO(90);
  const rangeEnd = getCutoffDateISO(0);

  // Filter strictly to the last 90 days (3 months)
  const data = useMemo(() => {
    const s90 = sales.filter((x) => isWithinLastDays(x.date, 90));
    const p90 = purchases.filter((x) => isWithinLastDays(x.date, 90));
    const j90 = services.filter((x) => isWithinLastDays(x.date, 90));
    const e90 = expenses.filter((x) => isWithinLastDays(x.date, 90));
    const cp90 = customerPayments.filter((x) => isWithinLastDays(x.date, 90));
    const sp90 = supplierPayments.filter((x) => isWithinLastDays(x.date, 90));
    const m90 = stockMovements.filter((x) => isWithinLastDays(x.date, 90));
    const sal90 = salaries.filter((x) => isWithinLastDays(x.date, 90));
    const snap90 = Object.values(saleProfitSnapshots).filter((x) => isWithinLastDays(x.date, 90));

    const olderCount =
      sales.filter((x) => isOlderThanDays(x.date, 90)).length +
      purchases.filter((x) => isOlderThanDays(x.date, 90)).length +
      services.filter((x) => isOlderThanDays(x.date, 90)).length +
      expenses.filter((x) => isOlderThanDays(x.date, 90)).length +
      customerPayments.filter((x) => isOlderThanDays(x.date, 90)).length +
      supplierPayments.filter((x) => isOlderThanDays(x.date, 90)).length +
      stockMovements.filter((x) => isOlderThanDays(x.date, 90)).length +
      salaries.filter((x) => isOlderThanDays(x.date, 90)).length +
      attendance.filter((x) => isOlderThanDays(x.date, 90)).length;

    const totalSales = s90.reduce((s, x) => s + ((Number(x.grandTotal) || 0) - (Number(x.refundedAmount) || 0)), 0);
    const totalPurchase = p90.reduce((s, x) => s + (Number(x.grandTotal) || 0), 0);
    const totalService = j90.reduce((s, x) => s + (Number(x.serviceCharge) || 0) + (Number(x.laborCharge) || 0), 0) +
      s90.reduce((s, x) => s + (Number(x.serviceCharge) || 0) + (Number(x.additionalCharge) || 0), 0);
    const totalExpense = e90.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    const totalDueCollected = cp90
      .filter((x) => x.entryType === 'payment')
      .reduce((s, x) => s + (Number(x.paymentAmount) || 0), 0);
    const totalSalaryPaid = sal90.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    const grossProfit = snap90.reduce((s, x) => s + (Number(x.grossProfit) || 0), 0);
    const stockLoss = m90
      .filter((m) => m.type === 'damaged' || m.type === 'lost')
      .reduce((s, m) => s + (Number(m.lossAmount) || 0), 0);
    const netProfit = grossProfit + totalService - totalExpense - stockLoss;
    const totalCashIn =
      s90.reduce((s, x) => s + Math.max(0, (Number(x.paidAmount) || 0) - (Number(x.refundedAmount) || 0)), 0) +
      totalDueCollected +
      j90.reduce((s, x) => s + (Number(x.paidAmount) || 0), 0);
    const totalCashOut =
      p90.reduce((s, x) => s + (Number(x.paidAmount) || 0), 0) +
      sp90.reduce((s, x) => s + (Number(x.amount) || 0), 0) +
      totalExpense;

    return {
      s90,
      p90,
      j90,
      e90,
      cp90,
      m90,
      olderCount,
      totalSales,
      totalPurchase,
      totalService,
      totalExpense,
      totalDueCollected,
      totalSalaryPaid,
      netProfit,
      stockLoss,
      totalCashIn,
      totalCashOut,
    };
  }, [sales, saleProfitSnapshots, purchases, services, expenses, customerPayments, supplierPayments, stockMovements, salaries, attendance]);

  // 3-Month comparison bar chart (last 3 calendar months)
  const monthlyChart = useMemo(() => {
    const now = new Date();
    const out: Array<{ label: string; sales: number; purchase: number; expense: number; service: number }> = [];
    for (let i = 2; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });
      const sAmt = data.s90
        .filter((x) => isSameMonth(x.date, key))
        .reduce((a, b) => a + (Number(b.grandTotal) || 0) - (Number(b.refundedAmount) || 0), 0);
      const pAmt = data.p90
        .filter((x) => isSameMonth(x.date, key))
        .reduce((a, b) => a + (Number(b.grandTotal) || 0), 0);
      const eAmt = data.e90
        .filter((x) => isSameMonth(x.date, key))
        .reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const jAmt = data.j90
        .filter((x) => isSameMonth(x.date, key))
        .reduce((a, b) => a + (Number(b.totalBill) || 0), 0);
      out.push({ label, sales: sAmt, purchase: pAmt, expense: eAmt, service: jAmt });
    }
    return out;
  }, [data]);

  const handleManualPurge = async () => {
    const ok = await confirm({
      title: '৩ মাসের আগের পুরোনো হিসাব মুছবেন?',
      message: '৯০ দিনের আগের সকল পুরোনো বিক্রয়, ক্রয়, সার্ভিসিং, খরচ ও স্টক লগ স্থায়ীভাবে ডিলিট হয়ে যাবে। কাস্টমার, পণ্য ও বর্তমান বকেয়া অক্ষত থাকবে।',
      danger: true,
    });
    if (!ok) return;
    setPurging(true);
    try {
      await purgeOldRecords(true);
    } finally {
      setPurging(false);
    }
  };

  const handleExportCSV = () => {
    const rows = data.s90.map((s) => [
      s.invoiceNumber,
      formatDisplayDate(s.date),
      s.customerName,
      s.grandTotal,
      s.paidAmount,
      s.dueAmount,
      s.paymentMethod,
    ]);
    exportRowsToCSV(
      `AMGMS_3Month_Sales_${rangeEnd}.csv`,
      ['Invoice', 'Date', 'Customer', 'Total', 'Paid', 'Due', 'Method'],
      rows
    );
    toast('৩ মাসের বিক্রয় রিপোর্ট ডাউনলোড হয়েছে।', 'success');
  };

  const tabs: Array<{ id: TabId; label: string; count: number; show: boolean }> = [
    { id: 'sales', label: 'বিক্রয়', count: data.s90.length, show: true },
    { id: 'services', label: 'সার্ভিসিং', count: data.j90.length, show: true },
    { id: 'purchases', label: 'ক্রয়', count: data.p90.length, show: permissions.managePurchases },
    { id: 'expenses', label: 'খরচ', count: data.e90.length, show: permissions.manageExpenses },
    { id: 'payments', label: 'পেমেন্ট জমা', count: data.cp90.length, show: true },
    { id: 'stock', label: 'স্টক লগ', count: data.m90.length, show: true },
  ];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-5 sm:p-6 text-white shadow-xl shadow-indigo-900/20">
        <div className="pointer-events-none absolute -top-20 -right-12 w-64 h-64 rounded-full bg-amber-300/20 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold bg-white/15 backdrop-blur-md border border-white/20 px-3 py-1 rounded-xl">
              <CalendarRange className="w-3.5 h-3.5 text-amber-300" />
              <span className="font-mono">{rangeStart} → {rangeEnd}</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              সম্পূর্ণ ৩ মাসের হিসাব (৯০ দিন)
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100 max-w-2xl">
              ড্যাশবোর্ডে সর্বোচ্চ ১ মাসের হিসাব দেখানো হয় এবং এখানে বিগত ৩ মাসের সকল লেনদেন সংরক্ষিত থাকে। ৩ মাসের (৯০ দিনের) আগের পুরোনো হিসাব স্বয়ংক্রিয়ভাবে সিস্টেম থেকে মুছে ফেলা হয়।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 text-xs font-bold cursor-pointer"
            >
              <Download className="w-4 h-4" /> CSV ডাউনলোড
            </button>
            {isRealAdmin && (
              <button
                type="button"
                disabled={purging}
                onClick={handleManualPurge}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-60"
              >
                {purging ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                পুরোনো ডেটা পরিষ্কার ({data.olderCount})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Auto-Cleanup Policy Info Strip */}
      <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/80 dark:bg-emerald-950/25 px-4 py-3 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-200">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
        <p className="font-medium">
          অটো-ক্লিনআপ সক্রিয়: ৩ মাসের আগের পুরোনো বিক্রয়, ক্রয়, সার্ভিসিং, খরচ ও স্টক লগ অ্যাডমিন লগইন করলে স্বয়ংক্রিয়ভাবে স্থায়ীভাবে ডিলিট হয়ে যায়।{' '}
          <strong>পণ্য, কাস্টমার ও বর্তমান বকেয়া ব্যালেন্স কখনো ডিলিট হয় না।</strong>
        </p>
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-blue-200/70 dark:border-blue-900/50 bg-gradient-to-br from-blue-50 via-white to-indigo-50/60 dark:from-blue-950/35 dark:via-slate-900 dark:to-indigo-950/25 p-4">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <p className="mt-2.5 text-xl font-extrabold font-mono tabular-nums text-blue-700 dark:text-blue-300">
            {formatBDT(data.totalSales)}
          </p>
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">৩ মাসের মোট বিক্রয়</p>
          <p className="text-[11px] text-slate-500">{formatNumber(data.s90.length)} টি ইনভয়েস</p>
        </div>

        <div className="rounded-2xl border border-amber-200/70 dark:border-amber-900/50 bg-gradient-to-br from-amber-50 via-white to-orange-50/60 dark:from-amber-950/35 dark:via-slate-900 dark:to-orange-950/25 p-4">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center">
            <Wrench className="w-4 h-4" />
          </div>
          <p className="mt-2.5 text-xl font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-300">
            {formatBDT(data.totalService)}
          </p>
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">৩ মাসের সার্ভিস আয়</p>
          <p className="text-[11px] text-slate-500">{formatNumber(data.j90.length)} টি জব কার্ড</p>
        </div>

        {permissions.managePurchases && (
          <div className="rounded-2xl border border-sky-200/70 dark:border-sky-900/50 bg-gradient-to-br from-sky-50 via-white to-cyan-50/60 dark:from-sky-950/35 dark:via-slate-900 dark:to-cyan-950/25 p-4">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <p className="mt-2.5 text-xl font-extrabold font-mono tabular-nums text-sky-700 dark:text-sky-300">
              {formatBDT(data.totalPurchase)}
            </p>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">৩ মাসের মোট ক্রয়</p>
            <p className="text-[11px] text-slate-500">{formatNumber(data.p90.length)} টি ক্রয় বিল</p>
          </div>
        )}

        {permissions.viewProfitReport && (
          <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50 via-white to-teal-50/60 dark:from-emerald-950/35 dark:via-slate-900 dark:to-teal-950/25 p-4">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
            <p className={`mt-2.5 text-xl font-extrabold font-mono tabular-nums ${data.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600'}`}>
              {formatBDT(data.netProfit)}
            </p>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">৩ মাসের নেট লাভ/ক্ষতি</p>
            <p className="text-[11px] text-slate-500">ক্যাশ ইন {formatBDT(data.totalCashIn)}</p>
          </div>
        )}

        {permissions.manageExpenses && (
          <div className="rounded-2xl border border-rose-200/70 dark:border-rose-900/50 bg-gradient-to-br from-rose-50 via-white to-pink-50/60 dark:from-rose-950/35 dark:via-slate-900 dark:to-pink-950/25 p-4">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <p className="mt-2.5 text-xl font-extrabold font-mono tabular-nums text-rose-700 dark:text-rose-300">
              {formatBDT(data.totalExpense)}
            </p>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">৩ মাসের মোট খরচ</p>
            <p className="text-[11px] text-slate-500">বেতন পরিশোধ {formatBDT(data.totalSalaryPaid)}</p>
          </div>
        )}

        <div className="rounded-2xl border border-teal-200/70 dark:border-teal-900/50 bg-gradient-to-br from-teal-50 via-white to-cyan-50/60 dark:from-teal-950/35 dark:via-slate-900 dark:to-cyan-950/25 p-4">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white flex items-center justify-center">
            <Wallet className="w-4 h-4" />
          </div>
          <p className="mt-2.5 text-xl font-extrabold font-mono tabular-nums text-teal-700 dark:text-teal-300">
            {formatBDT(data.totalDueCollected)}
          </p>
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">বকেয়া আদায় (৩ মাস)</p>
          <p className="text-[11px] text-slate-500">{formatNumber(data.cp90.length)} টি জমা রসিদ</p>
        </div>

        <div className="rounded-2xl border border-violet-200/70 dark:border-violet-900/50 bg-gradient-to-br from-violet-50 via-white to-purple-50/60 dark:from-violet-950/35 dark:via-slate-900 dark:to-purple-950/25 p-4">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center">
            <Boxes className="w-4 h-4" />
          </div>
          <p className="mt-2.5 text-xl font-extrabold font-mono tabular-nums text-violet-700 dark:text-violet-300">
            {formatNumber(data.m90.length)}
          </p>
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">স্টক মুভমেন্ট লগ</p>
          <p className="text-[11px] text-slate-500">ড্যামেজ/হারানো ক্ষতি {formatBDT(data.stockLoss)}</p>
        </div>
      </div>

      {/* 3-Month Comparison Chart */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white mb-1">
          গত ৩ মাসের তুলনামূলক চিত্র
        </h2>
        <p className="text-xs text-slate-500 mb-4">মাসভিত্তিক বিক্রয়, সার্ভিসিং, ক্রয় ও খরচের গ্রাফ</p>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyChart}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
              <Tooltip formatter={(v) => formatBDT(Number(v || 0))} />
              <Legend />
              <Bar dataKey="sales" name="বিক্রয়" fill="#2563eb" radius={[6, 6, 0, 0]} />
              <Bar dataKey="service" name="সার্ভিসিং" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              {permissions.managePurchases && (
                <Bar dataKey="purchase" name="ক্রয়" fill="#06b6d4" radius={[6, 6, 0, 0]} />
              )}
              {permissions.manageExpenses && (
                <Bar dataKey="expense" name="খরচ" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detailed Tabs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
          {tabs.filter((t) => t.show).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap transition-all ${
                tab === t.id
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {tab === 'sales' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4">ইনভয়েস</th>
                  <th className="py-3 px-3">কাস্টমার</th>
                  <th className="py-3 px-3">তারিখ</th>
                  <th className="py-3 px-3 text-right">মোট</th>
                  <th className="py-3 px-3 text-right">জমা</th>
                  <th className="py-3 px-3 text-right">বাকি</th>
                  <th className="py-3 px-4 text-right">রসিদ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.s90.length === 0 ? (
                  <tr><td colSpan={7} className="py-10 text-center text-slate-400">গত ৩ মাসে কোনো বিক্রয় নেই।</td></tr>
                ) : (
                  data.s90.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-mono font-bold">{s.invoiceNumber}</td>
                      <td className="py-2.5 px-3">{s.customerName}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatDisplayDateTime(s.date)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">{formatBDT(s.grandTotal)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600">{formatBDT(s.paidAmount)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-rose-600 font-bold">{formatBDT(s.dueAmount)}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveReceipt({
                              kind: 'sale',
                              title: 'বিক্রয় ইনভয়েস',
                              number: s.invoiceNumber,
                              date: s.date,
                              partyLabel: 'কাস্টমার',
                              partyName: s.customerName,
                              partyPhone: s.customerPhone,
                              items: (s.items || []).map((i) => ({ name: i.productName, qty: i.quantity, unitPrice: i.unitPrice, total: i.total })),
                              subtotal: s.subtotal,
                              discount: s.discountAmount,
                              serviceCharge: s.serviceCharge,
                              additionalCharge: s.additionalCharge,
                              grandTotal: s.grandTotal,
                              paidAmount: s.paidAmount,
                              dueAmount: s.dueAmount,
                              paymentMethod: s.paymentMethod,
                            })
                          }
                          className="text-blue-600 font-bold cursor-pointer"
                        >
                          দেখুন
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'services' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4">জব কার্ড</th>
                  <th className="py-3 px-3">কাস্টমার / বাইক</th>
                  <th className="py-3 px-3">তারিখ</th>
                  <th className="py-3 px-3 text-right">বিল</th>
                  <th className="py-3 px-3 text-right">জমা</th>
                  <th className="py-3 px-4 text-right">বাকি</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.j90.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">গত ৩ মাসে কোনো সার্ভিসিং রেকর্ড নেই।</td></tr>
                ) : (
                  data.j90.map((j) => (
                    <tr key={j.id}>
                      <td className="py-2.5 px-4 font-mono font-bold">{j.jobCardNumber}</td>
                      <td className="py-2.5 px-3">{j.customerName} · {j.bikeBrand} {j.bikeModel}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatDisplayDateTime(j.date)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">{formatBDT(j.totalBill)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600">{formatBDT(j.paidAmount)}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-rose-600 font-bold">{formatBDT(j.dueAmount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'purchases' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4">ইনভয়েস</th>
                  <th className="py-3 px-3">সাপ্লায়ার</th>
                  <th className="py-3 px-3">তারিখ</th>
                  <th className="py-3 px-3 text-right">মোট</th>
                  <th className="py-3 px-4 text-right">বাকি</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.p90.length === 0 ? (
                  <tr><td colSpan={5} className="py-10 text-center text-slate-400">গত ৩ মাসে কোনো ক্রয় রেকর্ড নেই।</td></tr>
                ) : (
                  data.p90.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono font-bold">{p.invoiceNumber}</td>
                      <td className="py-2.5 px-3">{p.supplierName}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatDisplayDateTime(p.date)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">{formatBDT(p.grandTotal)}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-rose-600">{formatBDT(p.dueAmount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'expenses' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4">খরচের নাম</th>
                  <th className="py-3 px-3">ক্যাটাগরি</th>
                  <th className="py-3 px-3">তারিখ</th>
                  <th className="py-3 px-4 text-right">পরিমাণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.e90.length === 0 ? (
                  <tr><td colSpan={4} className="py-10 text-center text-slate-400">গত ৩ মাসে কোনো খরচ রেকর্ড নেই।</td></tr>
                ) : (
                  data.e90.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 px-4 font-semibold">{e.name}</td>
                      <td className="py-2.5 px-3 text-slate-500">{e.category}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatDisplayDate(e.date)}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-600">{formatBDT(e.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'payments' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4">রসিদ</th>
                  <th className="py-3 px-3">কাস্টমার</th>
                  <th className="py-3 px-3">তারিখ</th>
                  <th className="py-3 px-3 text-right">জমা</th>
                  <th className="py-3 px-4 text-right">অবশিষ্ট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.cp90.length === 0 ? (
                  <tr><td colSpan={5} className="py-10 text-center text-slate-400">গত ৩ মাসে কোনো পেমেন্ট জমা নেই।</td></tr>
                ) : (
                  data.cp90.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono font-bold">{p.receiptNumber}</td>
                      <td className="py-2.5 px-3">{p.customerName}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatDisplayDateTime(p.date)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600 font-bold">{formatBDT(p.paymentAmount)}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-rose-600">{formatBDT(p.remainingDue)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'stock' && (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4">পণ্য</th>
                  <th className="py-3 px-3">ধরন</th>
                  <th className="py-3 px-3">কারণ</th>
                  <th className="py-3 px-3">তারিখ</th>
                  <th className="py-3 px-4 text-right">পরিবর্তন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.m90.length === 0 ? (
                  <tr><td colSpan={5} className="py-10 text-center text-slate-400">গত ৩ মাসে কোনো স্টক লগ নেই।</td></tr>
                ) : (
                  data.m90.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-4 font-semibold">{m.productName}</td>
                      <td className="py-2.5 px-3 uppercase font-mono text-[11px]">{m.type}</td>
                      <td className="py-2.5 px-3 text-slate-500">{m.reason}</td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatDisplayDateTime(m.date)}</td>
                      <td className={`py-2.5 px-4 text-right font-mono font-bold ${m.quantityChange >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
