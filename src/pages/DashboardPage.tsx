import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Package,
  Boxes,
  Wallet,
  TrendingUp,
  TrendingDown,
  ShoppingCart,
  ShoppingBag,
  Users,
  UserCog,
  AlertTriangle,
  XCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Wrench,
  Receipt,
  BadgeDollarSign,
  Plus,
  Sparkles,
  ArrowRight,
  CalendarDays,
  CalendarRange,
  BarChart3,
  Layers,
  X,
  ChevronRight,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import {
  formatBDT,
  formatNumber,
  isSameDay,
  isWithinLastDays,
  safeImageSrc,
  todayISO,
} from '../lib/utils';
import type { AppPage } from '../types/amgms';

type ChartRange = 'daily' | 'weekly' | 'monthly';

const PIE_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#f43f5e', '#06b6d4', '#8b5cf6', '#f97316'];

interface KpiCardDef {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  cardBg: string;
  valueColor: string;
  page: AppPage;
  show: boolean;
}

export function DashboardPage() {
  const {
    products,
    productCosts,
    sales,
    saleProfitSnapshots,
    purchases,
    expenses,
    customers,
    customerPayments,
    supplierPayments,
    employees,
    salaries,
    services,
    stockMovements,
    permissions,
    setActivePage,
    setRestockProductId,
    loadSampleCatalog,
    loadingData,
  } = useAMGMS();

  const [range, setRange] = useState<ChartRange>('monthly');
  const [seeding, setSeeding] = useState(false);
  const [lowStockModalOpen, setLowStockModalOpen] = useState(false);

  // Dashboard strictly shows maximum 1 month (last 30 days) of transaction metrics
  const stats = useMemo(() => {
    const today = todayISO();
    const s30 = sales.filter((x) => isWithinLastDays(x.date, 30));
    const p30 = purchases.filter((x) => isWithinLastDays(x.date, 30));
    const e30 = expenses.filter((x) => isWithinLastDays(x.date, 30));
    const j30 = services.filter((x) => isWithinLastDays(x.date, 30));
    const cp30 = customerPayments.filter((x) => isWithinLastDays(x.date, 30));
    const sp30 = supplierPayments.filter((x) => isWithinLastDays(x.date, 30));
    const sal30 = salaries.filter((x) => isWithinLastDays(x.date, 30));
    const mov30 = stockMovements.filter((x) => isWithinLastDays(x.date, 30));
    const snap30 = Object.values(saleProfitSnapshots).filter((x) => isWithinLastDays(x.date, 30));

    const totalProducts = products.length;
    const totalStockQty = products.reduce((s, p) => s + (Number(p.currentStock) || 0), 0);
    const totalStockValue = products.reduce(
      (s, p) => s + (Number(p.currentStock) || 0) * (Number(productCosts[p.id]) || 0),
      0
    );

    const lowStockProducts = products.filter(
      (p) => p.currentStock > 0 && p.currentStock <= p.minStockLimit
    );
    const outOfStockProducts = products.filter((p) => p.currentStock <= 0);

    const totalSales = s30.reduce(
      (s, x) => s + ((Number(x.grandTotal) || 0) - (Number(x.refundedAmount) || 0)),
      0
    );
    const todaySales = s30
      .filter((x) => isSameDay(x.date, today))
      .reduce((s, x) => s + ((Number(x.grandTotal) || 0) - (Number(x.refundedAmount) || 0)), 0);

    const todayPurchase = p30
      .filter((x) => isSameDay(x.date, today))
      .reduce((s, x) => s + (Number(x.grandTotal) || 0), 0);

    const todayExpense = e30
      .filter((x) => isSameDay(x.date, today))
      .reduce((s, x) => s + (Number(x.amount) || 0), 0);

    const totalServiceCharge =
      j30.reduce((s, x) => s + (Number(x.serviceCharge) || 0) + (Number(x.laborCharge) || 0), 0) +
      s30.reduce((s, x) => s + (Number(x.serviceCharge) || 0) + (Number(x.additionalCharge) || 0), 0);

    const todayServiceCharge =
      j30
        .filter((x) => isSameDay(x.date, today))
        .reduce((s, x) => s + (Number(x.serviceCharge) || 0) + (Number(x.laborCharge) || 0), 0) +
      s30
        .filter((x) => isSameDay(x.date, today))
        .reduce((s, x) => s + (Number(x.serviceCharge) || 0) + (Number(x.additionalCharge) || 0), 0);

    // Accurate Total Customer Due (NO double counting of linked sales/service bills!)
    const linkedCustomerDue = customers.reduce((s, c) => s + Math.max(0, Number(c.totalDue) || 0), 0);
    const unlinkedSaleDue = sales
      .filter((x) => !x.customerId && (Number(x.dueAmount) || 0) > 0)
      .reduce((s, x) => s + Math.max(0, Number(x.dueAmount) || 0), 0);
    const unlinkedServiceDue = services
      .filter((j) => !j.customerId && (Number(j.dueAmount) || 0) > 0)
      .reduce((s, j) => s + Math.max(0, Number(j.dueAmount) || 0), 0);
    const totalCustomerDue = linkedCustomerDue + unlinkedSaleDue + unlinkedServiceDue;
    const dueCustomerCount = customers.filter((c) => (Number(c.totalDue) || 0) > 0).length;

    const totalCashIn =
      s30.reduce((s, x) => s + Math.max(0, (Number(x.paidAmount) || 0) - (Number(x.refundedAmount) || 0)), 0) +
      cp30
        .filter((p) => p.entryType === 'payment')
        .reduce((s, p) => s + (Number(p.paymentAmount) || 0), 0) +
      j30.reduce((s, j) => s + (Number(j.paidAmount) || 0), 0);

    const totalCashOut =
      p30.reduce((s, x) => s + (Number(x.paidAmount) || 0), 0) +
      sp30.reduce((s, p) => s + (Number(p.amount) || 0), 0) +
      e30.reduce((s, e) => s + (Number(e.amount) || 0), 0);

    const totalGrossProfit = snap30.reduce(
      (s, snap) => s + (Number(snap.grossProfit) || 0),
      0
    );
    const todayGrossProfit = snap30
      .filter((snap) => isSameDay(snap.date, today))
      .reduce((s, snap) => s + (Number(snap.grossProfit) || 0), 0);

    const totalStockLoss = mov30
      .filter((m) => m.type === 'damaged' || m.type === 'lost')
      .reduce((s, m) => s + (Number(m.lossAmount) || 0), 0);
    const todayStockLoss = mov30
      .filter((m) => (m.type === 'damaged' || m.type === 'lost') && isSameDay(m.date, today))
      .reduce((s, m) => s + (Number(m.lossAmount) || 0), 0);

    const totalExpensesAll = e30.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const netProfitRaw = totalGrossProfit + totalServiceCharge - totalExpensesAll - totalStockLoss;
    const todayNetRaw = todayGrossProfit + todayServiceCharge - todayExpense - todayStockLoss;

    const totalProfit = netProfitRaw > 0 ? netProfitRaw : 0;
    const totalLoss = (netProfitRaw < 0 ? Math.abs(netProfitRaw) : 0) + totalStockLoss;
    const todayProfit = todayNetRaw > 0 ? todayNetRaw : 0;
    const todayLoss = (todayNetRaw < 0 ? Math.abs(todayNetRaw) : 0) + todayStockLoss;

    const employeeSalaryDue = employees.reduce(
      (s, e) => s + Math.max(0, Number(e.salaryDue) || 0),
      0
    );

    const todaySaleCount = s30.filter((x) => isSameDay(x.date, today)).length;
    const activeServiceCount = services.filter(
      (s) => s.status === 'Pending' || s.status === 'In Progress'
    ).length;

    return {
      monthSaleCount: s30.length,
      monthPurchaseCount: p30.length,
      totalProducts,
      totalStockQty,
      totalStockValue,
      totalSales,
      todaySales,
      todaySaleCount,
      todayPurchase,
      todayProfit,
      todayLoss,
      totalProfit,
      totalLoss,
      totalCustomers: customers.length,
      totalEmployees: employees.length,
      totalCustomerDue,
      dueCustomerCount,
      totalCashIn,
      totalCashOut,
      totalServiceCharge,
      activeServiceCount,
      lowStockProducts,
      outOfStockProducts,
      todayExpense,
      employeeSalaryDue,
      totalSalaryPaid: sal30.reduce((s, x) => s + (Number(x.amount) || 0), 0),
    };
  }, [
    products,
    productCosts,
    sales,
    saleProfitSnapshots,
    purchases,
    expenses,
    customers,
    customerPayments,
    supplierPayments,
    employees,
    salaries,
    services,
    stockMovements,
  ]);

  const chartData = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ label: string; sales: number; purchase: number; expense: number; profit: number }> = [];

    if (range === 'daily') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        const sAmt = sales.filter((x) => isSameDay(x.date, key)).reduce((a, b) => a + b.grandTotal - (b.refundedAmount || 0), 0);
        const pAmt = purchases.filter((x) => isSameDay(x.date, key)).reduce((a, b) => a + b.grandTotal, 0);
        const eAmt = expenses.filter((x) => isSameDay(x.date, key)).reduce((a, b) => a + b.amount, 0);
        const gp = Object.values(saleProfitSnapshots).filter((x) => isSameDay(x.date, key)).reduce((a, b) => a + b.grossProfit + b.serviceIncome, 0);
        buckets.push({ label, sales: sAmt, purchase: pAmt, expense: eAmt, profit: gp - eAmt });
      }
    } else if (range === 'weekly') {
      for (let i = 3; i >= 0; i--) {
        const end = new Date(now);
        end.setDate(now.getDate() - i * 7);
        const start = new Date(end);
        start.setDate(end.getDate() - 6);
        const startMs = new Date(start).setHours(0, 0, 0, 0);
        const endMs = new Date(end).setHours(23, 59, 59, 999);
        const inWeek = (ds: string) => {
          const t = new Date(ds).getTime();
          return t >= startMs && t <= endMs;
        };
        const label = `সপ্তাহ ${4 - i}`;
        const sAmt = sales.filter((x) => inWeek(x.date)).reduce((a, b) => a + b.grandTotal - (b.refundedAmount || 0), 0);
        const pAmt = purchases.filter((x) => inWeek(x.date)).reduce((a, b) => a + b.grandTotal, 0);
        const eAmt = expenses.filter((x) => inWeek(x.date)).reduce((a, b) => a + b.amount, 0);
        const gp = Object.values(saleProfitSnapshots).filter((x) => inWeek(x.date)).reduce((a, b) => a + b.grossProfit + b.serviceIncome, 0);
        buckets.push({ label, sales: sAmt, purchase: pAmt, expense: eAmt, profit: gp - eAmt });
      }
    } else {
      // Strictly last 30 days grouped into 6 five-day intervals
      for (let i = 5; i >= 0; i--) {
        const end = new Date(now);
        end.setDate(now.getDate() - i * 5);
        const start = new Date(end);
        start.setDate(end.getDate() - 4);
        const startMs = new Date(start).setHours(0, 0, 0, 0);
        const endMs = new Date(end).setHours(23, 59, 59, 999);
        const inSlice = (ds: string) => {
          const t = new Date(ds).getTime();
          return t >= startMs && t <= endMs;
        };
        const label = `${start.getDate()}-${end.getDate()} ${end.toLocaleDateString('en-GB', { month: 'short' })}`;
        const sAmt = sales.filter((x) => inSlice(x.date)).reduce((a, b) => a + b.grandTotal - (b.refundedAmount || 0), 0);
        const pAmt = purchases.filter((x) => inSlice(x.date)).reduce((a, b) => a + b.grandTotal, 0);
        const eAmt = expenses.filter((x) => inSlice(x.date)).reduce((a, b) => a + b.amount, 0);
        const gp = Object.values(saleProfitSnapshots).filter((x) => inSlice(x.date)).reduce((a, b) => a + b.grossProfit + b.serviceIncome, 0);
        buckets.push({ label, sales: sAmt, purchase: pAmt, expense: eAmt, profit: gp - eAmt });
      }
    }
    return buckets;
  }, [range, sales, purchases, expenses, saleProfitSnapshots]);

  const categoryPie = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      map.set(p.category, (map.get(p.category) || 0) + Math.max(0, Number(p.currentStock) || 0));
    });
    const list = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
    const total = list.reduce((s, x) => s + x.value, 0) || 1;
    return list.map((x) => ({ ...x, pct: Math.round((x.value / total) * 100) }));
  }, [products]);

  const todayFormatted = new Date().toLocaleDateString('bn-BD', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // Organized into 3 colorful thematic groups (all 20 KPIs preserved & RBAC-gated)
  const salesPurchaseRaw: KpiCardDef[] = [
    {
      label: 'মোট বিক্রয় (১ মাস)',
      value: formatBDT(stats.totalSales),
      sub: `${formatNumber(stats.monthSaleCount)} টি ইনভয়েস`,
      icon: ShoppingCart,
      iconBg: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-500/25',
      cardBg: 'bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/60 dark:from-blue-950/35 dark:via-slate-900 dark:to-indigo-950/25 border-blue-200/70 dark:border-blue-900/50',
      valueColor: 'text-blue-700 dark:text-blue-300',
      page: 'sales',
      show: true,
    },
    {
      label: 'আজকের বিক্রয়',
      value: formatBDT(stats.todaySales),
      sub: `${formatNumber(stats.todaySaleCount)} টি আজ`,
      icon: TrendingUp,
      iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/25',
      cardBg: 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/35 dark:via-slate-900 dark:to-teal-950/25 border-emerald-200/70 dark:border-emerald-900/50',
      valueColor: 'text-emerald-700 dark:text-emerald-300',
      page: 'sales',
      show: true,
    },
    {
      label: 'আজকের মোট ক্রয়',
      value: formatBDT(stats.todayPurchase),
      sub: `${formatNumber(stats.monthPurchaseCount)} টি (৩০ দিন)`,
      icon: ShoppingBag,
      iconBg: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25',
      cardBg: 'bg-gradient-to-br from-sky-50/90 via-white to-blue-50/60 dark:from-sky-950/35 dark:via-slate-900 dark:to-blue-950/25 border-sky-200/70 dark:border-sky-900/50',
      valueColor: 'text-sky-700 dark:text-sky-300',
      page: 'purchases',
      show: permissions.managePurchases,
    },
    {
      label: 'মোট সার্ভিস চার্জ',
      value: formatBDT(stats.totalServiceCharge),
      sub: `${formatNumber(stats.activeServiceCount)} টি চলমান জব`,
      icon: Wrench,
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/25',
      cardBg: 'bg-gradient-to-br from-amber-50/90 via-white to-orange-50/60 dark:from-amber-950/35 dark:via-slate-900 dark:to-orange-950/25 border-amber-200/70 dark:border-amber-900/50',
      valueColor: 'text-amber-700 dark:text-amber-300',
      page: 'services',
      show: true,
    },
    {
      label: 'মোট বকেয়া টাকা',
      value: formatBDT(stats.totalCustomerDue),
      sub: 'কাস্টমার ও সার্ভিস বকেয়া',
      icon: Wallet,
      iconBg: 'bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-sm shadow-orange-500/25',
      cardBg: 'bg-gradient-to-br from-orange-50/90 via-white to-rose-50/60 dark:from-orange-950/35 dark:via-slate-900 dark:to-rose-950/25 border-orange-200/70 dark:border-orange-900/50',
      valueColor: 'text-orange-700 dark:text-orange-300',
      page: 'dues',
      show: true,
    },
  ];
  const salesPurchaseCards = salesPurchaseRaw.filter((c) => c.show);

  const profitCashRaw: KpiCardDef[] = [
    {
      label: 'আজকের লাভ',
      value: formatBDT(stats.todayProfit),
      sub: 'নেট দৈনিক আয়',
      icon: TrendingUp,
      iconBg: 'bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-sm shadow-emerald-500/25',
      cardBg: 'bg-gradient-to-br from-emerald-50/90 via-white to-green-50/60 dark:from-emerald-950/35 dark:via-slate-900 dark:to-green-950/25 border-emerald-200/70 dark:border-emerald-900/50',
      valueColor: 'text-emerald-700 dark:text-emerald-300',
      page: 'profit_loss',
      show: permissions.viewProfitReport,
    },
    {
      label: 'আজকের ক্ষতি',
      value: formatBDT(stats.todayLoss),
      sub: 'নষ্ট/হারানোসহ',
      icon: TrendingDown,
      iconBg: 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm shadow-rose-500/25',
      cardBg: 'bg-gradient-to-br from-rose-50/90 via-white to-red-50/60 dark:from-rose-950/35 dark:via-slate-900 dark:to-red-950/25 border-rose-200/70 dark:border-rose-900/50',
      valueColor: 'text-rose-700 dark:text-rose-300',
      page: 'profit_loss',
      show: permissions.viewProfitReport,
    },
    {
      label: 'মোট লাভ (নেট)',
      value: formatBDT(stats.totalProfit),
      sub: 'খরচ বাদে নিট লাভ',
      icon: TrendingUp,
      iconBg: 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm shadow-teal-500/25',
      cardBg: 'bg-gradient-to-br from-teal-50/90 via-white to-emerald-50/60 dark:from-teal-950/35 dark:via-slate-900 dark:to-emerald-950/25 border-teal-200/70 dark:border-teal-900/50',
      valueColor: 'text-teal-700 dark:text-teal-300',
      page: 'profit_loss',
      show: permissions.viewProfitReport,
    },
    {
      label: 'মোট ক্ষতি',
      value: formatBDT(stats.totalLoss),
      sub: 'মোট লস ও ড্যামেজ',
      icon: TrendingDown,
      iconBg: 'bg-gradient-to-br from-red-500 to-rose-700 text-white shadow-sm shadow-red-500/25',
      cardBg: 'bg-gradient-to-br from-red-50/90 via-white to-rose-50/60 dark:from-red-950/35 dark:via-slate-900 dark:to-rose-950/25 border-red-200/70 dark:border-red-900/50',
      valueColor: 'text-red-700 dark:text-red-300',
      page: 'profit_loss',
      show: permissions.viewProfitReport,
    },
    {
      label: 'মোট ক্যাশ ইন',
      value: formatBDT(stats.totalCashIn),
      sub: 'নগদ ও ডিজিটাল জমা',
      icon: ArrowDownLeft,
      iconBg: 'bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-sm shadow-cyan-500/25',
      cardBg: 'bg-gradient-to-br from-cyan-50/90 via-white to-teal-50/60 dark:from-cyan-950/35 dark:via-slate-900 dark:to-teal-950/25 border-cyan-200/70 dark:border-cyan-900/50',
      valueColor: 'text-cyan-700 dark:text-cyan-300',
      page: 'profit_loss',
      show: permissions.viewProfitReport,
    },
    {
      label: 'মোট ক্যাশ আউট',
      value: formatBDT(stats.totalCashOut),
      sub: 'ক্রয় ও খরচ পরিশোধ',
      icon: ArrowUpRight,
      iconBg: 'bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-sm shadow-orange-500/25',
      cardBg: 'bg-gradient-to-br from-orange-50/90 via-white to-amber-50/60 dark:from-orange-950/35 dark:via-slate-900 dark:to-amber-950/25 border-orange-200/70 dark:border-orange-900/50',
      valueColor: 'text-orange-700 dark:text-orange-300',
      page: 'expenses',
      show: permissions.manageExpenses,
    },
    {
      label: 'আজকের খরচ',
      value: formatBDT(stats.todayExpense),
      sub: 'দৈনিক গ্যারেজ খরচ',
      icon: Receipt,
      iconBg: 'bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-sm shadow-pink-500/25',
      cardBg: 'bg-gradient-to-br from-pink-50/90 via-white to-rose-50/60 dark:from-pink-950/35 dark:via-slate-900 dark:to-rose-950/25 border-pink-200/70 dark:border-pink-900/50',
      valueColor: 'text-pink-700 dark:text-pink-300',
      page: 'expenses',
      show: permissions.manageExpenses,
    },
  ];
  const profitCashCards = profitCashRaw.filter((c) => c.show);

  const inventoryTeamRaw: KpiCardDef[] = [
    {
      label: 'মোট পণ্যের সংখ্যা',
      value: formatNumber(stats.totalProducts),
      sub: 'সক্রিয় আইটেম',
      icon: Package,
      iconBg: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-500/25',
      cardBg: 'bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-violet-950/25 border-indigo-200/70 dark:border-indigo-900/50',
      valueColor: 'text-indigo-700 dark:text-indigo-300',
      page: 'products',
      show: true,
    },
    {
      label: 'মোট স্টক পরিমাণ',
      value: formatNumber(stats.totalStockQty),
      sub: 'সকল পণ্যের পিস/লিটার',
      icon: Boxes,
      iconBg: 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-sm shadow-cyan-500/25',
      cardBg: 'bg-gradient-to-br from-cyan-50/90 via-white to-blue-50/60 dark:from-cyan-950/35 dark:via-slate-900 dark:to-blue-950/25 border-cyan-200/70 dark:border-cyan-900/50',
      valueColor: 'text-cyan-700 dark:text-cyan-300',
      page: 'stock',
      show: true,
    },
    {
      label: 'স্টক মূল্য (ক্রয়মূল্যে)',
      value: formatBDT(stats.totalStockValue),
      sub: 'বর্তমান মজুতের মূল্য',
      icon: BadgeDollarSign,
      iconBg: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm shadow-violet-500/25',
      cardBg: 'bg-gradient-to-br from-violet-50/90 via-white to-purple-50/60 dark:from-violet-950/35 dark:via-slate-900 dark:to-purple-950/25 border-violet-200/70 dark:border-violet-900/50',
      valueColor: 'text-violet-700 dark:text-violet-300',
      page: 'products',
      show: permissions.viewPurchasePrice,
    },
    {
      label: 'কম স্টক পণ্য',
      value: formatNumber(stats.lowStockProducts.length),
      sub: 'দ্রুত রিস্টক প্রয়োজন',
      icon: AlertTriangle,
      iconBg: 'bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-sm shadow-amber-500/25',
      cardBg: 'bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/60 dark:from-amber-950/35 dark:via-slate-900 dark:to-yellow-950/25 border-amber-200/70 dark:border-amber-900/50',
      valueColor: 'text-amber-700 dark:text-amber-300',
      page: 'stock',
      show: true,
    },
    {
      label: 'স্টক শেষ হওয়া পণ্য',
      value: formatNumber(stats.outOfStockProducts.length),
      sub: 'অবিলম্বে ক্রয় করুন',
      icon: XCircle,
      iconBg: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm shadow-rose-500/25',
      cardBg: 'bg-gradient-to-br from-rose-50/90 via-white to-pink-50/60 dark:from-rose-950/35 dark:via-slate-900 dark:to-pink-950/25 border-rose-200/70 dark:border-rose-900/50',
      valueColor: 'text-rose-700 dark:text-rose-300',
      page: 'stock',
      show: true,
    },
    {
      label: 'মোট কাস্টমার',
      value: formatNumber(stats.totalCustomers),
      sub: 'নিবন্ধিত গ্রাহক',
      icon: Users,
      iconBg: 'bg-gradient-to-br from-blue-500 to-sky-600 text-white shadow-sm shadow-blue-500/25',
      cardBg: 'bg-gradient-to-br from-blue-50/90 via-white to-sky-50/60 dark:from-blue-950/35 dark:via-slate-900 dark:to-sky-950/25 border-blue-200/70 dark:border-blue-900/50',
      valueColor: 'text-blue-700 dark:text-blue-300',
      page: 'customers',
      show: true,
    },
    {
      label: 'মোট কর্মচারী',
      value: formatNumber(stats.totalEmployees),
      sub: 'সক্রিয় স্টাফ টিম',
      icon: UserCog,
      iconBg: 'bg-gradient-to-br from-slate-600 to-indigo-600 text-white shadow-sm shadow-slate-500/25',
      cardBg: 'bg-gradient-to-br from-slate-100/80 via-white to-indigo-50/50 dark:from-slate-800/70 dark:via-slate-900 dark:to-indigo-950/25 border-slate-200 dark:border-slate-700',
      valueColor: 'text-slate-800 dark:text-slate-100',
      page: 'employees',
      show: true,
    },
    {
      label: 'বেতন বকেয়া',
      value: formatBDT(stats.employeeSalaryDue),
      sub: 'পরিশোধযোগ্য বেতন',
      icon: Wallet,
      iconBg: 'bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white shadow-sm shadow-fuchsia-500/25',
      cardBg: 'bg-gradient-to-br from-fuchsia-50/90 via-white to-purple-50/60 dark:from-fuchsia-950/35 dark:via-slate-900 dark:to-purple-950/25 border-fuchsia-200/70 dark:border-fuchsia-900/50',
      valueColor: 'text-fuchsia-700 dark:text-fuchsia-300',
      page: 'employees',
      show: permissions.manageEmployees,
    },
  ];
  const inventoryTeamCards = inventoryTeamRaw.filter((c) => c.show);

  const handleLoadStarter = async () => {
    setSeeding(true);
    try {
      await loadSampleCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const renderSection = (
    title: string,
    subtitle: string,
    dotColor: string,
    cards: KpiCardDef[],
    gridCols = 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
  ) => {
    if (cards.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center gap-2.5 px-0.5">
          <span className={`w-2.5 h-2.5 rounded-full ${dotColor} shrink-0`} />
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
        </div>
        <div className={`grid ${gridCols} gap-3.5`}>
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => setActivePage(card.page)}
                className={`group text-left rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${card.cardBg}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className={`mt-3 text-xl font-extrabold font-mono tabular-nums truncate ${card.valueColor}`}>
                  {card.value}
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                  {card.label}
                </p>
                {card.sub && (
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {card.sub}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  const alertProducts = [...stats.outOfStockProducts, ...stats.lowStockProducts];

  return (
    <div className="space-y-6">
      {/* Low-Stock Limit Popup Alert Banner (ONLY appears when stock <= minStockLimit) */}
      {alertProducts.length > 0 && (
        <button
          type="button"
          onClick={() => setLowStockModalOpen(true)}
          className="w-full text-left rounded-2xl border-2 border-amber-400/80 dark:border-amber-600/70 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-4 text-white shadow-lg shadow-orange-500/20 hover:shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6 text-amber-100" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold leading-tight">
                স্টক লিমিট সতর্কতা! ({formatNumber(alertProducts.length)} টি পণ্য)
              </p>
              <p className="text-xs text-amber-50/95 mt-0.5 truncate">
                {stats.outOfStockProducts.length > 0
                  ? `${formatNumber(stats.outOfStockProducts.length)} টি স্টক শেষ`
                  : ''}
                {stats.outOfStockProducts.length > 0 && stats.lowStockProducts.length > 0 ? ' · ' : ''}
                {stats.lowStockProducts.length > 0
                  ? `${formatNumber(stats.lowStockProducts.length)} টি লিমিটের নিচে`
                  : ''}
                {' — তালিকা দেখতে এখানে চাপুন'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white text-orange-700 text-xs font-extrabold shrink-0 shadow-sm">
            দেখুন
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>
      )}

      {/* Ultra-Colorful Executive Hero Strip (Max 1 Month Summary; Total Due prominently in FIRST ROW) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-blue-600 to-teal-500 p-4 sm:p-5 text-white shadow-xl shadow-indigo-900/15">
        <div className="pointer-events-none absolute -top-20 -right-12 w-72 h-72 rounded-full bg-amber-300/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-12 w-72 h-72 rounded-full bg-fuchsia-400/25 blur-3xl" />
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full bg-cyan-300/15 blur-3xl" />

        <div className="relative space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-white/95 bg-white/18 backdrop-blur-md border border-white/20 px-3 py-1.5 rounded-xl">
              <CalendarDays className="w-3.5 h-3.5 text-amber-300" />
              <span>{todayFormatted}</span>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('three_month_report')}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white bg-white/18 hover:bg-white/28 border border-white/25 px-3 py-1.5 rounded-xl cursor-pointer transition-colors"
            >
              <CalendarRange className="w-3.5 h-3.5 text-amber-200" />
              সর্বোচ্চ ১ মাস · ৩ মাসের হিসাব →
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Slot 1: Today's Sales */}
            <button
              type="button"
              onClick={() => setActivePage('sales')}
              className="group text-left rounded-2xl bg-gradient-to-br from-amber-400/25 to-orange-500/20 hover:from-amber-400/35 hover:to-orange-500/30 backdrop-blur-md border border-white/25 p-4 transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-amber-100">আজকের বিক্রয়</p>
                <div className="w-7 h-7 rounded-lg bg-amber-400/30 flex items-center justify-center">
                  <ShoppingCart className="w-3.5 h-3.5 text-amber-200" />
                </div>
              </div>
              <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-amber-200">
                {formatBDT(stats.todaySales)}
              </p>
              <p className="text-[11px] text-white/80 mt-0.5">{stats.todaySaleCount} টি ইনভয়েস</p>
            </button>

            {/* Slot 2: TOTAL DUE (First row on BOTH mobile 2-col and desktop 4-col!) */}
            <button
              type="button"
              onClick={() => setActivePage('dues')}
              className="group text-left rounded-2xl bg-gradient-to-br from-rose-500/35 to-pink-500/25 hover:from-rose-500/45 hover:to-pink-500/35 backdrop-blur-md border border-white/30 p-4 transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-rose-100">মোট বকেয়া</p>
                <div className="w-7 h-7 rounded-lg bg-rose-400/35 flex items-center justify-center">
                  <Wallet className="w-3.5 h-3.5 text-rose-100" />
                </div>
              </div>
              <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-white">
                {formatBDT(stats.totalCustomerDue)}
              </p>
              <p className="text-[11px] text-rose-100/90 mt-0.5">
                {stats.dueCustomerCount > 0 ? `${stats.dueCustomerCount} জন বাকি কাস্টমার` : 'কালেকশনযোগ্য'}
              </p>
            </button>

            {/* Slot 3: Today's Profit / 1-Month Sales */}
            <button
              type="button"
              onClick={() => setActivePage(permissions.viewProfitReport ? 'profit_loss' : 'sales')}
              className="group text-left rounded-2xl bg-gradient-to-br from-emerald-400/25 to-teal-500/20 hover:from-emerald-400/35 hover:to-teal-500/30 backdrop-blur-md border border-white/25 p-4 transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-emerald-100">
                  {permissions.viewProfitReport ? 'আজকের লাভ' : 'মোট বিক্রয় (১ মাস)'}
                </p>
                <div className="w-7 h-7 rounded-lg bg-emerald-400/30 flex items-center justify-center">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-200" />
                </div>
              </div>
              <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-emerald-200">
                {permissions.viewProfitReport ? formatBDT(stats.todayProfit) : formatBDT(stats.totalSales)}
              </p>
              <p className="text-[11px] text-white/80 mt-0.5">
                {permissions.viewProfitReport ? 'নিট দৈনিক লাভ' : `${stats.monthSaleCount} টি (৩০ দিন)`}
              </p>
            </button>

            {/* Slot 4: Stock Value / Total Products */}
            <button
              type="button"
              onClick={() => setActivePage('products')}
              className="group text-left rounded-2xl bg-gradient-to-br from-cyan-400/25 to-sky-500/20 hover:from-cyan-400/35 hover:to-sky-500/30 backdrop-blur-md border border-white/25 p-4 transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-cyan-100">
                  {permissions.viewPurchasePrice ? 'স্টক মূল্য' : 'মোট পণ্য'}
                </p>
                <div className="w-7 h-7 rounded-lg bg-cyan-400/30 flex items-center justify-center">
                  <Boxes className="w-3.5 h-3.5 text-cyan-100" />
                </div>
              </div>
              <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-cyan-100">
                {permissions.viewPurchasePrice
                  ? formatBDT(stats.totalStockValue)
                  : formatNumber(stats.totalProducts)}
              </p>
              <p className="text-[11px] text-white/80 mt-0.5">
                {formatNumber(stats.totalStockQty)} ইউনিট মজুত
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Onboarding Banner if empty */}
      {!loadingData && products.length === 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-gradient-to-r from-amber-50 via-white to-blue-50 dark:from-amber-950/35 dark:via-slate-900 dark:to-blue-950/30 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              আপনার গ্যারেজ প্রস্তুত!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
              এখনই নিজের আসল পণ্য যোগ করা শুরু করুন, অথবা সিস্টেমের সব ফিচার দ্রুত পরীক্ষা করতে ৪টি প্রাথমিক পণ্য, সাপ্লায়ার, কাস্টমার ও মেকানিক একবারে যুক্ত করুন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('products')}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
            >
              প্রথম পণ্য যোগ করুন
            </button>
            {permissions.manageAdmin && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleLoadStarter}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-sm font-bold hover:bg-amber-200/80 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                {seeding ? 'যোগ হচ্ছে...' : 'প্রারম্ভিক ক্যাটালগ লোড করুন'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Organized Colorful KPI Sections */}
      {renderSection(
        'বিক্রয়, ক্রয় ও সার্ভিস সারাংশ',
        'ব্যবসার দৈনন্দিন লেনদেন ও আয়ের প্রধান সূচকসমূহ',
        'bg-blue-500',
        salesPurchaseCards,
        'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
      )}

      {renderSection(
        'লাভ, ক্ষতি ও ক্যাশ ফ্লো',
        'নেট লাভ-ক্ষতি, ক্যাশ ইন-আউট ও খরচের বিস্তারিত হিসাব',
        'bg-emerald-500',
        profitCashCards,
        'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
      )}

      {renderSection(
        'ইনভেন্টরি, কাস্টমার ও টিম',
        'মজুত পণ্য, স্টক অ্যালার্ট, গ্রাহক ও কর্মচারীদের অবস্থা',
        'bg-indigo-500',
        inventoryTeamCards,
        'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  বিক্রয়, ক্রয় ও খরচের তুলনা
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  সময়ের ভিত্তিতে প্রকৃত লেনদেনের রঙিন গ্রাফ
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {([
                { id: 'daily', label: '৭ দিন' },
                { id: 'weekly', label: '৪ সপ্তাহ' },
                { id: 'monthly', label: '১ মাস' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    range === tab.id
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold mb-3 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> বিক্রয়
            </span>
            {permissions.managePurchases && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> ক্রয়
              </span>
            )}
            {permissions.manageExpenses && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> খরচ
              </span>
            )}
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="purchaseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value) => formatBDT(Number(value || 0))}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(148,163,184,0.3)',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="sales" name="বিক্রয়" stroke="#2563eb" strokeWidth={2.75} fill="url(#salesFill)" />
                {permissions.managePurchases && (
                  <Area type="monotone" dataKey="purchase" name="ক্রয়" stroke="#f59e0b" strokeWidth={2.25} fill="url(#purchaseFill)" />
                )}
                {permissions.manageExpenses && (
                  <Area type="monotone" dataKey="expense" name="খরচ" stroke="#f43f5e" strokeWidth={2.25} fill="url(#expenseFill)" />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Stock Pie */}
        <div className="xl:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                ক্যাটাগরি অনুযায়ী স্টক
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                বর্তমান মজুত পণ্যের বিভাজন
              </p>
            </div>
          </div>

          {categoryPie.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400 py-10">
              এখনো কোনো স্টক ডেটা নেই
            </div>
          ) : (
            <>
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryPie}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={84}
                      paddingAngle={3}
                    >
                      {categoryPie.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => `${formatNumber(Number(v || 0))} ইউনিট`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-2 text-xs">
                {categoryPie.map((item, i) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-semibold truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                        />
                        {item.name}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                        {formatNumber(item.value)} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(item.pct, 4)}%`,
                          backgroundColor: PIE_COLORS[i % PIE_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Profit & Loss Chart (Admin/Manager only) + Low Stock Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {permissions.viewProfitReport && (
          <div className="xl:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  লাভ-ক্ষতি রিপোর্ট ({range === 'daily' ? '৭ দিন' : range === 'weekly' ? '৪ সপ্তাহ' : '১ মাস'})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  সবুজ = নিট লাভ · লাল = নিট ক্ষতি
                </p>
              </div>
            </div>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(value) => formatBDT(Number(value || 0))}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid rgba(148,163,184,0.3)',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="profit" name="নেট লাভ/ক্ষতি" radius={[8, 8, 0, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.profit >= 0 ? '#10b981' : '#f43f5e'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div
          className={`${
            permissions.viewProfitReport ? 'xl:col-span-6' : 'xl:col-span-12'
          } rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm`}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  কম স্টক ও স্টক শেষ অ্যালার্ট
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  মোট সতর্কতা: {stats.outOfStockProducts.length + stats.lowStockProducts.length} টি পণ্য
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('stock')}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              সব দেখুন
            </button>
          </div>

          {stats.outOfStockProducts.length === 0 && stats.lowStockProducts.length === 0 ? (
            <div className="py-10 text-center rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              সব পণ্যের স্টক স্বাভাবিক ও পর্যাপ্ত আছে।
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
              {[...stats.outOfStockProducts, ...stats.lowStockProducts].slice(0, 8).map((p) => {
                const need = Math.max(
                  (p.maxStockLimit || p.minStockLimit * 2) - p.currentStock,
                  p.minStockLimit - p.currentStock,
                  1
                );
                const isOos = p.currentStock <= 0;
                const pct = Math.min(
                  100,
                  Math.max(4, Math.round((Math.max(0, p.currentStock) / Math.max(1, p.minStockLimit)) * 100))
                );
                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      isOos
                        ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200/70 dark:border-rose-900/50'
                        : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/70 dark:border-amber-900/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        <span className={isOos ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                          {isOos ? 'স্টক শেষ' : 'কম স্টক'}
                        </span>
                        <span>·</span>
                        <span>{p.currentStock}/{p.minStockLimit}</span>
                        <span>·</span>
                        <span>প্রয়োজন: {need}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isOos ? 'bg-rose-500' : 'bg-amber-500'}`}
                          style={{ width: `${isOos ? 4 : pct}%` }}
                        />
                      </div>
                    </div>
                    {permissions.managePurchases && (
                      <button
                        type="button"
                        onClick={() => {
                          setRestockProductId(p.id);
                          setActivePage('purchases');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer shadow-sm"
                      >
                        রিস্টক
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Low-Stock Product List Popup Modal */}
      {lowStockModalOpen && (
        <div
          className="fixed inset-0 z-[9975] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLowStockModalOpen(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[85vh] rounded-3xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-5 py-4 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold truncate">
                    কম স্টক ও স্টক শেষ পণ্যের তালিকা ({alertProducts.length})
                  </h3>
                  <p className="text-xs text-amber-50/90">
                    স্টক শেষ: {stats.outOfStockProducts.length} · কম স্টক: {stats.lowStockProducts.length}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLowStockModalOpen(false)}
                className="w-9 h-9 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {alertProducts.map((p) => {
                const isOos = p.currentStock <= 0;
                const img = safeImageSrc(p.photo);
                const pct = Math.min(
                  100,
                  Math.max(4, Math.round((Math.max(0, p.currentStock) / Math.max(1, p.minStockLimit)) * 100))
                );
                const need = Math.max(
                  (p.maxStockLimit || p.minStockLimit * 2) - p.currentStock,
                  p.minStockLimit - p.currentStock,
                  1
                );
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-3.5 flex items-center gap-3 ${
                      isOos
                        ? 'bg-rose-50/80 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/50'
                        : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/50'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                      {img ? (
                        <img src={img} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <Package className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        <span className={isOos ? 'text-rose-600 dark:text-rose-400 font-extrabold' : 'text-amber-600 dark:text-amber-400 font-extrabold'}>
                          {isOos ? 'স্টক শেষ' : 'কম স্টক'}
                        </span>
                        <span>·</span>
                        <span>মজুত: {p.currentStock} / লিমিট: {p.minStockLimit} {p.unit}</span>
                        <span>·</span>
                        <span>প্রয়োজন: {need}</span>
                        {p.rackNumber ? (
                          <>
                            <span>·</span>
                            <span>র‍্যাক: {p.rackNumber}</span>
                          </>
                        ) : null}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/90 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isOos ? 'bg-rose-500' : 'bg-amber-500'}`}
                          style={{ width: `${isOos ? 4 : pct}%` }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLowStockModalOpen(false);
                        if (permissions.managePurchases) {
                          setRestockProductId(p.id);
                          setActivePage('purchases');
                        } else {
                          setActivePage('stock');
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      {permissions.managePurchases ? 'রিস্টক' : 'স্টক দেখুন'}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => {
                  setLowStockModalOpen(false);
                  setActivePage('stock');
                }}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
              >
                সব স্টক পেজ দেখুন
              </button>
              <button
                type="button"
                onClick={() => setLowStockModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
