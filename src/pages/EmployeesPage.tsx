import React, { useState } from 'react';
import { Plus, Wallet, CalendarCheck, Receipt, Trash2, Edit2, Upload, X, User } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { PAYMENT_METHODS, type Employee, type PaymentMethod } from '../types/amgms';
import { compressImageFile, formatBDT, formatDisplayDate, makeDocNumber, nowISO, safeImageSrc, todayISO } from '../lib/utils';

export function EmployeesPage() {
  const {
    employees,
    salaries,
    attendance,
    permissions,
    saveEmployee,
    deleteEmployee,
    recordSalaryPayment,
    saveAttendance,
    setActiveReceipt,
  } = useAMGMS();
  const { toast, confirm } = useToast();

  const [tab, setTab] = useState<'list' | 'attendance' | 'history'>('list');
  const [modalOpen, setModalOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<Employee | null>(null);
  const [attDate, setAttDate] = useState(todayISO());

  const [form, setForm] = useState({
    id: '',
    code: '',
    name: '',
    photo: '',
    phone: '',
    email: '',
    address: '',
    designation: 'মেকানিক',
    joiningDate: todayISO(),
    salaryType: 'monthly' as 'daily' | 'monthly',
    dailySalary: 0,
    monthlySalary: 0,
    salaryDue: 0,
    status: 'active' as 'active' | 'inactive',
  });

  const [payForm, setPayForm] = useState({
    type: 'salary' as 'salary' | 'advance',
    amount: 0,
    monthLabel: new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
    paymentMethod: 'Cash' as PaymentMethod,
    note: '',
    alsoAddExpense: true,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const existing = employees.find((x) => x.id === form.id);
    await saveEmployee({
      id: form.id || undefined,
      code: form.code || makeDocNumber('EMP'),
      name: form.name.trim(),
      photo: form.photo,
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      designation: form.designation.trim(),
      joiningDate: form.joiningDate,
      salaryType: form.salaryType,
      dailySalary: Number(form.dailySalary) || 0,
      monthlySalary: Number(form.monthlySalary) || 0,
      advanceSalary: existing?.advanceSalary || 0,
      paidSalary: existing?.paidSalary || 0,
      salaryDue: Number(form.salaryDue) || 0,
      status: form.status,
    });
    setModalOpen(false);
  };

  const handlePaySalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget || payForm.amount <= 0) return;
    const rec = await recordSalaryPayment({
      employeeId: payTarget.id,
      type: payForm.type,
      amount: payForm.amount,
      monthLabel: payForm.monthLabel,
      paymentMethod: payForm.paymentMethod,
      date: nowISO(),
      note: payForm.note.trim(),
      alsoAddExpense: payForm.alsoAddExpense,
    });
    setPayTarget(null);
    setActiveReceipt({
      kind: 'salary',
      title: rec.type === 'advance' ? 'অগ্রিম বেতন রসিদ' : 'বেতন পরিশোধ রসিদ',
      number: rec.receiptNumber,
      date: rec.date,
      partyLabel: 'কর্মচারী',
      partyName: rec.employeeName,
      partyPhone: payTarget.phone,
      items: [{ name: `${rec.type === 'advance' ? 'অগ্রিম বেতন' : 'মাসিক/দৈনিক বেতন'} (${rec.monthLabel})`, qty: 1, unitPrice: rec.amount, total: rec.amount }],
      subtotal: rec.amount,
      grandTotal: rec.amount,
      paidAmount: rec.amount,
      dueAmount: Math.max(0, (payTarget.salaryDue || 0) - rec.amount),
      paymentMethod: rec.paymentMethod,
      note: rec.note,
    });
  };

  const handlePhoto = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, 300, 0.72);
      setForm((prev) => ({ ...prev, photo: url }));
      toast('ছবি যুক্ত হয়েছে।', 'success');
    } catch {
      toast('ছবি আপলোড করা যায়নি।', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">কর্মচারী ও বেতন ম্যানেজমেন্ট</h1>
          <p className="text-sm text-slate-500">দৈনিক/মাসিক বেতন, অগ্রিম, হাজিরা, ছুটি ও বেতন রসিদ</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            <button type="button" onClick={() => setTab('list')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tab === 'list' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>কর্মচারী ({employees.length})</button>
            <button type="button" onClick={() => setTab('attendance')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tab === 'attendance' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>হাজিরা ও ছুটি</button>
            <button type="button" onClick={() => setTab('history')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tab === 'history' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>বেতন ইতিহাস</button>
          </div>
          {permissions.manageEmployees && (
            <button type="button" onClick={() => {
              setForm({ id: '', code: makeDocNumber('EMP'), name: '', photo: '', phone: '', email: '', address: '', designation: 'মেকানিক', joiningDate: todayISO(), salaryType: 'monthly', dailySalary: 0, monthlySalary: 0, salaryDue: 0, status: 'active' });
              setModalOpen(true);
            }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
              <Plus className="w-4 h-4" /> নতুন কর্মচারী
            </button>
          )}
        </div>
      </div>

      {tab === 'list' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {employees.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-slate-400">
              কোনো কর্মচারী যুক্ত করা হয়নি।
            </div>
          ) : (
            employees.map((em) => (
              <div key={em.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  {safeImageSrc(em.photo) ? (
                    <img src={em.photo} alt={em.name} className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0"><User className="w-6 h-6" /></div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-slate-900 dark:text-white truncate">{em.name}</h3>
                    <p className="text-xs text-slate-500">{em.designation} · {em.phone}</p>
                    <p className="text-[11px] font-mono text-slate-400">{em.salaryType === 'daily' ? `দৈনিক ${formatBDT(em.dailySalary)}` : `মাসিক ${formatBDT(em.monthlySalary)}`}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5 font-mono tabular-nums">
                  <div><p className="text-slate-400 font-sans">অগ্রিম</p><p className="font-bold text-amber-600">{formatBDT(em.advanceSalary)}</p></div>
                  <div><p className="text-slate-400 font-sans">পরিশোধ</p><p className="font-bold text-emerald-600">{formatBDT(em.paidSalary)}</p></div>
                  <div><p className="text-slate-400 font-sans">বকেয়া</p><p className="font-bold text-rose-600">{formatBDT(em.salaryDue)}</p></div>
                </div>
                {permissions.manageEmployees && (
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => {
                      setPayTarget(em);
                      setPayForm((p) => ({ ...p, type: 'salary', amount: em.salaryDue > 0 ? em.salaryDue : (em.salaryType === 'daily' ? em.dailySalary : em.monthlySalary) }));
                    }} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                      <Wallet className="w-3.5 h-3.5" /> বেতন দিন
                    </button>
                    <button type="button" onClick={() => {
                      setForm({
                        id: em.id, code: em.code, name: em.name, photo: em.photo || '', phone: em.phone, email: em.email || '',
                        address: em.address || '', designation: em.designation, joiningDate: em.joiningDate, salaryType: em.salaryType,
                        dailySalary: em.dailySalary, monthlySalary: em.monthlySalary, salaryDue: em.salaryDue, status: em.status,
                      });
                      setModalOpen(true);
                    }} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-amber-600 cursor-pointer"><Edit2 className="w-3.5 h-3.5" /></button>
                    {permissions.canDelete && (
                      <button type="button" onClick={async () => { if (await confirm({ title: 'কর্মচারী মুছবেন?', message: em.name, danger: true })) await deleteEmployee(em.id); }} className="px-3 py-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'attendance' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-bold">দৈনিক হাজিরা ও ছুটি</h2>
            </div>
            <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {employees.map((em) => {
              const rec = attendance.find((a) => a.employeeId === em.id && a.date === attDate);
              return (
                <div key={em.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm">{em.name}</p>
                    <p className="text-xs text-slate-400">{em.designation}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {([
                      { id: 'present', label: 'উপস্থিত', cls: 'bg-emerald-600 text-white' },
                      { id: 'absent', label: 'অনুপস্থিত', cls: 'bg-rose-600 text-white' },
                      { id: 'half_day', label: 'হাফ-ডে', cls: 'bg-amber-500 text-slate-950' },
                      { id: 'leave', label: 'ছুটি', cls: 'bg-blue-600 text-white' },
                    ] as const).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        disabled={!permissions.manageEmployees}
                        onClick={() => saveAttendance({ employeeId: em.id, employeeName: em.name, date: attDate, status: btn.id })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                          rec?.status === btn.id ? btn.cls + ' border-transparent' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4 font-semibold">রসিদ</th>
                  <th className="py-3 px-3 font-semibold">কর্মচারী</th>
                  <th className="py-3 px-3 font-semibold">ধরন / মাস</th>
                  <th className="py-3 px-3 font-semibold">তারিখ</th>
                  <th className="py-3 px-3 font-semibold text-right">পরিমাণ</th>
                  <th className="py-3 px-4 font-semibold text-right">রসিদ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {salaries.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">কোনো বেতন পরিশোধ ইতিহাস নেই।</td></tr>
                ) : (
                  salaries.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-mono text-xs font-bold">{s.receiptNumber}</td>
                      <td className="py-2.5 px-3 font-semibold">{s.employeeName}</td>
                      <td className="py-2.5 px-3 text-xs">{s.type === 'advance' ? 'অগ্রিম' : 'বেতন'} · {s.monthLabel}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-500">{formatDisplayDate(s.date)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600">{formatBDT(s.amount)}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button type="button" onClick={() => setActiveReceipt({
                          kind: 'salary', title: s.type === 'advance' ? 'অগ্রিম বেতন রসিদ' : 'বেতন রসিদ', number: s.receiptNumber, date: s.date,
                          partyLabel: 'কর্মচারী', partyName: s.employeeName,
                          items: [{ name: `${s.type === 'advance' ? 'অগ্রিম' : 'বেতন'} (${s.monthLabel})`, qty: 1, unitPrice: s.amount, total: s.amount }],
                          subtotal: s.amount, grandTotal: s.amount, paidAmount: s.amount, dueAmount: 0, paymentMethod: s.paymentMethod, note: s.note
                        })} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 cursor-pointer"><Receipt className="w-3.5 h-3.5" /> দেখুন</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Employee Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <form onSubmit={handleSave} className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center"><h3 className="text-base font-bold">{form.id ? 'কর্মচারী এডিট' : 'নতুন কর্মচারী'}</h3><button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button></div>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" /> ছবি আপলোড
              <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
            </label>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <input required placeholder="নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <input required placeholder="ফোন *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              <input placeholder="পদবি (মেকানিক/ক্যাশিয়ার)" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <input type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <select value={form.salaryType} onChange={(e) => setForm({ ...form, salaryType: e.target.value as 'daily' | 'monthly' })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="monthly">মাসিক বেতন</option>
                <option value="daily">দৈনিক বেতন</option>
              </select>
              {form.salaryType === 'monthly' ? (
                <input type="number" min={0} placeholder="মাসিক বেতন ৳" value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              ) : (
                <input type="number" min={0} placeholder="দৈনিক বেতন ৳" value={form.dailySalary} onChange={(e) => setForm({ ...form, dailySalary: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              )}
              <label className="col-span-2 text-xs">
                <span className="text-slate-500">বর্তমান বেতন বকেয়া (৳)</span>
                <input type="number" min={0} value={form.salaryDue} onChange={(e) => setForm({ ...form, salaryDue: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <input placeholder="ঠিকানা" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer">সংরক্ষণ করুন</button>
          </form>
        </div>
      )}

      {/* Salary Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handlePaySalary} className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center"><h3 className="text-base font-bold">বেতন প্রদান · {payTarget.name}</h3><button type="button" onClick={() => setPayTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button></div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <select value={payForm.type} onChange={(e) => setPayForm({ ...payForm, type: e.target.value as 'salary' | 'advance' })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="salary">বেতন</option>
                <option value="advance">অগ্রিম</option>
              </select>
              <input required type="number" min={1} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              <input placeholder="মাস/সময়কাল" value={payForm.monthLabel} onChange={(e) => setPayForm({ ...payForm, monthLabel: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value as PaymentMethod })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <input placeholder="নোট" value={payForm.note} onChange={(e) => setPayForm({ ...payForm, note: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={payForm.alsoAddExpense} onChange={(e) => setPayForm({ ...payForm, alsoAddExpense: e.target.checked })} />
              স্বয়ংক্রিয়ভাবে খরচ (Expense) হিসাবে যুক্ত করুন
            </label>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer">বেতন পরিশোধ ও রসিদ তৈরি</button>
          </form>
        </div>
      )}
    </div>
  );
}
