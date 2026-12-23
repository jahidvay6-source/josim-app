import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, Smartphone } from 'lucide-react';
import { clearIncomingHandoffUrl, completeBrowserHandoffSignIn } from '../lib/authHandoff';
import { GENERATED_ASSETS, safeImageSrc } from '../lib/utils';

interface BrowserHandoffScreenProps {
  sessionId: string;
  pubKey?: string;
  onContinueInBrowser: () => void;
}

export function BrowserHandoffScreen({
  sessionId,
  pubKey,
  onContinueInBrowser,
}: BrowserHandoffScreenProps) {
  const [loading, setLoading] = useState(false);
  const [doneEmail, setDoneEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await completeBrowserHandoffSignIn(sessionId, pubKey);
      setDoneEmail(res.email || 'Google Account');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed')) {
        setError('লগইন উইন্ডো বন্ধ করা হয়েছে। আবার চেষ্টা করুন।');
      } else if (msg.includes('popup-blocked')) {
        setError('ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।');
      } else if (msg.includes('network-request-failed')) {
        setError('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। নেট চালু করে আবার চেষ্টা করুন।');
      } else {
        setError('Google সাইন-ইন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenHere = () => {
    clearIncomingHandoffUrl();
    onContinueInBrowser();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-xl space-y-5 text-center">
        <div className="flex items-center justify-center gap-2.5">
          {safeImageSrc(GENERATED_ASSETS.logoEmblem) ? (
            <img
              src={GENERATED_ASSETS.logoEmblem}
              alt="Smart Garage"
              className="w-12 h-12 rounded-xl bg-black object-contain border border-slate-200 dark:border-slate-700 shadow-sm"
            />
          ) : null}
          <span className="text-xl font-extrabold tracking-tight">AMGMS</span>
        </div>

        {doneEmail ? (
          <div className="space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Google লগইন সম্পন্ন হয়েছে!
            </h1>
            <p className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 break-all bg-blue-50 dark:bg-blue-950/40 rounded-xl px-3 py-2">
              {doneEmail}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              এখন আপনার <strong>AMGMS অ্যাপে (APK)</strong> ফিরে যান—অ্যাপটি স্বয়ংক্রিয়ভাবে এই Gmail দিয়ে লগইন হয়ে চালু হয়ে যাবে।
            </p>
            <button
              type="button"
              onClick={handleOpenHere}
              className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-semibold cursor-pointer transition-colors"
            >
              ব্রাউজারেই সফটওয়্যার চালু করুন
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Smartphone className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              অ্যাপে Google লগইন সম্পন্ন করুন
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              নিচের বাটনে চাপ দিয়ে আপনার Gmail নির্বাচন করুন। লগইন হওয়ার সাথে সাথেই আপনার AMGMS অ্যাপটি স্বয়ংক্রিয়ভাবে চালু হয়ে যাবে।
            </p>

            {error && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 text-left">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleSignIn}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm transition-colors shadow-sm cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loading ? 'সাইন-ইন হচ্ছে...' : 'Google দিয়ে সাইন-ইন করুন'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
