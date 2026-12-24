import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, ShoppingBag, Users, Wallet, Receipt, X } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { PAYMENT_METHODS, PRODUCT_CATEGORIES, PRODUCT_UNITS, type PaymentMethod, type PurchaseItem, type Supplier } from '../types/amgms';
import { formatBDT, formatDisplayDateTime, getFriendlyErrorMessage, makeDocNumber, nowISO, todayISO } from '../lib/utils';

export function PurchasesPage() {
  const {
    products,
    productCosts,
    suppliers,
    supplierPayments,
    purchases,
    permissions,
    saveSupplier,
    deleteSupplier,
    saveProduct,
    recordPurchase,
    recordSupplierPayment,
    setActiveReceipt,
    restockProductId,
    setRestockProductId,
  } = useAMGMS();
  const { toast, confirm } = useToast();

  const [tab, setTab] = useState<'new' | 'history' | 'suppliers'>('new');
  const [supplierId, setSupplierId] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [pickProductId, setPickProductId] = useState('');
  const [discount, setDiscount] = useState(0);
  const [transportCost, setTransportCost] = useState(0);
  const [otherExpenses, setOtherExpenses] = useState(0);
  const [paidInput, setPaidInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Supplier modal
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supForm, setSupForm] = useState({ id: '', name: '', phone: '', address: '' });

  // Pay supplier modal
  const [paySup, setPaySup] = useState<Supplier | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payNote, setPayNote] = useState('');

  // Quick add new product modal (opened when tapping + যোগ with no product selected)
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [prodSaving, setProdSaving] = useState(false);
  const [prodForm, setProdForm] = useState<{
    name: string;
    category: string;
    unit: string;
    quantity: number;
    rate: number;
    sellingPrice: number;
  }>({
    name: '',
    category: PRODUCT_CATEGORIES[0] || 'Engine Oil',
    unit: PRODUCT_UNITS[0] || 'Pcs',
    quantity: 1,
    rate: 0,
    sellingPrice: 0,
  });

  // Pre-fill restock product when clicked from Dashboard or Stock Alerts
  useEffect(() => {
    if (!restockProductId) return;
    const p = products.find((x) => x.id === restockProductId);
    if (p) {
      const need = Math.max((p.maxStockLimit || p.minStockLimit * 2) - p.currentStock, p.minStockLimit - p.currentStock, 5);
      const rate = productCosts[p.id] || 0;
      setItems((prev) =>
        prev.some((i) => i.productId === p.id)
          ? prev
          : [...prev, { productId: p.id, productName: p.name, sku: p.sku, quantity: need, rate, total: need * rate }]
      );
      if (p.supplierId) setSupplierId(p.supplierId);
      setTab('new');
    }
    setRestockProductId(null);
  }, [restockProductId, products, productCosts, setRestockProductId]);

  const addLine = () => {
    if (!pickProductId) {
      if (permissions.manageProducts) {
        setProdForm({
          name: '',
          category: PRODUCT_CATEGORIES[0] || 'Engine Oil',
          unit: PRODUCT_UNITS[0] || 'Pcs',
          quantity: 1,
          rate: 0,
          sellingPrice: 0,
        });
        setProdModalOpen(true);
      } else {
        toast('উপরের তালিকা থেকে একটি পণ্য নির্বাচন করুন।', 'warning');
      }
      return;
    }
    const p = products.find((x) => x.id === pickProductId);
    if (!p) {
      toast('নির্বাচিত পণ্যটি পাওয়া যায়নি।', 'error');
      return;
    }
    const rate = productCosts[p.id] || 0;
    const alreadyExists = items.some((i) => i.productId === p.id);
    if (alreadyExists) {
      setItems((prev) =>
        prev.map((i) => {
          if (i.productId !== p.id) return i;
          const nextQty = i.quantity + 1;
          return { ...i, quantity: nextQty, total: nextQty * i.rate };
        })
      );
      toast(`"${p.name}"-এর পরিমাণ ১ বাড়ানো হয়েছে।`, 'info');
    } else {
      setItems((prev) => [
        ...prev,
        { productId: p.id, productName: p.name, sku: p.sku, quantity: 1, rate, total: rate },
      ]);
      toast(`"${p.name}" তালিকায় যোগ হয়েছে।`, 'success');
    }
    setPickProductId('');
  };

  const handleQuickAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = prodForm.name.trim();
    if (!cleanName) {
      toast('পণ্যের নাম আবশ্যক।', 'error');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(prodForm.quantity) || 1));
    const rate = Math.max(0, Number(prodForm.rate) || 0);
    const sellPrice = Math.max(0, Number(prodForm.sellingPrice) || rate);
    const code = makeDocNumber('PRD');
    setProdSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === supplierId);
      const newId = await saveProduct(
        {
          code,
          name: cleanName,
          category: prodForm.category,
          brand: '',
          model: '',
          unit: prodForm.unit,
          sku: code,
          barcode: String(Date.now()).slice(-10),
          qrCode: `AMGMS:${code}`,
          supplierId: supplierId || '',
          supplierName: sup?.name || '',
          sellingPrice: sellPrice,
          wholesalePrice: sellPrice,
          currentStock: 0,
          minStockLimit: 5,
          maxStockLimit: 30,
          entryDate: todayISO(),
          status: 'active',
        },
        rate
      );
      if (newId) {
        setItems((prev) => [
          ...prev,
          { productId: newId, productName: cleanName, sku: code, quantity: qty, rate, total: qty * rate },
        ]);
      }
      setProdModalOpen(false);
    } catch (err) {
      toast(getFriendlyErrorMessage(err, 'পণ্য যোগ করতে সমস্যা হয়েছে।'), 'error');
    } finally {
      setProdSaving(false);
    }
  };

  const updateLine = (productId: string, field: 'quantity' | 'rate', val: number) => {
    const safeVal = Number.isFinite(val) ? val : 0;
    setItems((prev) =>
      prev.map((i) => {
        if (i.productId !== productId) return i;
        const quantity = field === 'quantity' ? Math.max(1, Math.floor(safeVal) || 1) : i.quantity;
        const rate = field === 'rate' ? Math.max(0, safeVal) : i.rate;
        return { ...i, quantity, rate, total: quantity * rate };
      })
    );
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((s, i) => s + (Number(i.total) || 0), 0);
    const grandTotal = Math.max(
      0,
      subtotal - (Number(discount) || 0) + (Number(transportCost) || 0) + (Number(otherExpenses) || 0)
    );
    const parsedPaid = paidInput === '' ? grandTotal : Number(paidInput);
    const paidAmount = Number.isFinite(parsedPaid) ? Math.max(0, Math.min(grandTotal, parsedPaid)) : grandTotal;
    const dueAmount = Math.max(0, grandTotal - paidAmount);
    return { subtotal, grandTotal, paidAmount, dueAmount };
  }, [items, discount, transportCost, otherExpenses, paidInput]);

  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast('সাপ্লায়ার নির্বাচন করুন।', 'error');
      return;
    }
    if (items.length === 0) {
      toast('কমপক্ষে একটি পণ্য যোগ করুন।', 'error');
      return;
    }
    const sup = suppliers.find((s) => s.id === supplierId);
    if (!sup) {
      toast('নির্বাচিত সাপ্লায়ার পাওয়া যায়নি।', 'error');
      return;
    }
    setBusy(true);
    try {
      const p = await recordPurchase({
        invoiceNumber: makeDocNumber('PUR'),
        supplierId: sup.id,
        supplierName: sup.name,
        supplierPhone: sup.phone || '',
        supplierAddress: sup.address || '',
        items: items.map((i) => ({
          productId: i.productId,
          productName: i.productName,
          sku: i.sku || '',
          quantity: Math.max(1, Number(i.quantity) || 1),
          rate: Math.max(0, Number(i.rate) || 0),
          total: Math.max(0, Number(i.total) || 0),
        })),
        subtotal: totals.subtotal,
        discount: Number(discount) || 0,
        transportCost: Number(transportCost) || 0,
        otherExpenses: Number(otherExpenses) || 0,
        grandTotal: totals.grandTotal,
        paidAmount: totals.paidAmount,
        dueAmount: totals.dueAmount,
        paymentMethod,
        date: nowISO(),
        note: note.trim(),
      });
      if (p) {
        setActiveReceipt({
          kind: 'purchase',
          title: 'ক্রয় ইনভয়েস (Purchase)',
          number: p.invoiceNumber,
          date: p.date,
          partyLabel: 'সাপ্লায়ার',
          partyName: p.supplierName,
          partyPhone: p.supplierPhone,
          partyAddress: p.supplierAddress,
          items: (p.items || []).map((i) => ({ name: i.productName, qty: i.quantity, unitPrice: i.rate, total: i.total })),
          subtotal: p.subtotal,
          discount: p.discount,
          additionalCharge: (p.transportCost || 0) + (p.otherExpenses || 0),
          grandTotal: p.grandTotal,
          paidAmount: p.paidAmount,
          dueAmount: p.dueAmount,
          paymentMethod: p.paymentMethod,
          note: p.note,
        });
        setItems([]);
        setDiscount(0);
        setTransportCost(0);
        setOtherExpenses(0);
        setPaidInput('');
        setNote('');
      }
    } catch (err) {
      toast(getFriendlyErrorMessage(err, 'ক্রয় সংরক্ষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim()) return;
    try {
      const existing = suppliers.find((s) => s.id === supForm.id);
      const id = await saveSupplier({
        id: supForm.id || undefined,
        name: supForm.name.trim(),
        phone: supForm.phone.trim(),
        address: supForm.address.trim(),
        totalPurchase: existing?.totalPurchase || 0,
        totalPaid: existing?.totalPaid || 0,
        totalDue: existing?.totalDue || 0,
      });
      if (!supForm.id && id) setSupplierId(id);
      setSupModalOpen(false);
      setSupForm({ id: '', name: '', phone: '', address: '' });
    } catch (err) {
      toast(getFriendlyErrorMessage(err, 'সাপ্লায়ার সংরক্ষণ করতে সমস্যা হয়েছে।'), 'error');
    }
  };

  const handleSupplierPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySup || payAmount <= 0) return;
    try {
      await recordSupplierPayment({
        supplierId: paySup.id,
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
        date: nowISO(),
        note: payNote.trim(),
      });
      setPaySup(null);
      setPayAmount(0);
      setPayNote('');
    } catch (err) {
      toast(getFriendlyErrorMessage(err, 'পেমেন্ট সংরক্ষণ করতে সমস্যা হয়েছে।'), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            ক্রয় ও সাপ্লায়ার ম্যানেজমেন্ট
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            পণ্য ক্রয় করলে স্টক স্বয়ংক্রিয়ভাবে বাড়বে · পুরনো বিক্রয়ের লাভ অপরিবর্তিত থাকবে
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
          {([
            { id: 'new', label: 'নতুন ক্রয়', icon: ShoppingBag },
            { id: 'history', label: `ইতিহাস (${purchases.length})`, icon: Receipt },
            { id: 'suppliers', label: `সাপ্লায়ার (${suppliers.length})`, icon: Users },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${tab === t.id ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'new' && (
        <form onSubmit={handleSubmitPurchase} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">সাপ্লায়ার নির্বাচন *</label>
              <div className="mt-1 flex gap-2">
                <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  <option value="">— নির্বাচন করুন —</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.phone}) {s.totalDue > 0 ? `· বকেয়া ${formatBDT(s.totalDue)}` : ''}</option>
                  ))}
                </select>
                <button type="button" onClick={() => { setSupForm({ id: '', name: '', phone: '', address: '' }); setSupModalOpen(true); }} className="px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold cursor-pointer shrink-0">
                  + নতুন
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">পণ্য যোগ করুন</label>
              <div className="mt-1 flex gap-2">
                <select value={pickProductId} onChange={(e) => setPickProductId(e.target.value)} className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  <option value="">— পণ্য নির্বাচন করুন —</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (স্টক: {p.currentStock})</option>
                  ))}
                </select>
                <button type="button" onClick={addLine} className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                  <Plus className="w-4 h-4" /> যোগ
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">পণ্য</th>
                  <th className="py-2.5 px-3 font-semibold w-28">পরিমাণ</th>
                  <th className="py-2.5 px-3 font-semibold w-32">ক্রয় দর (৳)</th>
                  <th className="py-2.5 px-3 font-semibold text-right w-32">মোট</th>
                  <th className="py-2.5 px-3 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-xs text-slate-400">একাধিক পণ্য যোগ করতে উপর থেকে নির্বাচন করুন</td></tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-2.5 px-3 font-semibold">{item.productName}</td>
                      <td className="py-2.5 px-3">
                        <input type="number" min={1} value={item.quantity} onChange={(e) => updateLine(item.productId, 'quantity', Number(e.target.value))} className="w-24 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                      </td>
                      <td className="py-2.5 px-3">
                        <input type="number" min={0} step="any" value={item.rate} onChange={(e) => updateLine(item.productId, 'rate', Number(e.target.value))} className="w-28 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">{formatBDT(item.total)}</td>
                      <td className="py-2.5 px-3 text-right">
                        <button type="button" onClick={() => setItems((prev) => prev.filter((x) => x.productId !== item.productId))} className="text-rose-500 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <label><span className="text-slate-500">ডিসকাউন্ট (৳)</span><input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
            <label><span className="text-slate-500">পরিবহন খরচ (৳)</span><input type="number" min={0} value={transportCost} onChange={(e) => setTransportCost(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
            <label><span className="text-slate-500">অন্যান্য খরচ (৳)</span><input type="number" min={0} value={otherExpenses} onChange={(e) => setOtherExpenses(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
            <label><span className="text-slate-500">পেমেন্ট মাধ্যম</span><select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">{PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
            <label><span className="text-emerald-600 font-semibold">পরিশোধ (৳)</span><input type="number" min={0} value={paidInput} onChange={(e) => setPaidInput(e.target.value)} placeholder={String(totals.grandTotal)} className="mt-1 w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 font-mono font-bold" /></label>
            <label><span className="text-slate-500">নোট</span><input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap gap-6 font-mono text-sm tabular-nums">
              <div><span className="text-xs text-slate-400 font-sans block">সর্বমোট</span><strong>{formatBDT(totals.grandTotal)}</strong></div>
              <div><span className="text-xs text-emerald-500 font-sans block">পরিশোধ</span><strong className="text-emerald-600">{formatBDT(totals.paidAmount)}</strong></div>
              <div><span className="text-xs text-rose-500 font-sans block">বকেয়া</span><strong className="text-rose-600">{formatBDT(totals.dueAmount)}</strong></div>
            </div>
            <button type="submit" disabled={busy || !permissions.managePurchases} className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50">
              {busy ? 'সংরক্ষণ হচ্ছে...' : 'ক্রয় সম্পন্ন করুন ও স্টক বাড়ান'}
            </button>
          </div>
        </form>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">ইনভয়েস</th>
                  <th className="py-3 px-3 font-semibold">সাপ্লায়ার</th>
                  <th className="py-3 px-3 font-semibold">তারিখ</th>
                  <th className="py-3 px-3 font-semibold text-right">মোট</th>
                  <th className="py-3 px-3 font-semibold text-right">পরিশোধ</th>
                  <th className="py-3 px-3 font-semibold text-right">বকেয়া</th>
                  <th className="py-3 px-4 font-semibold text-right">রসিদ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {purchases.length === 0 ? (
                  <tr><td colSpan={7} className="py-10 text-center text-slate-400">কোনো ক্রয় রেকর্ড নেই।</td></tr>
                ) : (
                  purchases.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono text-xs font-bold">{p.invoiceNumber}</td>
                      <td className="py-3 px-3 font-semibold">{p.supplierName}</td>
                      <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">{formatDisplayDateTime(p.date)}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">{formatBDT(p.grandTotal)}</td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-600 tabular-nums">{formatBDT(p.paidAmount)}</td>
                      <td className="py-3 px-3 text-right font-mono text-rose-600 tabular-nums">{formatBDT(p.dueAmount)}</td>
                      <td className="py-3 px-4 text-right">
                        <button type="button" onClick={() => setActiveReceipt({
                          kind: 'purchase', title: 'ক্রয় ইনভয়েস', number: p.invoiceNumber, date: p.date,
                          partyLabel: 'সাপ্লায়ার', partyName: p.supplierName, partyPhone: p.supplierPhone,
                          items: (p.items || []).map((i) => ({ name: i.productName, qty: i.quantity, unitPrice: i.rate, total: i.total })),
                          subtotal: p.subtotal, discount: p.discount, additionalCharge: (p.transportCost || 0) + (p.otherExpenses || 0),
                          grandTotal: p.grandTotal, paidAmount: p.paidAmount, dueAmount: p.dueAmount, paymentMethod: p.paymentMethod, note: p.note
                        })} className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer">দেখুন</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button type="button" onClick={() => { setSupForm({ id: '', name: '', phone: '', address: '' }); setSupModalOpen(true); }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer">
              <Plus className="w-4 h-4" /> নতুন সাপ্লায়ার
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {suppliers.map((s) => (
              <div key={s.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">{s.name}</h3>
                    <p className="text-xs font-mono text-slate-500">{s.phone}</p>
                    {s.address && <p className="text-xs text-slate-400 mt-0.5">{s.address}</p>}
                  </div>
                  {permissions.canDelete && (
                    <button type="button" onClick={async () => {
                      if (await confirm({ title: 'সাপ্লায়ার মুছে ফেলবেন?', message: s.name, danger: true })) await deleteSupplier(s.id);
                    }} className="text-rose-500 p-1 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5 font-mono tabular-nums">
                  <div><p className="text-slate-400 font-sans">মোট ক্রয়</p><p className="font-bold">{formatBDT(s.totalPurchase)}</p></div>
                  <div><p className="text-slate-400 font-sans">পরিশোধ</p><p className="font-bold text-emerald-600">{formatBDT(s.totalPaid)}</p></div>
                  <div><p className="text-slate-400 font-sans">বকেয়া</p><p className="font-bold text-rose-600">{formatBDT(s.totalDue)}</p></div>
                </div>
                {s.totalDue > 0 && permissions.managePurchases && (
                  <button type="button" onClick={() => { setPaySup(s); setPayAmount(s.totalDue); }} className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                    <Wallet className="w-3.5 h-3.5" /> বকেয়া পরিশোধ করুন
                  </button>
                )}
              </div>
            ))}
          </div>

          {supplierPayments.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold mb-3">সাপ্লায়ার পেমেন্ট ইতিহাস</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {supplierPayments.slice(0, 20).map((sp) => (
                  <div key={sp.id} className="py-2 flex items-center justify-between gap-2">
                    <div><p className="font-semibold">{sp.supplierName}</p><p className="text-slate-400">{formatDisplayDateTime(sp.date)} · {sp.paymentMethod} {sp.note ? `· ${sp.note}` : ''}</p></div>
                    <p className="font-mono font-bold text-emerald-600">{formatBDT(sp.amount)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Supplier Add Modal */}
      {supModalOpen && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSaveSupplier} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">নতুন সাপ্লায়ার যোগ করুন</h3>
              <button type="button" onClick={() => setSupModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="সাপ্লায়ার নাম *" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <input required placeholder="ফোন নম্বর *" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono" />
            <input placeholder="ঠিকানা" value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer">সংরক্ষণ করুন</button>
          </form>
        </div>
      )}

      {/* Pay Supplier Modal */}
      {paySup && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSupplierPay} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">সাপ্লায়ার পেমেন্ট · {paySup.name}</h3>
              <button type="button" onClick={() => setPaySup(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-rose-600 font-mono font-bold">বর্তমান বকেয়া: {formatBDT(paySup.totalDue)}</p>
            <input required type="number" min={1} max={paySup.totalDue} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <input placeholder="নোট" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer">পেমেন্ট নিশ্চিত করুন</button>
          </form>
        </div>
      )}

      {/* Quick Add New Product Modal */}
      {prodModalOpen && (
        <div
          className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProdModalOpen(false);
          }}
        >
          <form onSubmit={handleQuickAddProduct} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">নতুন পণ্য যোগ করুন</h3>
              <button type="button" onClick={() => setProdModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-500">
              পণ্যটি সরাসরি ইনভেন্টরিতে সেভ হবে এবং ক্রয় তালিকায় যুক্ত হবে।
            </p>
            <input
              required
              placeholder="পণ্যের নাম *"
              value={prodForm.name}
              onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label>
                <span className="text-slate-500">ক্যাটাগরি</span>
                <select
                  value={prodForm.category}
                  onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-slate-500">ইউনিট</span>
                <select
                  value={prodForm.unit}
                  onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {PRODUCT_UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <label>
                <span className="text-slate-500">পরিমাণ</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={prodForm.quantity}
                  onChange={(e) => setProdForm({ ...prodForm, quantity: Number(e.target.value) })}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm"
                />
              </label>
              <label>
                <span className="text-slate-500">ক্রয় দর (৳)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={prodForm.rate}
                  onChange={(e) => setProdForm({ ...prodForm, rate: Number(e.target.value) })}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm"
                />
              </label>
              <label>
                <span className="text-slate-500">বিক্রয় মূল্য (৳)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={prodForm.sellingPrice}
                  onChange={(e) => setProdForm({ ...prodForm, sellingPrice: Number(e.target.value) })}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm"
                />
              </label>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setProdModalOpen(false)} className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer">
                বাতিল
              </button>
              <button type="submit" disabled={prodSaving} className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
                {prodSaving ? 'যোগ হচ্ছে...' : 'পণ্য যোগ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
