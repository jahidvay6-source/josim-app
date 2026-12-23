import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  ShoppingCart,
  Receipt,
  RotateCcw,
  Package,
  X,
  Check,
  Tag,
  ArrowLeft,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import type { Product, Sale, SaleItem } from '../types/amgms';
import {
  formatBDT,
  formatDisplayDateTime,
  safeImageSrc,
} from '../lib/utils';
import { SalesReturnModal } from '../components/SalesReturnModal';

type DiscountKind = 'none' | 'fixed' | 'percent';

interface ItemModalState {
  product: Product;
  quantity: number;
  unitPrice: number;
  discountType: DiscountKind;
  discountValue: number;
  isEditingCart: boolean;
}

function calcItemTotals(quantity: number, unitPrice: number, discountType: DiscountKind, discountValue: number) {
  const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
  const safePrice = Math.max(0, Number(unitPrice) || 0);
  const safeVal = Math.max(0, Number(discountValue) || 0);
  const gross = safeQty * safePrice;
  const discountAmount =
    discountType === 'fixed'
      ? Math.min(gross, safeVal)
      : discountType === 'percent'
      ? Math.min(gross, Math.round((gross * Math.min(100, safeVal)) / 100))
      : 0;
  const total = Math.max(0, gross - discountAmount);
  return { safeQty, safePrice, safeVal, gross, discountAmount, total };
}

export function SalesPage() {
  const {
    settings,
    products,
    sales,
    permissions,
    setActiveReceipt,
    setActivePage,
    posCart,
    setPosCart,
    posSaleType,
    setPosSaleType,
  } = useAMGMS();
  const { toast } = useToast();

  const [tab, setTab] = useState<'pos' | 'history'>('pos');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Popup modal when tapping any product card
  const [itemModal, setItemModal] = useState<ItemModalState | null>(null);

  // Return / Refund modal state
  const [refundTarget, setRefundTarget] = useState<Sale | null>(null);
  const [historySearch, setHistorySearch] = useState('');

  // Admin-configured POS branding (ONLY shows if Admin explicitly added logo, banner, or posShopName)
  const bannerSrc = safeImageSrc(settings.garageBanner);
  const logoSrc = safeImageSrc(settings.garageLogo);
  const posName = (settings.posShopName || '').trim();
  const hasPosBranding = Boolean(bannerSrc || logoSrc || posName);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.status === 'active' && p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status !== 'active') return false;
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return [p.name, p.sku, p.barcode, p.code, p.brand, p.category]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q));
    });
  }, [products, search, selectedCategory]);

  const cartQtyMap = useMemo(() => {
    const map: Record<string, number> = {};
    posCart.forEach((i) => {
      map[i.productId] = i.quantity;
    });
    return map;
  }, [posCart]);

  const openProductPopup = (product: Product) => {
    if (product.currentStock <= 0) {
      toast('এই পণ্যের স্টক শেষ!', 'error');
      return;
    }
    const existing = posCart.find((i) => i.productId === product.id);
    const defaultPrice =
      posSaleType === 'wholesale'
        ? product.wholesalePrice || product.sellingPrice
        : product.sellingPrice;

    if (existing) {
      setItemModal({
        product,
        quantity: existing.quantity,
        unitPrice: existing.unitPrice,
        discountType: existing.discountType || 'none',
        discountValue: existing.discountValue || 0,
        isEditingCart: true,
      });
    } else {
      setItemModal({
        product,
        quantity: 1,
        unitPrice: Number(defaultPrice) || 0,
        discountType: 'none',
        discountValue: 0,
        isEditingCart: false,
      });
    }
  };

  const confirmModalToCart = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!itemModal) return;
    const { product, quantity, unitPrice, discountType: dType, discountValue: dVal } = itemModal;
    const clampedQty = Math.min(Math.max(1, Math.floor(Number(quantity) || 1)), Math.max(1, product.currentStock));
    if (quantity > product.currentStock) {
      toast(`সর্বোচ্চ স্টক ${product.currentStock} ${product.unit}`, 'warning');
    }
    const calc = calcItemTotals(clampedQty, unitPrice, dType, dVal);
    const defaultSellPrice =
      posSaleType === 'wholesale'
        ? product.wholesalePrice || product.sellingPrice
        : product.sellingPrice;

    const newItem: SaleItem = {
      productId: product.id,
      productName: product.name,
      photo: product.photo || '',
      sku: product.sku || '',
      quantity: calc.safeQty,
      originalPrice: Number(defaultSellPrice) || 0,
      unitPrice: calc.safePrice,
      discountType: dType,
      discountValue: dType === 'none' ? 0 : calc.safeVal,
      discountAmount: calc.discountAmount,
      total: calc.total,
      warranty: product.warranty || '',
    };

    setPosCart((prev) => {
      const idx = prev.findIndex((x) => x.productId === product.id);
      if (idx >= 0) {
        return prev.map((x) => (x.productId === product.id ? newItem : x));
      }
      return [...prev, newItem];
    });

    toast(
      itemModal.isEditingCart
        ? `${product.name} কার্টে আপডেট হয়েছে।`
        : `${product.name} কার্টে যোগ হয়েছে।`,
      'success'
    );
    setItemModal(null);
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const q = search.trim().toLowerCase();
      const exact = products.find(
        (p) =>
          p.status === 'active' &&
          (p.barcode?.toLowerCase() === q || p.sku?.toLowerCase() === q || p.code?.toLowerCase() === q)
      );
      if (exact) {
        openProductPopup(exact);
        setSearch('');
      }
    }
  };

  const openSaleReceipt = (s: Sale) => {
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
        extra: i.returnedQty ? `রিটার্ন: ${i.returnedQty}` : undefined,
      })),
      subtotal: s.subtotal,
      discount: s.discountAmount,
      serviceCharge: s.serviceCharge,
      additionalCharge: s.additionalCharge,
      grandTotal: s.grandTotal,
      paidAmount: s.paidAmount,
      dueAmount: s.dueAmount,
      paymentMethod: s.paymentMethod,
      note: s.note,
    });
  };

  const filteredSales = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter((s) =>
      [s.invoiceNumber, s.customerName, s.customerPhone, s.paymentMethod]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(q))
    );
  }, [sales, historySearch]);

  const modalPreview = itemModal
    ? calcItemTotals(
        itemModal.quantity,
        itemModal.unitPrice,
        itemModal.discountType,
        itemModal.discountValue
      )
    : null;

  return (
    <div className="space-y-4">
      {/* Admin-Configured Shop Banner / Logo / Name ONLY (renders NOTHING if none configured) */}
      {tab === 'pos' && hasPosBranding && (
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          {bannerSrc ? (
            <div className="relative h-32 sm:h-44 w-full">
              <img
                src={bannerSrc}
                alt={posName || 'Shop Banner'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {(logoSrc || posName) && (
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-4 sm:p-5 gap-3">
                  {logoSrc && (
                    <img
                      src={logoSrc}
                      alt={posName || 'Shop Logo'}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-white/80 bg-white shadow-md shrink-0"
                    />
                  )}
                  {posName && (
                    <h2 className="text-lg sm:text-2xl font-extrabold text-white drop-shadow-sm truncate">
                      {posName}
                    </h2>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-gradient-to-r from-violet-600 via-blue-600 to-teal-500 p-4 sm:p-5 flex items-center gap-3.5 text-white">
              {logoSrc && (
                <img
                  src={logoSrc}
                  alt={posName || 'Shop Logo'}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-white/75 bg-white shadow-md shrink-0"
                />
              )}
              {posName && (
                <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight truncate">
                  {posName}
                </h2>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'pos' ? (
        <div className="space-y-4">
          {/* Clean Compact Search, Retail/Wholesale & History Toggle Bar */}
          <div className="rounded-2xl border border-blue-200/70 dark:border-slate-800 bg-gradient-to-r from-blue-50/70 via-white to-indigo-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/25 p-3.5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleBarcodeEnter}
                  placeholder="নাম, SKU বা Barcode স্ক্যান..."
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPosSaleType('retail')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                    posSaleType === 'retail'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  রিটেইল
                </button>
                <button
                  type="button"
                  onClick={() => setPosSaleType('wholesale')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                    posSaleType === 'wholesale'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  পাইকারি
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActivePage('sales_list')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 hover:bg-indigo-100 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer whitespace-nowrap"
              >
                <Receipt className="w-3.5 h-3.5" />
                বেচাকেনা লিস্ট ({sales.length})
              </button>
            </div>

            {categories.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                      selectedCategory === cat
                        ? 'bg-gradient-to-r from-slate-900 to-indigo-900 dark:from-white dark:to-blue-100 text-white dark:text-slate-900 shadow-sm'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400'
                    }`}
                  >
                    {cat === 'ALL' ? 'সব পণ্য' : cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Grid (Cart section removed from below; now lives in bottom nav Cart button!) */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-14 text-center text-sm text-slate-400">
              কোনো পণ্য পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {filteredProducts.map((p) => {
                const src = safeImageSrc(p.photo);
                const sellingPrice =
                  posSaleType === 'wholesale' ? p.wholesalePrice || p.sellingPrice : p.sellingPrice;
                const oos = p.currentStock <= 0;
                const inCartQty = cartQtyMap[p.id] || 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={oos}
                    onClick={() => openProductPopup(p)}
                    className={`group relative text-left rounded-2xl border p-3 bg-white dark:bg-slate-900 transition-all flex flex-col justify-between ${
                      oos
                        ? 'opacity-50 border-slate-200 dark:border-slate-800 cursor-not-allowed'
                        : inCartQty > 0
                        ? 'border-emerald-500 ring-2 ring-emerald-500/20 shadow-md cursor-pointer hover:-translate-y-0.5'
                        : 'border-slate-200 dark:border-slate-800 hover:border-blue-500 hover:shadow-md hover:-translate-y-0.5 cursor-pointer'
                    }`}
                  >
                    {inCartQty > 0 && (
                      <span className="absolute top-2 right-2 z-10 inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-mono text-[11px] font-extrabold shadow-sm">
                        ×{inCartQty}
                      </span>
                    )}

                    <div>
                      <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 mb-2.5 flex items-center justify-center">
                        {src ? (
                          <img
                            src={src}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <Package className="w-8 h-8 text-slate-400" />
                        )}
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {p.name}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                        {p.brand ? `${p.brand} · ` : ''}
                        {p.sku}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                      <div>
                        <span className="text-[10px] text-slate-400 block leading-none">
                          বিক্রয় মূল্য
                        </span>
                        <span className="font-mono text-sm font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
                          {formatBDT(sellingPrice)}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          oos
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600'
                            : p.currentStock <= p.minStockLimit
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600'
                        }`}
                      >
                        {oos ? 'শেষ' : `${p.currentStock} ${p.unit}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Sales History View */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <button
              type="button"
              onClick={() => setTab('pos')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              নতুন বিক্রয়
            </button>
            <div className="relative flex-1 max-w-md min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="ইনভয়েস নং, কাস্টমার নাম বা ফোন..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">ইনভয়েস</th>
                    <th className="py-3 px-3 font-semibold">কাস্টমার</th>
                    <th className="py-3 px-3 font-semibold">তারিখ</th>
                    <th className="py-3 px-3 font-semibold text-right">মোট</th>
                    <th className="py-3 px-3 font-semibold text-right">পরিশোধ</th>
                    <th className="py-3 px-3 font-semibold text-right">বকেয়া</th>
                    <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSales.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        কোনো বিক্রয় রেকর্ড পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    filteredSales.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono text-xs font-bold">
                          <p>{s.invoiceNumber}</p>
                          <p className="text-slate-400 font-sans font-normal">
                            {s.paymentMethod} · {s.status}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {s.customerName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono">
                            {s.customerPhone || '—'}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">
                          {formatDisplayDateTime(s.date)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold">
                          {formatBDT(s.grandTotal)}
                          {s.refundedAmount > 0 && (
                            <p className="text-[11px] text-rose-600">
                              রিফান্ড: {formatBDT(s.refundedAmount)}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                          {formatBDT(s.paidAmount)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 font-semibold">
                          {formatBDT(s.dueAmount)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openSaleReceipt(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 text-xs font-semibold cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5" /> রসিদ
                            </button>
                            {permissions.viewProfitReport && s.status !== 'refunded' && (
                              <button
                                type="button"
                                onClick={() => setRefundTarget(s)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-semibold cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> রিটার্ন
                              </button>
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
        </div>
      )}

      {/* PRODUCT ADD / EDIT POPUP MODAL (ONLY SELLING PRICE — NO PURCHASE PRICE) */}
      {itemModal && modalPreview && (
        <div
          className="fixed inset-0 z-[9975] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setItemModal(null);
          }}
        >
          <form
            onSubmit={confirmModalToCart}
            className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-violet-600 via-blue-600 to-teal-500 p-4 text-white flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl overflow-hidden bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                {safeImageSrc(itemModal.product.photo) ? (
                  <img
                    src={safeImageSrc(itemModal.product.photo)!}
                    alt={itemModal.product.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Package className="w-7 h-7 text-white" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base leading-tight line-clamp-2">
                  {itemModal.product.name}
                </h3>
                <p className="text-xs text-blue-100 mt-0.5 font-mono">
                  {itemModal.product.sku} · স্টক: {itemModal.product.currentStock}{' '}
                  {itemModal.product.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItemModal(null)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Quantity */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    পরিমাণ (কত পিস / {itemModal.product.unit})
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 5].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={preset > itemModal.product.currentStock}
                        onClick={() => setItemModal({ ...itemModal, quantity: preset })}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold cursor-pointer disabled:opacity-35 ${
                          itemModal.quantity === preset
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setItemModal({
                        ...itemModal,
                        quantity: Math.max(1, itemModal.quantity - 1),
                      })
                    }
                    className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={itemModal.product.currentStock}
                    value={itemModal.quantity}
                    onChange={(e) =>
                      setItemModal({
                        ...itemModal,
                        quantity: Math.max(
                          1,
                          Math.min(
                            itemModal.product.currentStock,
                            Math.floor(Number(e.target.value) || 1)
                          )
                        ),
                      })
                    }
                    className="flex-1 h-11 text-center text-lg font-mono font-extrabold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setItemModal({
                        ...itemModal,
                        quantity: Math.min(itemModal.product.currentStock, itemModal.quantity + 1),
                      })
                    }
                    className="w-11 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Editable Selling Price (ONLY selling price — NO purchase price) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    বিক্রয় মূল্য (৳ প্রতি {itemModal.product.unit})
                  </label>
                  <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 font-semibold">
                    নির্ধারিত: {formatBDT(posSaleType === 'wholesale' ? itemModal.product.wholesalePrice || itemModal.product.sellingPrice : itemModal.product.sellingPrice)}
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={itemModal.unitPrice}
                  onChange={(e) =>
                    setItemModal({
                      ...itemModal,
                      unitPrice: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full h-11 px-4 text-base font-mono font-extrabold rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/25 text-blue-700 dark:text-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              {/* Optional Item Discount */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-rose-500" />
                  ডিসকাউন্ট (ঐচ্ছিক)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={itemModal.discountType}
                    onChange={(e) => {
                      const next = e.target.value as DiscountKind;
                      setItemModal({
                        ...itemModal,
                        discountType: next,
                        discountValue: next === 'none' ? 0 : itemModal.discountValue,
                      });
                    }}
                    className="col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="none">কোনো ডিসকাউন্ট নেই</option>
                    <option value="fixed">নির্দিষ্ট টাকা (৳)</option>
                    <option value="percent">শতাংশ (%)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={itemModal.discountType === 'none'}
                    value={itemModal.discountValue}
                    onChange={(e) =>
                      setItemModal({
                        ...itemModal,
                        discountValue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    placeholder="0"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm font-bold disabled:opacity-45"
                  />
                </div>
              </div>

              {/* Live Price Summary */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/70 dark:from-emerald-950/35 dark:to-teal-950/25 border border-emerald-200/80 dark:border-emerald-900/50 p-3.5 space-y-1 font-mono text-xs tabular-nums">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span className="font-sans">
                    মোট দাম ({modalPreview.safeQty} × {formatBDT(modalPreview.safePrice)})
                  </span>
                  <span>{formatBDT(modalPreview.gross)}</span>
                </div>
                {modalPreview.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-600 font-bold">
                    <span className="font-sans">ডিসকাউন্ট</span>
                    <span>-{formatBDT(modalPreview.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1.5 border-t border-emerald-200 dark:border-emerald-900/60">
                  <span className="font-sans text-sm font-extrabold text-slate-900 dark:text-white">
                    সর্বমোট মূল্য
                  </span>
                  <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                    {formatBDT(modalPreview.total)}
                  </span>
                </div>
              </div>

              {/* OK & Cancel Buttons */}
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setItemModal(null)}
                  className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold shadow-md shadow-emerald-600/20 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {itemModal.isEditingCart ? 'ওকে — আপডেট করুন' : 'ওকে — কার্টে যোগ করুন'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Return / Refund Modal with editable deduction amount */}
      <SalesReturnModal sale={refundTarget} onClose={() => setRefundTarget(null)} />
    </div>
  );
}
