import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Wrench, Receipt, MessageCircle, X, Edit2 } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import {
  PAYMENT_METHODS,
  type PaymentMethod,
  type ServiceJob,
  type ServiceStatus,
  type ServiceUsedPart,
} from '../types/amgms';
import { buildWhatsAppUrl, formatBDT, formatDisplayDateTime, makeDocNumber, nowISO } from '../lib/utils';
import { fillTemplate } from '../lib/i18n';

const SERVICE_STATUSES: ServiceStatus[] = ['Pending', 'In Progress', 'Completed', 'Delivered'];
const SERVICE_TYPES = [
  'Master Service',
  'Engine Overhaul',
  'Oil Change & Tune-up',
  'Brake & Chain Service',
  'Electrical & Battery',
  'Tire & Tube Replacement',
  'Wash & Polish',
  'Custom Repair',
];

const emptyJob = {
  id: '',
  jobCardNumber: '',
  customerId: '',
  customerName: '',
  customerPhone: '',
  customerWhatsapp: '',
  bikeBrand: '',
  bikeModel: '',
  regNumber: '',
  engineNumber: '',
  chassisNumber: '',
  mechanicName: '',
  serviceType: 'Master Service',
  usedParts: [] as ServiceUsedPart[],
  serviceCharge: 500,
  laborCharge: 0,
  discount: 0,
  paidAmount: 0,
  paymentMethod: 'Cash' as PaymentMethod,
  status: 'Pending' as ServiceStatus,
  notes: '',
  date: nowISO(),
};

export function ServicesPage() {
  const {
    services,
    products,
    productCosts,
    customers,
    employees,
    settings,
    permissions,
    saveServiceJob,
    saveCustomer,
    deleteServiceJob,
    setActiveReceipt,
  } = useAMGMS();
  const { toast, confirm } = useToast();

  const [filterStatus, setFilterStatus] = useState<'all' | ServiceStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyJob });
  const [pickPartId, setPickPartId] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () => (filterStatus === 'all' ? services : services.filter((s) => s.status === filterStatus)),
    [services, filterStatus]
  );

  const partsCost = form.usedParts.reduce((s, p) => s + p.total, 0);
  const totalBill = Math.max(0, partsCost + (Number(form.serviceCharge) || 0) + (Number(form.laborCharge) || 0) - (Number(form.discount) || 0));
  const dueAmount = Math.max(0, totalBill - (Number(form.paidAmount) || 0));

  const addUsedPart = () => {
    const p = products.find((x) => x.id === pickPartId);
    if (!p) return;
    if (p.currentStock <= 0) {
      toast('এই পার্টসের স্টক শেষ!', 'error');
      return;
    }
    setForm((prev) => {
      if (prev.usedParts.some((u) => u.productId === p.id)) return prev;
      return {
        ...prev,
        usedParts: [
          ...prev.usedParts,
          {
            productId: p.id,
            productName: p.name,
            quantity: 1,
            unitPrice: p.sellingPrice,
            unitCostAtUse: productCosts[p.id] || 0,
            total: p.sellingPrice,
          },
        ],
      };
    });
    setPickPartId('');
  };

  const openNew = () => {
    setForm({ ...emptyJob, jobCardNumber: makeDocNumber('JC'), date: nowISO() });
    setModalOpen(true);
  };

  const openEdit = (j: ServiceJob) => {
    setForm({
      id: j.id,
      jobCardNumber: j.jobCardNumber,
      customerId: j.customerId || '',
      customerName: j.customerName,
      customerPhone: j.customerPhone || '',
      customerWhatsapp: j.customerWhatsapp || '',
      bikeBrand: j.bikeBrand,
      bikeModel: j.bikeModel,
      regNumber: j.regNumber || '',
      engineNumber: j.engineNumber || '',
      chassisNumber: j.chassisNumber || '',
      mechanicName: j.mechanicName || '',
      serviceType: j.serviceType,
      usedParts: j.usedParts || [],
      serviceCharge: j.serviceCharge || 0,
      laborCharge: j.laborCharge || 0,
      discount: j.discount || 0,
      paidAmount: j.paidAmount || 0,
      paymentMethod: j.paymentMethod || 'Cash',
      status: j.status,
      notes: j.notes || '',
      date: j.date,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim() || !form.bikeBrand.trim()) {
      toast('কাস্টমার ও মোটরসাইকেলের ব্র্যান্ড আবশ্যক।', 'error');
      return;
    }
    setBusy(true);
    try {
      let linkedCustomerId = form.customerId;
      const cleanName = form.customerName.trim();
      const cleanPhone = form.customerPhone.trim();

      if (!linkedCustomerId && dueAmount > 0) {
        const existing = customers.find(
          (c) =>
            (cleanPhone && c.phone && c.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')) ||
            (cleanName && c.name.trim().toLowerCase() === cleanName.toLowerCase())
        );
        if (existing) {
          linkedCustomerId = existing.id;
        } else {
          linkedCustomerId = await saveCustomer({
            code: makeDocNumber('CUS'),
            name: cleanName,
            phone: cleanPhone || 'N/A',
            whatsapp: form.customerWhatsapp.trim() || cleanPhone,
            address: '',
            type: 'retail',
            totalPurchase: 0,
            totalPaid: 0,
            totalDue: 0,
            totalDiscount: 0,
            loyaltyPoints: 0,
          });
        }
      }

      const saved = await saveServiceJob({
        id: form.id || undefined,
        jobCardNumber: form.jobCardNumber,
        ...(linkedCustomerId ? { customerId: linkedCustomerId } : {}),
        customerName: cleanName,
        customerPhone: cleanPhone,
        customerWhatsapp: form.customerWhatsapp.trim() || cleanPhone,
        bikeBrand: form.bikeBrand.trim(),
        bikeModel: form.bikeModel.trim(),
        regNumber: form.regNumber.trim(),
        engineNumber: form.engineNumber.trim(),
        chassisNumber: form.chassisNumber.trim(),
        mechanicName: form.mechanicName.trim(),
        serviceType: form.serviceType,
        usedParts: form.usedParts,
        partsCost,
        serviceCharge: Number(form.serviceCharge) || 0,
        laborCharge: Number(form.laborCharge) || 0,
        discount: Number(form.discount) || 0,
        totalBill,
        paidAmount: Number(form.paidAmount) || 0,
        dueAmount,
        paymentMethod: form.paymentMethod,
        status: form.status,
        notes: form.notes.trim(),
        date: form.date,
      });
      setModalOpen(false);
      openReceipt(saved);
    } finally {
      setBusy(false);
    }
  };

  const openReceipt = (j: ServiceJob) => {
    setActiveReceipt({
      kind: 'service',
      title: 'মোটরসাইকেল সার্ভিসিং ইনভয়েস',
      number: j.jobCardNumber,
      date: j.date,
      partyLabel: 'কাস্টমার',
      partyName: j.customerName,
      partyPhone: j.customerPhone,
      partyWhatsapp: j.customerWhatsapp,
      items: [
        ...j.usedParts.map((p) => ({ name: p.productName, qty: p.quantity, unitPrice: p.unitPrice, total: p.total })),
        ...(j.laborCharge > 0 ? [{ name: 'লেবার চার্জ', qty: 1, unitPrice: j.laborCharge, total: j.laborCharge }] : []),
      ],
      subtotal: j.partsCost + j.laborCharge,
      serviceCharge: j.serviceCharge,
      discount: j.discount,
      grandTotal: j.totalBill,
      paidAmount: j.paidAmount,
      dueAmount: j.dueAmount,
      paymentMethod: j.paymentMethod,
      note: j.notes,
      extraMeta: [
        { label: 'Bike', value: `${j.bikeBrand} ${j.bikeModel} ${j.regNumber ? `(${j.regNumber})` : ''}` },
        { label: 'Service', value: j.serviceType },
        { label: 'Mechanic', value: j.mechanicName || '—' },
        { label: 'Status', value: j.status },
      ],
    });
  };

  const sendCompletionWhatsApp = (j: ServiceJob) => {
    const msg = fillTemplate(settings.whatsappTemplates.serviceCompletion, {
      customerName: j.customerName,
      garageName: settings.garageName,
      bikeInfo: `${j.bikeBrand} ${j.bikeModel} ${j.regNumber || ''}`.trim(),
      invoiceNumber: j.jobCardNumber,
      grandTotal: j.totalBill,
      dueAmount: j.dueAmount,
    });
    const a = document.createElement('a');
    a.href = buildWhatsAppUrl(j.customerWhatsapp || j.customerPhone, msg);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const statusColor = (s: ServiceStatus) =>
    s === 'Delivered'
      ? 'text-emerald-600'
      : s === 'Completed'
      ? 'text-blue-600'
      : s === 'In Progress'
      ? 'text-amber-600'
      : 'text-slate-500';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            মোটরসাইকেল সার্ভিসিং জব কার্ড
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ব্যবহৃত পার্টস স্টক থেকে স্বয়ংক্রিয়ভাবে কমবে · আলাদা সার্ভিস ইনভয়েস তৈরি হবে
          </p>
        </div>
        {permissions.manageServices && (
          <button type="button" onClick={openNew} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold cursor-pointer self-start">
            <Plus className="w-4 h-4" /> নতুন জব কার্ড
          </button>
        )}
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit">
        {(['all', ...SERVICE_STATUSES] as const).map((st) => (
          <button key={st} type="button" onClick={() => setFilterStatus(st)} className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${filterStatus === st ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
            {st === 'all' ? `সব (${services.length})` : st}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-slate-400">
            কোনো সার্ভিস জব কার্ড পাওয়া যায়নি।
          </div>
        ) : (
          filtered.map((j) => (
            <div key={j.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-blue-600">{j.jobCardNumber}</span>
                  <span className={`font-semibold ${statusColor(j.status)}`}>{j.status}</span>
                </div>
                <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                  {j.bikeBrand} {j.bikeModel}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {j.regNumber || 'Reg: —'} · {j.serviceType}
                </p>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                  কাস্টমার: <strong>{j.customerName}</strong> ({j.customerPhone || '—'})
                </p>
                <p className="text-xs text-slate-500">
                  মেকানিক: {j.mechanicName || '—'} · {formatDisplayDateTime(j.date)}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5 font-mono tabular-nums">
                  <div><p className="text-slate-400 font-sans">মোট বিল</p><p className="font-bold">{formatBDT(j.totalBill)}</p></div>
                  <div><p className="text-slate-400 font-sans">পরিশোধ</p><p className="font-bold text-emerald-600">{formatBDT(j.paidAmount)}</p></div>
                  <div><p className="text-slate-400 font-sans">বকেয়া</p><p className="font-bold text-rose-600">{formatBDT(j.dueAmount)}</p></div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => openEdit(j)} className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Edit2 className="w-3.5 h-3.5" /> আপডেট
                </button>
                <button type="button" onClick={() => openReceipt(j)} className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 text-xs font-semibold cursor-pointer">
                  <Receipt className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => sendCompletionWhatsApp(j)} className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 cursor-pointer" title="WhatsApp">
                  <MessageCircle className="w-4 h-4" />
                </button>
                {permissions.canDelete && (
                  <button type="button" onClick={async () => { if (await confirm({ title: 'জব কার্ড মুছবেন?', message: j.jobCardNumber, danger: true })) await deleteServiceJob(j.id); }} className="px-3 py-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Job Card Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <form onSubmit={handleSave} className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-amber-500" />
                <h2 className="text-lg font-bold">জব কার্ড · {form.jobCardNumber}</h2>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={form.customerId} onChange={(e) => {
                  const c = customers.find((x) => x.id === e.target.value);
                  setForm({ ...form, customerId: e.target.value, customerName: c?.name || form.customerName, customerPhone: c?.phone || form.customerPhone, customerWhatsapp: c?.whatsapp || form.customerWhatsapp });
                }} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                  <option value="">নতুন কাস্টমার লিখুন</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>)}
                </select>
                <input required placeholder="কাস্টমার নাম *" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                <input placeholder="ফোন নম্বর" value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                <input required placeholder="মোটরসাইকেল ব্র্যান্ড (Yamaha/Honda) *" value={form.bikeBrand} onChange={(e) => setForm({ ...form, bikeBrand: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                <input required placeholder="মডেল (R15/FZ/Apache) *" value={form.bikeModel} onChange={(e) => setForm({ ...form, bikeModel: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                <input placeholder="রেজিস্ট্রেশন নম্বর" value={form.regNumber} onChange={(e) => setForm({ ...form, regNumber: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                <input placeholder="ইঞ্জিন নম্বর (ঐচ্ছিক)" value={form.engineNumber} onChange={(e) => setForm({ ...form, engineNumber: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                <input placeholder="চেসিস নম্বর (ঐচ্ছিক)" value={form.chassisNumber} onChange={(e) => setForm({ ...form, chassisNumber: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                <select value={form.mechanicName} onChange={(e) => setForm({ ...form, mechanicName: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">মেকানিক নির্বাচন</option>
                  {employees.map((em) => <option key={em.id} value={em.name}>{em.name}</option>)}
                </select>
                <select value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {SERVICE_TYPES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ServiceStatus })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold">
                  {SERVICE_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>

              {/* Used Parts Picker */}
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">ব্যবহৃত পার্টস (স্টক থেকে অটো কমবে)</p>
                <div className="flex gap-2">
                  <select value={pickPartId} onChange={(e) => setPickPartId(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                    <option value="">— পার্টস নির্বাচন করুন —</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatBDT(p.sellingPrice)} · স্টক {p.currentStock})</option>)}
                  </select>
                  <button type="button" onClick={addUsedPart} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer">+ যোগ</button>
                </div>
                {form.usedParts.length > 0 && (
                  <div className="space-y-1.5">
                    {form.usedParts.map((up) => (
                      <div key={up.productId} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                        <span className="font-semibold flex-1 truncate">{up.productName}</span>
                        <input type="number" min={1} value={up.quantity} onChange={(e) => {
                          const q = Math.max(1, Number(e.target.value));
                          setForm((prev) => ({ ...prev, usedParts: prev.usedParts.map((x) => x.productId === up.productId ? { ...x, quantity: q, total: q * x.unitPrice } : x) }));
                        }} className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-center" />
                        <span className="font-mono font-bold w-20 text-right">{formatBDT(up.total)}</span>
                        <button type="button" onClick={() => setForm((prev) => ({ ...prev, usedParts: prev.usedParts.filter((x) => x.productId !== up.productId) }))} className="text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Charges */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs pt-3 border-t border-slate-200 dark:border-slate-800">
                <label><span className="text-slate-500">পার্টস খরচ</span><input disabled value={partsCost} className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-mono" /></label>
                <label><span className="text-slate-500">সার্ভিস চার্জ</span><input type="number" min={0} value={form.serviceCharge} onChange={(e) => setForm({ ...form, serviceCharge: Number(e.target.value) })} className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
                <label><span className="text-slate-500">লেবার চার্জ</span><input type="number" min={0} value={form.laborCharge} onChange={(e) => setForm({ ...form, laborCharge: Number(e.target.value) })} className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
                <label><span className="text-slate-500">ডিসকাউন্ট</span><input type="number" min={0} value={form.discount} onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })} className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></label>
                <label><span className="text-emerald-600 font-semibold">পরিশোধ (৳)</span><input type="number" min={0} value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })} className="mt-1 w-full px-2 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 font-mono font-bold" /></label>
              </div>
              <textarea rows={2} placeholder="কাজের বিবরণ বা নোট..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800 font-mono">
                <div className="flex gap-5 text-sm">
                  <span>মোট: <strong>{formatBDT(totalBill)}</strong></span>
                  <span className="text-rose-600">বকেয়া: <strong>{formatBDT(dueAmount)}</strong></span>
                </div>
                <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold cursor-pointer">
                  {busy ? 'সংরক্ষণ হচ্ছে...' : 'জব কার্ড সংরক্ষণ ও রসিদ'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
