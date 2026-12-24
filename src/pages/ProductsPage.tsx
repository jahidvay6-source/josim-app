import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  QrCode,
  History,
  Upload,
  X,
  Package,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCode2,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { PRODUCT_CATEGORIES, PRODUCT_UNITS, type Product } from '../types/amgms';
import {
  compressImageFile,
  formatBDT,
  formatDisplayDateTime,
  makeDocNumber,
  safeImageSrc,
  todayISO,
} from '../lib/utils';
import { BarcodeSvg, QRCodeCanvas } from '../components/CodeViewer';
import { downloadStandaloneHtmlApp } from '../lib/exportStandaloneHtml';

type SortKey = 'name' | 'stock' | 'price';

const emptyForm = {
  id: '' as string,
  code: '',
  name: '',
  photo: '',
  category: 'Engine Oil',
  brand: '',
  model: '',
  variant: '',
  unit: 'Pcs',
  sku: '',
  barcode: '',
  qrCode: '',
  description: '',
  supplierId: '',
  supplierName: '',
  purchasePrice: 0,
  sellingPrice: 0,
  wholesalePrice: 0,
  currentStock: 0,
  minStockLimit: 5,
  maxStockLimit: 30,
  rackNumber: '',
  entryDate: todayISO(),
  expiryDate: '',
  warranty: '',
  status: 'active' as 'active' | 'inactive',
};

export function ProductsPage() {
  const {
    products,
    productCosts,
    suppliers,
    stockMovements,
    permissions,
    saveProduct,
    deleteProduct,
    logAudit,
  } = useAMGMS();
  const { toast, confirm } = useToast();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);

  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [codeProduct, setCodeProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [exportingHtml, setExportingHtml] = useState(false);

  const showHiddenHtmlExport = !__STANDALONE_HTML__ && search.trim().toUpperCase() === 'KW.JAHID';

  const handleDownloadHtml = async () => {
    if (__STANDALONE_HTML__) return;
    setExportingHtml(true);
    try {
      const res = await downloadStandaloneHtmlApp();
      await logAudit('export_html', 'system', `Downloaded fresh standalone HTML (${res.sizeMB} MB)`);
      toast(`সম্পূর্ণ HTML সফটওয়্যার ডাউনলোড হয়েছে (${res.sizeMB} MB)।`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'HTML ফাইল ডাউনলোড করা যায়নি।', 'error');
    } finally {
      setExportingHtml(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (catFilter !== 'all' && p.category !== catFilter) return false;
        if (stockFilter === 'low' && !(p.currentStock > 0 && p.currentStock <= p.minStockLimit)) return false;
        if (stockFilter === 'out' && p.currentStock > 0) return false;
        if (!q) return true;
        return [p.name, p.sku, p.barcode, p.category, p.brand, p.model, p.code]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sortKey === 'stock') return a.currentStock - b.currentStock;
        if (sortKey === 'price') return b.sellingPrice - a.sellingPrice;
        return a.name.localeCompare(b.name);
      });
  }, [products, search, catFilter, stockFilter, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openAdd = () => {
    const code = makeDocNumber('PRD');
    setForm({
      ...emptyForm,
      code,
      sku: code,
      barcode: String(Date.now()).slice(-10),
      qrCode: `AMGMS:${code}`,
      entryDate: todayISO(),
    });
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setForm({
      id: p.id,
      code: p.code,
      name: p.name,
      photo: p.photo || '',
      category: p.category,
      brand: p.brand || '',
      model: p.model || '',
      variant: p.variant || '',
      unit: p.unit || 'Pcs',
      sku: p.sku || '',
      barcode: p.barcode || '',
      qrCode: p.qrCode || '',
      description: p.description || '',
      supplierId: p.supplierId || '',
      supplierName: p.supplierName || '',
      purchasePrice: productCosts[p.id] || 0,
      sellingPrice: p.sellingPrice,
      wholesalePrice: p.wholesalePrice || p.sellingPrice,
      currentStock: p.currentStock,
      minStockLimit: p.minStockLimit,
      maxStockLimit: p.maxStockLimit || p.minStockLimit * 3,
      rackNumber: p.rackNumber || '',
      entryDate: p.entryDate || todayISO(),
      expiryDate: p.expiryDate || '',
      warranty: p.warranty || '',
      status: p.status,
    });
    setFormOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 420, 0.72);
      setForm((prev) => ({ ...prev, photo: dataUrl }));
      toast('ছবি যুক্ত হয়েছে।', 'success');
    } catch {
      toast('ছবি প্রসেস করতে সমস্যা হয়েছে।', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast('পণ্যের নাম আবশ্যক।', 'error');
      return;
    }
    setSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === form.supplierId);
      await saveProduct(
        {
          id: form.id || undefined,
          code: form.code,
          name: form.name.trim(),
          photo: form.photo,
          category: form.category,
          brand: form.brand.trim(),
          model: form.model.trim(),
          variant: form.variant.trim(),
          unit: form.unit,
          sku: form.sku.trim(),
          barcode: form.barcode.trim(),
          qrCode: form.qrCode.trim() || `AMGMS:${form.code}`,
          description: form.description.trim(),
          supplierId: form.supplierId,
          supplierName: sup?.name || form.supplierName,
          sellingPrice: Number(form.sellingPrice) || 0,
          wholesalePrice: Number(form.wholesalePrice) || Number(form.sellingPrice) || 0,
          currentStock: Number(form.currentStock) || 0,
          minStockLimit: Number(form.minStockLimit) || 0,
          maxStockLimit: Number(form.maxStockLimit) || 20,
          rackNumber: form.rackNumber.trim(),
          entryDate: form.entryDate,
          expiryDate: form.expiryDate,
          warranty: form.warranty.trim(),
          status: form.status,
        },
        permissions.viewPurchasePrice ? Number(form.purchasePrice) || 0 : undefined
      );
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    const ok = await confirm({
      title: 'পণ্য মুছে ফেলবেন?',
      message: `"${p.name}" স্থায়ীভাবে মুছে ফেলা হবে।`,
      confirmLabel: 'মুছে ফেলুন',
      danger: true,
    });
    if (ok) await deleteProduct(p.id);
  };

  const productMovements = historyProduct
    ? stockMovements.filter((m) => m.productId === historyProduct.id)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            পণ্য ম্যানেজমেন্ট
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            মোট {products.length} টি পণ্য · বারকোড, QR কোড, ছবি ও লেনদেনের ইতিহাস
          </p>
        </div>
        {permissions.manageProducts && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" />
            নতুন পণ্য যোগ করুন
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="নাম, SKU, Barcode, Category, Brand বা Model দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => { setCatFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          <option value="all">সব ক্যাটাগরি</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          {([
            { id: 'all', label: 'সব' },
            { id: 'low', label: 'কম স্টক' },
            { id: 'out', label: 'শেষ' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => { setStockFilter(t.id); setPage(1); }}
              className={`px-3 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                stockFilter === t.id ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
        >
          <option value="name">নাম অনুযায়ী</option>
          <option value="stock">কম স্টক আগে</option>
          <option value="price">বেশি দাম আগে</option>
        </select>
      </div>

      {showHiddenHtmlExport && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 p-5 sm:p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0">
              <FileCode2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">সম্পূর্ণ নতুন HTML সফটওয়্যার ডাউনলোড (Google লগইন সহ)</h2>
              <p className="text-xs text-indigo-100 mt-1 leading-relaxed max-w-2xl">
                কোনো বর্তমান ডাটা ছাড়াই সম্পূর্ণ নতুন অবস্থায়, সব পিকচার, সব ফিচার, Google কানেকশন এবং অনলাইন/অফলাইন সাপোর্ট সহ একক .html ফাইল ডাউনলোড হবে। ডাউনলোড করা ফাইল বা APK-এর ভেতরে এই HTML ডাউনলোড অপশন থাকবে না।
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exportingHtml}
            onClick={handleDownloadHtml}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {exportingHtml ? 'তৈরি হচ্ছে...' : 'সম্পূর্ণ HTML ডাউনলোড'}
          </button>
        </div>
      )}

      {/* Product Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">পণ্য</th>
                <th className="py-3 px-3 font-semibold">ক্যাটাগরি / ব্র্যান্ড</th>
                <th className="py-3 px-3 font-semibold">SKU / র‍্যাক</th>
                {permissions.viewPurchasePrice && (
                  <th className="py-3 px-3 font-semibold text-right">ক্রয়মূল্য</th>
                )}
                <th className="py-3 px-3 font-semibold text-right">বিক্রয়মূল্য</th>
                <th className="py-3 px-3 font-semibold text-right">স্টক</th>
                <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={permissions.viewPurchasePrice ? 7 : 6} className="py-12 text-center text-slate-400">
                    কোনো পণ্য পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                paginated.map((p) => {
                  const src = safeImageSrc(p.photo);
                  const isOos = p.currentStock <= 0;
                  const isLow = !isOos && p.currentStock <= p.minStockLimit;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          {src ? (
                            <img
                              src={src}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">{p.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{p.code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-slate-800 dark:text-slate-200">{p.category}</p>
                        <p className="text-xs text-slate-500">{p.brand || '—'} {p.model ? `· ${p.model}` : ''}</p>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                        <p>{p.sku}</p>
                        <p className="text-slate-400">র‍্যাক: {p.rackNumber || '—'}</p>
                      </td>
                      {permissions.viewPurchasePrice && (
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                          {formatBDT(productCosts[p.id] || 0)}
                        </td>
                      )}
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900 dark:text-white">{formatBDT(p.sellingPrice)}</p>
                        <p className="text-[11px] text-slate-400">পাইকারি: {formatBDT(p.wholesalePrice)}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <p className={`font-bold ${isOos ? 'text-rose-600' : isLow ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {p.currentStock} {p.unit}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {isOos ? 'স্টক শেষ' : isLow ? 'কম স্টক' : `সীমা ${p.minStockLimit}`}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" title="বিস্তারিত" onClick={() => setDetailProduct(p)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"><Eye className="w-4 h-4" /></button>
                          <button type="button" title="Barcode & QR" onClick={() => setCodeProduct(p)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 cursor-pointer"><QrCode className="w-4 h-4" /></button>
                          <button type="button" title="ইতিহাস" onClick={() => setHistoryProduct(p)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-600 cursor-pointer"><History className="w-4 h-4" /></button>
                          {permissions.manageProducts && (
                            <button type="button" title="এডিট" onClick={() => openEdit(p)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-600 cursor-pointer"><Edit2 className="w-4 h-4" /></button>
                          )}
                          {permissions.canDelete && (
                            <button type="button" title="মুছে ফেলুন" onClick={() => handleDelete(p)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>মোট {filtered.length} টি পণ্য · পৃষ্ঠা {page} / {totalPages}</span>
          <div className="flex items-center gap-1">
            <button type="button" disabled={page <= 1} onClick={() => setPage((x) => x - 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((x) => x + 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <form onSubmit={handleSubmit} className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {form.id ? 'পণ্য এডিট করুন' : 'নতুন পণ্য যোগ করুন'}
              </h2>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              {/* Photo */}
              <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-4">
                {safeImageSrc(form.photo) ? (
                  <img src={form.photo} alt="Preview" className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700" />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                    <Package className="w-6 h-6" />
                  </div>
                )}
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-4 h-4" />
                  ছবি আপলোড করুন
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                </label>
              </div>

              <label className="sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">পণ্যের নাম *</span>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">ক্যাটাগরি</span>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {PRODUCT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">ব্র্যান্ড</span>
                <input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">মডেল</span>
                <input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">ইউনিট / ভ্যারিয়েন্ট</span>
                <div className="mt-1 flex gap-2">
                  <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {PRODUCT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <input placeholder="Variant" value={form.variant} onChange={(e) => setForm({ ...form, variant: e.target.value })} className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">SKU</span>
                <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Barcode</span>
                <input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">সাপ্লায়ার</span>
                <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">নির্বাচন করুন</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              {permissions.viewPurchasePrice && (
                <label>
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">ক্রয়মূল্য (Admin Only) ৳</span>
                  <input type="number" min={0} step="any" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 font-mono" />
                </label>
              )}
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">বিক্রয়মূল্য ৳ *</span>
                <input type="number" required min={0} step="any" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">পাইকারি মূল্য ৳</span>
                <input type="number" min={0} step="any" value={form.wholesalePrice} onChange={(e) => setForm({ ...form, wholesalePrice: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">বর্তমান স্টক</span>
                <input type="number" min={0} value={form.currentStock} onChange={(e) => setForm({ ...form, currentStock: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Minimum Stock Limit</span>
                <input type="number" min={0} value={form.minStockLimit} onChange={(e) => setForm({ ...form, minStockLimit: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Maximum Stock Limit</span>
                <input type="number" min={0} value={form.maxStockLimit} onChange={(e) => setForm({ ...form, maxStockLimit: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">র‍্যাক / শেলফ নম্বর</span>
                <input value={form.rackNumber} onChange={(e) => setForm({ ...form, rackNumber: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">মেয়াদ (Expiry Date)</span>
                <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">ওয়ারেন্টি তথ্য</span>
                <input value={form.warranty} onChange={(e) => setForm({ ...form, warranty: e.target.value })} placeholder="যেমন: ১২ মাস রিপ্লেসমেন্ট" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">বিবরণ</span>
                <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer">বাতিল</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Detail Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{detailProduct.name}</h3>
              <button type="button" onClick={() => setDetailProduct(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {safeImageSrc(detailProduct.photo) && (
              <img src={detailProduct.photo} alt={detailProduct.name} className="mt-4 w-full h-44 object-cover rounded-xl bg-slate-100" />
            )}
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-slate-400">SKU / Code</dt><dd className="font-mono font-semibold">{detailProduct.sku} · {detailProduct.code}</dd></div>
              <div><dt className="text-slate-400">ক্যাটাগরি / ব্র্যান্ড</dt><dd className="font-semibold">{detailProduct.category} · {detailProduct.brand || '—'}</dd></div>
              <div><dt className="text-slate-400">বিক্রয়মূল্য</dt><dd className="font-mono font-bold text-blue-600">{formatBDT(detailProduct.sellingPrice)}</dd></div>
              <div><dt className="text-slate-400">পাইকারি মূল্য</dt><dd className="font-mono font-bold">{formatBDT(detailProduct.wholesalePrice)}</dd></div>
              {permissions.viewPurchasePrice && (
                <div><dt className="text-amber-600">ক্রয়মূল্য (Admin)</dt><dd className="font-mono font-bold text-amber-600">{formatBDT(productCosts[detailProduct.id] || 0)}</dd></div>
              )}
              <div><dt className="text-slate-400">স্টক / সীমা</dt><dd className="font-mono font-bold">{detailProduct.currentStock} {detailProduct.unit} (Min: {detailProduct.minStockLimit})</dd></div>
              <div><dt className="text-slate-400">র‍্যাক / শেলফ</dt><dd className="font-semibold">{detailProduct.rackNumber || '—'}</dd></div>
              <div><dt className="text-slate-400">ওয়ারেন্টি</dt><dd className="font-semibold">{detailProduct.warranty || '—'}</dd></div>
              <div><dt className="text-slate-400">সাপ্লায়ার</dt><dd className="font-semibold">{detailProduct.supplierName || '—'}</dd></div>
              <div><dt className="text-slate-400">মেয়াদ</dt><dd className="font-mono">{detailProduct.expiryDate || '—'}</dd></div>
            </dl>
            {detailProduct.description && <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{detailProduct.description}</p>}
          </div>
        </div>
      )}

      {/* Barcode & QR Modal */}
      {codeProduct && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Barcode & QR কোড</h3>
              <button type="button" onClick={() => setCodeProduct(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">{codeProduct.name}</p>
            <div className="bg-white p-4 rounded-xl border border-slate-200 inline-flex flex-col items-center gap-3">
              <QRCodeCanvas value={codeProduct.qrCode || codeProduct.sku} size={140} />
              <BarcodeSvg value={codeProduct.barcode || codeProduct.code} height={46} />
            </div>
            <p className="mt-3 text-xs font-mono text-slate-500">দাম: {formatBDT(codeProduct.sellingPrice)}</p>
          </div>
        </div>
      )}

      {/* Transaction History Modal */}
      {historyProduct && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">স্টক ও লেনদেন ইতিহাস</h3>
                <p className="text-xs text-slate-500">{historyProduct.name}</p>
              </div>
              <button type="button" onClick={() => setHistoryProduct(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {productMovements.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">এখনো কোনো লেনদেন ইতিহাস নেই।</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {productMovements.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{m.reason}</p>
                      <p className="text-slate-500">{formatDisplayDateTime(m.date)} · {m.type}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className={`font-bold ${m.quantityChange >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {m.quantityChange >= 0 ? '+' : ''}{m.quantityChange}
                      </p>
                      <p className="text-slate-400">{m.previousStock} → {m.newStock}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
