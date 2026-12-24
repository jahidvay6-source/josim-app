import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  BarChart3,
  Wrench,
  PackageCheck,
  ArrowRight,
  Sun,
  Moon,
  ExternalLink,
  RefreshCw,
  Loader2,
  Copy,
  Check,
} from 'lucide-react';
import { GENERATED_ASSETS, safeImageSrc } from '../lib/utils';
import { isPopupAuthBlocked } from '../lib/firebase';
import {
  createHandoffSession,
  pollAndConsumeHandoff,
  type PendingHandoffSession,
} from '../lib/authHandoff';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  loading: boolean;
  error: string | null;
  unauthorizedDomainHost?: string | null;
  onLogin: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  pendingAccessEmail?: string | null;
  onLogout?: () => void;
}

export function LoginScreen({
  loading,
  error,
  unauthorizedDomainHost,
  onLogin,
  theme,
  onToggleTheme,
  pendingAccessEmail,
  onLogout,
}: LoginScreenProps) {
  const [heroError, setHeroError] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);

  const handleCopyHost = async (host: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(host);
      } else {
        const ta = document.createElement('textarea');
        ta.value = host;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      /* ignore */
    }
  };

  // External browser handoff state (strictly real Google Sign-In via phone's built-in Chrome browser)
  const [handoff, setHandoff] = useState<PendingHandoffSession | null>(null);
  const [waitingBrowser, setWaitingBrowser] = useState(false);
  const [checkingNow, setCheckingNow] = useState(false);
  const [handoffMsg, setHandoffMsg] = useState<string | null>(null);
  const pollBusyRef = useRef(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const initHandoff = useCallback(async () => {
    setHandoffMsg(null);
    setWaitingBrowser(false);
    try {
      const next = await createHandoffSession();
      setHandoff(next);
    } catch {
      setHandoffMsg('লগইন সেশন তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    }
  }, []);

  useEffect(() => {
    if (isPopupAuthBlocked && !pendingAccessEmail) {
      initHandoff();
    }
  }, [pendingAccessEmail, initHandoff]);

  const checkHandoffOnce = useCallback(
    async (manual = false) => {
      if (!handoff || pollBusyRef.current) return;
      pollBusyRef.current = true;
      if (manual) setCheckingNow(true);
      try {
        const result = await pollAndConsumeHandoff(handoff);
        if (result === 'signed_in') {
          setWaitingBrowser(false);
          setHandoffMsg(null);
        } else if (result === 'expired') {
          setWaitingBrowser(false);
          setHandoffMsg('সেশনের সময় শেষ হয়ে গেছে। নতুন করে আবার চেষ্টা করুন।');
          await initHandoff();
        } else if (manual) {
          setHandoffMsg('এখনো ব্রাউজারে Google লগইন সম্পন্ন হয়নি। লগইন শেষ করে এখানে ফিরে আসুন।');
        }
      } catch (err) {
        if (manual) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('network') || msg.includes('offline')) {
            setHandoffMsg('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। নেট চালু করে আবার চেষ্টা করুন।');
          } else {
            setHandoffMsg('লগইন যাচাই করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
          }
        }
      } finally {
        pollBusyRef.current = false;
        if (manual) setCheckingNow(false);
      }
    },
    [handoff, initHandoff]
  );

  // Poll automatically while waiting for Chrome login & immediately on app resume
  useEffect(() => {
    if (!waitingBrowser || !handoff) return;

    const timer = window.setInterval(() => {
      checkHandoffOnce(false);
    }, 2000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        checkHandoffOnce(false);
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [waitingBrowser, handoff, checkHandoffOnce]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {!logoError && safeImageSrc(GENERATED_ASSETS.logoEmblem) ? (
            <img
              src={GENERATED_ASSETS.logoEmblem}
              alt="Smart Garage"
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="w-11 h-11 rounded-xl bg-black object-contain border border-slate-200 dark:border-slate-700 shadow-sm"
            />
          ) : (
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm">
              AG
            </div>
          )}
          <span className="text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0">
            AMGMS
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-8 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 w-full items-stretch">
          {/* Left Hero Column */}
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[300px] lg:min-h-[540px] flex flex-col justify-end">
            {!heroError && (
              <img
                src={GENERATED_ASSETS.heroBanner}
                alt="Modern Motorcycle Garage"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/10" />
            <div className="relative z-10 p-6 sm:p-10 text-white">
              <p className="text-xs font-medium text-amber-400 tracking-wide">
                বিক্রয় · স্টক · সার্ভিসিং · লাভ-ক্ষতি
              </p>
              <h1 className="mt-2 text-2xl sm:text-4xl font-extrabold leading-tight max-w-xl [text-wrap:balance]">
                Advanced Motorcycle Garage Management System
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-200 max-w-lg leading-relaxed">
                মোটরসাইকেলের পার্টস, ইঞ্জিন অয়েল, টায়ার, ব্যাটারি, হেলমেট, সার্ভিস জব কার্ড, কাস্টমার বকেয়া এবং সম্পূর্ণ লাভ-ক্ষতি হিসাব রাখুন এক জায়গায়।
              </p>
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-white/15">
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <PackageCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>অটো স্টক সিঙ্ক</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <Wrench className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>জব কার্ড সার্ভিস</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <BarChart3 className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>লাইভ লাভ-ক্ষতি</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>রোল সিকিউরিটি</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Sign-in Card (strictly real Google Sign-In only — zero bypass) */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 flex flex-col justify-center">
            {pendingAccessEmail ? (
              <div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে
                </h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  আপনার অ্যাকাউন্ট <span className="font-mono font-semibold text-slate-900 dark:text-white">{pendingAccessEmail}</span> বর্তমানে নিষ্ক্রিয় অবস্থায় আছে। পুনরায় চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন অথবা অন্য Gmail দিয়ে লগইন করুন।
                </p>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="mt-6 w-full py-3 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    অন্য Gmail অ্যাকাউন্টে লগইন করুন
                  </button>
                )}
              </div>
            ) : (
              <div>
                <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h2 className="mt-5 text-2xl font-extrabold text-slate-900 dark:text-white">
                  Google অ্যাকাউন্ট দিয়ে প্রবেশ করুন
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  নিরাপত্তার জন্য Google সাইন-ইন ছাড়া এই সফটওয়্যারে প্রবেশ করা যায় না। প্রতিটি নতুন Gmail অ্যাকাউন্ট সম্পূর্ণ নতুনভাবে শুরু হবে এবং পুরনো Gmail দিয়ে লগইন করলে সেই অ্যাকাউন্টের সব হিসাব স্বয়ংক্রিয়ভাবে রিকভারি হবে।
                </p>

                {error && (
                  <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 space-y-2.5">
                    <p>{error}</p>
                    {unauthorizedDomainHost && (
                      <div className="pt-2 border-t border-rose-200/70 dark:border-rose-900/70 space-y-2">
                        <div className="flex items-center gap-2">
                          <code className="flex-1 min-w-0 truncate rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 dark:text-white">
                            {unauthorizedDomainHost}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyHost(unauthorizedDomainHost)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            {copiedHost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedHost ? 'কপি হয়েছে' : 'কপি করুন'}</span>
                          </button>
                        </div>
                        <a
                          href="https://console.firebase.google.com/project/gen-lang-client-0142808416/authentication/settings"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 hover:bg-rose-100/50 text-rose-700 dark:text-rose-300 px-3 py-2 text-xs font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Firebase Authorized Domains খুলুন</span>
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {handoffMsg && (
                  <div className="mt-4 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                    {handoffMsg}
                  </div>
                )}

                {isPopupAuthBlocked ? (
                  <div className="mt-6 space-y-3">
                    {handoff ? (
                      <a
                        href={handoff.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          setHandoffMsg(null);
                          setWaitingBrowser(true);
                        }}
                        className="w-full flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors shadow-sm"
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>Google দিয়ে সাইন-ইন করুন (ব্রাউজার খুলবে)</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-xl bg-blue-600/70 text-white font-semibold text-sm"
                      >
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>লগইন প্রস্তুত হচ্ছে...</span>
                      </button>
                    )}

                    {waitingBrowser && (
                      <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/35 p-3.5 space-y-2.5 text-xs text-blue-900 dark:text-blue-200">
                        <div className="flex items-center gap-2 font-bold">
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>ব্রাউজারে Google লগইনের অপেক্ষায় আছে...</span>
                        </div>
                        <p className="text-[11px] leading-relaxed opacity-90">
                          ফোনের ব্রাউজারে আপনার Gmail নির্বাচন করে লগইন সম্পন্ন করুন। লগইন শেষ করে এখানে ফিরে এলেই অ্যাপটি স্বয়ংক্রিয়ভাবে চালু হয়ে যাবে।
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={checkingNow}
                            onClick={() => checkHandoffOnce(true)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${checkingNow ? 'animate-spin' : ''}`} />
                            <span>{checkingNow ? 'চেক হচ্ছে...' : 'এখনই চেক করুন'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={initHandoff}
                            className="py-2 px-3 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 font-semibold text-xs cursor-pointer"
                          >
                            নতুন লিংক
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      চাপ দিলে ফোনের ডিফল্ট ব্রাউজার (Chrome) খুলবে—সেখানে Google দিয়ে সাইন-ইন করে ফিরে এলেই সরাসরি লগইন হয়ে যাবে।
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 space-y-3">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={onLogin}
                      className="w-full flex items-center justify-center gap-3 py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-sm cursor-pointer"
                    >
                      <span>{loading ? 'সাইন-ইন হচ্ছে...' : 'Google দিয়ে সাইন-ইন করুন'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <PWAInstallButton lang="bn" variant="compact" />
                  </div>
                )}

                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <p>• প্রতি Gmail অ্যাকাউন্টের জন্য আলাদা ও সম্পূর্ণ নিরাপদ ক্লাউড ডাটাবেস</p>
                  <p>• প্রথমবার লগইনে ইন্টারনেট লাগবে; এরপর অফলাইন ও অনলাইন দুই মোডেই চলবে</p>
                  <p>• আপনি নিজে লগআউট না করা পর্যন্ত অটো-লগআউট হবে না</p>
                  <p>• অফলাইনের সব হিসাব ইন্টারনেট এলেই স্বয়ংক্রিয়ভাবে ক্লাউডে সিঙ্ক হবে</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
