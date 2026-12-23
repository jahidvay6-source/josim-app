import React, { useMemo, useState } from 'react';
import { Plus, Search, Pin, Trash2, Edit2, Paperclip, X } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import type { NoteItem } from '../types/amgms';
import { compressImageFile, formatDisplayDate, safeImageSrc, todayISO } from '../lib/utils';

const NOTE_CATEGORIES = ['ব্যবসায়িক', 'সাপ্লায়ার তথ্য', 'কাস্টমার তথ্য', 'ব্যক্তিগত হিসাব', 'রিমাইন্ডার', 'অন্যান্য'];

export function NotebookPage() {
  const { notes, saveNote, deleteNote } = useAMGMS();
  const { toast, confirm } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    id: '',
    title: '',
    description: '',
    date: todayISO(),
    category: NOTE_CATEGORIES[0],
    priority: 'medium' as NoteItem['priority'],
    reminderDate: '',
    attachment: '',
    pinned: false,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => [n.title, n.description, n.category].filter(Boolean).some((x) => x.toLowerCase().includes(q)));
  }, [notes, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    await saveNote({
      id: form.id || undefined,
      title: form.title.trim(),
      description: form.description,
      date: form.date,
      category: form.category,
      priority: form.priority,
      reminderDate: form.reminderDate,
      attachment: form.attachment,
      pinned: form.pinned,
    });
    setModalOpen(false);
  };

  const handleAttach = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, 480, 0.72);
      setForm((p) => ({ ...p, attachment: url }));
      toast('সংযুক্তি যোগ হয়েছে।', 'success');
    } catch {
      toast('ইমেজ সংযুক্তি সমর্থিত।', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">ডিজিটাল নোটবুক</h1>
          <p className="text-sm text-slate-500">মোট {notes.length} টি নোট · স্টোরেজ ক্ষমতা অনুযায়ী সীমাহীন নোট সংরক্ষণ</p>
        </div>
        <button type="button" onClick={() => {
          setForm({ id: '', title: '', description: '', date: todayISO(), category: NOTE_CATEGORIES[0], priority: 'medium', reminderDate: '', attachment: '', pinned: false });
          setModalOpen(true);
        }} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer self-start">
          <Plus className="w-4 h-4" /> নতুন নোট
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নোট খুঁজুন..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-slate-400">
          কোনো নোট নেই। প্রথম নোটটি যোগ করুন।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((n) => (
            <div key={n.id} className={`rounded-2xl border p-5 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3 ${n.pinned ? 'border-amber-400 dark:border-amber-600' : 'border-slate-200 dark:border-slate-800'}`}>
              <div>
                <div className="flex items-start justify-between gap-2 text-xs text-slate-500">
                  <span>{n.category} · <strong className={n.priority === 'high' ? 'text-rose-600' : n.priority === 'medium' ? 'text-amber-600' : 'text-emerald-600'}>{n.priority}</strong></span>
                  <button type="button" onClick={() => saveNote({ ...n, pinned: !n.pinned })} className={`cursor-pointer ${n.pinned ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'}`} title="Pin">
                    <Pin className="w-4 h-4" />
                  </button>
                </div>
                <h3 className="mt-2 font-bold text-slate-900 dark:text-white">{n.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-5">{n.description}</p>
                {safeImageSrc(n.attachment) && (
                  <img src={n.attachment} alt="Attachment" className="mt-3 w-full h-32 object-cover rounded-xl" />
                )}
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>{formatDisplayDate(n.date)}{n.reminderDate ? ` · রিমাইন্ডার: ${formatDisplayDate(n.reminderDate)}` : ''}</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => { setForm({ id: n.id, title: n.title, description: n.description, date: n.date, category: n.category, priority: n.priority, reminderDate: n.reminderDate || '', attachment: n.attachment || '', pinned: n.pinned }); setModalOpen(true); }} className="p-1 text-amber-600 cursor-pointer"><Edit2 className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={async () => { if (await confirm({ title: 'নোট মুছবেন?', message: n.title, danger: true })) await deleteNote(n.id); }} className="p-1 text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSave} className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center"><h3 className="text-base font-bold">{form.id ? 'নোট এডিট' : 'নতুন নোট'}</h3><button type="button" onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button></div>
            <input required placeholder="শিরোনাম *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <textarea rows={5} placeholder="বিস্তারিত লিখুন..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {NOTE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as NoteItem['priority'] })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="low">Low Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="high">High Priority</option>
              </select>
              <label><span className="text-slate-500">তারিখ</span><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
              <label><span className="text-slate-500">রিমাইন্ডার তারিখ</span><input type="date" value={form.reminderDate} onChange={(e) => setForm({ ...form, reminderDate: e.target.value })} className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></label>
            </div>
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                <Paperclip className="w-3.5 h-3.5" /> ছবি সংযুক্ত করুন
                <input type="file" accept="image/*" className="hidden" onChange={handleAttach} />
              </label>
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} /> পিন করুন
              </label>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer">সংরক্ষণ করুন</button>
          </form>
        </div>
      )}
    </div>
  );
}
