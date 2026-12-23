import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import heroBannerImg from '../assets/images/garage_hero_banner_1797856314947.jpg';
import logoEmblemImg from '../assets/images/smart_garage_logo.jpg';
import engineOilImg from '../assets/images/prod_engine_oil_1797856315570.jpg';
import helmetImg from '../assets/images/prod_helmet_1797856316574.jpg';
import tireImg from '../assets/images/prod_tire_1797856314662.jpg';
import batteryImg from '../assets/images/prod_battery_1797856316798.jpg';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBDT(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}৳${formatted}`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-BD').format(safe);
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function isSameDay(dateStr: string | undefined, refDate = todayISO()): boolean {
  if (!dateStr) return false;
  return dateStr.slice(0, 10) === refDate.slice(0, 10);
}

export function isSameMonth(dateStr: string | undefined, refDate = todayISO()): boolean {
  if (!dateStr) return false;
  return dateStr.slice(0, 7) === refDate.slice(0, 7);
}

export function isSameYear(dateStr: string | undefined, refDate = todayISO()): boolean {
  if (!dateStr) return false;
  return dateStr.slice(0, 4) === refDate.slice(0, 4);
}

export function isWithinDays(dateStr: string | undefined, days: number): boolean {
  if (!dateStr) return false;
  const target = new Date(dateStr).getTime();
  const now = new Date().getTime();
  const diffDays = (target - now) / (1000 * 60 * 60 * 24);
  return diffDays >= -1 && diffDays <= days;
}

/**
 * Returns true if dateStr falls within the past `days` days (inclusive of today).
 */
export function isWithinLastDays(dateStr: string | undefined, days: number): boolean {
  if (!dateStr) return false;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return false;
  const now = Date.now();
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  return target >= cutoff && target <= now + 24 * 60 * 60 * 1000;
}

/**
 * Returns true if dateStr is strictly older than `days` days from now.
 */
export function isOlderThanDays(dateStr: string | undefined, days: number): boolean {
  if (!dateStr) return false;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return false;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return target < cutoff;
}

export function getCutoffDateISO(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDisplayDate(dateStr: string | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayDateTime(dateStr: string | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function makeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${ts}_${rand}`;
}

export function makeDocNumber(prefix: string): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function emailToDocId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 120);
}

/**
 * Compress an uploaded image file to a small JPEG data URL (safe for Firestore < 1MB doc limit).
 */
export function compressImageFile(file: File, maxSize = 480, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function sanitizePhoneForWhatsApp(phone: string | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const num = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return num ? `https://wa.me/${num}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

const LEGACY_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/garage_hero_banner_1797856314947.jpg': heroBannerImg,
  '/src/assets/images/garage_logo_emblem_1797856315438.jpg': logoEmblemImg,
  '/src/assets/images/prod_engine_oil_1797856315570.jpg': engineOilImg,
  '/src/assets/images/prod_helmet_1797856316574.jpg': helmetImg,
  '/src/assets/images/prod_tire_1797856314662.jpg': tireImg,
  '/src/assets/images/prod_battery_1797856316798.jpg': batteryImg,
};

export function safeImageSrc(src: string | undefined): string | null {
  if (!src) return null;
  if (LEGACY_ASSET_MAP[src]) return LEGACY_ASSET_MAP[src];
  if (
    src.startsWith('data:image/') ||
    src.startsWith('https://') ||
    src.startsWith('http://') ||
    src.startsWith('/src/assets/')
  ) {
    return src;
  }
  return null;
}

export function exportRowsToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportRowsToExcel(filename: string, sheetName: string, headers: string[], rows: (string | number)[][]) {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportRowsToPDF(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][]
) {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(15);
  doc.text(title, 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(subtitle, 14, 22);
  autoTable(doc, {
    head: [headers],
    body: rows.map((r) => r.map((v) => String(v ?? ''))),
    startY: 28,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [37, 99, 235] },
  });
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Recursively strips `undefined` keys and converts non-finite numbers (NaN/Infinity) to 0
 * so Firestore setDoc/writeBatch calls never crash on invalid field values.
 */
export function cleanForFirestore<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => cleanForFirestore(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = cleanForFirestore(v);
    }
    return out as T;
  }
  return value;
}

export function getFriendlyErrorMessage(error: unknown, fallback = 'কাজটি সম্পন্ন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) {
      if (parsed.error.includes('permission-denied') || parsed.error.includes('Missing or insufficient permissions')) {
        return 'এই কাজটি করার অনুমতি নেই বা ডেটা যাচাইকরণ ব্যর্থ হয়েছে (Permission Denied)।';
      }
      if (parsed.error.includes('Unsupported field value')) {
        return 'অকার্যকর ডেটা পাওয়া গেছে। অনুগ্রহ করে সব ঘর সঠিকভাবে পূরণ করুন।';
      }
      return parsed.error;
    }
  } catch {
    // not JSON
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'এই কাজটি করার অনুমতি নেই (Permission Denied)।';
  }
  if (raw.includes('Unsupported field value')) {
    return 'অকার্যকর ডেটা পাওয়া গেছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (raw.includes('offline')) {
    return 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না।';
  }
  return raw.length > 180 ? fallback : raw;
}

export const GENERATED_ASSETS = {
  heroBanner: heroBannerImg,
  logoEmblem: logoEmblemImg,
  engineOil: engineOilImg,
  helmet: helmetImg,
  tire: tireImg,
  battery: batteryImg,
};

