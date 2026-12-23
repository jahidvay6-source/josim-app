import type { AppLanguage, AppPage } from '../types/amgms';

export const NAV_LABELS: Record<AppPage, { bn: string; en: string }> = {
  dashboard: { bn: 'ড্যাশবোর্ড', en: 'Dashboard' },
  sales: { bn: 'বিক্রয় (POS)', en: 'Sales (POS)' },
  sales_list: { bn: 'বেচাকেনা লিস্ট', en: 'Sales List' },
  products: { bn: 'পণ্যসমূহ', en: 'Products' },
  stock: { bn: 'স্টক ও অ্যালার্ট', en: 'Stock & Alerts' },
  purchases: { bn: 'ক্রয় ও সাপ্লায়ার', en: 'Purchases' },
  customers: { bn: 'কাস্টমার', en: 'Customers' },
  dues: { bn: 'বকেয়া কালেকশন', en: 'Due & Payments' },
  services: { bn: 'সার্ভিসিং জব কার্ড', en: 'Servicing' },
  profit_loss: { bn: 'লাভ ও ক্ষতি', en: 'Profit & Loss' },
  expenses: { bn: 'খরচ', en: 'Expenses' },
  employees: { bn: 'কর্মচারী ও বেতন', en: 'Employees' },
  notebook: { bn: 'নোটবুক', en: 'Notebook' },
  reports: { bn: 'রিপোর্টস', en: 'Reports' },
  three_month_report: { bn: '৩ মাসের হিসাব', en: '3-Month History' },
  notifications: { bn: 'নোটিফিকেশন', en: 'Notifications' },
  backup: { bn: 'ব্যাকআপ ও রিস্টোর', en: 'Backup & Restore' },
  settings: { bn: 'সেটিংস', en: 'Settings' },
  admin: { bn: 'অ্যাডমিন প্যানেল', en: 'Admin Panel' },
};

export function tr(lang: AppLanguage, bn: string, en: string): string {
  return lang === 'bn' ? bn : en;
}

export const DEFAULT_WHATSAPP_TEMPLATES = {
  salesReceipt:
    'আসসালামু আলাইকুম {customerName},\n{garageName}-এ কেনাকাটার জন্য ধন্যবাদ!\nইনভয়েস: {invoiceNumber}\nমোট বিল: ৳{grandTotal}\nপরিশোধ: ৳{paidAmount}\nবকেয়া: ৳{dueAmount}\nতারিখ: {date}',
  dueReminder:
    'আসসালামু আলাইকুম {customerName},\n{garageName}-এ আপনার পূর্বের বকেয়া রয়েছে ৳{dueAmount}।\nঅনুগ্রহ করে সুবিধামতো সময়ে পরিশোধ করুন। ধন্যবাদ।',
  paymentConfirmation:
    'আসসালামু আলাইকুম {customerName},\nআপনার পেমেন্ট ৳{paidAmount} সফলভাবে গ্রহণ করা হয়েছে।\nরসিদ নং: {invoiceNumber}\nবর্তমান বকেয়া: ৳{dueAmount}\nধন্যবাদ - {garageName}',
  serviceCompletion:
    'আসসালামু আলাইকুম {customerName},\nআপনার মোটরসাইকেল ({bikeInfo}) সার্ভিসিং সম্পন্ন হয়েছে।\nজব কার্ড: {invoiceNumber}\nমোট বিল: ৳{grandTotal}\nবকেয়া: ৳{dueAmount}\nডেলিভারির জন্য চলে আসুন - {garageName}',
  warrantyMessage:
    'প্রিয় {customerName},\n{garageName} থেকে ক্রয়কৃত {productName}-এর ওয়ারেন্টি তথ্য সংরক্ষিত রয়েছে। ইনভয়েস: {invoiceNumber}। যেকোনো সহায়তায় যোগাযোগ করুন।',
};

export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (acc, [key, value]) => acc.replaceAll(`{${key}}`, String(value ?? '')),
    template
  );
}
