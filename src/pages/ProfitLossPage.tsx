import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Lock } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { formatBDT, isSameDay, isSameMonth, isSameYear, todayISO } from '../lib/utils';

type RangeMode = 'all' | 'daily' | 'monthly' | 'yearly' | 'custom';

export function ProfitLossPage() {
  const {
    sales,
    saleProfitSnapshots,
    purchases,
    expenses,
    services,
    salaries,
    stockMovements,
    customerPayments,
    supplierPayments,
    customers,
    permissions,
  } = useAMGMS();

  const [mode, setMode] = useState<RangeMode>('all');
  const [fromDate, setFromDate] = useState(todayISO().slice(0, 8) + '01');
  const [toDate, setToDate] = useState(todayISO());

  if (!permissions.viewProfitReport) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="mt-3 text-lg font-bold">অ্যাক্সেস সংরক্ষিত</h2>
        <p className="mt-1 text-sm text-slate-500">লাভ-ক্ষতি রিপোর্ট শুধুমাত্র Admin ও Manager দেখতে পারবেন।</p>
      </div>
    );
  }

  const inRange = (dateStr: string | undefined) => {
    if (!dateStr) return false;
    if (mode === 'all') return true;
    if (mode === 'daily') return isSameDay(dateStr);
    if (mode === 'monthly') return isSameMonth(dateStr);
    if (mode === 'yearly') return isSameYear(dateStr);
    const d = dateStr.slice(0, 10);
    return d >= fromDate && d <= toDate;
  };

  const report = useMemo(() => {
    const fSales = sales.filter((s) => inRange(s.date));
    const fSnaps = Object.values(saleProfitSnapshots).filter((sn) => inRange(sn.date));
    const fPurchases = purchases.filter((p) => inRange(p.date));
    const fExpenses = expenses.filter((e) => inRange(e.date));
    const fServices = services.filter((j) => inRange(j.date));
    const fSalaries = salaries.filter((s) => inRange(s.date));
    const fLosses = stockMovements.filter((m) => (m.type === 'damaged' || m.type === 'lost') && inRange(m.date));
    const fCustPay = customerPayments.filter((p) => p.entryType === 'payment' && inRange(p.date));
    const fSuppPay = supplierPayments.filter((p) => inRange(p.date));

    const totalPurchaseValue = fPurchases.reduce((s, p) => s + p.grandTotal, 0);
    const totalSalesGross = fSales.reduce((s, x) => s + x.subtotal, 0);
    const totalDiscount = fSales.reduce((s, x) => s + x.discountAmount, 0) + fServices.reduce((s, j) => s + j.discount, 0);
    const totalRefunds = fSales.reduce((s, x) => s + (x.refundedAmount || 0), 0);
    const netSalesRevenue = Math.max(0, totalSalesGross - fSales.reduce((s, x) => s + x.discountAmount, 0) - totalRefunds);

    // Immutable historical COGS locked at sale time
    const cogs = fSnaps.reduce((s, sn) => s + Math.max(0, sn.totalCogs - (sn.refundedCogs || 0)), 0);
    const grossProfit = netSalesRevenue - cogs;

    const totalServiceCharge =
      fServices.reduce((s, j) => s + (j.serviceCharge || 0), 0) +
      fSales.reduce((s, x) => s + (x.serviceCharge || 0) + (x.additionalCharge || 0), 0);
    const totalLaborCharge = fServices.reduce((s, j) => s + (j.laborCharge || 0), 0);
    const netServiceIncome = totalServiceCharge + totalLaborCharge - fServices.reduce((s, j) => s + j.discount, 0);

    const salaryExpenses = fExpenses.filter((e) => e.category === 'কর্মচারীর বেতন').reduce((s, e) => s + e.amount, 0);
    const transportExpenses =
      fExpenses.filter((e) => e.category === 'পরিবহন').reduce((s, e) => s + e.amount, 0) +
      fPurchases.reduce((s, p) => s + (p.transportCost || 0), 0);
    const otherExpenses = fExpenses
      .filter((e) => e.category !== 'কর্মচারীর বেতন' && e.category !== 'পরিবহন')
      .reduce((s, e) => s + e.amount, 0);
    const totalBusinessExpenses = fExpenses.reduce((s, e) => s + e.amount, 0);
    const stockLoss = fLosses.reduce((s, m) => s + (m.lossAmount || 0), 0);

    // Exact Formula: Net Profit = Gross Profit + Net Service Income - Total Business Expenses - Stock Loss
    const netProfit = grossProfit + netServiceIncome - totalBusinessExpenses - stockLoss;
    const totalLoss = stockLoss + (netProfit < 0 ? Math.abs(netProfit) : 0);

    // Separate Cash Flow (Customer Due is NOT counted as Cash Received!)
    const cashReceived =
      fSales.reduce((s, x) => s + Math.max(0, x.paidAmount - (x.refundedAmount || 0)), 0) +
      fCustPay.reduce((s, p) => s + p.paymentAmount, 0) +
      fServices.reduce((s, j) => s + (j.paidAmount || 0), 0);
    const cashOut =
      fPurchases.reduce((s, p) => s + p.paidAmount, 0) +
      fSuppPay.reduce((s, p) => s + p.amount, 0) +
      totalBusinessExpenses;
    const totalDueOutstanding =
      customers.reduce((s, c) => s + Math.max(0, c.totalDue || 0), 0) +
      services.reduce((s, j) => s + Math.max(0, j.dueAmount || 0), 0);

    // Product-wise profit breakdown using locked snapshots
    const prodMap = new Map<string, { name: string; qty: number; revenue: number; cogs: number; profit: number }>();
    fSnaps.forEach((sn) => {
      (sn.itemCosts || []).forEach((ic) => {
        const netQty = Math.max(0, ic.quantity - (ic.returnedQty || 0));
        if (netQty <= 0) return;
        const cur = prodMap.get(ic.productId) || { name: ic.productName, qty: 0, revenue: 0, cogs: 0, profit: 0 };
        const rev = netQty * ic.unitSellPrice;
        const cost = netQty * ic.unitCostAtSale;
        cur.qty += netQty;
        cur.revenue += rev;
        cur.cogs += cost;
        cur.profit += rev - cost;
        prodMap.set(ic.productId, cur);
      });
    });

    const compareChart = [
      { label: 'বিক্রয় আয়', amount: Math.round(netSalesRevenue) },
      { label: 'COGS', amount: Math.round(cogs) },
      { label: 'গ্রস লাভ', amount: Math.round(grossProfit) },
      { label: 'সার্ভিস আয়', amount: Math.round(netServiceIncome) },
      { label: 'মোট খরচ', amount: Math.round(totalBusinessExpenses + stockLoss) },
      { label: 'নেট লাভ', amount: Math.round(netProfit) },
    ];

    return {
      totalPurchaseValue,
      totalSalesGross,
      totalDiscount,
      totalRefunds,
      netSalesRevenue,
      cogs,
      grossProfit,
      totalServiceCharge,
      totalLaborCharge,
      netServiceIncome,
      salaryExpenses,
      transportExpenses,
      otherExpenses,
      totalBusinessExpenses,
      stockLoss,
      netProfit,
      totalLoss,
      cashReceived,
      cashOut,
      netCashFlow: cashReceived - cashOut,
      totalDueOutstanding,
      salaryPaidLog: fSalaries.reduce((s, x) => s + x.amount, 0),
      productProfits: Array.from(prodMap.values()).sort((a, b) => b.profit - a.profit),
      compareChart,
    };
  }, [sales, saleProfitSnapshots, purchases, expenses, services, salaries, stockMovements, customerPayments, supplierPayments, customers, mode, fromDate, toDate]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            লাভ ও ক্ষতি বিশ্লেষণ (Profit & Loss)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            পুরনো ইনভয়েসের ক্রয়মূল্য লক থাকে · ক্যাশ ফ্লো ও বকেয়া আলাদাভাবে দেখানো হয়
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            {([
              { id: 'all', label: 'সব' },
              { id: 'daily', label: 'আজ' },
              { id: 'monthly', label: 'মাসিক' },
              { id: 'yearly', label: 'বার্ষিক' },
              { id: 'custom', label: 'কাস্টম' },
            ] as const).map((t) => (
              <button key={t.id} type="button" onClick={() => setMode(t.id)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${mode === t.id ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
                {t.label}
              </button>
            ))}
          </div>
          {mode === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <span>থেকে</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
          )}
        </div>
      </div>

      {/* Headline Formula Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">Gross Profit (বিক্রয় লাভ)</p>
          <p className={`mt-1 text-2xl font-mono font-extrabold tabular-nums ${report.grossProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {formatBDT(report.grossProfit)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Net Sales ({formatBDT(report.netSalesRevenue)}) − COGS ({formatBDT(report.cogs)})</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">Net Profit (প্রকৃত লাভ)</p>
          <p className={`mt-1 text-2xl font-mono font-extrabold tabular-nums ${report.netProfit >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>
            {formatBDT(report.netProfit)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Gross + Service − Expenses − Loss</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">Cash Flow (নগদ প্রবাহ)</p>
          <p className={`mt-1 text-2xl font-mono font-extrabold tabular-nums ${report.netCashFlow >= 0 ? 'text-teal-600' : 'text-rose-600'}`}>
            {formatBDT(report.netCashFlow)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Cash In {formatBDT(report.cashReceived)} − Cash Out {formatBDT(report.cashOut)}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20 p-5">
          <p className="text-xs text-amber-700 dark:text-amber-300">অবকেয়া (লাভে নগদ ধরা হয় না)</p>
          <p className="mt-1 text-2xl font-mono font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
            {formatBDT(report.totalDueOutstanding)}
          </p>
          <p className="mt-1 text-[11px] text-amber-600/80">মোট ক্ষতি/নষ্ট স্টক: {formatBDT(report.totalLoss)}</p>
        </div>
      </div>

      {/* Detailed Ledger & Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 text-sm">
          <h2 className="text-base font-bold mb-3">বিস্তারিত আর্থিক সারাংশ</h2>
          {[
            ['মোট ক্রয়মূল্য (Purchase)', report.totalPurchaseValue],
            ['মোট বিক্রয়মূল্য (Gross Sales)', report.totalSalesGross],
            ['মোট বিক্রয় ডিসকাউন্ট', -report.totalDiscount],
            ['মোট রিটার্ন/রিফান্ড', -report.totalRefunds],
            ['বিক্রীত পণ্যের ক্রয়মূল্য (COGS)', report.cogs],
            ['মোট সার্ভিস চার্জ', report.totalServiceCharge],
            ['মোট লেবার চার্জ', report.totalLaborCharge],
            ['কর্মচারীর বেতন খরচ', report.salaryExpenses],
            ['পরিবহন খরচ', report.transportExpenses],
            ['অন্যান্য ব্যবসায়িক খরচ', report.otherExpenses],
            ['নষ্ট / হারানো পণ্যের ক্ষতি', report.stockLoss],
            ['মোট Cash Received', report.cashReceived],
            ['মোট Customer Due', report.totalDueOutstanding],
          ].map(([label, val]) => (
            <div key={String(label)} className="flex justify-between py-1.5 border-b border-dashed border-slate-100 dark:border-slate-800 last:border-0">
              <span className="text-slate-600 dark:text-slate-300">{label}</span>
              <span className="font-mono font-bold tabular-nums">{formatBDT(Number(val))}</span>
            </div>
          ))}
        </div>

        <div className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-base font-bold mb-4">লাভ-ক্ষতি তুলনামূলক চার্ট</h2>
          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.compareChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip formatter={(value) => formatBDT(Number(value || 0))} />
                <Bar dataKey="amount" fill="#2563eb" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Product-wise Profit */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-bold">পণ্যভিত্তিক লাভের হিসাব (লককৃত ঐতিহাসিক ক্রয়মূল্য অনুযায়ী)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-3 px-4 font-semibold">পণ্য</th>
                <th className="py-3 px-3 font-semibold text-right">বিক্রয় পরিমাণ</th>
                <th className="py-3 px-3 font-semibold text-right">বিক্রয় আয়</th>
                <th className="py-3 px-3 font-semibold text-right">ক্রয়মূল্য (COGS)</th>
                <th className="py-3 px-4 font-semibold text-right">মোট লাভ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {report.productProfits.length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400">এই সময়ে কোনো বিক্রয় স্ন্যাপশট নেই।</td></tr>
              ) : (
                report.productProfits.map((pp) => (
                  <tr key={pp.name}>
                    <td className="py-2.5 px-4 font-semibold">{pp.name}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{pp.qty}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatBDT(pp.revenue)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600">{formatBDT(pp.cogs)}</td>
                    <td className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums ${pp.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{formatBDT(pp.profit)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
