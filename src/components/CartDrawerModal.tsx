import React, { useMemo, useState } from 'react';
import {
  X,
  ShoppingCart,
  Package,
  Minus,
  Plus,
  Trash2,
  Pencil,
  Check,
  Tag,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import {
  PAYMENT_METHODS,
  type PaymentMethod,
  type Sale,
  type SaleItem,
} from '../types/amgms';
import {
  formatBDT,
  getFriendlyErrorMessage,
  makeDocNumber,
  nowISO,
  safeImageSrc,
} from '../lib/utils';

type DiscountKind = 'none' | 'fixed' | 'percent';

function calcLine(qty: number, price: number, dType: DiscountKind, dVal: number) {
  const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
  const safePrice = Math.max(0, Number(price) || 0);
  const safeVal = Math.max(0, Number(dVal) || 0);
  const gross = safeQty * safePrice;
  const discountAmount =
    dType === 'fixed'
      ? Math.min(gross, safeVal)
      : dType === 'percent'
      ? Math.min(gross, Math.round((gross * Math.min(100, safeVal)) / 100))
      : 0;
  const total = Math.max(0, gross - discountAmount);
  return { safeQty, safePrice, safeVal, gross, discountAmount, total };
}

export function CartDrawerModal() {
  const {
    cartModalOpen,
    setCartModalOpen,
    posCart,
    setPosCart,
    posSaleType,
    products,
    customers,
    permissions,
    recordSale,
    saveCustomer,
    setActiveReceipt,
  } = useAMGMS();
  const { toast } = useToast();

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  const [discountType, setDiscountType] = useState<DiscountKind>('none');
  const [discountValue, setDiscountValue] = useState(0);
  const [serviceCharge, setServiceCharge] = useState(0);
  const [additionalCharge, setAdditionalCharge] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paidInput, setPaidInput] = useState<string>('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Inline item editor popup inside Cart
  const [editingItem, setEditingItem] = useState<{
    item: SaleItem;
    maxStock: number;
    unit: string;
    quantity: number;
    unitPrice: number;
    discountType: DiscountKind;
    discountValue: number;
  } | null>(null);

  const totals = useMemo(() => {
    const hasProducts = posCart.length > 0;
    const itemDiscountTotal = posCart.reduce((s, i) => s + (Number(i.discountAmount) || 0), 0);
    const grossSubtotal = posCart.reduce(
      (s, i) => s + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0),
      0
    );
    const subtotal = posCart.reduce((s, i) => s + (Number(i.total) || 0), 0);
    const svcCharge = Math.max(0, Number(serviceCharge) || 0);
    const addCharge = Math.max(0, Number(additionalCharge) || 0);
    const chargesTotal = svcCharge + addCharge;
    const discountBase = hasProducts ? subtotal : chargesTotal;
    const discountAmount =
      discountType === 'fixed'
        ? Math.min(discountBase, Math.max(0, Number(discountValue) || 0))
        : discountType === 'percent'
        ? Math.min(
            discountBase,
            Math.round((discountBase * Math.max(0, Math.min(100, Number(discountValue) || 0))) / 100)
          )
        : 0;
    const grandTotal = Math.max(0, subtotal + chargesTotal - discountAmount);
    const parsedPaid = paidInput === '' ? grandTotal : Number(paidInput);
    const paidAmount = Number.isFinite(parsedPaid)
      ? Math.max(0, Math.min(grandTotal, parsedPaid))
      : grandTotal;
    const dueAmount = Math.max(0, grandTotal - paidAmount);
    return {
      hasProducts,
      grossSubtotal,
      itemDiscountTotal,
      subtotal,
      svcCharge,
      addCharge,
      chargesTotal,
      discountAmount,
      grandTotal,
      paidAmount,
      dueAmount,
    };
  }, [posCart, discountType, discountValue, serviceCharge, additionalCharge, paidInput]);

  if (!cartModalOpen) return null;

  const updateCartQty = (productId: string, nextQty: number) => {
    const p = products.find((x) => x.id === productId);
    if (nextQty <= 0) {
      setPosCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    if (p && nextQty > p.currentStock) {
      toast(`সর্বোচ্চ স্টক ${p.currentStock} ${p.unit}`, 'warning');
      return;
    }
    setPosCart((prev) =>
      prev.map((i) => {
        if (i.productId !== productId) return i;
        const c = calcLine(nextQty, i.unitPrice, i.discountType || 'none', i.discountValue || 0);
        return {
          ...i,
          quantity: c.safeQty,
          discountAmount: c.discountAmount,
          total: c.total,
        };
      })
    );
  };

  const handleOpenEdit = (item: SaleItem) => {
    const prod = products.find((p) => p.id === item.productId);
    setEditingItem({
      item,
      maxStock: Math.max(item.quantity, prod?.currentStock ?? item.quantity),
      unit: prod?.unit || 'Pcs',
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountType: item.discountType || 'none',
      discountValue: item.discountValue || 0,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const c = calcLine(
      Math.min(editingItem.maxStock, editingItem.quantity),
      editingItem.unitPrice,
      editingItem.discountType,
      editingItem.discountValue
    );
    setPosCart((prev) =>
      prev.map((x) =>
        x.productId === editingItem.item.productId
          ? {
              ...x,
              quantity: c.safeQty,
              unitPrice: c.safePrice,
              discountType: editingItem.discountType,
              discountValue: editingItem.discountType === 'none' ? 0 : c.safeVal,
              discountAmount: c.discountAmount,
              total: c.total,
            }
          : x
      )
    );
    toast('পণ্য আপডেট হয়েছে।', 'success');
    setEditingItem(null);
  };

  const handleCustomerPick = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
      setCustomerWhatsapp(c.whatsapp || c.phone);
      setCustomerAddress(c.address || '');
    }
  };

  const handleCheckout = async () => {
    const isServiceOnly = posCart.length === 0;
    if (isServiceOnly && totals.grandTotal <= 0 && totals.chargesTotal <= 0) {
      toast('সার্ভিস চার্জ, অতিরিক্ত চার্জ অথবা কমপক্ষে একটি পণ্য যোগ করুন।', 'error');
      return;
    }
    const finalName = customerName.trim() || 'Walk-in Customer';
    const hasCustomCustomer =
      (customerName.trim() !== '' && customerName.trim().toLowerCase() !== 'walk-in customer') ||
      customerPhone.trim() !== '';
    setSubmitting(true);
    try {
      let linkedCustomerId = customerId;
      if (!linkedCustomerId && (totals.dueAmount > 0 || hasCustomCustomer)) {
        const cleanPhone = customerPhone.trim();
        const cleanName = finalName.trim().toLowerCase();
        const existing = customers.find(
          (c) =>
            (cleanPhone && c.phone && c.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')) ||
            (cleanName !== 'walk-in customer' && c.name.trim().toLowerCase() === cleanName)
        );
        if (existing) {
          linkedCustomerId = existing.id;
        } else {
          linkedCustomerId = await saveCustomer({
            code: makeDocNumber('CUS'),
            name: finalName,
            phone: cleanPhone || 'N/A',
            whatsapp: customerWhatsapp.trim() || cleanPhone,
            address: customerAddress.trim(),
            type: posSaleType === 'wholesale' ? 'wholesale' : 'retail',
            totalPurchase: 0,
            totalPaid: 0,
            totalDue: 0,
            totalDiscount: 0,
            loyaltyPoints: 0,
          });
        }
      }

      const salePayload: Omit<Sale, 'id'> = {
        invoiceNumber: makeDocNumber('INV'),
        ...(linkedCustomerId ? { customerId: linkedCustomerId } : {}),
        customerName: finalName,
        customerPhone: customerPhone.trim(),
        customerWhatsapp: customerWhatsapp.trim() || customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        saleType: posSaleType,
        items: posCart,
        subtotal: totals.subtotal,
        discountType,
        discountValue: Number(discountValue) || 0,
        discountAmount: totals.discountAmount,
        serviceCharge: Number(serviceCharge) || 0,
        additionalCharge: Number(additionalCharge) || 0,
        grandTotal: totals.grandTotal,
        paidAmount: totals.paidAmount,
        dueAmount: totals.dueAmount,
        refundedAmount: 0,
        status: 'completed',
        paymentMethod,
        date: nowISO(),
        note: note.trim(),
      };

      const sale = await recordSale(salePayload);
      if (sale) {
        setActiveReceipt({
          kind: isServiceOnly ? 'service' : 'sale',
          title: isServiceOnly
            ? 'সার্ভিস বিল ইনভয়েস'
            : posSaleType === 'wholesale'
            ? 'পাইকারি বিক্রয় ইনভয়েস'
            : 'বিক্রয় ইনভয়েস',
          number: sale.invoiceNumber,
          date: sale.date,
          partyLabel: 'কাস্টমার',
          partyName: sale.customerName,
          partyPhone: sale.customerPhone,
          partyWhatsapp: sale.customerWhatsapp,
          partyAddress: sale.customerAddress,
          items: (sale.items || []).map((i) => {
            const parts: string[] = [];
            if (i.discountAmount && i.discountAmount > 0) {
              parts.push(`ডিসকাউন্ট: -${formatBDT(i.discountAmount)}`);
            }
            if (i.warranty) {
              parts.push(`ওয়ারেন্টি: ${i.warranty}`);
            }
            return {
              name: i.productName,
              qty: i.quantity,
              unitPrice: i.unitPrice,
              total: i.total,
              extra: parts.length > 0 ? parts.join(' · ') : undefined,
            };
          }),
          subtotal: sale.subtotal,
          discount: sale.discountAmount,
          serviceCharge: sale.serviceCharge,
          additionalCharge: sale.additionalCharge,
          grandTotal: sale.grandTotal,
          paidAmount: sale.paidAmount,
          dueAmount: sale.dueAmount,
          paymentMethod: sale.paymentMethod,
          note: sale.note,
        });

        setPosCart([]);
        setCustomerId('');
        setCustomerName('');
        setCustomerPhone('');
        setCustomerWhatsapp('');
        setCustomerAddress('');
        setDiscountType('none');
        setDiscountValue(0);
        setServiceCharge(0);
        setAdditionalCharge(0);
        setPaidInput('');
        setNote('');
        setCartModalOpen(false);
      }
    } catch (err) {
      toast(
        getFriendlyErrorMessage(err, 'বিক্রয় সম্পন্ন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'),
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const editPreview = editingItem
    ? calcLine(
        editingItem.quantity,
        editingItem.unitPrice,
        editingItem.discountType,
        editingItem.discountValue
      )
    : null;

  return (
    <div
      className="fixed inset-0 z-[9970] flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) setCartModalOpen(false);
      }}
    >
      <div className="w-full max-w-5xl max-h-[92vh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
        {/* Colorful Cart Header */}
        <div className="bg-gradient-to-r from-violet-600 via-blue-600 to-teal-500 px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold leading-tight truncate">
                {posCart.length > 0 ? `কার্ট (${posCart.length} টি পণ্য)` : 'কার্ট'}
              </h2>
              <p className="text-xs text-blue-100 font-mono tabular-nums">
                সর্বমোট বিল: <span className="font-extrabold text-amber-300">{formatBDT(totals.grandTotal)}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {posCart.length > 0 && (
              <button
                type="button"
                onClick={() => setPosCart([])}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                সব মুছুন
              </button>
            )}
            <button
              type="button"
              onClick={() => setCartModalOpen(false)}
              className="w-9 h-9 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Items List (Only shown when products are added — NO Purchase Price) */}
            {posCart.length > 0 && (
              <div className="lg:col-span-7 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  নির্বাচিত পণ্যসমূহ
                </h3>
                {posCart.map((item) => {
                  const img = safeImageSrc(item.photo);
                  return (
                    <div
                      key={item.productId}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 p-3 flex flex-wrap sm:flex-nowrap items-center gap-3"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                        {img ? (
                          <img src={img} alt={item.productName} className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-5 h-5 text-slate-400" />
                        )}
                      </div>

                      <div className="flex-1 min-w-[140px]">
                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                          {item.productName}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums mt-0.5">
                          <span className="text-blue-600 dark:text-blue-400 font-bold">
                            বিক্রয়: {formatBDT(item.unitPrice)}
                          </span>
                          {item.originalPrice !== undefined && item.originalPrice !== item.unitPrice && (
                            <span className="line-through text-slate-400 text-[11px]">
                              {formatBDT(item.originalPrice)}
                            </span>
                          )}
                          {item.discountAmount && item.discountAmount > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 font-sans text-[11px] font-semibold">
                              · ছাড় -{formatBDT(item.discountAmount)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => updateCartQty(item.productId, Number(e.target.value))}
                          className="w-10 text-center text-xs font-mono font-extrabold bg-transparent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right font-mono tabular-nums min-w-[70px] shrink-0">
                        <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatBDT(item.total)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          title="এডিট"
                          className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, 0)}
                          title="মুছুন"
                          className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

              {/* Right: Customer & Payment Summary (Always active — NO Purchase Price or Profit) */}
              <div className={posCart.length > 0 ? 'lg:col-span-5 space-y-3.5' : 'lg:col-span-12 max-w-xl mx-auto w-full space-y-3.5'}>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    কাস্টমার তথ্য
                  </p>
                  <select
                    value={customerId}
                    onChange={(e) => handleCustomerPick(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">নতুন বা Walk-in কাস্টমার</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.phone} {c.totalDue > 0 ? `(বকেয়া ${formatBDT(c.totalDue)})` : ''}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="কাস্টমার নাম"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      placeholder="মোবাইল নম্বর"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <input
                      placeholder="WhatsApp নম্বর"
                      value={customerWhatsapp}
                      onChange={(e) => setCustomerWhatsapp(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <input
                      placeholder="ঠিকানা"
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={discountType}
                      onChange={(e) => {
                        const val = e.target.value as DiscountKind;
                        setDiscountType(val);
                        if (val === 'none') setDiscountValue(0);
                      }}
                      className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="none">ছাড় নেই</option>
                      <option value="fixed">ছাড় (৳)</option>
                      <option value="percent">ছাড় (%)</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      disabled={discountType === 'none'}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value))}
                      placeholder="মান"
                      className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono disabled:opacity-50"
                    />
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <label>
                      <span className="text-[11px] text-slate-500">সার্ভিস চার্জ</span>
                      <input
                        type="number"
                        min={0}
                        value={serviceCharge}
                        onChange={(e) => setServiceCharge(Number(e.target.value))}
                        className="mt-0.5 w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                    </label>
                    <label>
                      <span className="text-[11px] text-slate-500">অতিরিক্ত চার্জ</span>
                      <input
                        type="number"
                        min={0}
                        value={additionalCharge}
                        onChange={(e) => setAdditionalCharge(Number(e.target.value))}
                        className="mt-0.5 w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                    </label>
                    <label>
                      <span className="text-[11px] text-emerald-600 font-bold">পরিশোধ (৳)</span>
                      <input
                        type="number"
                        min={0}
                        value={paidInput}
                        onChange={(e) => setPaidInput(e.target.value)}
                        placeholder={String(totals.grandTotal)}
                        className="mt-0.5 w-full px-2 py-1.5 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/25 font-mono font-bold"
                      />
                    </label>
                  </div>

                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="নোট (ঐচ্ছিক)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>

                {/* Totals */}
                <div className="rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50/70 dark:from-slate-800/80 dark:to-slate-800/50 border border-blue-200/70 dark:border-slate-700 p-3.5 space-y-1 font-mono text-xs tabular-nums">
                  {totals.hasProducts && (
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-500">পণ্যের মোট</span>
                      <span>{formatBDT(totals.grossSubtotal)}</span>
                    </div>
                  )}
                  {totals.hasProducts && totals.itemDiscountTotal > 0 && (
                    <div className="flex justify-between text-rose-600">
                      <span className="font-sans">আইটেম ডিসকাউন্ট</span>
                      <span>-{formatBDT(totals.itemDiscountTotal)}</span>
                    </div>
                  )}
                  {totals.svcCharge > 0 && (
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-500">সার্ভিস চার্জ</span>
                      <span>{formatBDT(totals.svcCharge)}</span>
                    </div>
                  )}
                  {totals.addCharge > 0 && (
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-500">অতিরিক্ত চার্জ</span>
                      <span>{formatBDT(totals.addCharge)}</span>
                    </div>
                  )}
                  {totals.discountAmount > 0 && (
                    <div className="flex justify-between text-rose-600">
                      <span className="font-sans">মোট ডিসকাউন্ট</span>
                      <span>-{formatBDT(totals.discountAmount)}</span>
                    </div>
                  )}
                  <div className={`flex justify-between text-base font-extrabold text-slate-900 dark:text-white ${totals.hasProducts || totals.svcCharge > 0 || totals.addCharge > 0 || totals.discountAmount > 0 ? 'pt-1.5 border-t border-blue-200/80 dark:border-slate-700' : ''}`}>
                    <span className="font-sans">সর্বমোট বিল</span>
                    <span className="text-blue-700 dark:text-blue-400">
                      {formatBDT(totals.grandTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span className="font-sans">পরিশোধ</span>
                    <span>{formatBDT(totals.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between text-rose-600 font-bold">
                    <span className="font-sans">বকেয়া</span>
                    <span>{formatBDT(totals.dueAmount)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting || !permissions.manageSales || (posCart.length === 0 && totals.grandTotal <= 0)}
                  onClick={handleCheckout}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600 hover:from-emerald-700 hover:via-teal-700 hover:to-blue-700 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <Check className="w-5 h-5" />
                  {submitting
                    ? 'সম্পন্ন হচ্ছে...'
                    : totals.hasProducts
                    ? `ক্রয় / বিক্রয় সম্পন্ন করুন (${formatBDT(totals.grandTotal)})`
                    : `বিল সম্পন্ন করুন (${formatBDT(totals.grandTotal)})`}
                </button>
              </div>
          </div>
        </div>
      </div>

      {/* Inline Item Edit Modal inside Cart */}
      {editingItem && editPreview && (
        <div
          className="fixed inset-0 z-[9980] flex items-center justify-center bg-slate-950/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingItem(null);
          }}
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-4 text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold truncate">{editingItem.item.productName}</h4>
                <p className="text-[11px] text-blue-100">
                  স্টক: {editingItem.maxStock} {editingItem.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">পরিমাণ</label>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem({
                        ...editingItem,
                        quantity: Math.max(1, editingItem.quantity - 1),
                      })
                    }
                    className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={editingItem.maxStock}
                    value={editingItem.quantity}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        quantity: Math.max(1, Math.min(editingItem.maxStock, Number(e.target.value) || 1)),
                      })
                    }
                    className="flex-1 h-10 text-center font-mono font-extrabold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem({
                        ...editingItem,
                        quantity: Math.min(editingItem.maxStock, editingItem.quantity + 1),
                      })
                    }
                    className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  বিক্রয় মূল্য (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editingItem.unitPrice}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      unitPrice: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1 w-full h-10 px-3 font-mono font-extrabold rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/25 text-blue-700 dark:text-blue-300"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-rose-500" /> ডিসকাউন্ট
                </label>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  <select
                    value={editingItem.discountType}
                    onChange={(e) => {
                      const next = e.target.value as DiscountKind;
                      setEditingItem({
                        ...editingItem,
                        discountType: next,
                        discountValue: next === 'none' ? 0 : editingItem.discountValue,
                      });
                    }}
                    className="col-span-2 h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="none">নেই</option>
                    <option value="fixed">টাকা (৳)</option>
                    <option value="percent">শতাংশ (%)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={editingItem.discountType === 'none'}
                    value={editingItem.discountValue}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        discountValue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs disabled:opacity-45"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3 flex justify-between items-center font-mono">
                <span className="font-sans text-xs font-bold text-slate-700 dark:text-slate-200">
                  সর্বমোট মূল্য
                </span>
                <span className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatBDT(editPreview.total)}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  ওকে — আপডেট করুন
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
