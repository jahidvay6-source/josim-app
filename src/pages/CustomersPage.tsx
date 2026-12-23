import React, { useMemo, useState } from 'react';
import { Plus, Search, Edit2, Trash2, History, MessageCircle, X, Star } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import type { Customer } from '../types/amgms';
import { buildWhatsAppUrl, formatBDT, formatDisplayDateTime, makeDocNumber } from '../lib/utils';
import { fillTemplate } from '../lib/i18n';

export function CustomersPage() {
  const {
    customers,
    sales,
    customerPayments,
    settings,
    permissions,
    saveCustomer,
    deleteCustomer,
    setActiveReceipt,
  } = useAMGMS();
  const { confirm } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    id: '',
    code: '',
    name: '',
    phone: '',
    whatsapp: '',
    address: '',
    type: 'retail' as Customer['type'],
  });
  const [viewCustomer, setViewCustomer] = useState<Customer | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.name, c.phone, c.whatsapp, c.code, c.address].filter(Boolean).some((x) => String(x).toLowerCase().includes(q))
    );
  }, [customers, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const existing = customers.find((c) => c.id === form.id);
    await saveCustomer({
      id: form.id || undefined,
      code: form.code || makeDocNumber('CUS'),
      name: form.name.trim(),
      phone: form.phone.trim(),
      whatsapp: form.whatsapp.trim() || form.phone.trim(),
      address: form.address.trim(),
      type: form.type,
      totalPurchase: existing?.totalPurchase || 0,
      totalPaid: existing?.totalPaid || 0,
      totalDue: existing?.totalDue || 0,
      totalDiscount: existing?.totalDiscount || 0,
      loyaltyPoints: existing?.loyaltyPoints || 0,
    });
    setModalOpen(false);
  };

  const openWhatsAppReminder = (c: Customer) => {
    const msg = fillTemplate(settings.whatsappTemplates.dueReminder, {
      customerName: c.name,
      garageName: settings.garageName,
      dueAmount: c.totalDue,
    });
    const a = document.createElement('a');
    a.href = buildWhatsAppUrl(c.whatsapp || c.phone, msg);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const custSales = viewCustomer ? sales.filter((s) => s.customerId === viewCustomer.id || (viewCustomer.phone && s.customerPhone === viewCustomer.phone)) : [];
  const custPays = viewCustomer ? customerPayments.filter((p) => p.customerId === viewCustomer.id) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            কাস্টমার ম্যানেজমেন্ট
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            মোট {customers.length} জন কাস্টমার · লয়্যালটি পয়েন্ট, বকেয়া ও সম্পূর্ণ ইনভয়েস ইতিহাস
          </p>
        </div>
        {permissions.manageCustomers && (
          <button
            type="button"
            onClick={() => {
              setForm({ id: '', code: makeDocNumber('CUS'), name: '', phone: '', whatsapp: '', address: '', type: 'retail' });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" /> নতুন কাস্টমার
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম বা ফোন নম্বর দিয়ে সার্চ করুন..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">কাস্টমার</th>
                <th className="py-3 px-3 font-semibold">টাইপ / পয়েন্ট</th>
                <th className="py-3 px-3 font-semibold text-right">মোট ক্রয়</th>
                <th className="py-3 px-3 font-semibold text-right">মোট পরিশোধ</th>
                <th className="py-3 px-3 font-semibold text-right">মোট বকেয়া</th>
                <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">কোনো কাস্টমার পাওয়া যায়নি।</td></tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900 dark:text-white">{c.name}</p>
                      <p className="text-xs font-mono text-slate-500">{c.phone} {c.address ? `· ${c.address}` : ''}</p>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <p className="capitalize font-semibold">{c.type}</p>
                      <p className="text-amber-600 font-mono inline-flex items-center gap-1"><Star className="w-3 h-3" /> {c.loyaltyPoints || 0} pts</p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">{formatBDT(c.totalPurchase)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 font-semibold">{formatBDT(c.totalPaid)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 font-bold">{formatBDT(c.totalDue)}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" title="হিস্ট্রি" onClick={() => setViewCustomer(c)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 cursor-pointer"><History className="w-4 h-4" /></button>
                        <button type="button" title="WhatsApp" onClick={() => openWhatsAppReminder(c)} className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600 cursor-pointer"><MessageCircle className="w-4 h-4" /></button>
                        <button type="button" title="এডিট" onClick={() => { setForm({ id: c.id, code: c.code, name: c.name, phone: c.phone, whatsapp: c.whatsapp || '', address: c.address || '', type: c.type }); setModalOpen(true); }} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-600 cursor-pointer"><Edit2 className="w-4 h-4" /></button>
                        {permissions.canDelete && (
                          <button type="button" title="মুছে ফেলুন" onClick={async () => { if (await confirm({ title: 'কাস্টমার মুছে ফেলবেন?', message: c.name, danger: true })) await deleteCustomer(c.id); }} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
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

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSave} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold">{form.id ? 'কাস্টমার এডিট' : 'নতুন কাস্টমার'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <input required placeholder="ফোন নম্বর *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono" />
            <input placeholder="WhatsApp নম্বর" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono" />
            <input placeholder="ঠিকানা" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Customer['type'] })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
              <option value="retail">Retail</option>
              <option value="wholesale">Wholesale</option>
              <option value="vip">VIP Member</option>
            </select>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer">সংরক্ষণ করুন</button>
          </form>
        </div>
      )}

      {/* Customer History Modal */}
      {viewCustomer && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl max-h-[88vh] overflow-y-auto space-y-5">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-bold">{viewCustomer.name}</h3>
                <p className="text-xs font-mono text-slate-500">{viewCustomer.phone} · {viewCustomer.type} · {viewCustomer.loyaltyPoints} pts</p>
              </div>
              <button type="button" onClick={() => setViewCustomer(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-xs bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 font-mono tabular-nums">
              <div><p className="text-slate-400 font-sans">মোট ক্রয়</p><p className="font-bold">{formatBDT(viewCustomer.totalPurchase)}</p></div>
              <div><p className="text-slate-400 font-sans">পরিশোধ</p><p className="font-bold text-emerald-600">{formatBDT(viewCustomer.totalPaid)}</p></div>
              <div><p className="text-slate-400 font-sans">বকেয়া</p><p className="font-bold text-rose-600">{formatBDT(viewCustomer.totalDue)}</p></div>
              <div><p className="text-slate-400 font-sans">ডিসকাউন্ট</p><p className="font-bold text-blue-600">{formatBDT(viewCustomer.totalDiscount)}</p></div>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-500 mb-2">পূর্ববর্তী ইনভয়েস ({custSales.length})</h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {custSales.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                    <div><p className="font-mono font-bold">{s.invoiceNumber}</p><p className="text-slate-400">{formatDisplayDateTime(s.date)}</p></div>
                    <div className="flex items-center gap-3 font-mono">
                      <span>{formatBDT(s.grandTotal)}</span>
                      <button type="button" onClick={() => setActiveReceipt({
                        kind: 'sale', title: 'বিক্রয় ইনভয়েস', number: s.invoiceNumber, date: s.date,
                        partyLabel: 'কাস্টমার', partyName: s.customerName, partyPhone: s.customerPhone,
                        items: s.items.map((i) => ({ name: i.productName, qty: i.quantity, unitPrice: i.unitPrice, total: i.total })),
                        subtotal: s.subtotal, discount: s.discountAmount, serviceCharge: s.serviceCharge,
                        grandTotal: s.grandTotal, paidAmount: s.paidAmount, dueAmount: s.dueAmount, paymentMethod: s.paymentMethod
                      })} className="text-blue-600 font-sans font-semibold hover:underline cursor-pointer">রসিদ</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-500 mb-2">পেমেন্ট ইতিহাস ({custPays.length})</h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {custPays.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between">
                    <div><p className="font-mono font-bold">{p.receiptNumber}</p><p className="text-slate-400">{formatDisplayDateTime(p.date)} · {p.paymentMethod} · {p.entryType}</p></div>
                    <div className="text-right font-mono"><p className="font-bold text-emerald-600">{formatBDT(p.paymentAmount)}</p><p className="text-slate-400">বাকি: {formatBDT(p.remainingDue)}</p></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
