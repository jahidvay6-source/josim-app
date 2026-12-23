import React, { useMemo, useState } from 'react';
import { RotateCcw, X, Minus, Plus, Check, Edit3, RefreshCw, AlertCircle } from 'lucide-react';
import type { Sale } from '../types/amgms';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { formatBDT, formatDisplayDateTime, getFriendlyErrorMessage, nowISO } from '../lib/utils';

interface SalesReturnModalProps {
  sale: Sale | null;
  onClose: () => void;
}

export function SalesReturnModal({ sale, onClose }: SalesReturnModalProps) {
  const { refundSale, setActiveReceipt, customers } = useAMGMS();
  const { toast } = useToast();

  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [customRefundStr, setCustomRefundStr] = useState<string>('');
  const [isCustomEdited, setIsCustomEdited] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const saleKey = sale?.id || '';
  React.useEffect(() => {
    setReturnQtys({});
    setCustomRefundStr('');
    setIsCustomEdited(false);
    setReason('');
    setSubmitting(false);
  }, [saleKey]);

  const calc = useMemo(() => {
    if (!sale) {
      return {
        invDiscRatio: 0,
        lines: [] as Array<{
          productId: string;
          productName: string;
          soldQty: number;
          alreadyReturned: number;
          maxReturn: number;
          selectedQty: number;
          unitNetPrice: number;
          lineRefund: number;
        }>,
        autoRefund: 0,
        maxRefundAllowed: 0,
        totalSelectedQty: 0,
      };
    }

    const invDiscRatio = sale.subtotal > 0 ? (Number(sale.discountAmount) || 0) / sale.subtotal : 0;
    let autoRefund = 0;
    let totalSelectedQty = 0;

    const lines = (sale.items || []).map((item) => {
      const soldQty = Number(item.quantity) || 0;
      const alreadyReturned = Number(item.returnedQty) || 0;
      const maxReturn = Math.max(0, soldQty - alreadyReturned);
      const rawSelected = Number(returnQtys[item.productId]) || 0;
      const selectedQty = Math.max(0, Math.min(maxReturn, Math.floor(rawSelected)));
      const unitNetPrice =
        soldQty > 0 && Number.isFinite(Number(item.total))
          ? (Number(item.total) / soldQty) * (1 - invDiscRatio)
          : (Number(item.unitPrice) || 0) * (1 - invDiscRatio);
      const lineRefund = Math.max(0, Math.round(unitNetPrice * selectedQty));
      autoRefund += lineRefund;
      totalSelectedQty += selectedQty;
      return {
        productId: item.productId,
        productName: item.productName,
        soldQty,
        alreadyReturned,
        maxReturn,
        selectedQty,
        unitNetPrice,
        lineRefund,
      };
    });

    const maxRefundAllowed = Math.max(0, (Number(sale.grandTotal) || 0) - (Number(sale.refundedAmount) || 0));
    return { invDiscRatio, lines, autoRefund, maxRefundAllowed, totalSelectedQty };
  }, [sale, returnQtys]);

  if (!sale) return null;

  const effectiveRefund = isCustomEdited
    ? Math.min(calc.maxRefundAllowed, Math.max(0, Math.round(Number(customRefundStr) || 0)))
    : Math.min(calc.maxRefundAllowed, calc.autoRefund);

  const linkedCustomer = sale.customerId ? customers.find((c) => c.id === sale.customerId) : undefined;
  const prevBillDue = Math.max(0, Number(sale.dueAmount) || 0);
  const prevPaid = Math.max(0, Number(sale.paidAmount) || 0);
  const prevRefunded = Math.max(0, Number(sale.refundedAmount) || 0);
  const prevCustDue = linkedCustomer ? Math.max(0, Number(linkedCustomer.totalDue) || 0) : prevBillDue;

  const saleDueReduced = Math.min(prevBillDue, effectiveRefund);
  const salePaidReduced = Math.min(prevPaid, Math.max(0, effectiveRefund - saleDueReduced));
  const otherCustDueAvailable = linkedCustomer ? Math.max(0, prevCustDue - saleDueReduced) : 0;
  const otherDueReduced = linkedCustomer ? Math.min(otherCustDueAvailable, salePaidReduced) : 0;

  const dueReduced = saleDueReduced + otherDueReduced;
  const cashRefunded = Math.max(0, salePaidReduced - otherDueReduced);
  const nextDue = Math.max(0, prevCustDue - dueReduced);
  const nextNetBill = Math.max(0, (Number(sale.grandTotal) || 0) - prevRefunded - effectiveRefund);

  const setQty = (productId: string, max: number, nextVal: number) => {
    const clamped = Math.max(0, Math.min(max, Math.floor(Number(nextVal) || 0)));
    setReturnQtys((prev) => ({ ...prev, [productId]: clamped }));
  };

  const selectAllRemaining = () => {
    const next: Record<string, number> = {};
    calc.lines.forEach((l) => {
      if (l.maxReturn > 0) next[l.productId] = l.maxReturn;
    });
    setReturnQtys(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const returns = calc.lines
      .filter((l) => l.selectedQty > 0)
      .map((l) => ({ productId: l.productId, qty: l.selectedQty }));

    if (returns.length === 0) {
      toast('অনুগ্রহ করে অন্তত ১টি পণ্যের ফেরত পরিমাণ নির্বাচন করুন।', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const returnItemsSummary = calc.lines
        .filter((l) => l.selectedQty > 0)
        .map((l) => ({
          name: `ফেরত: ${l.productName}`,
          qty: l.selectedQty,
          unitPrice: Math.round(l.unitNetPrice),
          total: -l.lineRefund,
          extra: 'স্টকে ফেরত',
        }));

      await refundSale({
        sale,
        returns,
        reason: reason.trim() || 'কাস্টমার পণ্য ফেরত',
        customRefundAmount: isCustomEdited ? effectiveRefund : undefined,
      });

      const retNumber = `RET-${sale.invoiceNumber.replace(/^INV-/i, '')}`;
      const extraMeta: Array<{ label: string; value: string }> = [
        { label: 'ইনভয়েস', value: sale.invoiceNumber },
      ];
      if (isCustomEdited && effectiveRefund !== calc.autoRefund) {
        extraMeta.push({ label: 'আসল ফেরত মূল্য', value: `৳${calc.autoRefund}` });
      }

      setActiveReceipt({
        kind: 'payment',
        title: 'পণ্য ফেরত রসিদ',
        number: retNumber,
        date: nowISO(),
        partyLabel: 'কাস্টমার',
        partyName: sale.customerName,
        partyPhone: sale.customerPhone,
        partyWhatsapp: sale.customerWhatsapp || sale.customerPhone,
        partyAddress: sale.customerAddress,
        items: returnItemsSummary,
        subtotal: 0,
        previousDue: prevCustDue > 0 ? prevCustDue : undefined,
        returnAmount: effectiveRefund,
        dueReducedByReturn: dueReduced > 0 ? dueReduced : undefined,
        customerRefundAmount: cashRefunded > 0 ? cashRefunded : undefined,
        grandTotal: prevCustDue > 0 ? nextDue : nextNetBill,
        paidAmount: 0,
        dueAmount: nextDue,
        paymentMethod: sale.paymentMethod,
        note: reason.trim() || `${sale.invoiceNumber} পণ্য ফেরত সমন্বয়`,
        extraMeta,
      });

      onClose();
    } catch (err) {
      toast(getFriendlyErrorMessage(err, 'পণ্য ফেরত সম্পন্ন করা যায়নি।'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9980] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-rose-600 via-pink-600 to-orange-500 p-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <RotateCcw className="w-4.5 h-4.5 shrink-0" />
              পণ্য ফেরত / রিটার্ন নিন
            </h3>
            <p className="text-xs text-rose-100 mt-0.5 truncate">
              {sale.customerName} · <span className="font-mono">{sale.invoiceNumber}</span> · {formatDisplayDateTime(sale.date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Quick bill summary */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-2.5">
              <span className="block text-[10px] font-semibold text-slate-500">বর্তমান নেট বিল</span>
              <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                {formatBDT((Number(sale.grandTotal) || 0) - prevRefunded)}
              </span>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-2.5">
              <span className="block text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">পরিশোধিত</span>
              <span className="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                {formatBDT(prevPaid)}
              </span>
            </div>
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 p-2.5">
              <span className="block text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                {linkedCustomer && prevCustDue !== prevBillDue ? 'মোট বকেয়া' : 'বর্তমান বকেয়া'}
              </span>
              <span className="font-mono text-xs font-extrabold text-rose-700 dark:text-rose-300">
                {formatBDT(prevCustDue)}
              </span>
            </div>
          </div>

          {/* Item selector list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                কোন পণ্য কতটুকু ফেরত দেওয়া হলো?
              </h4>
              <button
                type="button"
                onClick={selectAllRemaining}
                className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                সব পণ্য ফেরত নির্বাচন করুন
              </button>
            </div>

            {calc.lines.map((line) => (
              <div
                key={line.productId}
                className={`rounded-2xl border p-3 transition-colors ${
                  line.selectedQty > 0
                    ? 'border-rose-400 dark:border-rose-700 bg-rose-50/60 dark:bg-rose-950/20'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                      {line.productName}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                      বিক্রয়: {line.soldQty} · দর: {formatBDT(Math.round(line.unitNetPrice))}
                      {line.alreadyReturned > 0 && ` · আগে ফেরত: ${line.alreadyReturned}`}
                    </p>
                    <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                      ফেরতযোগ্য: {line.maxReturn} পিস
                    </p>
                  </div>

                  {line.maxReturn > 0 ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQty(line.productId, line.maxReturn, line.selectedQty - 1)}
                        className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={line.maxReturn}
                        value={line.selectedQty}
                        onChange={(e) => setQty(line.productId, line.maxReturn, Number(e.target.value))}
                        className="w-12 h-8 text-center font-mono text-sm font-extrabold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setQty(line.productId, line.maxReturn, line.selectedQty + 1)}
                        className="w-8 h-8 rounded-lg bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-bold text-slate-400 shrink-0">সব ফেরত হয়েছে</span>
                  )}
                </div>

                {line.selectedQty > 0 && (
                  <div className="mt-2 pt-2 border-t border-rose-200/70 dark:border-rose-900/50 flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">
                      স্বয়ংক্রিয় ফেরত মূল্য ({line.selectedQty} × {formatBDT(Math.round(line.unitNetPrice))})
                    </span>
                    <span className="font-mono font-extrabold text-rose-600 dark:text-rose-400">
                      -{formatBDT(line.lineRefund)}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Editable Minus / Refund Amount Section */}
          <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/60 dark:from-amber-950/25 dark:via-slate-900 dark:to-orange-950/15 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-amber-600" />
                ফেরতের মাইনাস মূল্য (চাইলে এডিট করুন)
              </label>
              {isCustomEdited ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomEdited(false);
                    setCustomRefundStr('');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> আসল মূল্যে ফিরুন ({formatBDT(calc.autoRefund)})
                </button>
              ) : (
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                  স্বয়ংক্রিয় হিসাব
                </span>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono font-extrabold text-rose-600 text-base">
                -৳
              </span>
              <input
                type="number"
                min={0}
                max={calc.maxRefundAllowed}
                step="any"
                value={isCustomEdited ? customRefundStr : calc.autoRefund}
                onChange={(e) => {
                  setIsCustomEdited(true);
                  setCustomRefundStr(e.target.value);
                }}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-mono text-lg font-extrabold text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-500/35"
              />
            </div>

            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {isCustomEdited
                ? `আপনি কাস্টম মূল্য দিয়েছেন (পণ্যের আসল ফেরত মূল্য ছিল ${formatBDT(calc.autoRefund)})। সর্বোচ্চ মাইনাস: ${formatBDT(calc.maxRefundAllowed)}।`
                : 'কোনো পরিবর্তন না করলে পণ্যের যথাযথ মূল্য স্বয়ংক্রিয়ভাবে মাইনাস হবে। কম বা বেশি করতে চাইলে উপরের ঘরে লিখুন।'}
            </p>
          </div>

          {/* Live Settlement Preview */}
          {calc.totalSelectedQty > 0 && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5 space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-700 dark:text-slate-300">
                <span className="font-sans">পূর্বের বকেয়া</span>
                <span className="font-semibold">{formatBDT(prevCustDue)}</span>
              </div>
              <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                <span className="font-sans">
                  পণ্য ফেরত মূল্য (+{calc.totalSelectedQty} পিস স্টকে)
                </span>
                <span>-{formatBDT(effectiveRefund)}</span>
              </div>
              {dueReduced > 0 && (
                <div className="flex justify-between text-amber-700 dark:text-amber-300 font-semibold">
                  <span className="font-sans">
                    {otherDueReduced > 0 ? 'বকেয়া কাটা হলো (পূর্বের বিলসহ)' : 'বকেয়া কাটা হলো'}
                  </span>
                  <span>-{formatBDT(dueReduced)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-indigo-200 dark:border-indigo-800 text-slate-800 dark:text-slate-100 font-bold">
                <span className="font-sans">পরিবর্তিত নেট বিল</span>
                <span>{formatBDT(nextNetBill)}</span>
              </div>

              {cashRefunded > 0 && (
                <div className="flex justify-between items-center rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-300 dark:border-blue-800 px-3 py-2 text-blue-800 dark:text-blue-200 font-extrabold">
                  <span className="font-sans">কাস্টমার ফেরত পাবেন</span>
                  <span className="text-sm">{formatBDT(cashRefunded)}</span>
                </div>
              )}
              {nextDue > 0 ? (
                <div className="flex justify-between items-center rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 px-3 py-2 text-rose-700 dark:text-rose-300 font-extrabold">
                  <span className="font-sans">আপনি আরও পাবেন (বকেয়া)</span>
                  <span className="text-sm">{formatBDT(nextDue)}</span>
                </div>
              ) : cashRefunded === 0 ? (
                <div className="flex justify-between items-center rounded-xl bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-300 dark:border-emerald-800 px-3 py-2 text-emerald-800 dark:text-emerald-200 font-extrabold">
                  <span className="font-sans">হিসাব পরিশোধিত</span>
                  <span className="text-sm">{formatBDT(0)}</span>
                </div>
              ) : null}
            </div>
          )}

          {sale.customerId ? (
            <div className="flex items-start gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 rounded-xl px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>কাস্টমারের মোট ক্রয় ও বকেয়া হিসাবও স্বয়ংক্রিয়ভাবে আপডেট হবে।</span>
            </div>
          ) : null}

          {/* Reason */}
          <div>
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
              ফেরতের কারণ (ঐচ্ছিক)
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="যেমন: মাপ মেলেনি, ত্রুটিপূর্ণ পণ্য, ভুল আইটেম..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/35"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={submitting || calc.totalSelectedQty === 0}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            {submitting
              ? 'প্রসেস হচ্ছে...'
              : calc.totalSelectedQty > 0
              ? `ফেরত নিশ্চিত করুন (-${formatBDT(effectiveRefund)})`
              : 'পণ্য নির্বাচন করুন'}
          </button>
        </div>
      </form>
    </div>
  );
}
