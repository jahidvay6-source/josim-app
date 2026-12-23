import { todayISO, triggerBlobDownload } from './utils';

/**
 * Downloads the clean, fresh single-file standalone HTML build
 * with real Google Sign-In and online/offline Firebase support.
 * No current garage data is embedded inside the exported file.
 */
export async function downloadStandaloneHtmlApp(): Promise<{ sizeMB: string }> {
  const res = await fetch('/amgms-standalone.html', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Standalone HTML ফাইল পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
  }

  const blob = await res.blob();
  const htmlBlob = new Blob([blob], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(htmlBlob, `AMGMS_Fresh_App_${todayISO()}.html`);
  return { sizeMB: (htmlBlob.size / (1024 * 1024)).toFixed(2) };
}
