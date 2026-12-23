import React, { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, FileText, Lock } from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import {
  exportRowsToCSV,
  exportRowsToExcel,
  exportRowsToPDF,
  formatDisplayDate,
  isSameDay,
  isSameMonth,
  isSameYear,
  todayISO,
} from '../lib/utils';

type ReportId =
  | 'daily_sales'
  | 'monthly_sales'
  | 'yearly_sales'
  | 'product_sales'
  | 'category_sales'
  | 'purchase'
  | 'stock'
  | 'low_stock'
  | 'out_of_stock'
  | 'profit'
  | 'loss'
  | 'customer_due'
  | 'supplier_due'
  | 'employee_salary'
  | 'expense'
  | 'service'
  | 'cash_flow';

const REPORT_LIST: Array<{ id: ReportId; label: string }> = [
  { id: 'daily_sales', label: 'Daily Sales Report' },
  { id: 'monthly_sales', label: 'Monthly Sales Report' },
  { id: 'yearly_sales', label: 'Yearly Sales Report' },
  { id: 'product_sales', label: 'Product Wise Sales Report' },
  { id: 'category_sales', label: 'Category Wise Sales Report' },
  { id: 'purchase', label: 'Purchase Report' },
  { id: 'stock', label: 'Stock Report' },
  { id: 'low_stock', label: 'Low Stock Report' },
  { id: 'out_of_stock', label: 'Out of Stock Report' },
  { id: 'profit', label: 'Profit Report' },
  { id: 'loss', label: 'Loss Report' },
  { id: 'customer_due', label: 'Customer Due Report' },
  { id: 'supplier_due', label: 'Supplier Due Report' },
  { id: 'employee_salary', label: 'Employee Salary Report' },
  { id: 'expense', label: 'Expense Report' },
  { id: 'service', label: 'Service Report' },
  { id: 'cash_flow', label: 'Cash Flow Report' },
];

export function ReportsPage() {
  const {
    products,
    productCosts,
    sales,
    saleProfitSnapshots,
    purchases,
    customers,
    customerPayments,
    suppliers,
    supplierPayments,
    employees,
    salaries,
    expenses,
    services,
    stockMovements,
    settings,
    permissions,
  } = useAMGMS();

  const [selected, setSelected] = useState<ReportId>('daily_sales');

  if (!permissions.viewReports) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="mt-3 text-lg font-bold">রিপোর্ট দেখার অনুমতি নেই</h2>
        <p className="mt-1 text-sm text-slate-500">অ্যাডমিন বা ম্যানেজার অ্যাকাউন্ট থেকে সব রিপোর্ট এক্সপোর্ট করা যাবে।</p>
      </div>
    );
  }

  const data = useMemo((): { title: string; headers: string[]; rows: (string | number)[][] } => {
    const today = todayISO();
    const saleToRow = (s: (typeof sales)[number]) => [
      s.invoiceNumber,
      formatDisplayDate(s.date),
      s.customerName,
      s.paymentMethod,
      s.subtotal,
      s.discountAmount,
      s.grandTotal,
      s.paidAmount,
      s.dueAmount,
    ];

    switch (selected) {
      case 'daily_sales':
        return {
          title: `Daily Sales Report (${today})`,
          headers: ['Invoice', 'Date', 'Customer', 'Method', 'Subtotal', 'Discount', 'Total', 'Paid', 'Due'],
          rows: sales.filter((s) => isSameDay(s.date, today)).map(saleToRow),
        };
      case 'monthly_sales':
        return {
          title: `Monthly Sales Report (${today.slice(0, 7)})`,
          headers: ['Invoice', 'Date', 'Customer', 'Method', 'Subtotal', 'Discount', 'Total', 'Paid', 'Due'],
          rows: sales.filter((s) => isSameMonth(s.date, today)).map(saleToRow),
        };
      case 'yearly_sales':
        return {
          title: `Yearly Sales Report (${today.slice(0, 4)})`,
          headers: ['Invoice', 'Date', 'Customer', 'Method', 'Subtotal', 'Discount', 'Total', 'Paid', 'Due'],
          rows: sales.filter((s) => isSameYear(s.date, today)).map(saleToRow),
        };
      case 'product_sales': {
        const m = new Map<string, { name: string; qty: number; rev: number }>();
        sales.forEach((s) => s.items.forEach((it) => {
          const cur = m.get(it.productId) || { name: it.productName, qty: 0, rev: 0 };
          cur.qty += it.quantity - (it.returnedQty || 0);
          cur.rev += it.total;
          m.set(it.productId, cur);
        }));
        return {
          title: 'Product Wise Sales Report',
          headers: ['Product', 'Qty Sold', 'Gross Revenue (BDT)'],
          rows: Array.from(m.values()).map((x) => [x.name, x.qty, x.rev]),
        };
      }
      case 'category_sales': {
        const pCat = new Map(products.map((p) => [p.id, p.category]));
        const m = new Map<string, { qty: number; rev: number }>();
        sales.forEach((s) => s.items.forEach((it) => {
          const cat = pCat.get(it.productId) || 'Other';
          const cur = m.get(cat) || { qty: 0, rev: 0 };
          cur.qty += it.quantity - (it.returnedQty || 0);
          cur.rev += it.total;
          m.set(cat, cur);
        }));
        return {
          title: 'Category Wise Sales Report',
          headers: ['Category', 'Qty Sold', 'Revenue (BDT)'],
          rows: Array.from(m.entries()).map(([cat, v]) => [cat, v.qty, v.rev]),
        };
      }
      case 'purchase':
        return {
          title: 'Purchase Report',
          headers: ['Invoice', 'Date', 'Supplier', 'Items', 'Discount', 'Transport', 'Total', 'Paid', 'Due'],
          rows: purchases.map((p) => [p.invoiceNumber, formatDisplayDate(p.date), p.supplierName, p.items.length, p.discount, p.transportCost, p.grandTotal, p.paidAmount, p.dueAmount]),
        };
      case 'stock':
        return {
          title: 'Complete Stock Report',
          headers: ['SKU', 'Product', 'Category', 'Stock', 'Min Limit', 'Cost Price', 'Sell Price', 'Stock Value'],
          rows: products.map((p) => [p.sku, p.name, p.category, p.currentStock, p.minStockLimit, productCosts[p.id] || 0, p.sellingPrice, (productCosts[p.id] || 0) * p.currentStock]),
        };
      case 'low_stock':
        return {
          title: 'Low Stock Report',
          headers: ['SKU', 'Product', 'Current Stock', 'Min Limit', 'Reorder Qty'],
          rows: products.filter((p) => p.currentStock > 0 && p.currentStock <= p.minStockLimit).map((p) => [p.sku, p.name, p.currentStock, p.minStockLimit, Math.max(p.maxStockLimit - p.currentStock, 1)]),
        };
      case 'out_of_stock':
        return {
          title: 'Out of Stock Report',
          headers: ['SKU', 'Product', 'Category', 'Min Limit', 'Supplier'],
          rows: products.filter((p) => p.currentStock <= 0).map((p) => [p.sku, p.name, p.category, p.minStockLimit, p.supplierName || '—']),
        };
      case 'profit':
        return {
          title: 'Profit Report (Invoice Wise)',
          headers: ['Invoice', 'Date', 'Net Revenue', 'COGS', 'Gross Profit', 'Service Income', 'Total Profit'],
          rows: Object.values(saleProfitSnapshots).map((sn) => [sn.invoiceNumber, formatDisplayDate(sn.date), sn.netProductRevenue, sn.totalCogs - (sn.refundedCogs || 0), sn.grossProfit, sn.serviceIncome, sn.grossProfit + sn.serviceIncome]),
        };
      case 'loss':
        return {
          title: 'Stock Loss Report (Damaged / Lost)',
          headers: ['Date', 'Product', 'Type', 'Qty Change', 'Unit Cost', 'Loss Amount', 'Reason'],
          rows: stockMovements.filter((m) => m.type === 'damaged' || m.type === 'lost').map((m) => [formatDisplayDate(m.date), m.productName, m.type, m.quantityChange, m.unitCost || 0, m.lossAmount || 0, m.reason]),
        };
      case 'customer_due':
        return {
          title: 'Customer Due Report',
          headers: ['Code', 'Customer', 'Phone', 'Type', 'Total Purchase', 'Total Paid', 'Total Due'],
          rows: customers.filter((c) => c.totalDue > 0).map((c) => [c.code, c.name, c.phone, c.type, c.totalPurchase, c.totalPaid, c.totalDue]),
        };
      case 'supplier_due':
        return {
          title: 'Supplier Due Report',
          headers: ['Supplier', 'Phone', 'Total Purchase', 'Total Paid', 'Total Due'],
          rows: suppliers.filter((s) => s.totalDue > 0).map((s) => [s.name, s.phone, s.totalPurchase, s.totalPaid, s.totalDue]),
        };
      case 'employee_salary':
        return {
          title: 'Employee Salary Report',
          headers: ['Receipt', 'Date', 'Employee', 'Type', 'Month', 'Method', 'Amount'],
          rows: salaries.map((s) => [s.receiptNumber, formatDisplayDate(s.date), s.employeeName, s.type, s.monthLabel || '', s.paymentMethod, s.amount]),
        };
      case 'expense':
        return {
          title: 'Expense Report',
          headers: ['Date', 'Expense Name', 'Category', 'Method', 'Amount', 'Description'],
          rows: expenses.map((e) => [formatDisplayDate(e.date), e.name, e.category, e.paymentMethod, e.amount, e.description || '']),
        };
      case 'service':
        return {
          title: 'Motorcycle Service Report',
          headers: ['Job Card', 'Date', 'Customer', 'Bike', 'Mechanic', 'Status', 'Total Bill', 'Paid', 'Due'],
          rows: services.map((j) => [j.jobCardNumber, formatDisplayDate(j.date), j.customerName, `${j.bikeBrand} ${j.bikeModel}`, j.mechanicName || '', j.status, j.totalBill, j.paidAmount, j.dueAmount]),
        };
      case 'cash_flow': {
        const cashRows: (string | number)[][] = [];
        sales.forEach((s) => cashRows.push([formatDisplayDate(s.date), 'Cash In', `Sale ${s.invoiceNumber}`, s.paymentMethod, s.paidAmount]));
        customerPayments.filter((p) => p.entryType === 'payment').forEach((p) => cashRows.push([formatDisplayDate(p.date), 'Cash In', `Due Pay ${p.customerName}`, p.paymentMethod, p.paymentAmount]));
        services.forEach((j) => { if (j.paidAmount > 0) cashRows.push([formatDisplayDate(j.date), 'Cash In', `Service ${j.jobCardNumber}`, j.paymentMethod, j.paidAmount]); });
        purchases.forEach((p) => { if (p.paidAmount > 0) cashRows.push([formatDisplayDate(p.date), 'Cash Out', `Purchase ${p.invoiceNumber}`, p.paymentMethod, -p.paidAmount]); });
        supplierPayments.forEach((p) => cashRows.push([formatDisplayDate(p.date), 'Cash Out', `Supplier Pay ${p.supplierName}`, p.paymentMethod, -p.amount]));
        expenses.forEach((e) => cashRows.push([formatDisplayDate(e.date), 'Cash Out', `Expense ${e.name}`, e.paymentMethod, -e.amount]));
        return {
          title: 'Cash Flow Report',
          headers: ['Date', 'Direction', 'Particulars', 'Method', 'Amount (BDT)'],
          rows: cashRows,
        };
      }
      default:
        return { title: 'Report', headers: [], rows: [] };
    }
  }, [selected, products, productCosts, sales, saleProfitSnapshots, purchases, customers, customerPayments, suppliers, supplierPayments, employees, salaries, expenses, services, stockMovements]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">অ্যাডভান্সড রিপোর্টস (১৭টি রিপোর্ট)</h1>
          <p className="text-sm text-slate-500">PDF, Excel (.xlsx) এবং CSV ফরম্যাটে রিয়েল এক্সপোর্ট</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => exportRowsToPDF(`AMGMS_${selected}`, `${settings.garageName} — ${data.title}`, `Generated: ${todayISO()}`, data.headers, data.rows)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer">
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button type="button" onClick={() => exportRowsToExcel(`AMGMS_${selected}`, selected, data.headers, data.rows)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button type="button" onClick={() => exportRowsToCSV(`AMGMS_${selected}`, data.headers, data.rows)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
            <FileDown className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 space-y-0.5">
          {REPORT_LIST.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelected(r.id)}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                selected === r.id ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="lg:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-bold">{data.title}</h2>
            <span className="text-xs font-mono text-slate-500">{data.rows.length} rows</span>
          </div>
          <div className="overflow-x-auto max-h-[600px]">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 sticky top-0 text-slate-600 dark:text-slate-300">
                <tr>
                  {data.headers.map((h) => (
                    <th key={h} className="py-3 px-3 font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {data.rows.length === 0 ? (
                  <tr><td colSpan={Math.max(1, data.headers.length)} className="py-12 text-center font-sans text-slate-400">এই রিপোর্টে কোনো ডেটা পাওয়া যায়নি।</td></tr>
                ) : (
                  data.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      {row.map((cell, ci) => (
                        <td key={ci} className="py-2.5 px-3 whitespace-nowrap">{String(cell ?? '')}</td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
