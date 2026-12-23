import React, { useMemo, useState } from 'react';
import {
  Wallet,
  MessageCircle,
  Receipt,
  ShieldAlert,
  X,
  Search,
  ShoppingCart,
  Wrench,
  FileText,
  Users,
  RotateCcw,
  Minus,
  Plus,
  Edit3,
  RefreshCw,
} from 'lucide-react';
import { useAMGMS } from '../context/AMGMSContext';
import { useToast } from '../context/ToastContext';
import {
  PAYMENT_METHODS,
  type Customer,
  type PaymentMethod,
  type Sale,
  type ServiceJob,
} from '../types/amgms';
import { buildWhatsAppUrl, formatBDT, formatDisplayDateTime, nowISO } from '../lib/utils';
import { fillTemplate } from '../lib/i18n';

interface DueBillRow {
  key: string;
  kind: 'sale' | 'service';
  id: string;
  number: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerWhatsapp?: string;
  date: string;
  total: number;
  paid: number;
  due: number;
  extraLabel: string;
  saleRef?: Sale;
  serviceRef?: ServiceJob;
}

export function DuesPage() {
  const {
    customers,
    sales,
    services,
    customerPayments,
    settings,
    permissions,
    recordCustomerPayment,
    settleUnlinkedBillDue,
    collectDueWithReturn,
    setActiveReceipt,
  } = useAMGMS();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [billFilter, setBillFilter] = useState<'all' | 'sale' | 'service'>('all');
  const [collectTarget, setCollectTarget] = useState<{
    customer?: Customer;
    unlinkedBill?: DueBillRow;
    targetBill?: { kind: 'sale' | 'service'; id: string };
    saleRef?: Sale;
    title: string;
    name: string;
    phone?: string;
    maxDue: number;
  } | null>(null);
  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);
  const [entryType, setEntryType] = useState<'payment' | 'adjustment'>('payment');
  const [amount, setAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Combined product-return toggle state inside the Due Collection modal
  const [returnModeOn, setReturnModeOn] = useState(false);
  const [selectedReturnSaleId, setSelectedReturnSaleId] = useState<string>('');
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [customRefundStr, setCustomRefundStr] = useState('');
  const [isCustomRefundEdited, setIsCustomRefundEdited] = useState(false);
  const [returnReason, setReturnReason] = useState('');

  const resetReturnState = () => {
    setReturnModeOn(false);
    setSelectedReturnSaleId('');
    setReturnQtys({});
    setCustomRefundStr('');
    setIsCustomRefundEdited(false);
    setReturnReason('');
  };

  // All sales eligible for product return for the currently opened Due modal
  const returnableSalesForTarget = useMemo<Sale[]>(() => {
    if (!collectTarget) return [];
    if (collectTarget.saleRef) {
      const s = sales.find((x) => x.id === collectTarget.saleRef!.id) || collectTarget.saleRef;
      const hasRem = (s.items || []).some((i) => (Number(i.quantity) || 0) > (Number(i.returnedQty) || 0));
      return hasRem ? [s] : [];
    }
    if (collectTarget.customer) {
      return sales
        .filter(
          (s) =>
            s.customerId === collectTarget.customer!.id &&
            (s.items || []).some((i) => (Number(i.quantity) || 0) > (Number(i.returnedQty) || 0))
        )
        .sort((a, b) => b.date.localeCompare(a.date));
    }
    return [];
  }, [collectTarget, sales]);

  const activeReturnSale = useMemo<Sale | null>(() => {
    if (!returnModeOn) return null;
    if (selectedReturnSaleId) {
      return returnableSalesForTarget.find((s) => s.id === selectedReturnSaleId) || returnableSalesForTarget[0] || null;
    }
    return returnableSalesForTarget[0] || null;
  }, [returnModeOn, selectedReturnSaleId, returnableSalesForTarget]);

  const returnCalc = useMemo(() => {
    if (!activeReturnSale) {
      return {
        lines: [] as Array<{
          productId: string;
          productName: string;
          soldQty: number;
          alreadyReturned: number;
          maxReturn: number;
          selectedQty: number;
          unitNetPrice: number;
          lineRefund: number;
        }>,
        autoRefund: 0,
        actualRefund: 0,
        maxRefundAllowed: 0,
        totalSelectedQty: 0,
        dueReducedByReturn: 0,
        cashRefunded: 0,
      };
    }
    const invDiscRatio =
      activeReturnSale.subtotal > 0 ? (Number(activeReturnSale.discountAmount) || 0) / activeReturnSale.subtotal : 0;
    let autoRefund = 0;
    let totalSelectedQty = 0;
    const lines = (activeReturnSale.items || []).map((item) => {
      const soldQty = Number(item.quantity) || 0;
      const alreadyReturned = Number(item.returnedQty) || 0;
      const maxReturn = Math.max(0, soldQty - alreadyReturned);
      const rawSelected = Number(returnQtys[item.productId]) || 0;
      const selectedQty = Math.max(0, Math.min(maxReturn, Math.floor(rawSelected)));
      const unitNetPrice =
        soldQty > 0 && Number.isFinite(Number(item.total))
          ? (Number(item.total) / soldQty) * (1 - invDiscRatio)
          : (Number(item.unitPrice) || 0) * (1 - invDiscRatio);
      const lineRefund = Math.max(0, Math.round(unitNetPrice * selectedQty));
      autoRefund += lineRefund;
      totalSelectedQty += selectedQty;
      return {
        productId: item.productId,
        productName: item.productName,
        soldQty,
        alreadyReturned,
        maxReturn,
        selectedQty,
        unitNetPrice,
        lineRefund,
      };
    });
    const maxRefundAllowed = Math.max(
      0,
      (Number(activeReturnSale.grandTotal) || 0) - (Number(activeReturnSale.refundedAmount) || 0)
    );
    const actualRefund =
      totalSelectedQty > 0
        ? Math.min(
            maxRefundAllowed,
            Math.max(0, isCustomRefundEdited ? Math.round(Number(customRefundStr) || 0) : autoRefund)
          )
        : 0;
    const salePrevDue = Math.max(0, Number(activeReturnSale.dueAmount) || 0);
    const salePrevPaid = Math.max(0, Number(activeReturnSale.paidAmount) || 0);
    const prevCustDue = collectTarget?.customer
      ? Math.max(0, Number(collectTarget.customer.totalDue) || 0)
      : collectTarget
      ? Math.max(0, collectTarget.maxDue)
      : salePrevDue;
    const saleDueReduced = Math.min(salePrevDue, actualRefund);
    const salePaidReduced = Math.min(salePrevPaid, Math.max(0, actualRefund - saleDueReduced));
    const otherCustDueAvailable = collectTarget?.customer ? Math.max(0, prevCustDue - saleDueReduced) : 0;
    const otherDueReduced = Math.min(otherCustDueAvailable, salePaidReduced);
    const dueReducedByReturn = saleDueReduced + otherDueReduced;
    const cashRefunded = Math.max(0, salePaidReduced - otherDueReduced);

    return {
      lines,
      autoRefund,
      actualRefund,
      maxRefundAllowed,
      totalSelectedQty,
      dueReducedByReturn,
      cashRefunded,
    };
  }, [activeReturnSale, returnQtys, isCustomRefundEdited, customRefundStr, collectTarget]);

  const dueAfterReturn = collectTarget
    ? Math.max(0, collectTarget.maxDue - (returnModeOn ? returnCalc.dueReducedByReturn : 0))
    : 0;

  // Keep payment amount clamped cleanly when return deduction lowers remaining due
  React.useEffect(() => {
    if (!collectTarget || !returnModeOn) return;
    if (amount > dueAfterReturn) {
      setAmount(dueAfterReturn);
    }
  }, [dueAfterReturn, returnModeOn, collectTarget, amount]);

  const canUseReturnToggle =
    entryType === 'payment' && permissions.viewProfitReport && returnableSalesForTarget.length > 0;

  const q = search.trim().toLowerCase();

  // Combined itemized unpaid bills from BOTH Sales AND Bike Servicing
  const allDueBills = useMemo<DueBillRow[]>(() => {
    const rows: DueBillRow[] = [];
    sales.forEach((s) => {
      const due = Math.max(0, Number(s.dueAmount) || 0);
      if (due > 0) {
        rows.push({
          key: `sale_${s.id}`,
          kind: 'sale',
          id: s.id,
          number: s.invoiceNumber,
          customerId: s.customerId,
          customerName: s.customerName,
          customerPhone: s.customerPhone,
          customerWhatsapp: s.customerWhatsapp,
          date: s.date,
          total: Number(s.grandTotal) || 0,
          paid: Number(s.paidAmount) || 0,
          due,
          extraLabel: `${(s.items || []).length} টি পণ্য`,
          saleRef: s,
        });
      }
    });
    services.forEach((j) => {
      const due = Math.max(0, Number(j.dueAmount) || 0);
      if (due > 0) {
        rows.push({
          key: `service_${j.id}`,
          kind: 'service',
          id: j.id,
          number: j.jobCardNumber,
          customerId: j.customerId,
          customerName: j.customerName,
          customerPhone: j.customerPhone,
          customerWhatsapp: j.customerWhatsapp,
          date: j.date,
          total: Number(j.totalBill) || 0,
          paid: Number(j.paidAmount) || 0,
          due,
          extraLabel: `${j.bikeBrand} ${j.bikeModel}`.trim(),
          serviceRef: j,
        });
      }
    });
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [sales, services]);

  const dueCustomers = useMemo(() => {
    return customers
      .filter((c) => (Number(c.totalDue) || 0) > 0)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q))
      .sort((a, b) => (Number(b.totalDue) || 0) - (Number(a.totalDue) || 0));
  }, [customers, q]);

  const filteredBills = useMemo(() => {
    return allDueBills.filter((b) => {
      if (billFilter !== 'all' && b.kind !== billFilter) return false;
      if (
        q &&
        !b.customerName.toLowerCase().includes(q) &&
        !(b.customerPhone || '').toLowerCase().includes(q) &&
        !b.number.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allDueBills, billFilter, q]);

  // Accurate total due WITHOUT double-counting linked bills
  const summary = useMemo(() => {
    const linkedCustomerDue = customers.reduce((s, c) => s + Math.max(0, Number(c.totalDue) || 0), 0);
    const unlinkedSaleDue = sales
      .filter((x) => !x.customerId && (Number(x.dueAmount) || 0) > 0)
      .reduce((s, x) => s + Math.max(0, Number(x.dueAmount) || 0), 0);
    const unlinkedServiceDue = services
      .filter((j) => !j.customerId && (Number(j.dueAmount) || 0) > 0)
      .reduce((s, j) => s + Math.max(0, Number(j.dueAmount) || 0), 0);
    return {
      totalDue: linkedCustomerDue + unlinkedSaleDue + unlinkedServiceDue,
      customerCount: customers.filter((c) => (Number(c.totalDue) || 0) > 0).length,
      billCount: allDueBills.length,
      saleBillCount: allDueBills.filter((b) => b.kind === 'sale').length,
      serviceBillCount: allDueBills.filter((b) => b.kind === 'service').length,
    };
  }, [customers, sales, services, allDueBills]);

  const openBillReceipt = (b: DueBillRow) => {
    if (b.saleRef) {
      const s = b.saleRef;
      setActiveReceipt({
        kind: 'sale',
        title: s.saleType === 'wholesale' ? 'পাইকারি বিক্রয় ইনভয়েস' : 'বিক্রয় ইনভয়েস',
        number: s.invoiceNumber,
        date: s.date,
        partyLabel: 'কাস্টমার',
        partyName: s.customerName,
        partyPhone: s.customerPhone,
        partyWhatsapp: s.customerWhatsapp,
        partyAddress: s.customerAddress,
        items: (s.items || []).map((i) => ({
          name: i.productName,
          qty: i.quantity,
          unitPrice: i.unitPrice,
          total: i.total,
        })),
        subtotal: s.subtotal,
        discount: s.discountAmount,
        serviceCharge: s.serviceCharge,
        additionalCharge: s.additionalCharge,
        grandTotal: s.grandTotal,
        paidAmount: s.paidAmount,
        dueAmount: s.dueAmount,
        paymentMethod: s.paymentMethod,
        note: s.note,
      });
    } else if (b.serviceRef) {
      const j = b.serviceRef;
      setActiveReceipt({
        kind: 'service',
        title: 'মোটরসাইকেল সার্ভিসিং ইনভয়েস',
        number: j.jobCardNumber,
        date: j.date,
        partyLabel: 'কাস্টমার',
        partyName: j.customerName,
        partyPhone: j.customerPhone,
        partyWhatsapp: j.customerWhatsapp,
        items: [
          ...(j.usedParts || []).map((p) => ({
            name: p.productName,
            qty: p.quantity,
            unitPrice: p.unitPrice,
            total: p.total,
          })),
          ...(j.laborCharge > 0
            ? [{ name: 'লেবার চার্জ', qty: 1, unitPrice: j.laborCharge, total: j.laborCharge }]
            : []),
        ],
        subtotal: j.partsCost + j.laborCharge,
        serviceCharge: j.serviceCharge,
        discount: j.discount,
        grandTotal: j.totalBill,
        paidAmount: j.paidAmount,
        dueAmount: j.dueAmount,
        paymentMethod: j.paymentMethod,
        note: j.notes,
        extraMeta: [
          { label: 'Bike', value: `${j.bikeBrand} ${j.bikeModel}` },
          { label: 'Service', value: j.serviceType },
        ],
      });
    }
  };

  const handleOpenCollectFromBill = (b: DueBillRow) => {
    resetReturnState();
    const linked = b.customerId ? customers.find((c) => c.id === b.customerId) : undefined;
    if (linked) {
      setCollectTarget({
        customer: linked,
        targetBill: { kind: b.kind, id: b.id },
        saleRef: b.saleRef,
        title: `${b.number} — বকেয়া টাকা জমা`,
        name: linked.name,
        phone: linked.phone,
        maxDue: Math.max(linked.totalDue, b.due),
      });
      setEntryType('payment');
      setAmount(Math.min(b.due, linked.totalDue || b.due));
      setNote(`${b.number} বকেয়া পরিশোধ`);
    } else {
      setCollectTarget({
        unlinkedBill: b,
        saleRef: b.saleRef,
        title: `${b.number} — বকেয়া পরিশোধ`,
        name: b.customerName,
        phone: b.customerPhone,
        maxDue: b.due,
      });
      setEntryType('payment');
      setAmount(b.due);
      setNote(`${b.number} বকেয়া পরিশোধ`);
    }
    if (b.saleRef) setSelectedReturnSaleId(b.saleRef.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;

    const doingReturn = returnModeOn && activeReturnSale && returnCalc.totalSelectedQty > 0;
    const safePay = Math.max(0, Number(amount) || 0);

    if (!doingReturn && safePay <= 0) {
      toast('সঠিক টাকার পরিমাণ লিখুন অথবা পণ্য ফেরত নির্বাচন করুন।', 'error');
      return;
    }
    if (entryType === 'adjustment' && !note.trim()) {
      toast('অ্যাডজাস্টমেন্টের কারণ (Audit Note) লেখা আবশ্যক।', 'error');
      return;
    }
    setBusy(true);
    try {
      // Combined Atomic Flow: Due Collection + Product Return together!
      if (doingReturn && activeReturnSale) {
        const returnsPayload = returnCalc.lines
          .filter((l) => l.selectedQty > 0)
          .map((l) => ({ productId: l.productId, qty: l.selectedQty }));

        const res = await collectDueWithReturn({
          customerId: collectTarget.customer?.id,
          saleId: activeReturnSale.id,
          returns: returnsPayload,
          customRefundAmount: isCustomRefundEdited ? returnCalc.actualRefund : undefined,
          returnReason: returnReason.trim() || undefined,
          payAmount: safePay,
          paymentMethod,
          transactionId: transactionId.trim() || undefined,
          note: note.trim() || undefined,
        });

        const receiptItems: Array<{ name: string; qty: number; unitPrice: number; total: number; extra?: string }> = [];
        res.returnedItems.forEach((ri) => {
          receiptItems.push({
            name: `ফেরত: ${ri.name}`,
            qty: ri.qty,
            unitPrice: ri.qty > 0 ? Math.round(ri.autoAmount / ri.qty) : ri.autoAmount,
            total: -ri.autoAmount,
            extra: 'স্টকে ফেরত',
          });
        });
        if (res.paidAmount > 0) {
          receiptItems.push({
            name: 'বকেয়া পরিশোধ (নগদ জমা)',
            qty: 1,
            unitPrice: res.paidAmount,
            total: res.paidAmount,
          });
        }

        const extraMeta: Array<{ label: string; value: string }> = [
          { label: 'ইনভয়েস', value: activeReturnSale.invoiceNumber },
        ];
        if (res.isCustomRefund) {
          extraMeta.push({ label: 'আসল ফেরত মূল্য', value: `৳${res.autoRefund}` });
        }
        extraMeta.push({ label: 'Transaction ID', value: res.payment.transactionId || '—' });

        setActiveReceipt({
          kind: 'payment',
          title: res.paidAmount > 0 ? 'বকেয়া জমা ও পণ্য ফেরত রসিদ' : 'পণ্য ফেরত রসিদ',
          number: res.payment.receiptNumber,
          date: res.payment.date,
          partyLabel: 'কাস্টমার',
          partyName: res.payment.customerName,
          partyPhone: res.payment.customerPhone,
          partyWhatsapp: collectTarget.customer?.whatsapp || collectTarget.phone,
          items: receiptItems,
          subtotal: 0,
          previousDue: res.previousDue,
          returnAmount: res.actualRefund,
          dueReducedByReturn: res.dueReducedByReturn > 0 ? res.dueReducedByReturn : undefined,
          customerRefundAmount: res.cashRefunded > 0 ? res.cashRefunded : undefined,
          grandTotal: Math.max(0, res.previousDue - res.dueReducedByReturn),
          paidAmount: res.paidAmount,
          dueAmount: res.remainingDue,
          paymentMethod: res.payment.paymentMethod,
          note: res.payment.note,
          extraMeta,
        });
      } else {
        // Normal Due Payment / Adjustment only
        let p;
        if (collectTarget.customer) {
          p = await recordCustomerPayment({
            customerId: collectTarget.customer.id,
            amount: safePay,
            paymentMethod,
            transactionId: transactionId.trim() || undefined,
            date: nowISO(),
            note: note.trim(),
            entryType,
            targetBill: collectTarget.targetBill,
          });
        } else if (collectTarget.unlinkedBill) {
          p = await settleUnlinkedBillDue({
            kind: collectTarget.unlinkedBill.kind,
            billId: collectTarget.unlinkedBill.id,
            amount: safePay,
            paymentMethod,
            transactionId: transactionId.trim() || undefined,
            note: note.trim(),
          });
        }
        if (p) {
          setActiveReceipt({
            kind: 'payment',
            title: entryType === 'adjustment' ? 'বকেয়া সংশোধন রসিদ' : 'বকেয়া পরিশোধ রসিদ',
            number: p.receiptNumber,
            date: p.date,
            partyLabel: 'কাস্টমার',
            partyName: p.customerName,
            partyPhone: p.customerPhone,
            partyWhatsapp: collectTarget.customer?.whatsapp || collectTarget.phone,
            items: [
              {
                name: entryType === 'adjustment' ? 'বকেয়া সংশোধন' : 'বকেয়া পরিশোধ',
                qty: 1,
                unitPrice: p.paymentAmount,
                total: p.paymentAmount,
              },
            ],
            subtotal: 0,
            previousDue: p.previousDue,
            grandTotal: p.previousDue,
            paidAmount: p.paymentAmount,
            dueAmount: p.remainingDue,
            paymentMethod: p.paymentMethod,
            note: p.note,
            extraMeta: [{ label: 'Transaction ID', value: p.transactionId || '—' }],
          });
        }
      }
      setCollectTarget(null);
      resetReturnState();
      setAmount(0);
      setTransactionId('');
      setNote('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'পেমেন্ট সংরক্ষণে সমস্যা হয়েছে।', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendReminder = (c: Customer) => {
    const msg = fillTemplate(settings.whatsappTemplates.dueReminder, {
      customerName: c.name,
      garageName: settings.garageName,
      dueAmount: c.totalDue,
    });
    const a = document.createElement('a');
    a.href = buildWhatsAppUrl(c.whatsapp || c.phone, msg);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const customerBillsForModal = detailCustomer
    ? allDueBills.filter((b) => b.customerId === detailCustomer.id)
    : [];

  return (
    <div className="space-y-5">
      {/* Colorful Summary Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500 p-5 text-white shadow-lg shadow-rose-900/15">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              কাস্টমার বকেয়া ও পেমেন্ট কালেকশন
            </h1>
            <p className="text-xs sm:text-sm text-rose-100 mt-0.5">
              পণ্য বিক্রয় ও মোটরসাইকেল সার্ভিসিং—উভয়ের বাকি হিসাব ও সম্পূর্ণ তালিকা এখানে সংরক্ষিত থাকে
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 shrink-0 font-mono tabular-nums">
            <div className="rounded-2xl bg-white/18 backdrop-blur-md border border-white/25 px-3.5 py-2 text-center">
              <span className="font-sans text-[10px] text-rose-100 block font-semibold">মোট বকেয়া</span>
              <strong className="text-base sm:text-lg">{formatBDT(summary.totalDue)}</strong>
            </div>
            <div className="rounded-2xl bg-white/18 backdrop-blur-md border border-white/25 px-3.5 py-2 text-center">
              <span className="font-sans text-[10px] text-rose-100 block font-semibold">কাস্টমার</span>
              <strong className="text-base sm:text-lg">{summary.customerCount}</strong>
            </div>
            <div className="rounded-2xl bg-white/18 backdrop-blur-md border border-white/25 px-3.5 py-2 text-center">
              <span className="font-sans text-[10px] text-rose-100 block font-semibold">বকেয়া বিল</span>
              <strong className="text-base sm:text-lg">{summary.billCount}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="কাস্টমারের নাম, ফোন বা ইনভয়েস/জব কার্ড নম্বর লিখে খুঁজুন..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-rose-500/30"
        />
      </div>

      {/* Due Customers Cards */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-rose-600" />
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            বকেয়া কাস্টমার তালিকা ({dueCustomers.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {dueCustomers.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-slate-500 text-sm">
              কোনো কাস্টমারের বকেয়া টাকা নেই।
            </div>
          ) : (
            dueCustomers.map((c) => {
              const custBills = allDueBills.filter((b) => b.customerId === c.id);
              const saleCnt = custBills.filter((b) => b.kind === 'sale').length;
              const srvCnt = custBills.filter((b) => b.kind === 'service').length;
              return (
                <div
                  key={c.id}
                  className="rounded-2xl border border-rose-200/70 dark:border-rose-900/40 bg-gradient-to-br from-white via-white to-rose-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/20 p-5 flex flex-col justify-between gap-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-slate-900 dark:text-white truncate">
                          {c.name}
                        </h3>
                        <p className="text-xs font-mono text-slate-500">{c.phone || '—'}</p>
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 shrink-0">
                        {saleCnt > 0 ? `বিক্রয় ${saleCnt}` : ''}
                        {saleCnt > 0 && srvCnt > 0 ? ' · ' : ''}
                        {srvCnt > 0 ? `সার্ভিস ${srvCnt}` : ''}
                      </span>
                    </div>
                    <div className="mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-900/40 flex items-center justify-between">
                      <span className="text-xs text-rose-700 dark:text-rose-300 font-bold">
                        বর্তমান মোট বকেয়া
                      </span>
                      <span className="text-lg font-mono font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                        {formatBDT(c.totalDue)}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetReturnState();
                        setCollectTarget({
                          customer: c,
                          title: 'বকেয়া টাকা জমা নিন',
                          name: c.name,
                          phone: c.phone,
                          maxDue: c.totalDue,
                        });
                        setEntryType('payment');
                        setAmount(c.totalDue);
                        setNote('');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" /> টাকা জমা নিন
                    </button>
                    {custBills.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDetailCustomer(c)}
                        title="বিস্তারিত বিল দেখুন"
                        className="px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="WhatsApp রিমাইন্ডার"
                      onClick={() => sendReminder(c)}
                      className="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    {permissions.manageAdmin && (
                      <button
                        type="button"
                        title="সংশোধন (Admin)"
                        onClick={() => {
                          resetReturnState();
                          setCollectTarget({
                            customer: c,
                            title: 'বকেয়া সংশোধন (Audit Logged)',
                            name: c.name,
                            phone: c.phone,
                            maxDue: c.totalDue,
                          });
                          setEntryType('adjustment');
                          setAmount(0);
                          setNote('');
                        }}
                        className="px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Itemized Unpaid Bills (Sales + Services) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              বকেয়া বিলসমূহের সম্পূর্ণ লিস্ট ({filteredBills.length})
            </h2>
            <p className="text-xs text-slate-500">
              পণ্য বিক্রয় ও মোটরসাইকেল সার্ভিসিংয়ের যেসব বিলে টাকা বাকি আছে
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {([
              { id: 'all', label: `সব (${summary.billCount})` },
              { id: 'sale', label: `বিক্রয় (${summary.saleBillCount})` },
              { id: 'service', label: `সার্ভিসিং (${summary.serviceBillCount})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBillFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                  billFilter === t.id
                    ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-3 px-4 font-bold">ধরন / বিল নং</th>
                <th className="py-3 px-3 font-bold">কাস্টমার</th>
                <th className="py-3 px-3 font-bold">তারিখ</th>
                <th className="py-3 px-3 font-bold text-right">মোট বিল</th>
                <th className="py-3 px-3 font-bold text-right">জমা</th>
                <th className="py-3 px-3 font-bold text-right">বাকি</th>
                <th className="py-3 px-4 font-bold text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredBills.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                    কোনো বকেয়া বিল পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                filteredBills.map((b) => (
                  <tr key={b.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {b.kind === 'sale' ? (
                          <ShoppingCart className="w-4 h-4 text-blue-500 shrink-0" />
                        ) : (
                          <Wrench className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                        <div>
                          <p className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                            {b.number}
                          </p>
                          <p className="text-[11px] text-slate-500">{b.kind === 'sale' ? 'পণ্য বিক্রয়' : 'সার্ভিসিং'} · {b.extraLabel}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900 dark:text-white text-xs">{b.customerName}</p>
                      <p className="text-[11px] font-mono text-slate-500">{b.customerPhone || '—'}</p>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDisplayDateTime(b.date)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                      {formatBDT(b.total)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-emerald-600 font-bold">
                      {formatBDT(b.paid)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-sm text-rose-600 font-extrabold">
                      {formatBDT(b.due)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openBillReceipt(b)}
                          title="রসিদ দেখুন"
                          className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 cursor-pointer"
                        >
                          <Receipt className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCollectFromBill(b)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          জমা নিন
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit History */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            পেমেন্ট ও বকেয়া অডিট হিস্ট্রি ({customerPayments.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-3 px-4 font-semibold">রসিদ / TXN</th>
                <th className="py-3 px-3 font-semibold">কাস্টমার</th>
                <th className="py-3 px-3 font-semibold">তারিখ / মাধ্যম</th>
                <th className="py-3 px-3 font-semibold text-right">পূর্বের বকেয়া</th>
                <th className="py-3 px-3 font-semibold text-right">জমা</th>
                <th className="py-3 px-3 font-semibold text-right">অবশিষ্ট</th>
                <th className="py-3 px-4 font-semibold text-right">রসিদ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {customerPayments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    এখনো কোনো পেমেন্ট রেকর্ড নেই।
                  </td>
                </tr>
              ) : (
                customerPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">
                      <p className="font-bold">{p.receiptNumber}</p>
                      <p className="text-slate-400">{p.transactionId}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold">{p.customerName}</p>
                      <p className="text-xs text-slate-400">
                        {p.entryType} {p.note ? `· ${p.note}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDisplayDateTime(p.date)} · {p.paymentMethod}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatBDT(p.previousDue)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 tabular-nums">
                      {formatBDT(p.paymentAmount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600 tabular-nums">
                      {formatBDT(p.remainingDue)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const retAmt = p.returnedAmount || 0;
                          const dueReduced =
                            p.dueReducedByReturn !== undefined
                              ? p.dueReducedByReturn
                              : Math.min(p.previousDue, retAmt);
                          const custRefund =
                            p.customerRefunded !== undefined
                              ? p.customerRefunded
                              : Math.max(0, retAmt - dueReduced);
                          setActiveReceipt({
                            kind: 'payment',
                            title: retAmt
                              ? p.paymentAmount > 0
                                ? 'বকেয়া জমা ও পণ্য ফেরত রসিদ'
                                : 'পণ্য ফেরত রসিদ'
                              : 'বকেয়া পরিশোধ রসিদ',
                            number: p.receiptNumber,
                            date: p.date,
                            partyLabel: 'কাস্টমার',
                            partyName: p.customerName,
                            partyPhone: p.customerPhone,
                            items: [
                              ...(retAmt
                                ? [
                                    {
                                      name: `ফেরত: ${p.returnSummary || 'পণ্য ফেরত'}`,
                                      qty: 1,
                                      unitPrice: -retAmt,
                                      total: -retAmt,
                                    },
                                  ]
                                : []),
                              ...(p.paymentAmount > 0 || !retAmt
                                ? [
                                    {
                                      name: p.entryType === 'adjustment' ? 'বকেয়া সংশোধন' : 'বকেয়া পরিশোধ',
                                      qty: 1,
                                      unitPrice: p.paymentAmount,
                                      total: p.paymentAmount,
                                    },
                                  ]
                                : []),
                            ],
                            subtotal: 0,
                            previousDue: p.previousDue,
                            returnAmount: retAmt > 0 ? retAmt : undefined,
                            dueReducedByReturn: dueReduced > 0 ? dueReduced : undefined,
                            customerRefundAmount: custRefund > 0 ? custRefund : undefined,
                            grandTotal: Math.max(0, p.previousDue - dueReduced),
                            paidAmount: p.paymentAmount,
                            dueAmount: p.remainingDue,
                            paymentMethod: p.paymentMethod,
                            note: p.note,
                            extraMeta: [{ label: 'Transaction ID', value: p.transactionId || '—' }],
                          });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" /> দেখুন
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Due Bills Detail Modal */}
      {detailCustomer && (
        <div
          className="fixed inset-0 z-[9970] flex items-center justify-center bg-slate-950/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailCustomer(null);
          }}
        >
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="bg-gradient-to-r from-rose-600 to-amber-500 px-5 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">{detailCustomer.name}</h3>
                <p className="text-xs text-rose-100 font-mono">
                  মোট বকেয়া: {formatBDT(detailCustomer.totalDue)} · {detailCustomer.phone}
                </p>
              </div>
              <button type="button" onClick={() => setDetailCustomer(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5">
              {customerBillsForModal.length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-8">কোনো বকেয়া বিল পাওয়া যায়নি।</p>
              ) : (
                customerBillsForModal.map((b) => (
                  <div
                    key={b.key}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                        {b.number} · {b.kind === 'sale' ? 'বিক্রয়' : 'সার্ভিসিং'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDisplayDateTime(b.date)} · {b.extraLabel}
                      </p>
                      <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 mt-0.5">
                        মোট {formatBDT(b.total)} · জমা {formatBDT(b.paid)} ·{' '}
                        <strong className="text-rose-600">বাকি {formatBDT(b.due)}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openBillReceipt(b)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      রসিদ
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Collect Payment / Combined Product Return Modal */}
      {collectTarget && (
        <div
          className="fixed inset-0 z-[9975] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setCollectTarget(null);
              resetReturnState();
            }
          }}
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md max-h-[92vh] flex flex-col rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-3 flex justify-between items-start gap-3 shrink-0">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                {collectTarget.title}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCollectTarget(null);
                  resetReturnState();
                }}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Dual Bar right under title (EXACTLY where marked): Left = Due Collection, Right = Return ON/OFF Toggle */}
            {canUseReturnToggle && (
              <div className="px-5 pb-3 shrink-0">
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                    <Wallet className="w-3.5 h-3.5 shrink-0" />
                    বকেয়া টাকা জমা
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={returnModeOn}
                    onClick={() => {
                      const next = !returnModeOn;
                      setReturnModeOn(next);
                      if (next && !selectedReturnSaleId && returnableSalesForTarget[0]) {
                        setSelectedReturnSaleId(returnableSalesForTarget[0].id);
                      }
                      if (!next) {
                        setReturnQtys({});
                        setIsCustomRefundEdited(false);
                        setCustomRefundStr('');
                        setReturnReason('');
                      }
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
                      returnModeOn
                        ? 'border-rose-500 bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-rose-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      পণ্য ফেরত
                    </span>
                    <span
                      className={`relative w-8 h-4.5 rounded-full transition-colors shrink-0 ${
                        returnModeOn ? 'bg-white/30' : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white shadow transition-all ${
                          returnModeOn ? 'left-4' : 'left-0.5'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-3.5">
              {/* Customer & Current Due Row */}
              <div className="text-xs rounded-xl bg-slate-50 dark:bg-slate-800 p-3 flex justify-between items-center">
                <span className="font-extrabold text-slate-800 dark:text-slate-100">{collectTarget.name}</span>
                <span className="font-mono font-extrabold text-rose-600 dark:text-rose-400">
                  বকেয়া: {formatBDT(collectTarget.maxDue)}
                </span>
              </div>

              {/* EXPANDED PRODUCT RETURN SECTION (when toggle is ON) */}
              {returnModeOn && activeReturnSale && (
                <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5" />
                      কোন পণ্য কতটুকু ফেরত?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, number> = {};
                        returnCalc.lines.forEach((l) => {
                          if (l.maxReturn > 0) next[l.productId] = l.maxReturn;
                        });
                        setReturnQtys(next);
                      }}
                      className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      সব ফেরত
                    </button>
                  </div>

                  {/* Invoice picker if customer has multiple returnable sale bills */}
                  {returnableSalesForTarget.length > 1 && (
                    <select
                      value={activeReturnSale.id}
                      onChange={(e) => {
                        setSelectedReturnSaleId(e.target.value);
                        setReturnQtys({});
                        setIsCustomRefundEdited(false);
                        setCustomRefundStr('');
                      }}
                      className="w-full px-2.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs font-mono font-bold"
                    >
                      {returnableSalesForTarget.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.invoiceNumber} — {formatBDT(s.grandTotal)} (বাকি {formatBDT(s.dueAmount)})
                        </option>
                      ))}
                    </select>
                  )}

                  {/* Returnable Items List */}
                  <div className="space-y-1.5">
                    {returnCalc.lines.map((line) => (
                      <div
                        key={line.productId}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {line.productName}
                          </p>
                          <p className="text-[10px] font-mono text-slate-500">
                            দর {formatBDT(Math.round(line.unitNetPrice))} · ফেরতযোগ্য: {line.maxReturn}
                            {line.selectedQty > 0 ? ` · -${formatBDT(line.lineRefund)}` : ''}
                          </p>
                        </div>
                        {line.maxReturn > 0 ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setReturnQtys((prev) => ({
                                  ...prev,
                                  [line.productId]: Math.max(0, line.selectedQty - 1),
                                }))
                              }
                              className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={line.maxReturn}
                              value={line.selectedQty}
                              onChange={(e) =>
                                setReturnQtys((prev) => ({
                                  ...prev,
                                  [line.productId]: Math.max(0, Math.min(line.maxReturn, Math.floor(Number(e.target.value) || 0))),
                                }))
                              }
                              className="w-10 h-7 text-center font-mono text-xs font-extrabold rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setReturnQtys((prev) => ({
                                  ...prev,
                                  [line.productId]: Math.min(line.maxReturn, line.selectedQty + 1),
                                }))
                              }
                              className="w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">শেষ</span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Editable Refund Minus Price */}
                  {returnCalc.totalSelectedQty > 0 && (
                    <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1">
                          <Edit3 className="w-3 h-3 text-amber-600" />
                          ফেরতের মাইনাস মূল্য (এডিটযোগ্য)
                        </span>
                        {isCustomRefundEdited && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsCustomRefundEdited(false);
                              setCustomRefundStr('');
                            }}
                            className="inline-flex items-center gap-0.5 font-bold text-blue-600 cursor-pointer"
                          >
                            <RefreshCw className="w-2.5 h-2.5" /> {formatBDT(returnCalc.autoRefund)}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono font-extrabold text-rose-600 text-sm">
                          -৳
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={returnCalc.maxRefundAllowed}
                          step="any"
                          value={isCustomRefundEdited ? customRefundStr : returnCalc.autoRefund}
                          onChange={(e) => {
                            setIsCustomRefundEdited(true);
                            setCustomRefundStr(e.target.value);
                          }}
                          className="w-full h-9 pl-8 pr-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-mono text-sm font-extrabold text-rose-600"
                        />
                      </div>
                      <input
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        placeholder="ফেরতের কারণ (ঐচ্ছিক)..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Due Payment Fields */}
              <label className="block text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {returnModeOn && returnCalc.totalSelectedQty > 0
                      ? 'নগদ জমা পরিমাণ (৳) — ০ হলেও চলবে'
                      : 'পরিমাণ (৳) *'}
                  </span>
                  {returnModeOn && returnCalc.totalSelectedQty > 0 && dueAfterReturn > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmount(dueAfterReturn)}
                      className="text-[11px] font-bold text-emerald-600 hover:underline cursor-pointer"
                    >
                      বাকি পুরোটাই ({formatBDT(dueAfterReturn)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  required={!(returnModeOn && returnCalc.totalSelectedQty > 0)}
                  min={returnModeOn && returnCalc.totalSelectedQty > 0 ? 0 : 1}
                  max={returnModeOn ? dueAfterReturn : collectTarget.maxDue}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm font-bold"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label>
                  <span className="font-semibold">মাধ্যম</span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="font-semibold">TXN ID</span>
                  <input
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="Auto"
                    className="mt-1 w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="font-semibold">
                  {entryType === 'adjustment' ? 'সংশোধনের কারণ (আবশ্যক) *' : 'নোট'}
                </span>
                <input
                  required={entryType === 'adjustment'}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </label>

              {/* Live Combined Summary */}
              {(() => {
                const isReturning = returnModeOn && returnCalc.totalSelectedQty > 0;
                const safeCashPay = Math.max(0, Number(amount) || 0);
                const finalRemDue = Math.max(0, dueAfterReturn - safeCashPay);
                const custGetBack = isReturning ? returnCalc.cashRefunded : 0;
                return (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-1.5 text-xs font-mono tabular-nums">
                    <div className="flex justify-between text-slate-700 dark:text-slate-300">
                      <span className="font-sans">পূর্বের বকেয়া</span>
                      <span className="font-semibold">{formatBDT(collectTarget.maxDue)}</span>
                    </div>
                    {isReturning && (
                      <>
                        <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                          <span className="font-sans">
                            পণ্য ফেরত মূল্য (+{returnCalc.totalSelectedQty} পিস স্টকে)
                          </span>
                          <span>-{formatBDT(returnCalc.actualRefund)}</span>
                        </div>
                        {returnCalc.dueReducedByReturn > 0 && (
                          <div className="flex justify-between text-amber-700 dark:text-amber-300 font-semibold">
                            <span className="font-sans">বকেয়া কাটা হলো</span>
                            <span>-{formatBDT(returnCalc.dueReducedByReturn)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-600 dark:text-slate-300">
                          <span className="font-sans">ফেরতের পর বকেয়া</span>
                          <span>{formatBDT(dueAfterReturn)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                      <span className="font-sans">নগদ জমা (কাস্টমার দিলেন)</span>
                      <span>{formatBDT(safeCashPay)}</span>
                    </div>

                    {custGetBack > 0 && (
                      <div className="flex justify-between items-center rounded-lg bg-blue-50 dark:bg-blue-950/45 border border-blue-300 dark:border-blue-800 px-2.5 py-1.5 text-blue-800 dark:text-blue-200 font-extrabold">
                        <span className="font-sans">কাস্টমার ফেরত পাবেন</span>
                        <span className="text-sm">{formatBDT(custGetBack)}</span>
                      </div>
                    )}
                    {finalRemDue > 0 ? (
                      <div className="flex justify-between items-center rounded-lg bg-rose-50 dark:bg-rose-950/45 border border-rose-300 dark:border-rose-800 px-2.5 py-1.5 text-rose-700 dark:text-rose-300 font-extrabold">
                        <span className="font-sans">
                          {isReturning ? 'আপনি আরও পাবেন (বকেয়া)' : 'চূড়ান্ত অবশিষ্ট বকেয়া'}
                        </span>
                        <span className="text-sm">{formatBDT(finalRemDue)}</span>
                      </div>
                    ) : custGetBack === 0 ? (
                      <div className="flex justify-between items-center rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 px-2.5 py-1.5 text-emerald-800 dark:text-emerald-200 font-extrabold">
                        <span className="font-sans">হিসাব পরিশোধিত</span>
                        <span className="text-sm">{formatBDT(0)}</span>
                      </div>
                    ) : null}
                  </div>
                );
              })()}
            </div>

            {/* Footer Submit */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold cursor-pointer disabled:opacity-50 shadow-md"
              >
                {busy
                  ? 'সংরক্ষণ হচ্ছে...'
                  : returnModeOn && returnCalc.totalSelectedQty > 0
                  ? 'জমা ও ফেরত নিশ্চিত করুন + রসিদ'
                  : 'নিশ্চিত করুন ও রসিদ তৈরি করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
