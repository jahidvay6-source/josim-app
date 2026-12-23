import React, { useMemo, useState } from 'react';
import { AlertTriangle, XCircle, SlidersHorizontal, History, ShoppingBag } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import type { StockMovementType } from '../types/amgms';
import { formatBDT, formatDisplayDateTime } from '../lib/utils';

const ADJUST_REASONS: Array<{ label: string; type: StockMovementType; sign: 1 | -1 | 0 }> = [
  { label: 'নতুন পণ্য ক্রয়', type: 'purchase', sign: 1 },
  { label: 'Return', type: 'return', sign: 1 },
  { label: 'পণ্য নষ্ট', type: 'damaged', sign: -1 },
  { label: 'পণ্য হারানো', type: 'lost', sign: -1 },
  { label: 'ভুল স্টক সংশোধন', type: 'correction', sign: 0 },
  { label: 'Manual Adjustment', type: 'manual', sign: 0 },
];

export function StockPage() {
  const {
    products,
    stockMovements,
    permissions,
    adjustStock,
    setActivePage,
    setRestockProductId,
  } = useAMGMS();
  const { toast } = useToast();

  const [tab, setTab] = useState<'alerts' | 'adjust' | 'history'>('alerts');
  const [productId, setProductId] = useState('');
  const [reasonPreset, setReasonPreset] = useState(ADJUST_REASONS[2].label);
  const [direction, setDirection] = useState<'add' | 'remove'>('remove');
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const alerts = useMemo(() => {
    const out = products.filter((p) => p.currentStock <= 0);
    const low = products.filter((p) => p.currentStock > 0 && p.currentStock <= p.minStockLimit);
    return { out, low, all: [...out, ...low] };
  }, [products]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId) {
      toast('একটি পণ্য নির্বাচন করুন।', 'error');
      return;
    }
    if (qty <= 0) {
      toast('সঠিক পরিমাণ দিন।', 'error');
      return;
    }
    const preset = ADJUST_REASONS.find((r) => r.label === reasonPreset) || ADJUST_REASONS[5];
    const effectiveSign = preset.sign !== 0 ? preset.sign : direction === 'add' ? 1 : -1;
    const finalReason = note.trim() ? `${reasonPreset} — ${note.trim()}` : reasonPreset;
    setBusy(true);
    try {
      await adjustStock({
        productId,
        quantityChange: effectiveSign * qty,
        type: preset.type,
        reason: finalReason,
      });
      setQty(1);
      setNote('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            অ্যাডভান্সড স্টক ম্যানেজমেন্ট
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            স্টক শেষ: {alerts.out.length} টি · কম স্টক: {alerts.low.length} টি · মোট মুভমেন্ট: {stockMovements.length} টি
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
          {([
            { id: 'alerts', label: 'স্টক অ্যালার্ট', icon: AlertTriangle },
            { id: 'adjust', label: 'অ্যাডজাস্টমেন্ট', icon: SlidersHorizontal },
            { id: 'history', label: 'ইতিহাস', icon: History },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === t.id ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'alerts' && (
        <div className="space-y-4">
          {alerts.all.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
              <p className="text-base font-semibold text-emerald-600">সব পণ্যের স্টক পর্যাপ্ত আছে!</p>
              <p className="text-sm text-slate-500 mt-1">কোনো পণ্য কম স্টক বা স্টক শেষ অবস্থায় নেই।</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {alerts.all.map((p) => {
                const isOos = p.currentStock <= 0;
                const need = Math.max(
                  (p.maxStockLimit || p.minStockLimit * 2) - p.currentStock,
                  p.minStockLimit - p.currentStock,
                  1
                );
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-5 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4 ${
                      isOos ? 'border-rose-300 dark:border-rose-800' : 'border-amber-300 dark:border-amber-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                        <span className={`inline-flex items-center gap-1 ${isOos ? 'text-rose-600' : 'text-amber-600'}`}>
                          {isOos ? <XCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                          {isOos ? 'Out of Stock' : 'Low Stock'}
                        </span>
                        <span className="font-mono text-slate-400">{p.sku}</span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">{p.name}</h3>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 font-mono tabular-nums">
                        <div>
                          <p className="text-slate-400 font-sans">বর্তমান</p>
                          <p className={`text-sm font-bold ${isOos ? 'text-rose-600' : 'text-amber-600'}`}>{p.currentStock}</p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-sans">সীমা</p>
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{p.minStockLimit}</p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-sans">ক্রয় প্রয়োজন</p>
                          <p className="text-sm font-bold text-blue-600">{need}</p>
                        </div>
                      </div>
                    </div>
                    {permissions.managePurchases && (
                      <button
                        type="button"
                        onClick={() => {
                          setRestockProductId(p.id);
                          setActivePage('purchases');
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        এখনই রিস্টক করুন
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'adjust' && (
        <form onSubmit={handleAdjust} className="max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">স্টক অ্যাডজাস্টমেন্ট</h2>
          <p className="text-xs text-slate-500">
            পণ্য নষ্ট বা হারানো হিসেবে কমালে তার ক্রয়মূল্য অনুযায়ী ক্ষতি (Loss) স্বয়ংক্রিয়ভাবে লাভ-ক্ষতি হিসাবে যুক্ত হবে।
          </p>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">পণ্য নির্বাচন করুন *</span>
            <select required value={productId} onChange={(e) => setProductId(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              <option value="">— নির্বাচন করুন —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (বর্তমান: {p.currentStock} {p.unit})
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">কারণ *</span>
              <select value={reasonPreset} onChange={(e) => setReasonPreset(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                {ADJUST_REASONS.map((r) => <option key={r.label} value={r.label}>{r.label}</option>)}
              </select>
            </label>
            <label>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">পরিমাণ *</span>
              <input type="number" min={1} required value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono" />
            </label>
          </div>
          {ADJUST_REASONS.find((r) => r.label === reasonPreset)?.sign === 0 && (
            <div className="flex gap-2">
              <button type="button" onClick={() => setDirection('add')} className={`flex-1 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${direction === 'add' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'}`}>স্টক বাড়ান (+)</button>
              <button type="button" onClick={() => setDirection('remove')} className={`flex-1 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${direction === 'remove' ? 'bg-rose-600 text-white border-rose-600' : 'border-slate-200 dark:border-slate-700'}`}>স্টক কমান (−)</button>
            </div>
          )}
          <label className="block">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">বিস্তারিত নোট</span>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="সংশোধন বা ক্ষতির কারণ লিখুন..." className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </label>
          <button type="submit" disabled={busy || !permissions.manageStock} className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
            {busy ? 'আপডেট হচ্ছে...' : 'স্টক আপডেট করুন'}
          </button>
        </form>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">তারিখ ও সময়</th>
                  <th className="py-3 px-3 font-semibold">পণ্য</th>
                  <th className="py-3 px-3 font-semibold">ধরন / কারণ</th>
                  <th className="py-3 px-3 font-semibold text-right">পরিবর্তন</th>
                  <th className="py-3 px-3 font-semibold text-right">আগে → পরে</th>
                  {permissions.viewProfitReport && <th className="py-3 px-4 font-semibold text-right">ক্ষতি</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stockMovements.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">কোনো স্টক মুভমেন্ট ইতিহাস নেই।</td></tr>
                ) : (
                  stockMovements.slice(0, 120).map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">{formatDisplayDateTime(m.date)}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{m.productName}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300">{m.type} · {m.reason}</td>
                      <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${m.quantityChange >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {m.quantityChange >= 0 ? '+' : ''}{m.quantityChange}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-500">
                        {m.previousStock} → {m.newStock}
                      </td>
                      {permissions.viewProfitReport && (
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-600">
                          {m.lossAmount ? formatBDT(m.lossAmount) : '—'}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
