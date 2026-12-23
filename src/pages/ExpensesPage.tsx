import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit2, Upload, X, Eye } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type Expense, type PaymentMethod } from '../types/amgms';
import { compressImageFile, formatBDT, formatDisplayDate, safeImageSrc, todayISO } from '../lib/utils';

export function ExpensesPage() {
  const { expenses, permissions, saveExpense, deleteExpense } = useAMGMS();
  const { toast, confirm } = useToast();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [form, setForm] = useState({
    id: '',
    name: '',
    category: EXPENSE_CATEGORIES[0] as string,
    amount: 0,
    date: todayISO(),
    paymentMethod: 'Cash' as PaymentMethod,
    description: '',
    receiptPhoto: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (!q) return true;
      return [e.name, e.category, e.description, e.paymentMethod].filter(Boolean).some((x) => String(x).toLowerCase().includes(q));
    });
  }, [expenses, search, catFilter]);

  const totalFiltered = filtered.reduce((s, e) => s + e.amount, 0);

  const handleUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 480, 0.72);
      setForm((prev) => ({ ...prev, receiptPhoto: dataUrl }));
      toast('রসিদের ছবি যুক্ত হয়েছে।', 'success');
    } catch {
      toast('ছবি আপলোড করা যায়নি।', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || form.amount <= 0) {
      toast('খরচের নাম ও সঠিক পরিমাণ দিন।', 'error');
      return;
    }
    await saveExpense({
      id: form.id || undefined,
      name: form.name.trim(),
      category: form.category,
      amount: Number(form.amount),
      date: form.date,
      paymentMethod: form.paymentMethod,
      description: form.description.trim(),
      receiptPhoto: form.receiptPhoto,
    });
    setModalOpen(false);
  };

  const openEdit = (e: Expense) => {
    setForm({
      id: e.id,
      name: e.name,
      category: e.category,
      amount: e.amount,
      date: e.date.slice(0, 10),
      paymentMethod: e.paymentMethod,
      description: e.description || '',
      receiptPhoto: e.receiptPhoto || '',
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">খরচ ম্যানেজমেন্ট</h1>
          <p className="text-sm text-slate-500">দোকানের সব দৈনিক খরচ ও রসিদের হিসাব · মোট: <strong className="font-mono text-rose-600">{formatBDT(totalFiltered)}</strong></p>
        </div>
        {permissions.manageExpenses && (
          <button type="button" onClick={() => {
            setForm({ id: '', name: '', category: EXPENSE_CATEGORIES[0], amount: 0, date: todayISO(), paymentMethod: 'Cash', description: '', receiptPhoto: '' });
            setModalOpen(true);
          }} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer self-start">
            <Plus className="w-4 h-4" /> নতুন খরচ যোগ করুন
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="খরচের নাম বা বিবরণ..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
          <option value="all">সব ক্যাটাগরি</option>
          {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">তারিখ</th>
                <th className="py-3 px-3 font-semibold">খরচের নাম</th>
                <th className="py-3 px-3 font-semibold">ক্যাটাগরি</th>
                <th className="py-3 px-3 font-semibold">মাধ্যম</th>
                <th className="py-3 px-3 font-semibold text-right">টাকা</th>
                <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">কোনো খরচ রেকর্ড নেই।</td></tr>
              ) : (
                filtered.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">{formatDisplayDate(ex.date)}</td>
                    <td className="py-3 px-3"><p className="font-semibold">{ex.name}</p>{ex.description && <p className="text-xs text-slate-400">{ex.description}</p>}</td>
                    <td className="py-3 px-3 text-xs">{ex.category}</td>
                    <td className="py-3 px-3 text-xs">{ex.paymentMethod}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-rose-600 tabular-nums">{formatBDT(ex.amount)}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        {safeImageSrc(ex.receiptPhoto) && (
                          <button type="button" onClick={() => setPreviewImg(ex.receiptPhoto!)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 cursor-pointer"><Eye className="w-4 h-4" /></button>
                        )}
                        <button type="button" onClick={() => openEdit(ex)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-600 cursor-pointer"><Edit2 className="w-4 h-4" /></button>
                        {permissions.canDelete && (
                          <button type="button" onClick={async () => { if (await confirm({ title: 'খরচ মুছবেন?', message: ex.name, danger: true })) await deleteExpense(ex.id); }} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">{form.id ? 'খরচ এডিট' : 'নতুন খরচ'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="খরচের নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <div className="grid grid-cols-2 gap-3 text-sm">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input required type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} placeholder="পরিমাণ ৳" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <textarea rows={2} placeholder="বিবরণ" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" /> রসিদের ছবি আপলোড
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
            </label>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer">সংরক্ষণ করুন</button>
          </form>
        </div>
      )}

      {previewImg && (
        <div className="fixed inset-0 z-[9980] flex items-center justify-center bg-slate-950/80 p-4" onClick={() => setPreviewImg(null)}>
          <img src={previewImg} alt="Receipt" className="max-h-[85vh] rounded-xl shadow-2xl" />
        </div>
      )}
    </div>
  );
}
