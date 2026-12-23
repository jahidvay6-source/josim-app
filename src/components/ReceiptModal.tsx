import React, { useRef, useState } from 'react';
import { toPng, toJpeg } from 'html-to-image';
import { X, Printer, Download, ImageDown, Share2, MessageCircle } from 'lucide-react';
import type { GarageSettings, PaperSize, ReceiptDocument } from '../types/amgms';
import {
  buildWhatsAppUrl,
  formatBDT,
  formatDisplayDateTime,
  GENERATED_ASSETS,
  safeImageSrc,
  triggerBlobDownload,
} from '../lib/utils';
import { fillTemplate } from '../lib/i18n';
import { QRCodeCanvas } from './CodeViewer';
import { useToast } from '../context/ToastContext';

interface ReceiptModalProps {
  receipt: ReceiptDocument | null;
  settings: GarageSettings;
  onClose: () => void;
}

export function ReceiptModal({ receipt, settings, onClose }: ReceiptModalProps) {
  // Default to ultra-compact 58mm mini receipt while keeping all size options
  const [paper, setPaper] = useState<PaperSize>('58mm');
  const [busy, setBusy] = useState(false);
  const printRef = useRef<HTMLDivElement | null>(null);
  const { toast } = useToast();

  if (!receipt) return null;

  const logo = safeImageSrc(settings.garageLogo) || GENERATED_ASSETS.logoEmblem;

  const handlePrint = () => {
    window.print();
  };

  const renderReceiptDataUrl = async (format: 'png' | 'jpg'): Promise<string> => {
    if (!printRef.current) throw new Error('Receipt element unavailable');
    const opts = {
      pixelRatio: 3,
      backgroundColor: '#ffffff',
      cacheBust: true,
      ...(format === 'jpg' ? { quality: 0.95 } : {}),
    };
    try {
      return format === 'png'
        ? await toPng(printRef.current, opts)
        : await toJpeg(printRef.current, opts);
    } catch {
      // Fallback retry without cacheBust/font re-embedding for strict mobile WebViews
      const fallbackOpts = {
        pixelRatio: 2.5,
        backgroundColor: '#ffffff',
        skipFonts: true,
        ...(format === 'jpg' ? { quality: 0.94 } : {}),
      };
      return format === 'png'
        ? await toPng(printRef.current, fallbackOpts)
        : await toJpeg(printRef.current, fallbackOpts);
    }
  };

  const handleDownloadImage = async (format: 'png' | 'jpg') => {
    if (!printRef.current) return;
    setBusy(true);
    try {
      const dataUrl = await renderReceiptDataUrl(format);
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      triggerBlobDownload(blob, `${receipt.number}.${format}`);
      toast(
        format === 'png'
          ? 'রসিদের ইমেজ (PNG) ডাউনলোড হয়েছে!'
          : 'রসিদের ইমেজ (JPG) ডাউনলোড হয়েছে!',
        'success'
      );
    } catch {
      toast('ইমেজ ডাউনলোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    if (!printRef.current) return;
    setBusy(true);
    try {
      const extraLines = [
        receipt.returnAmount ? `Return: -${formatBDT(receipt.returnAmount)}` : '',
        receipt.customerRefundAmount ? `Customer Gets Back: ${formatBDT(receipt.customerRefundAmount)}` : '',
      ].filter(Boolean).join('\n');
      const text = `${settings.garageName} - ${receipt.title}\nInvoice: ${receipt.number}\nParty: ${receipt.partyName}\nTotal: ${formatBDT(receipt.grandTotal)}\nPaid: ${formatBDT(receipt.paidAmount)}\nDue: ${formatBDT(receipt.dueAmount)}${extraLines ? '\n' + extraLines : ''}`;
      if (navigator.share) {
        try {
          const dataUrl = await renderReceiptDataUrl('png');
          const blob = await (await fetch(dataUrl)).blob();
          const file = new File([blob], `${receipt.number}.png`, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${settings.garageName} - ${receipt.number}`,
              text,
              files: [file],
            });
            toast('ইমেজ শেয়ার সম্পন্ন হয়েছে।', 'success');
            return;
          }
        } catch {
          // fall back to text share
        }
        await navigator.share({ title: `${settings.garageName} - ${receipt.number}`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast('রসিদের বিবরণ ক্লিপবোর্ডে কপি হয়েছে (IMO/Messenger/Bluetooth-এ পেস্ট করুন)।', 'info');
    } catch {
      toast('শেয়ার বাতিল বা অসমর্থিত।', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const handleWhatsApp = () => {
    const templates = settings.whatsappTemplates || ({} as GarageSettings['whatsappTemplates']);
    const template =
      (receipt.kind === 'payment'
        ? templates.paymentConfirmation
        : receipt.kind === 'service'
        ? templates.serviceCompletion
        : templates.salesReceipt) || '';
    const message = fillTemplate(template, {
      customerName: receipt.partyName,
      garageName: settings.garageName,
      invoiceNumber: receipt.number,
      grandTotal: receipt.grandTotal,
      paidAmount: receipt.paidAmount,
      dueAmount: receipt.dueAmount,
      date: formatDisplayDateTime(receipt.date),
      bikeInfo: receipt.extraMeta?.find((m) => m.label.toLowerCase().includes('bike'))?.value || '',
    });
    const url = buildWhatsAppUrl(receipt.partyWhatsapp || receipt.partyPhone, message);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const isMini = paper === '58mm';
  const isWide = paper === 'a4';

  const paperWidthCls = isMini
    ? 'w-[228px] text-[9.5px]'
    : paper === '80mm'
    ? 'w-[278px] text-[10.5px]'
    : 'w-full max-w-[600px] text-xs';

  return (
    <div
      className="fixed inset-0 z-[9980] flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px] p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap truncate">
              রসিদ · {receipt.number}
            </h3>
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 shrink-0">
              {(['58mm', '80mm', 'a4'] as PaperSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaper(sz)}
                  className={`px-2 py-1 text-[10px] font-bold rounded-md transition-colors cursor-pointer uppercase ${
                    paper === sz
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action buttons — Direct IMAGE download (NO PDF) */}
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDownloadImage('png')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-extrabold hover:opacity-95 disabled:opacity-60 cursor-pointer shadow-sm"
          >
            <ImageDown className="w-3.5 h-3.5" />
            ইমেজ ডাউনলোড (PNG)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDownloadImage('jpg')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JPG
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            প্রিন্ট
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleNativeShare}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            শেয়ার
          </button>
        </div>

        {/* Preview Stage */}
        <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 p-3 sm:p-5 flex justify-center">
          <div
            ref={printRef}
            id="printable-receipt"
            className={`receipt-${paper} ${paperWidthCls} bg-white text-slate-900 rounded-lg shadow-md border border-slate-200 overflow-hidden h-fit`}
          >
            {/* Compact Inline Colorful Header (ALL branding info preserved) */}
            <div
              className={`bg-gradient-to-r from-blue-700 via-indigo-600 to-violet-700 text-white ${
                isMini ? 'px-2.5 py-2' : isWide ? 'px-4 py-3' : 'px-3 py-2.5'
              } flex items-center gap-2`}
            >
              <img
                src={logo}
                alt={settings.garageName}
                referrerPolicy="no-referrer"
                className={`${
                  isMini ? 'w-7 h-7 rounded-md' : isWide ? 'w-10 h-10 rounded-lg' : 'w-8 h-8 rounded-md'
                } object-contain border border-white/50 bg-black shrink-0`}
              />
              <div className="min-w-0 flex-1 leading-tight">
                <h2
                  className={`font-extrabold tracking-tight truncate ${
                    isWide ? 'text-base' : isMini ? 'text-[11px]' : 'text-[12.5px]'
                  }`}
                >
                  {settings.garageName}
                </h2>
                <p className={`text-blue-100 truncate ${isMini ? 'text-[8.5px]' : 'text-[9.5px]'}`}>
                  {settings.address}
                </p>
                <p className={`text-amber-300 font-mono truncate ${isMini ? 'text-[8.5px]' : 'text-[9.5px]'}`}>
                  মোবাইল: {settings.phone}
                </p>
              </div>
            </div>

            <div className={isMini ? 'px-2.5 py-2 space-y-1.5' : isWide ? 'px-4 py-3 space-y-2.5' : 'px-3 py-2.5 space-y-2'}>
              {/* Title & Doc Info */}
              <div className="flex items-start justify-between gap-1.5 pb-1.5 border-b border-dashed border-slate-300 leading-tight">
                <div className="min-w-0">
                  <p className="font-extrabold text-blue-700 truncate">{receipt.title}</p>
                  <p className="font-mono text-[8.5px] text-slate-600">#{receipt.number}</p>
                </div>
                <div className="text-right text-[8.5px] text-slate-600 shrink-0">
                  <p>{formatDisplayDateTime(receipt.date)}</p>
                  <p className="font-bold text-slate-800">{receipt.paymentMethod}</p>
                </div>
              </div>

              {/* Party Info + extraMeta (ALL fields preserved tightly) */}
              <div className="text-[9px] leading-snug pb-1.5 border-b border-dashed border-slate-300 space-y-0.5">
                <div className="flex flex-wrap gap-x-2">
                  <p>
                    <span className="text-slate-500">{receipt.partyLabel}:</span>{' '}
                    <span className="font-bold text-slate-900">{receipt.partyName}</span>
                  </p>
                  {receipt.partyPhone && (
                    <p>
                      <span className="text-slate-500">ফোন:</span>{' '}
                      <span className="font-mono">{receipt.partyPhone}</span>
                    </p>
                  )}
                </div>
                {receipt.partyAddress && (
                  <p>
                    <span className="text-slate-500">ঠিকানা:</span> {receipt.partyAddress}
                  </p>
                )}
                {receipt.extraMeta && receipt.extraMeta.length > 0 && (
                  <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                    {receipt.extraMeta.map((meta, idx) => (
                      <p key={idx}>
                        <span className="text-slate-500">{meta.label}:</span>{' '}
                        <span className="font-semibold text-slate-800">{meta.value}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Compact Items Table */}
              {Array.isArray(receipt.items) && receipt.items.length > 0 && (
                <table className="w-full text-left border-collapse leading-tight">
                  <thead>
                    <tr className="border-b border-slate-300 text-[8.5px] text-slate-600">
                      <th className="py-1 font-bold">বিবরণ</th>
                      <th className="py-1 font-bold text-center w-8">পরি.</th>
                      <th className="py-1 font-bold text-right">দর</th>
                      <th className="py-1 font-bold text-right">মোট</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dashed divide-slate-200">
                    {receipt.items.map((item, i) => (
                      <tr key={i}>
                        <td className="py-1 pr-1">
                          <div className="font-semibold text-slate-900 leading-tight">{item.name}</div>
                          {item.extra && <div className="text-[8px] text-slate-500">{item.extra}</div>}
                        </td>
                        <td className="py-1 text-center font-mono tabular-nums">{item.qty}</td>
                        <td className="py-1 text-right font-mono tabular-nums whitespace-nowrap">{formatBDT(item.unitPrice)}</td>
                        <td className="py-1 text-right font-mono font-bold tabular-nums whitespace-nowrap">{formatBDT(item.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Compact Totals & Clear Settlement Summary */}
              <div className="pt-1.5 border-t border-slate-300 space-y-0.5 font-mono tabular-nums leading-tight">
                {receipt.previousDue !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-sans">পূর্বের বকেয়া</span>
                    <span className="font-semibold">{formatBDT(receipt.previousDue)}</span>
                  </div>
                )}
                {receipt.subtotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-sans">সাবটোটাল</span>
                    <span>{formatBDT(receipt.subtotal)}</span>
                  </div>
                )}
                {Boolean(receipt.discount) && (
                  <div className="flex justify-between text-rose-600">
                    <span className="font-sans">ডিসকাউন্ট</span>
                    <span>-{formatBDT(receipt.discount || 0)}</span>
                  </div>
                )}
                {Boolean(receipt.returnAmount) && (
                  <div className="flex justify-between text-rose-600 font-bold">
                    <span className="font-sans">পণ্য ফেরত মূল্য</span>
                    <span>-{formatBDT(receipt.returnAmount || 0)}</span>
                  </div>
                )}
                {Boolean(receipt.dueReducedByReturn) && (
                  <div className="flex justify-between text-amber-700 font-semibold">
                    <span className="font-sans">বকেয়া কাটা হলো</span>
                    <span>-{formatBDT(receipt.dueReducedByReturn || 0)}</span>
                  </div>
                )}
                {Boolean(receipt.serviceCharge) && (
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-sans">সার্ভিস/লেবার চার্জ</span>
                    <span>{formatBDT(receipt.serviceCharge || 0)}</span>
                  </div>
                )}
                {Boolean(receipt.additionalCharge) && (
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-sans">অতিরিক্ত চার্জ</span>
                    <span>{formatBDT(receipt.additionalCharge || 0)}</span>
                  </div>
                )}
                <div
                  className={`flex justify-between font-extrabold pt-1 border-t border-slate-900 text-slate-900 ${
                    isMini ? 'text-[10px]' : isWide ? 'text-sm' : 'text-[11px]'
                  }`}
                >
                  <span className="font-sans">
                    {receipt.returnAmount ? 'ফেরতের পর বিল' : 'সর্বমোট'}
                  </span>
                  <span>{formatBDT(receipt.grandTotal)}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-700">
                  <span className="font-sans">
                    {receipt.returnAmount ? 'নগদ জমা (কাস্টমার দিলেন)' : 'পরিশোধ'}
                  </span>
                  <span>{formatBDT(receipt.paidAmount)}</span>
                </div>

                {/* Highlighted Final Who-Owes-Whom Settlement Box */}
                {Boolean(receipt.customerRefundAmount) && (receipt.customerRefundAmount || 0) > 0 && (
                  <div className="mt-1 px-1.5 py-1 rounded-md bg-blue-50 border border-blue-300 flex justify-between items-center font-extrabold text-blue-800">
                    <span className="font-sans">কাস্টমার ফেরত পাবেন</span>
                    <span>{formatBDT(receipt.customerRefundAmount || 0)}</span>
                  </div>
                )}
                {receipt.dueAmount > 0 ? (
                  <div className="mt-1 px-1.5 py-1 rounded-md bg-rose-50 border border-rose-300 flex justify-between items-center font-extrabold text-rose-700">
                    <span className="font-sans">
                      {receipt.returnAmount ? 'আপনি আরও পাবেন (বকেয়া)' : 'বকেয়া'}
                    </span>
                    <span>{formatBDT(receipt.dueAmount)}</span>
                  </div>
                ) : !(Boolean(receipt.customerRefundAmount) && (receipt.customerRefundAmount || 0) > 0) ? (
                  <div className="mt-1 px-1.5 py-1 rounded-md bg-emerald-50 border border-emerald-300 flex justify-between items-center font-bold text-emerald-800">
                    <span className="font-sans">
                      {receipt.returnAmount ? 'হিসাব পরিশোধিত' : 'বকেয়া'}
                    </span>
                    <span>{formatBDT(0)}</span>
                  </div>
                ) : null}
              </div>

              {receipt.note && (
                <p className="text-[8.5px] leading-snug text-slate-600 pt-1 border-t border-dashed border-slate-300">
                  <span className="font-bold">নোট:</span> {receipt.note}
                </p>
              )}

              {/* Compact QR & Signature */}
              <div className="pt-1.5 border-t border-dashed border-slate-300 flex items-end justify-between gap-2">
                <div className="flex flex-col items-center">
                  <QRCodeCanvas
                    value={`${receipt.number}|${receipt.grandTotal}|${settings.phone}`}
                    size={isMini ? 40 : isWide ? 58 : 48}
                  />
                  <span className="text-[7.5px] text-slate-500 mt-0.5 font-mono leading-none">
                    {receipt.number}
                  </span>
                </div>
                <div className="text-right">
                  <div className={`${isMini ? 'w-16' : 'w-20'} border-b border-slate-400 mb-0.5 ml-auto`} />
                  <p className="text-[8.5px] font-semibold text-slate-700">অনুমোদিত স্বাক্ষর</p>
                </div>
              </div>

              <div className="pt-1 text-center border-t border-slate-200">
                <p className="text-[8.5px] font-bold text-blue-700 leading-tight">
                  {settings.invoiceFooter}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
