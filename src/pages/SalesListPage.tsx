import React, { useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  Receipt,
  Users,
  ClipboardList,
  ShoppingCart,
  Wallet,
  ChevronDown,
  ChevronUp,
  Download,
  Calendar,
  Package,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import type { Sale } from '../types/amgms';
import {
  exportRowsToCSV,
  formatBDT,
  formatDisplayDate,
  formatDisplayDateTime,
  formatNumber,
  isWithinLastDays,
} from '../lib/utils';
import { SalesReturnModal } from '../components/SalesReturnModal';

type RangeKey = '7d' | '30d' | '90d';
type ViewMode = 'bills' | 'customers';
type StatusFilter = 'all' | 'due' | 'paid' | 'returned';

interface CustomerGroup {
  key: string;
  customerId?: string;
  name: string;
  phone: string;
  billCount: number;
  grossTotal: number;
  refundedTotal: number;
  netTotal: number;
  paidTotal: number;
  dueTotal: number;
  lastDate: string;
  sales: Sale[];
}

export function SalesListPage() {
  const { sales, permissions, setActiveReceipt, setActivePage } = useAMGMS();
  const { toast } = useToast();

  // Default built-in range is 1 week (7 days), switchable up to 3 months (90 days)
  const [range, setRange] = useState<RangeKey>('7d');
  const [viewMode, setViewMode] = useState<ViewMode>('bills');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [expandedCustomer, setExpandedCustomer] = useState<string | null>(null);
  const [returnTarget, setReturnTarget] = useState<Sale | null>(null);

  const rangeDays = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const rangeLabel = range === '7d' ? 'গত ১ সপ্তাহ (৭ দিন)' : range === '30d' ? 'গত ১ মাস (৩০ দিন)' : 'গত ৩ মাস (৯০ দিন)';
  const canReturn = permissions.viewProfitReport; // matches Firestore Manager/Admin rule for updating sales

  // Strictly scoped to selected range (max 90 days)
  const rangeSales = useMemo(() => {
    return sales
      .filter((s) => isWithinLastDays(s.date, rangeDays))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [sales, rangeDays]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rangeSales.filter((s) => {
      if (statusFilter === 'due' && (Number(s.dueAmount) || 0) <= 0) return false;
      if (statusFilter === 'paid' && (Number(s.dueAmount) || 0) > 0) return false;
      if (statusFilter === 'returned' && (Number(s.refundedAmount) || 0) <= 0) return false;
      if (!q) return true;
      const itemMatch = (s.items || []).some((it) => (it.productName || '').toLowerCase().includes(q));
      return (
        itemMatch ||
        [s.invoiceNumber, s.customerName, s.customerPhone, s.paymentMethod]
          .filter(Boolean)
          .some((x) => String(x).toLowerCase().includes(q))
      );
    });
  }, [rangeSales, statusFilter, search]);

  // Group ALL customers who bought products in the selected period
  const customerGroups = useMemo<CustomerGroup[]>(() => {
    const map = new Map<string, CustomerGroup>();
    filteredSales.forEach((s) => {
      const key =
        s.customerId ||
        (s.customerPhone ? `ph_${s.customerPhone.replace(/\D/g, '')}` : `nm_${(s.customerName || 'Walk-in').trim().toLowerCase()}`);
      const existing = map.get(key);
      const gross = Number(s.grandTotal) || 0;
      const ref = Number(s.refundedAmount) || 0;
      const paid = Number(s.paidAmount) || 0;
      const due = Number(s.dueAmount) || 0;
      if (existing) {
        existing.billCount += 1;
        existing.grossTotal += gross;
        existing.refundedTotal += ref;
        existing.netTotal += Math.max(0, gross - ref);
        existing.paidTotal += paid;
        existing.dueTotal += due;
        if (s.date > existing.lastDate) existing.lastDate = s.date;
        existing.sales.push(s);
      } else {
        map.set(key, {
          key,
          customerId: s.customerId,
          name: s.customerName || 'Walk-in Customer',
          phone: s.customerPhone || '',
          billCount: 1,
          grossTotal: gross,
          refundedTotal: ref,
          netTotal: Math.max(0, gross - ref),
          paidTotal: paid,
          dueTotal: due,
          lastDate: s.date,
          sales: [s],
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.lastDate.localeCompare(a.lastDate));
  }, [filteredSales]);

  // KPI summary for the selected period
  const summary = useMemo(() => {
    const gross = rangeSales.reduce((a, s) => a + (Number(s.grandTotal) || 0), 0);
    const refunded = rangeSales.reduce((a, s) => a + (Number(s.refundedAmount) || 0), 0);
    const net = Math.max(0, gross - refunded);
    const paid = rangeSales.reduce((a, s) => a + (Number(s.paidAmount) || 0), 0);
    const due = rangeSales.reduce((a, s) => a + (Number(s.dueAmount) || 0), 0);
    const uniqueCustomers = new Set(
      rangeSales.map((s) => s.customerId || s.customerPhone || s.customerName || s.id)
    ).size;
    return { gross, refunded, net, paid, due, count: rangeSales.length, uniqueCustomers };
  }, [rangeSales]);

  const openReceipt = (s: Sale) => {
    setActiveReceipt({
      kind: 'sale',
      title: s.saleType === 'wholesale' ? 'পাইকারি বিক্রয় ইনভয়েস' : 'বিক্রয় ইনভয়েস',
      number: s.invoiceNumber,
      date: s.date,
      partyLabel: 'কাস্টমার',
      partyName: s.customerName,
      partyPhone: s.customerPhone,
      partyWhatsapp: s.customerWhatsapp,
      partyAddress: s.customerAddress,
      items: (s.items || []).map((i) => ({
        name: i.productName,
        qty: i.quantity,
        unitPrice: i.unitPrice,
        total: i.total,
        extra: i.returnedQty ? `ফেরত: ${i.returnedQty}` : undefined,
      })),
      subtotal: s.subtotal,
      discount: s.discountAmount,
      serviceCharge: s.serviceCharge,
      additionalCharge: s.additionalCharge,
      grandTotal: s.grandTotal,
      paidAmount: s.paidAmount,
      dueAmount: s.dueAmount,
      paymentMethod: s.paymentMethod,
      note:
        s.refundedAmount > 0
          ? `${s.note ? s.note + ' · ' : ''}ফেরত মাইনাস: ${formatBDT(s.refundedAmount)}`
          : s.note,
    });
  };

  const handleExport = () => {
    const rows = filteredSales.map((s) => [
      s.invoiceNumber,
      formatDisplayDate(s.date),
      s.customerName,
      s.customerPhone || '',
      (s.items || []).map((i) => `${i.productName}×${i.quantity}${i.returnedQty ? `(-${i.returnedQty})` : ''}`).join('; '),
      s.grandTotal,
      s.refundedAmount || 0,
      Math.max(0, s.grandTotal - (s.refundedAmount || 0)),
      s.paidAmount,
      s.dueAmount,
    ]);
    exportRowsToCSV(
      `AMGMS_SalesList_${range}.csv`,
      ['Invoice', 'Date', 'Customer', 'Phone', 'Items', 'Bill', 'Returned', 'Net Bill', 'Paid', 'Due'],
      rows
    );
    toast('বেচাকেনা লিস্ট CSV ডাউনলোড হয়েছে।', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Colorful Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-teal-500 p-5 sm:p-6 text-white shadow-xl shadow-blue-900/15">
        <div className="pointer-events-none absolute -top-16 -right-10 w-52 h-52 rounded-full bg-amber-300/20 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/18 border border-white/25 px-3 py-1 rounded-xl">
              <Calendar className="w-3.5 h-3.5 text-amber-300" />
              {rangeLabel}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              বেচাকেনা লিস্ট ও পণ্য ফেরত
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 max-w-2xl">
              সকল কাস্টমারের বিক্রয়ের তালিকা। বিল্ট-ইনভাবে গত ১ সপ্তাহ দেখায় — চাইলে ১ মাস বা ৩ মাস পর্যন্ত দেখে যেকোনো পণ্যের ফেরত ও মাইনাস মূল্য হিসাব করতে পারবেন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('sales')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-md cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" /> নতুন বিক্রয়
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 text-xs font-bold cursor-pointer"
            >
              <Download className="w-4 h-4" /> CSV
            </button>
          </div>
        </div>
      </div>

      {/* Built-in Range Switcher (1 Week default / 1 Month / 3 Months) */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-sm">
        {([
          { id: '7d', label: '১ সপ্তাহ (৭ দিন)' },
          { id: '30d', label: '১ মাস (৩০ দিন)' },
          { id: '90d', label: '৩ মাস (৯০ দিন)' },
        ] as const).map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setRange(r.id)}
            className={`py-2.5 px-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
              range === r.id
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/50 bg-gradient-to-br from-blue-50 to-white dark:from-blue-950/35 dark:to-slate-900 p-3.5">
          <p className="text-[11px] font-bold text-blue-700 dark:text-blue-300">নেট বিক্রয়</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-extrabold text-blue-800 dark:text-blue-200 tabular-nums">
            {formatBDT(summary.net)}
          </p>
          <p className="text-[11px] text-slate-500">{formatNumber(summary.count)} টি বিল</p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/35 dark:to-slate-900 p-3.5">
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">মোট পরিশোধিত</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {formatBDT(summary.paid)}
          </p>
          <p className="text-[11px] text-slate-500">ক্যাশ / ডিজিটাল</p>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-gradient-to-br from-rose-50 to-white dark:from-rose-950/35 dark:to-slate-900 p-3.5">
          <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300">মোট বকেয়া</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
            {formatBDT(summary.due)}
          </p>
          <p className="text-[11px] text-slate-500">এই সময়ের বাকি</p>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/35 dark:to-slate-900 p-3.5">
          <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">মোট ফেরত মাইনাস</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
            {formatBDT(summary.refunded)}
          </p>
          <p className="text-[11px] text-slate-500">রিটার্ন সমন্বয়</p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-violet-200/80 dark:border-violet-900/50 bg-gradient-to-br from-violet-50 to-white dark:from-violet-950/35 dark:to-slate-900 p-3.5">
          <p className="text-[11px] font-bold text-violet-700 dark:text-violet-300">মোট কাস্টমার</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-extrabold text-violet-700 dark:text-violet-300 tabular-nums">
            {formatNumber(summary.uniqueCustomers)} জন
          </p>
          <p className="text-[11px] text-slate-500">পণ্য কিনেছেন</p>
        </div>
      </div>

      {/* Search, View Switch & Status Filter */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="কাস্টমারের নাম, ফোন, ইনভয়েস বা পণ্যের নাম লিখুন..."
              className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/35"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('bills')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'bills'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" /> বিল লিস্ট ({filteredSales.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('customers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'customers'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> কাস্টমার ({customerGroups.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {([
            { id: 'all', label: 'সব বিল' },
            { id: 'due', label: 'বকেয়া আছে' },
            { id: 'paid', label: 'পরিশোধিত' },
            { id: 'returned', label: 'ফেরত হয়েছে' },
          ] as const).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* BILL LIST VIEW */}
      {viewMode === 'bills' ? (
        filteredSales.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-14 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-500">
              {rangeLabel}-এর মধ্যে কোনো বেচাকেনা পাওয়া যায়নি।
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSales.map((s) => {
              const netBill = Math.max(0, (Number(s.grandTotal) || 0) - (Number(s.refundedAmount) || 0));
              const hasReturnable = (s.items || []).some((i) => (Number(i.quantity) || 0) > (Number(i.returnedQty) || 0));
              return (
                <div
                  key={s.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm hover:border-blue-300 dark:hover:border-blue-800 transition-colors space-y-3"
                >
                  {/* Top row: Customer & Date */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                          {s.customerName || 'Walk-in Customer'}
                        </h3>
                        {s.refundedAmount > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            {s.status === 'refunded' ? 'সম্পূর্ণ ফেরত' : 'আংশিক ফেরত'}
                          </span>
                        )}
                        {s.dueAmount > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                            বকেয়া
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        {s.customerPhone ? `${s.customerPhone} · ` : ''}
                        {s.invoiceNumber} · {formatDisplayDateTime(s.date)} · {s.paymentMethod}
                      </p>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">
                        {formatBDT(netBill)}
                      </p>
                      {s.refundedAmount > 0 && (
                        <p className="text-[11px] font-bold text-rose-600">
                          মাইনাস: -{formatBDT(s.refundedAmount)} (আসল {formatBDT(s.grandTotal)})
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Items breakdown */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5 space-y-1">
                    {(s.items || []).map((item, idx) => (
                      <div key={`${item.productId}_${idx}`} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-200">
                          <Package className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <span className="truncate font-semibold">{item.productName}</span>
                          <span className="font-mono text-slate-500 shrink-0">×{item.quantity}</span>
                          {(item.returnedQty || 0) > 0 && (
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-600 shrink-0">
                              ফেরত: {item.returnedQty}
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-100 shrink-0">
                          {formatBDT(item.total)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Recent return log history (if any) */}
                  {s.returnHistory && s.returnHistory.length > 0 && (
                    <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2 space-y-1">
                      {s.returnHistory.map((ret) => (
                        <p key={ret.id} className="text-[11px] text-amber-900 dark:text-amber-200">
                          <span className="font-bold">ফেরত ({formatDisplayDate(ret.date)}):</span>{' '}
                          {ret.items.map((x) => `${x.productName}×${x.qty}`).join(', ')} — মাইনাস{' '}
                          <span className="font-mono font-bold">-{formatBDT(ret.actualRefundAmount)}</span>
                          {ret.isCustomAmount ? ` (কাস্টম, আসল ${formatBDT(ret.autoRefundAmount)})` : ''}
                          {ret.dueReduced > 0 ? ` · বকেয়া↓ ${formatBDT(ret.dueReduced)}` : ''}
                          {ret.cashRefunded > 0 ? ` · নগদ ফেরত ${formatBDT(ret.cashRefunded)}` : ''}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Footer amounts + Action buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                      <span className="text-emerald-600 font-bold">
                        জমা: {formatBDT(s.paidAmount)}
                      </span>
                      <span className={`font-bold ${s.dueAmount > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        বাকি: {formatBDT(s.dueAmount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openReceipt(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-950/80 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" /> রসিদ
                      </button>
                      {canReturn && hasReturnable && (
                        <button
                          type="button"
                          onClick={() => setReturnTarget(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> ফেরত নিন
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* CUSTOMER-GROUPED LIST VIEW */
        customerGroups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-14 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-500">
              {rangeLabel}-এর মধ্যে কোনো কাস্টমার পাওয়া যায়নি।
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {customerGroups.map((cg) => {
              const isOpen = expandedCustomer === cg.key;
              return (
                <div
                  key={cg.key}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedCustomer(isOpen ? null : cg.key)}
                    className="w-full p-4 text-left flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                        {cg.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {cg.phone || 'ফোন নেই'} · {cg.billCount} টি বিল · শেষ ক্রয়: {formatDisplayDate(cg.lastDate)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono tabular-nums text-xs">
                        <p className="text-sm font-extrabold text-blue-700 dark:text-blue-300">
                          {formatBDT(cg.netTotal)}
                        </p>
                        <p className="text-[11px]">
                          <span className="text-emerald-600 font-semibold">জমা {formatBDT(cg.paidTotal)}</span>
                          {cg.dueTotal > 0 && (
                            <span className="text-rose-600 font-bold ml-1.5">বাকি {formatBDT(cg.dueTotal)}</span>
                          )}
                        </p>
                        {cg.refundedTotal > 0 && (
                          <p className="text-[10px] text-amber-600 font-bold">
                            ফেরত -{formatBDT(cg.refundedTotal)}
                          </p>
                        )}
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/30 p-3 space-y-2">
                      {cg.sales.map((s) => {
                        const netBill = Math.max(0, (Number(s.grandTotal) || 0) - (Number(s.refundedAmount) || 0));
                        const hasReturnable = (s.items || []).some(
                          (i) => (Number(i.quantity) || 0) > (Number(i.returnedQty) || 0)
                        );
                        return (
                          <div
                            key={s.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-mono font-bold text-slate-900 dark:text-white">
                                {s.invoiceNumber} · {formatDisplayDateTime(s.date)}
                              </p>
                              <p className="text-slate-500 mt-0.5 truncate max-w-md">
                                {(s.items || []).map((i) => `${i.productName}×${i.quantity}`).join(', ')}
                              </p>
                              <p className="font-mono mt-0.5">
                                <span className="font-bold">নেট: {formatBDT(netBill)}</span>
                                <span className="text-emerald-600 ml-2">জমা: {formatBDT(s.paidAmount)}</span>
                                {s.dueAmount > 0 && (
                                  <span className="text-rose-600 font-bold ml-2">বাকি: {formatBDT(s.dueAmount)}</span>
                                )}
                                {s.refundedAmount > 0 && (
                                  <span className="text-amber-600 font-bold ml-2">
                                    ফেরত: -{formatBDT(s.refundedAmount)}
                                  </span>
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openReceipt(s)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-bold cursor-pointer"
                              >
                                <Receipt className="w-3.5 h-3.5" /> রসিদ
                              </button>
                              {canReturn && hasReturnable && (
                                <button
                                  type="button"
                                  onClick={() => setReturnTarget(s)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" /> ফেরত
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {cg.dueTotal > 0 && (
                        <button
                          type="button"
                          onClick={() => setActivePage('dues')}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:underline px-1 pt-1 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5" /> বকেয়া কালেকশন পেজে যান →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Return / Refund Modal with editable deduction amount */}
      <SalesReturnModal sale={returnTarget} onClose={() => setReturnTarget(null)} />
    </div>
  );
}
