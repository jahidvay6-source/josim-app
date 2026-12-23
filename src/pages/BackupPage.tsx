import React, { useState } from 'react';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { Download, Upload, FileSpreadsheet, FileJson, Archive, FileCode2, Lock, CheckCircle2 } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import { formatDisplayDateTime, nowISO, todayISO, triggerBlobDownload } from '../lib/utils';
import { downloadStandaloneHtmlApp } from '../lib/exportStandaloneHtml';

export function BackupPage() {
  const { permissions, settings, saveSettings, getAllBackupData, restoreBackupData, logAudit } = useAMGMS();
  const { toast, confirm } = useToast();

  const [busy, setBusy] = useState(false);
  const [restorePreview, setRestorePreview] = useState<{
    filename: string;
    data: Record<string, unknown[]>;
    counts: Array<{ key: string; count: number }>;
  } | null>(null);
  const [restoreMode, setRestoreMode] = useState<'skip' | 'overwrite'>('skip');

  if (!permissions.manageBackup) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="mt-3 text-lg font-bold">অ্যাডমিন অনুমতি প্রয়োজন</h2>
        <p className="mt-1 text-sm text-slate-500">সম্পূর্ণ ব্যাকআপ ও রিস্টোর শুধুমাত্র Admin করতে পারবেন।</p>
      </div>
    );
  }

  const handleZipBackup = async () => {
    setBusy(true);
    try {
      const payload = getAllBackupData();
      const zip = new JSZip();
      zip.file('amgms_database.json', JSON.stringify({ exportedAt: nowISO(), app: 'AMGMS', version: 1, data: payload }, null, 2));

      // Include product & receipt photos as real image files inside images/ folder
      const imgFolder = zip.folder('images');
      const products = (payload.products || []) as Array<{ id: string; photo?: string }>;
      products.forEach((p) => {
        if (p.photo && p.photo.startsWith('data:image/')) {
          const base64 = p.photo.split(',')[1];
          if (base64) imgFolder?.file(`product_${p.id}.jpg`, base64, { base64: true });
        }
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(blob, `AMGMS_Backup_${todayISO()}.zip`);
      await saveSettings({ lastBackupAt: nowISO() });
      await logAudit('backup', 'system', 'Downloaded complete ZIP backup');
      toast('সম্পূর্ণ ZIP ব্যাকআপ ডাউনলোড হয়েছে।', 'success');
    } catch {
      toast('ZIP ব্যাকআপ তৈরি করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleJsonBackup = async () => {
    const payload = getAllBackupData();
    const blob = new Blob([JSON.stringify({ exportedAt: nowISO(), app: 'AMGMS', version: 1, data: payload }, null, 2)], { type: 'application/json' });
    triggerBlobDownload(blob, `AMGMS_Backup_${todayISO()}.json`);
    await saveSettings({ lastBackupAt: nowISO() });
    toast('JSON ব্যাকআপ ডাউনলোড হয়েছে।', 'success');
  };

  const handleExcelBackup = async () => {
    const payload = getAllBackupData();
    const wb = XLSX.utils.book_new();
    Object.entries(payload).forEach(([key, arr]) => {
      if (!Array.isArray(arr) || arr.length === 0) return;
      const ws = XLSX.utils.json_to_sheet(
        arr.map((row) => {
          const clean: Record<string, unknown> = {};
          Object.entries(row as Record<string, unknown>).forEach(([k, v]) => {
            if (typeof v === 'string' && v.startsWith('data:image/')) clean[k] = '[embedded image]';
            else if (typeof v === 'object' && v !== null) clean[k] = JSON.stringify(v);
            else clean[k] = v;
          });
          return clean;
        })
      );
      XLSX.utils.book_append_sheet(wb, ws, key.slice(0, 31));
    });
    XLSX.writeFile(wb, `AMGMS_Full_Workbook_${todayISO()}.xlsx`);
    await saveSettings({ lastBackupAt: nowISO() });
    toast('Excel ওয়ার্কবুক ডাউনলোড হয়েছে।', 'success');
  };

  const handleDownloadHtml = async () => {
    if (__STANDALONE_HTML__) return;
    setBusy(true);
    try {
      const res = await downloadStandaloneHtmlApp();
      await logAudit('export_html', 'system', `Downloaded fresh standalone HTML (${res.sizeMB} MB)`);
      toast(`সম্পূর্ণ HTML সফটওয়্যার ডাউনলোড হয়েছে (${res.sizeMB} MB)।`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'HTML ফাইল ডাউনলোড করা যায়নি।', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePickRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let parsed: { data?: Record<string, unknown[]> } | Record<string, unknown[]>;
      if (file.name.endsWith('.zip')) {
        const zip = await JSZip.loadAsync(file);
        const dbFile = zip.file('amgms_database.json');
        if (!dbFile) {
          toast('ZIP ফাইলের ভেতরে amgms_database.json পাওয়া যায়নি।', 'error');
          return;
        }
        parsed = JSON.parse(await dbFile.async('string'));
      } else {
        parsed = JSON.parse(await file.text());
      }
      const dataObj = ('data' in parsed && parsed.data ? parsed.data : parsed) as Record<string, unknown[]>;
      const counts = Object.entries(dataObj)
        .filter(([, v]) => Array.isArray(v) && v.length > 0)
        .map(([key, v]) => ({ key, count: (v as unknown[]).length }));
      if (counts.length === 0) {
        toast('ব্যাকআপ ফাইলে কোনো বৈধ ডেটা পাওয়া যায়নি।', 'error');
        return;
      }
      setRestorePreview({ filename: file.name, data: dataObj, counts });
    } catch {
      toast('ব্যাকআপ ফাইল পড়া যায়নি। সঠিক ZIP বা JSON ফাইল নির্বাচন করুন।', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleExecuteRestore = async () => {
    if (!restorePreview) return;
    const ok = await confirm({
      title: 'ব্যাকআপ রিস্টোর নিশ্চিত করুন',
      message: `${restorePreview.filename} থেকে ডেটা রিস্টোর করা হবে (${restoreMode === 'skip' ? 'ডুপ্লিকেট বাদ দেওয়া হবে' : 'বিদ্যমান ডেটা আপডেট হবে'})।`,
      confirmLabel: 'রিস্টোর শুরু করুন',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await restoreBackupData(restorePreview.data, restoreMode);
      toast(`রিস্টোর সম্পন্ন: ${res.restored} টি রেকর্ড যোগ/আপডেট, ${res.skipped} টি ডুপ্লিকেট স্কিপ।`, 'success');
      setRestorePreview(null);
    } catch {
      toast('রিস্টোর করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setBusy(false);
    }
  };

  const snapshot = getAllBackupData();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">সম্পূর্ণ ব্যাকআপ ও রিস্টোর</h1>
        <p className="text-sm text-slate-500">
          সর্বশেষ ব্যাকআপ: {settings.lastBackupAt ? formatDisplayDateTime(settings.lastBackupAt) : 'এখনো নেওয়া হয়নি'}
        </p>
      </div>

      {/* Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center"><Archive className="w-6 h-6" /></div>
          <h2 className="text-base font-bold">সম্পূর্ণ ZIP ব্যাকআপ</h2>
          <p className="text-xs text-slate-500 leading-relaxed">সব কালেকশনের JSON ডেটা ও পণ্যের ছবিসহ একত্রে সংরক্ষিত আর্কাইভ ডাউনলোড করুন।</p>
          <button type="button" disabled={busy} onClick={handleZipBackup} className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer">
            <Download className="w-4 h-4" /> ZIP ডাউনলোড
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center"><FileJson className="w-6 h-6" /></div>
          <h2 className="text-base font-bold">JSON ব্যাকআপ</h2>
          <p className="text-xs text-slate-500 leading-relaxed">সহজে যেকোনো ডিভাইসে রিস্টোর করার জন্য একক JSON ডাটাবেস ফাইল এক্সপোর্ট করুন।</p>
          <button type="button" disabled={busy} onClick={handleJsonBackup} className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-semibold cursor-pointer">
            <Download className="w-4 h-4" /> JSON ডাউনলোড
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center"><FileSpreadsheet className="w-6 h-6" /></div>
          <h2 className="text-base font-bold">Excel ওয়ার্কবুক</h2>
          <p className="text-xs text-slate-500 leading-relaxed">আলাদা আলাদা শিটে সব পণ্য, বিক্রয়, ক্রয়, কাস্টমার, সার্ভিসিং ও হিসাব ডাউনলোড করুন।</p>
          <button type="button" disabled={busy} onClick={handleExcelBackup} className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer">
            <Download className="w-4 h-4" /> Excel ডাউনলোড
          </button>
        </div>
      </div>

      {/* Standalone HTML Software Export (Excluded automatically from downloaded HTML/APK) */}
      {!__STANDALONE_HTML__ && (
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
            disabled={busy}
            onClick={handleDownloadHtml}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {busy ? 'তৈরি হচ্ছে...' : 'সম্পূর্ণ HTML ডাউনলোড'}
          </button>
        </div>
      )}

      {/* Restore Section */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-base font-bold">ব্যাকআপ ফাইল থেকে রিস্টোর করুন (ZIP / JSON)</h2>
        <p className="text-xs text-slate-500">রিস্টোর করার আগে সম্পূর্ণ প্রিভিউ দেখানো হবে এবং ডুপ্লিকেট প্রতিরোধ করা হবে।</p>
        <label className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border-2 border-dashed border-blue-400 dark:border-blue-700 bg-blue-50/40 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300 text-sm font-semibold cursor-pointer hover:bg-blue-50">
          <Upload className="w-4 h-4" /> ব্যাকআপ ফাইল নির্বাচন করুন (.zip / .json)
          <input type="file" accept=".zip,.json" className="hidden" onChange={handlePickRestoreFile} />
        </label>

        {restorePreview && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-slate-50 dark:bg-slate-800/60 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold inline-flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> প্রিভিউ: {restorePreview.filename}</p>
              <button type="button" onClick={() => setRestorePreview(null)} className="text-xs text-rose-600 hover:underline cursor-pointer">বাতিল</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              {restorePreview.counts.map((c) => (
                <div key={c.key} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex justify-between">
                  <span className="text-slate-500 font-sans truncate">{c.key}</span>
                  <strong>{c.count}</strong>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={restoreMode === 'skip'} onChange={() => setRestoreMode('skip')} /> ডুপ্লিকেট স্কিপ করুন (নিরাপদ)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={restoreMode === 'overwrite'} onChange={() => setRestoreMode('overwrite')} /> বিদ্যমান রেকর্ড আপডেট করুন
              </label>
            </div>
            <button type="button" disabled={busy} onClick={handleExecuteRestore} className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer">
              {busy ? 'রিস্টোর হচ্ছে...' : 'এখনই রিস্টোর করুন'}
            </button>
          </div>
        )}
      </div>

      {/* Live Inventory Count */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-bold mb-3">বর্তমান ডাটাবেস সারাংশ</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs font-mono">
          {Object.entries(snapshot).map(([k, arr]) => (
            <div key={k} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex justify-between">
              <span className="font-sans text-slate-500 truncate">{k}</span>
              <strong>{arr.length}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
