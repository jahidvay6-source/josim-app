import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getActiveWorkspacePrefix,
  getDoc,
  getDocs,
  limit,
  onAuthStateChanged,
  query,
  setActiveWorkspacePrefix,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type FirebaseUser,
} from '../lib/dbClient';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  isNonHttpOrigin,
  isPopupAuthBlocked,
  logoutUser,
  OperationType,
  signInWithGoogle,
  waitForCloudSync,
} from '../lib/firebase';
import { getPendingWriteCount } from '../lib/dbClient';
import {
  type AppLanguage,
  type AppPage,
  type AttendanceRecord,
  type AuditLog,
  type Customer,
  type CustomerPayment,
  type Employee,
  type Expense,
  type GarageSettings,
  type NoteItem,
  type NotificationItem,
  type PaymentMethod,
  type Product,
  type ProductCost,
  type Purchase,
  type ReceiptDocument,
  ROLE_PERMISSIONS,
  type RolePermissions,
  type SalaryPayment,
  type Sale,
  type SaleItem,
  type SaleProfitSnapshot,
  type SaleReturnRecord,
  type ServiceJob,
  type StaffInvite,
  type StockMovement,
  type StockMovementType,
  type Supplier,
  type SupplierPayment,
  type UserAccount,
  type UserRole,
} from '../types/amgms';
import { DEFAULT_WHATSAPP_TEMPLATES } from '../lib/i18n';
import {
  cleanForFirestore,
  emailToDocId,
  GENERATED_ASSETS,
  isOlderThanDays,
  isSameDay,
  isWithinDays,
  makeDocNumber,
  makeId,
  nowISO,
  todayISO,
} from '../lib/utils';
import { useToast } from './ToastContext';

const DEFAULT_SETTINGS: GarageSettings = {
  id: 'main',
  garageName: 'AMGMS Motorcycle Garage',
  address: 'ঢাকা, বাংলাদেশ',
  phone: '01700-000000',
  whatsapp: '01700000000',
  email: BOOTSTRAP_ADMIN_EMAIL,
  invoiceFooter: 'আমাদের কাছ থেকে সেবা ও পণ্য নেওয়ার জন্য আন্তরিক ধন্যবাদ!',
  defaultPaperSize: '80mm',
  language: 'bn',
  theme: 'light',
  autoLogoutMinutes: 0,
  lowStockAlertEnabled: true,
  expiryAlertDays: 30,
  whatsappTemplates: DEFAULT_WHATSAPP_TEMPLATES,
};

const VERIFIED_SESSION_KEY = 'amgms_verified_session_v1';

interface CachedVerifiedSession {
  uid: string;
  account: UserAccount;
  workspacePrefix: string;
  savedAt: number;
}

function saveVerifiedSession(uid: string, account: UserAccount, workspacePrefix: string): void {
  try {
    const payload: CachedVerifiedSession = {
      uid,
      account,
      workspacePrefix,
      savedAt: Date.now(),
    };
    localStorage.setItem(VERIFIED_SESSION_KEY, JSON.stringify(payload));
  } catch {
    /* ignore storage errors */
  }
}

function loadVerifiedSession(): CachedVerifiedSession | null {
  try {
    const raw = localStorage.getItem(VERIFIED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedVerifiedSession>;
    if (!parsed?.uid || !parsed?.account?.email) return null;
    return {
      uid: parsed.uid,
      account: parsed.account,
      workspacePrefix: parsed.workspacePrefix || '',
      savedAt: Number(parsed.savedAt || 0),
    };
  } catch {
    return null;
  }
}

function clearVerifiedSession(): void {
  try {
    localStorage.removeItem(VERIFIED_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export interface AMGMSContextValue {
  // Auth & RBAC
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  userAccount: UserAccount | null;
  pendingAccessEmail: string | null;
  effectiveRole: UserRole;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  permissions: RolePermissions;
  isRealAdmin: boolean;
  loginError: string | null;
  unauthorizedDomainHost: string | null;
  loginLoading: boolean;
  handleLogin: () => Promise<void>;
  handleLogout: () => Promise<void>;

  // Navigation & UI
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  lang: AppLanguage;
  toggleLang: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  activeReceipt: ReceiptDocument | null;
  setActiveReceipt: (r: ReceiptDocument | null) => void;
  posCart: SaleItem[];
  setPosCart: React.Dispatch<React.SetStateAction<SaleItem[]>>;
  posSaleType: 'retail' | 'wholesale';
  setPosSaleType: React.Dispatch<React.SetStateAction<'retail' | 'wholesale'>>;
  cartModalOpen: boolean;
  setCartModalOpen: (open: boolean) => void;
  registerBackInterceptor: (fn: (() => boolean) | null) => void;
  loadingData: boolean;
  refreshAll: () => Promise<void>;

  // Data Collections
  settings: GarageSettings;
  products: Product[];
  productCosts: Record<string, number>;
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  supplierPayments: SupplierPayment[];
  purchases: Purchase[];
  customers: Customer[];
  customerPayments: CustomerPayment[];
  sales: Sale[];
  saleProfitSnapshots: Record<string, SaleProfitSnapshot>;
  services: ServiceJob[];
  expenses: Expense[];
  employees: Employee[];
  salaries: SalaryPayment[];
  attendance: AttendanceRecord[];
  notes: NoteItem[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  users: UserAccount[];
  staffInvites: StaffInvite[];
  unreadNotifCount: number;

  // Actions
  saveSettings: (next: Partial<GarageSettings>) => Promise<void>;
  saveProduct: (product: Omit<Product, 'id'> & { id?: string }, purchasePrice?: number) => Promise<string>;
  deleteProduct: (id: string) => Promise<void>;
  adjustStock: (input: {
    productId: string;
    quantityChange: number;
    type: StockMovementType;
    reason: string;
  }) => Promise<void>;
  saveSupplier: (s: Omit<Supplier, 'id'> & { id?: string }) => Promise<string>;
  deleteSupplier: (id: string) => Promise<void>;
  recordPurchase: (input: Omit<Purchase, 'id'>) => Promise<Purchase>;
  recordSupplierPayment: (input: {
    supplierId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    date: string;
    note?: string;
  }) => Promise<void>;
  saveCustomer: (c: Omit<Customer, 'id'> & { id?: string }) => Promise<string>;
  deleteCustomer: (id: string) => Promise<void>;
  recordSale: (input: Omit<Sale, 'id'>) => Promise<Sale>;
  refundSale: (input: {
    sale: Sale;
    returns: Array<{ productId: string; qty: number }>;
    reason: string;
    customRefundAmount?: number;
  }) => Promise<void>;
  recordCustomerPayment: (input: {
    customerId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    date: string;
    note?: string;
    entryType?: 'payment' | 'adjustment';
    targetBill?: { kind: 'sale' | 'service'; id: string };
  }) => Promise<CustomerPayment>;
  settleUnlinkedBillDue: (input: {
    kind: 'sale' | 'service';
    billId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    note?: string;
  }) => Promise<CustomerPayment>;
  collectDueWithReturn: (input: {
    customerId?: string;
    saleId: string;
    returns: Array<{ productId: string; qty: number }>;
    customRefundAmount?: number;
    returnReason?: string;
    payAmount: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    note?: string;
  }) => Promise<{
    payment: CustomerPayment;
    returnedItems: Array<{ name: string; qty: number; autoAmount: number }>;
    autoRefund: number;
    actualRefund: number;
    isCustomRefund: boolean;
    dueReducedByReturn: number;
    cashRefunded: number;
    paidAmount: number;
    previousDue: number;
    remainingDue: number;
    updatedSale: Sale;
  }>;
  purgeOldRecords: (manual?: boolean) => Promise<number>;
  resetAccountsData: () => Promise<void>;
  factoryResetData: () => Promise<void>;
  saveServiceJob: (job: Omit<ServiceJob, 'id'> & { id?: string }) => Promise<ServiceJob>;
  deleteServiceJob: (id: string) => Promise<void>;
  saveExpense: (e: Omit<Expense, 'id'> & { id?: string }) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveEmployee: (e: Omit<Employee, 'id'> & { id?: string }) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  recordSalaryPayment: (input: {
    employeeId: string;
    type: 'salary' | 'advance';
    amount: number;
    monthLabel: string;
    paymentMethod: PaymentMethod;
    date: string;
    note?: string;
    alsoAddExpense: boolean;
  }) => Promise<SalaryPayment>;
  saveAttendance: (input: Omit<AttendanceRecord, 'id'>) => Promise<void>;
  saveNote: (n: Omit<NoteItem, 'id'> & { id?: string }) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  markNotificationRead: (notif: NotificationItem, read?: boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  saveStaffInvite: (invite: { email: string; displayName: string; role: Exclude<UserRole, 'super_admin'>; active: boolean }) => Promise<void>;
  deleteStaffInvite: (id: string) => Promise<void>;
  updateUserRole: (uid: string, role: UserRole, active: boolean) => Promise<void>;
  logAudit: (action: string, entity: string, details: string, entityId?: string) => Promise<void>;
  loadSampleCatalog: () => Promise<void>;
  getAllBackupData: () => Record<string, unknown[]>;
  restoreBackupData: (payload: Record<string, unknown[]>, mode: 'skip' | 'overwrite') => Promise<{ restored: number; skipped: number }>;
  restockProductId: string | null;
  setRestockProductId: (id: string | null) => void;
}

const AMGMSContext = createContext<AMGMSContextValue | null>(null);

export function AMGMSProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();

  const initialSessionRef = useRef<CachedVerifiedSession | null | undefined>(undefined);
  if (initialSessionRef.current === undefined) {
    const cached = loadVerifiedSession();
    initialSessionRef.current = cached;
    if (cached) {
      setActiveWorkspacePrefix(cached.workspacePrefix);
    }
  }
  const initialSession = initialSessionRef.current;

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(() => Boolean(initialSession));
  const [userAccount, setUserAccount] = useState<UserAccount | null>(() => initialSession?.account || null);
  const [pendingAccessEmail, setPendingAccessEmail] = useState<string | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [unauthorizedDomainHost, setUnauthorizedDomainHost] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  const [activePage, setActivePageState] = useState<AppPage>('dashboard');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return (localStorage.getItem('amgms_theme') as 'light' | 'dark') || 'light';
    } catch {
      return 'light';
    }
  });
  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      return (localStorage.getItem('amgms_lang') as AppLanguage) || 'bn';
    } catch {
      return 'bn';
    }
  });
  const [activeReceipt, setActiveReceiptState] = useState<ReceiptDocument | null>(null);
  const [posCart, setPosCart] = useState<SaleItem[]>([]);
  const [posSaleType, setPosSaleType] = useState<'retail' | 'wholesale'>('retail');
  const [cartModalOpen, setCartModalOpenState] = useState(false);
  const [restockProductId, setRestockProductId] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Mobile/Hardware Back-Button Navigation Stack
  const activePageRef = useRef<AppPage>('dashboard');
  const activeReceiptRef = useRef<ReceiptDocument | null>(null);
  const cartModalOpenRef = useRef(false);
  const pageHistoryRef = useRef<AppPage[]>(['dashboard']);
  const backInterceptorRef = useRef<(() => boolean) | null>(null);
  const lastRootToastAtRef = useRef<number>(0);

  const registerBackInterceptor = useCallback((fn: (() => boolean) | null) => {
    backInterceptorRef.current = fn;
  }, []);

  const setActivePage = useCallback((nextPage: AppPage) => {
    if (nextPage === activePageRef.current) return;
    pageHistoryRef.current = [...pageHistoryRef.current.slice(-39), nextPage];
    activePageRef.current = nextPage;
    setActivePageState(nextPage);
    try {
      window.history.pushState({ amgms: true, page: nextPage }, '');
    } catch {
      /* ignore sandboxed history restrictions */
    }
    try {
      window.scrollTo({ top: 0 });
    } catch {
      /* ignore */
    }
  }, []);

  const setActiveReceipt = useCallback((r: ReceiptDocument | null) => {
    const wasOpen = Boolean(activeReceiptRef.current);
    activeReceiptRef.current = r;
    setActiveReceiptState(r);
    if (r && !wasOpen) {
      try {
        window.history.pushState({ amgms: true, overlay: 'receipt', page: activePageRef.current }, '');
      } catch {
        /* ignore */
      }
    }
  }, []);

  const setCartModalOpen = useCallback((open: boolean) => {
    const wasOpen = cartModalOpenRef.current;
    cartModalOpenRef.current = open;
    setCartModalOpenState(open);
    if (open && !wasOpen) {
      try {
        window.history.pushState({ amgms: true, overlay: 'cart', page: activePageRef.current }, '');
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    try {
      window.history.replaceState({ amgms: true, root: true, page: activePageRef.current }, '');
      window.history.pushState({ amgms: true, guard: true, page: activePageRef.current }, '');
    } catch {
      /* ignore */
    }

    const onPopState = () => {
      // 1. Close Receipt modal first
      if (activeReceiptRef.current) {
        activeReceiptRef.current = null;
        setActiveReceiptState(null);
        try {
          window.history.pushState({ amgms: true, guard: true, page: activePageRef.current }, '');
        } catch {
          /* ignore */
        }
        return;
      }

      // 2. Close Cart modal next
      if (cartModalOpenRef.current) {
        cartModalOpenRef.current = false;
        setCartModalOpenState(false);
        try {
          window.history.pushState({ amgms: true, guard: true, page: activePageRef.current }, '');
        } catch {
          /* ignore */
        }
        return;
      }

      // 3. Close Mobile Drawer / Three-Dot Menu if open
      if (backInterceptorRef.current && backInterceptorRef.current()) {
        try {
          window.history.pushState({ amgms: true, guard: true, page: activePageRef.current }, '');
        } catch {
          /* ignore */
        }
        return;
      }

      // 4. Go back to the previous visited page in the stack
      if (pageHistoryRef.current.length > 1) {
        pageHistoryRef.current.pop();
        const prevPage = pageHistoryRef.current[pageHistoryRef.current.length - 1] || 'dashboard';
        activePageRef.current = prevPage;
        setActivePageState(prevPage);
        try {
          window.scrollTo({ top: 0 });
        } catch {
          /* ignore */
        }
        if (pageHistoryRef.current.length <= 1) {
          try {
            window.history.pushState({ amgms: true, guard: true, page: prevPage }, '');
          } catch {
            /* ignore */
          }
        }
        return;
      }

      // 5. Fallback to dashboard if somehow off root
      if (activePageRef.current !== 'dashboard') {
        pageHistoryRef.current = ['dashboard'];
        activePageRef.current = 'dashboard';
        setActivePageState('dashboard');
        try {
          window.history.pushState({ amgms: true, guard: true, page: 'dashboard' }, '');
        } catch {
          /* ignore */
        }
        return;
      }

      // 6. Already on root dashboard — keep app open (prevent accidental exit)
      try {
        window.history.pushState({ amgms: true, guard: true, page: 'dashboard' }, '');
      } catch {
        /* ignore */
      }
      const now = Date.now();
      if (now - lastRootToastAtRef.current > 2500) {
        lastRootToastAtRef.current = now;
        toast('আপনি আগেই হোম (ড্যাশবোর্ড) পেজে আছেন।', 'info');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [toast]);

  // Collections state
  const [settings, setSettings] = useState<GarageSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [productCosts, setProductCosts] = useState<Record<string, number>>({});
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const customersRef = useRef<Customer[]>([]);
  useEffect(() => {
    customersRef.current = customers;
  }, [customers]);
  const [customerPayments, setCustomerPayments] = useState<CustomerPayment[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleProfitSnapshots, setSaleProfitSnapshots] = useState<Record<string, SaleProfitSnapshot>>({});
  const [services, setServices] = useState<ServiceJob[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [salaries, setSalaries] = useState<SalaryPayment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [persistedNotifs, setPersistedNotifs] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);

  const resetWorkspaceMemory = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setProducts([]);
    setProductCosts({});
    setStockMovements([]);
    setSuppliers([]);
    setSupplierPayments([]);
    setPurchases([]);
    setCustomers([]);
    setCustomerPayments([]);
    setSales([]);
    setSaleProfitSnapshots({});
    setServices([]);
    setExpenses([]);
    setEmployees([]);
    setSalaries([]);
    setAttendance([]);
    setNotes([]);
    setPersistedNotifs([]);
    setAuditLogs([]);
    setUsers([]);
    setStaffInvites([]);
  }, []);

  const realRole: UserRole = userAccount?.role || 'cashier';
  const isRealAdmin = realRole === 'super_admin' || realRole === 'admin';
  const effectiveRole: UserRole = isRealAdmin && previewRole ? previewRole : realRole;
  const permissions = ROLE_PERMISSIONS[effectiveRole];

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('amgms_theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('amgms_lang', lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  // Connectivity is handled seamlessly by Firestore persistentLocalCache and online listeners.

  // Auth listener & RBAC profile bootstrap (strictly real Google Sign-In on first login;
  // stays logged in indefinitely offline/online until explicit Sign Out — zero auto-logout).
  useEffect(() => {
    let settled = false;
    const markReady = () => {
      if (!settled) {
        settled = true;
        setAuthReady(true);
      }
    };

    const restoreCachedSessionIfOffline = (): boolean => {
      const cached = loadVerifiedSession();
      if (!cached) return false;
      setActiveWorkspacePrefix(cached.workspacePrefix);
      setUserAccount(cached.account);
      setLoginError(null);
      setPendingAccessEmail(null);
      return true;
    };

    // Always attach onAuthStateChanged so signInWithCredential from the external browser handoff immediately activates the session.
    // Returning logged-in users already open directly into the app from the synchronously hydrated verified session.
    // On slow networks or offline, never flash LoginScreen when a verified session exists.
    const safetyTimer = window.setTimeout(() => {
      restoreCachedSessionIfOffline();
      markReady();
    }, 2500);

    let unsub: (() => void) | undefined;
    try {
      unsub = onAuthStateChanged(
        auth,
        async (fbUser) => {
          window.clearTimeout(safetyTimer);
          setFirebaseUser(fbUser);
          setLoginError(null);
          setUnauthorizedDomainHost(null);
          setPendingAccessEmail(null);
          setPreviewRole(null);

          if (!fbUser || !fbUser.email) {
            // Never bounce back to LoginScreen while offline or when a verified session already exists
            // on this device — only clear when the user explicitly clicks Sign Out.
            const hasVerified = Boolean(loadVerifiedSession());
            if (hasVerified) {
              if (typeof navigator !== 'undefined' && !navigator.onLine) {
                restoreCachedSessionIfOffline();
              } else {
                // Keep cached session active if Firebase temporarily emitted null during boot/refresh
                restoreCachedSessionIfOffline();
              }
              markReady();
              return;
            }
            setActiveWorkspacePrefix('');
            resetWorkspaceMemory();
            setUserAccount(null);
            markReady();
            return;
          }

          const cached = loadVerifiedSession();
          const emailLower = fbUser.email.trim().toLowerCase();
          const isBootstrap = emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
          const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;

          // If booting offline and we already have a verified session for this exact UID, enter immediately with zero network wait.
          if (isOfflineNow && cached && cached.uid === fbUser.uid) {
            setActiveWorkspacePrefix(cached.workspacePrefix);
            setUserAccount(cached.account);
            markReady();
            return;
          }

          try {
            setActiveWorkspacePrefix('');
            const userRef = doc(db, 'users', fbUser.uid);
            const snap = await getDoc(userRef);

            if (isBootstrap) {
              setActiveWorkspacePrefix('');
              const account: UserAccount = {
                id: fbUser.uid,
                uid: fbUser.uid,
                email: fbUser.email,
                displayName: fbUser.displayName || 'Super Admin',
                photoURL: fbUser.photoURL || '',
                role: 'super_admin',
                active: true,
                createdAt: snap.exists() ? (snap.data().createdAt as string) || nowISO() : nowISO(),
                lastLoginAt: nowISO(),
              };
              setDoc(userRef, {
                uid: account.uid,
                email: account.email,
                displayName: account.displayName,
                photoURL: account.photoURL,
                role: 'super_admin',
                active: true,
                createdAt: account.createdAt,
                lastLoginAt: account.lastLoginAt,
              }, { merge: true }).catch(() => {});
              saveVerifiedSession(fbUser.uid, account, '');
              if (cached?.uid !== fbUser.uid) resetWorkspaceMemory();
              setUserAccount(account);
              markReady();
              return;
            }

            if (snap.exists() && snap.data().active === true) {
              const data = snap.data() as Omit<UserAccount, 'id' | 'role'> & {
                role: string;
                inviteId?: string;
                workspaceMode?: string;
              };
              updateDoc(userRef, {
                displayName: (fbUser.displayName || data.displayName || emailLower).slice(0, 120),
                photoURL: (fbUser.photoURL || data.photoURL || '').slice(0, 1000),
                lastLoginAt: nowISO(),
              }).catch(() => {});
              const isInvitedStaff = Boolean(data.inviteId) || data.workspaceMode === 'staff';
              const isPersonal =
                data.role === 'workspace_owner' ||
                data.workspaceMode === 'personal' ||
                !isInvitedStaff;
              const prefix = isPersonal ? `workspaces/${fbUser.uid}/` : '';
              const account: UserAccount = {
                ...data,
                role: (isPersonal ? 'admin' : data.role) as UserRole,
                id: fbUser.uid,
              };
              setActiveWorkspacePrefix(prefix);
              saveVerifiedSession(fbUser.uid, account, prefix);
              if (cached?.uid !== fbUser.uid) resetWorkspaceMemory();
              setUserAccount(account);
              markReady();
              return;
            }

            if (snap.exists() && snap.data().active === false) {
              clearVerifiedSession();
              setActiveWorkspacePrefix('');
              resetWorkspaceMemory();
              setPendingAccessEmail(fbUser.email);
              setUserAccount(null);
              markReady();
              return;
            }

            // First-time account creation requires internet connectivity.
            if (isOfflineNow) {
              if (cached && cached.uid === fbUser.uid) {
                setActiveWorkspacePrefix(cached.workspacePrefix);
                setUserAccount(cached.account);
              } else {
                setLoginError('প্রথমবার লগইন করার জন্য ইন্টারনেট সংযোগ প্রয়োজন। নেট চালু করে আবার চেষ্টা করুন।');
              }
              markReady();
              return;
            }

            // Check staff invite first (invited staff share the owner's garage with their assigned role)
            try {
              const invQ = query(collection(db, 'staffInvites'), where('email', '==', emailLower), limit(1));
              const invSnap = await getDocs(invQ);
              if (!invSnap.empty) {
                const inviteDoc = invSnap.docs[0];
                const invite = inviteDoc.data() as StaffInvite;
                if (invite.active) {
                  setActiveWorkspacePrefix('');
                  const account: UserAccount = {
                    id: fbUser.uid,
                    uid: fbUser.uid,
                    email: fbUser.email,
                    displayName: (fbUser.displayName || invite.displayName || emailLower).slice(0, 120),
                    photoURL: (fbUser.photoURL || '').slice(0, 1000),
                    role: invite.role,
                    active: true,
                    createdAt: nowISO(),
                    lastLoginAt: nowISO(),
                  };
                  await setDoc(userRef, { ...account, inviteId: inviteDoc.id, workspaceMode: 'staff' });
                  saveVerifiedSession(fbUser.uid, account, '');
                  resetWorkspaceMemory();
                  setUserAccount(account);
                  markReady();
                  return;
                }
              }
            } catch (invErr) {
              console.warn('Staff invite check skipped:', invErr);
            }

            // Brand-new verified Gmail: create an isolated private workspace (100% fresh on first login, fully recovered on return logins)
            const ts = nowISO();
            const emailClean = fbUser.email.slice(0, 200);
            const nameClean = (fbUser.displayName || emailLower.split('@')[0] || 'Garage User').slice(0, 120);
            const photoClean = (fbUser.photoURL || '').slice(0, 1000);
            await setDoc(userRef, {
              uid: fbUser.uid,
              email: emailClean,
              displayName: nameClean,
              photoURL: photoClean,
              role: 'workspace_owner',
              workspaceMode: 'personal',
              active: true,
              createdAt: ts,
              lastLoginAt: ts,
            });
            const prefix = `workspaces/${fbUser.uid}/`;
            const newAccount: UserAccount = {
              id: fbUser.uid,
              uid: fbUser.uid,
              email: emailClean,
              displayName: nameClean,
              photoURL: photoClean,
              role: 'admin',
              active: true,
              createdAt: ts,
              lastLoginAt: ts,
            };
            setActiveWorkspacePrefix(prefix);
            saveVerifiedSession(fbUser.uid, newAccount, prefix);
            resetWorkspaceMemory();
            setUserAccount(newAccount);
            markReady();
            return;
          } catch (err) {
            console.warn('Auth bootstrap fallback check:', err);
            // If network/offline issue occurs for an already-verified account, stay logged in seamlessly!
            if (cached && cached.uid === fbUser.uid) {
              setActiveWorkspacePrefix(cached.workspacePrefix);
              setUserAccount(cached.account);
              setLoginError(null);
            } else if (isOfflineNow) {
              setLoginError('প্রথমবার লগইন করার জন্য ইন্টারনেট সংযোগ প্রয়োজন। নেট চালু করে আবার চেষ্টা করুন।');
            } else {
              setLoginError('অ্যাকাউন্ট তথ্য লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
            }
          } finally {
            markReady();
          }
        },
        (err) => {
          window.clearTimeout(safetyTimer);
          console.error('Auth listener error:', err);
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            restoreCachedSessionIfOffline();
          }
          markReady();
        }
      );
    } catch (err) {
      window.clearTimeout(safetyTimer);
      console.error('Auth init error:', err);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        restoreCachedSessionIfOffline();
      }
      markReady();
    }

    return () => {
      window.clearTimeout(safetyTimer);
      if (unsub) unsub();
    };
  }, [resetWorkspaceMemory]);

  // Safe audit logger
  const logAudit = useCallback(
    async (action: string, entity: string, details: string, entityId?: string) => {
      if (!firebaseUser || !userAccount) return;
      try {
        const id = makeId('aud');
        const entry: AuditLog = {
          id,
          action: action.slice(0, 100),
          entity: entity.slice(0, 80),
          ...(entityId ? { entityId } : {}),
          details: details.slice(0, 990),
          userId: firebaseUser.uid,
          userName: userAccount.displayName || userAccount.email,
          userRole: realRole,
          timestamp: nowISO(),
        };
        await setDoc(doc(db, 'auditLogs', id), cleanForFirestore(entry));
        if (isRealAdmin) {
          setAuditLogs((prev) => [entry, ...prev]);
        }
      } catch {
        // Non-blocking audit logging
      }
    },
    [firebaseUser, userAccount, realRole, isRealAdmin]
  );

  // Automatic logout is permanently disabled: once signed in with Google,
  // the user stays signed in across offline/online restarts until explicit Sign Out.

  // Helper to fetch a bounded collection cleanly without wiping existing state on offline errors
  const fetchCol = useCallback(async <T,>(path: string, maxRows = 500): Promise<{ ok: boolean; data: T[] }> => {
    try {
      const snap = await getDocs(query(collection(db, path), limit(maxRows)));
      return { ok: true, data: snap.docs.map((d) => ({ ...(d.data() as object), id: d.id } as T)) };
    } catch (error) {
      console.warn(`Unable to load ${path}:`, error);
      return { ok: false, data: [] };
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!userAccount) return;
    setLoadingData(true);
    const canManager = ['super_admin', 'admin', 'manager'].includes(userAccount.role);
    const canAdmin = ['super_admin', 'admin'].includes(userAccount.role);

    try {
      const [
        settingsSnap,
        prodList,
        movList,
        custList,
        custPayList,
        saleList,
        servList,
        empList,
        noteList,
        notifList,
        suppList,
      ] = await Promise.all([
        getDoc(doc(db, 'settings', 'main')).catch(() => null),
        fetchCol<Product>('products', 500),
        fetchCol<StockMovement>('stockMovements', 600),
        fetchCol<Customer>('customers', 500),
        fetchCol<CustomerPayment>('customerPayments', 500),
        fetchCol<Sale>('sales', 500),
        fetchCol<ServiceJob>('services', 400),
        fetchCol<Employee>('employees', 200),
        fetchCol<NoteItem>('notes', 1000),
        fetchCol<NotificationItem>('notifications', 200),
        canManager || userAccount.role === 'inventory_staff'
          ? fetchCol<Supplier>('suppliers', 200)
          : Promise.resolve({ ok: true, data: [] as Supplier[] }),
      ]);

      if (settingsSnap && settingsSnap.exists()) {
        const s = settingsSnap.data() as Partial<GarageSettings>;
        setSettings({
          ...DEFAULT_SETTINGS,
          ...s,
          id: 'main',
          whatsappTemplates: { ...DEFAULT_WHATSAPP_TEMPLATES, ...(s.whatsappTemplates || {}) },
        });
      } else if (settingsSnap && !settingsSnap.exists() && typeof navigator !== 'undefined' && navigator.onLine) {
        setSettings(DEFAULT_SETTINGS);
      }

      if (prodList.ok) setProducts(prodList.data.sort((a, b) => (a.name || '').localeCompare(b.name || '')));
      if (movList.ok) setStockMovements(movList.data.sort((a, b) => b.date.localeCompare(a.date)));
      if (custList.ok) setCustomers(custList.data.sort((a, b) => (a.name || '').localeCompare(b.name || '')));
      if (custPayList.ok) setCustomerPayments(custPayList.data.sort((a, b) => b.date.localeCompare(a.date)));
      if (saleList.ok) setSales(saleList.data.sort((a, b) => b.date.localeCompare(a.date)));
      if (servList.ok) setServices(servList.data.sort((a, b) => b.date.localeCompare(a.date)));
      if (empList.ok) setEmployees(empList.data.sort((a, b) => (a.name || '').localeCompare(b.name || '')));
      if (noteList.ok) setNotes(noteList.data.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date)));
      if (notifList.ok) setPersistedNotifs(notifList.data.sort((a, b) => b.date.localeCompare(a.date)));
      if (suppList.ok) setSuppliers(suppList.data.sort((a, b) => (a.name || '').localeCompare(b.name || '')));

      if (canManager) {
        const [costList, snapList, purchList, suppPayList, expList, salList, attList] =
          await Promise.all([
            fetchCol<ProductCost>('productCosts', 500),
            fetchCol<SaleProfitSnapshot>('saleProfitSnapshots', 500),
            fetchCol<Purchase>('purchases', 500),
            fetchCol<SupplierPayment>('supplierPayments', 500),
            fetchCol<Expense>('expenses', 500),
            fetchCol<SalaryPayment>('salaries', 400),
            fetchCol<AttendanceRecord>('attendance', 600),
          ]);
        const costMap: Record<string, number> = {};
        if (costList.ok) {
          costList.data.forEach((c) => {
            costMap[c.productId || c.id] = Number(c.purchasePrice || 0);
          });
          setProductCosts(costMap);
        }

        const profitMap: Record<string, SaleProfitSnapshot> = {};
        if (snapList.ok) {
          snapList.data.forEach((s) => {
            profitMap[s.saleId || s.id] = s;
          });
          setSaleProfitSnapshots(profitMap);
        }
        if (purchList.ok) setPurchases(purchList.data.sort((a, b) => b.date.localeCompare(a.date)));
        if (suppPayList.ok) setSupplierPayments(suppPayList.data.sort((a, b) => b.date.localeCompare(a.date)));
        if (expList.ok) setExpenses(expList.data.sort((a, b) => b.date.localeCompare(a.date)));
        if (salList.ok) setSalaries(salList.data.sort((a, b) => b.date.localeCompare(a.date)));
        if (attList.ok) setAttendance(attList.data.sort((a, b) => b.date.localeCompare(a.date)));

        // Auto-backfill immutable profit snapshots for any Cashier sales lacking one
        const missingSnaps = saleList.ok && snapList.ok && costList.ok
          ? saleList.data.filter((s) => !profitMap[s.id])
          : [];
        if (missingSnaps.length > 0 && typeof navigator !== 'undefined' && navigator.onLine) {
          const batch = writeBatch(db);
          missingSnaps.slice(0, 40).forEach((s) => {
            const itemCosts = (s.items || []).map((it) => ({
              productId: it.productId,
              productName: it.productName,
              quantity: it.quantity,
              returnedQty: it.returnedQty || 0,
              unitCostAtSale: costMap[it.productId] || 0,
              unitSellPrice: it.unitPrice,
            }));
            const totalCogs = itemCosts.reduce((sum, ic) => sum + ic.quantity * ic.unitCostAtSale, 0);
            const refundedCogs = itemCosts.reduce(
              (sum, ic) => sum + (ic.returnedQty || 0) * ic.unitCostAtSale,
              0
            );
            const netProductRevenue = Math.max(0, s.subtotal - s.discountAmount - (s.refundedAmount || 0));
            const snapObj: SaleProfitSnapshot = {
              id: s.id,
              saleId: s.id,
              invoiceNumber: s.invoiceNumber,
              totalCogs,
              refundedCogs,
              netProductRevenue,
              grossProfit: netProductRevenue - (totalCogs - refundedCogs),
              serviceIncome: (s.serviceCharge || 0) + (s.additionalCharge || 0),
              itemCosts,
              date: s.date,
            };
            profitMap[s.id] = snapObj;
            batch.set(doc(db, 'saleProfitSnapshots', s.id), snapObj);
          });
          batch.commit().catch(() => {});
          setSaleProfitSnapshots({ ...profitMap });
        }
      } else {
        setProductCosts({});
        setSaleProfitSnapshots({});
        setPurchases([]);
        setSupplierPayments([]);
        setExpenses([]);
        setSalaries([]);
        setAttendance([]);
      }

      if (canAdmin) {
        if (getActiveWorkspacePrefix()) {
          const audList = await fetchCol<AuditLog>('auditLogs', 400);
          setUsers([userAccount]);
          setStaffInvites([]);
          if (audList.ok) setAuditLogs(audList.data.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
        } else {
          const [uList, invList, audList] = await Promise.all([
            fetchCol<UserAccount>('users', 100),
            fetchCol<StaffInvite>('staffInvites', 100),
            fetchCol<AuditLog>('auditLogs', 400),
          ]);
          if (uList.ok) setUsers(uList.data);
          if (invList.ok) setStaffInvites(invList.data);
          if (audList.ok) setAuditLogs(audList.data.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
        }
      }
    } finally {
      setLoadingData(false);
    }
  }, [userAccount, fetchCol]);

  const autoPurgeRanRef = useRef<string | null>(null);

  const purgeOldRecords = useCallback(
    async (manual = false): Promise<number> => {
      const canPurge = userAccount && ['super_admin', 'admin'].includes(userAccount.role);
      if (!canPurge) {
        if (manual) toast('পুরোনো হিসাব মুছে ফেলার অনুমতি শুধুমাত্র অ্যাডমিনের রয়েছে।', 'warning');
        return 0;
      }

      const toDelete: Array<{ col: string; id: string }> = [];
      const oldSales = sales.filter((x) => isOlderThanDays(x.date, 90));
      oldSales.forEach((x) => {
        toDelete.push({ col: 'sales', id: x.id });
        if (saleProfitSnapshots[x.id]) toDelete.push({ col: 'saleProfitSnapshots', id: x.id });
      });
      Object.values(saleProfitSnapshots)
        .filter((x) => isOlderThanDays(x.date, 90) && !oldSales.some((s) => s.id === x.saleId))
        .forEach((x) => toDelete.push({ col: 'saleProfitSnapshots', id: x.id || x.saleId }));

      const oldPurchases = purchases.filter((x) => isOlderThanDays(x.date, 90));
      oldPurchases.forEach((x) => toDelete.push({ col: 'purchases', id: x.id }));

      const oldServices = services.filter((x) => isOlderThanDays(x.date, 90));
      oldServices.forEach((x) => toDelete.push({ col: 'services', id: x.id }));

      const oldExpenses = expenses.filter((x) => isOlderThanDays(x.date, 90));
      oldExpenses.forEach((x) => toDelete.push({ col: 'expenses', id: x.id }));

      const oldCustPays = customerPayments.filter((x) => isOlderThanDays(x.date, 90));
      oldCustPays.forEach((x) => toDelete.push({ col: 'customerPayments', id: x.id }));

      const oldSuppPays = supplierPayments.filter((x) => isOlderThanDays(x.date, 90));
      oldSuppPays.forEach((x) => toDelete.push({ col: 'supplierPayments', id: x.id }));

      const oldMovs = stockMovements.filter((x) => isOlderThanDays(x.date, 90));
      oldMovs.forEach((x) => toDelete.push({ col: 'stockMovements', id: x.id }));

      const oldSalaries = salaries.filter((x) => isOlderThanDays(x.date, 90));
      oldSalaries.forEach((x) => toDelete.push({ col: 'salaries', id: x.id }));

      const oldAttendance = attendance.filter((x) => isOlderThanDays(x.date, 90));
      oldAttendance.forEach((x) => toDelete.push({ col: 'attendance', id: x.id }));

      const oldNotifs = persistedNotifs.filter((x) => isOlderThanDays(x.date, 90));
      oldNotifs.forEach((x) => toDelete.push({ col: 'notifications', id: x.id }));

      if (toDelete.length === 0) {
        if (manual) toast('৩ মাসের আগের কোনো পুরোনো হিসাব নেই। সবকিছু পরিষ্কার আছে!', 'info');
        return 0;
      }

      try {
        // Delete in chunks of 350 to respect Firestore batch limit (500)
        for (let i = 0; i < toDelete.length; i += 350) {
          const chunk = toDelete.slice(i, i + 350);
          const batch = writeBatch(db);
          chunk.forEach((item) => batch.delete(doc(db, item.col, item.id)));
          await batch.commit();
        }

        const deletedSaleIds = new Set(oldSales.map((x) => x.id));
        setSales((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setSaleProfitSnapshots((prev) => {
          const next = { ...prev };
          Object.keys(next).forEach((k) => {
            if (deletedSaleIds.has(k) || isOlderThanDays(next[k].date, 90)) delete next[k];
          });
          return next;
        });
        setPurchases((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setServices((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setExpenses((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setCustomerPayments((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setSupplierPayments((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setStockMovements((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setSalaries((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setAttendance((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));
        setPersistedNotifs((prev) => prev.filter((x) => !isOlderThanDays(x.date, 90)));

        await logAudit(
          'auto_purge_90d',
          'system',
          `Auto-removed ${toDelete.length} transaction records older than 90 days`
        );
        toast(`৩ মাসের আগের ${toDelete.length} টি পুরোনো হিসাব স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়েছে।`, 'info');
        return toDelete.length;
      } catch (err) {
        console.warn('Auto purge error:', err);
        if (manual) toast('পুরোনো হিসাব মুছে ফেলতে সমস্যা হয়েছে।', 'error');
        return 0;
      }
    },
    [
      userAccount,
      sales,
      saleProfitSnapshots,
      purchases,
      services,
      expenses,
      customerPayments,
      supplierPayments,
      stockMovements,
      salaries,
      attendance,
      persistedNotifs,
      logAudit,
      toast,
    ]
  );

  // Helper to delete every document in the given scoped collections in safe chunks of 350
  const deleteWorkspaceCollections = useCallback(
    async (colNames: string[], fallbackIds: Record<string, string[]>) => {
      const toDelete: Array<{ col: string; id: string }> = [];
      for (const col of colNames) {
        const seen = new Set<string>();
        try {
          const snap = await getDocs(collection(db, col));
          snap.docs.forEach((d) => {
            if (!seen.has(d.id)) {
              seen.add(d.id);
              toDelete.push({ col, id: d.id });
            }
          });
        } catch {
          // Offline fallback to in-memory IDs
        }
        (fallbackIds[col] || []).forEach((id) => {
          if (id && !seen.has(id)) {
            seen.add(id);
            toDelete.push({ col, id });
          }
        });
      }

      for (let i = 0; i < toDelete.length; i += 350) {
        const chunk = toDelete.slice(i, i + 350);
        const batch = writeBatch(db);
        chunk.forEach((item) => batch.delete(doc(db, item.col, item.id)));
        await batch.commit();
      }
      return toDelete.length;
    },
    []
  );

  const resetAccountsData = useCallback(async () => {
    if (!userAccount || !['super_admin', 'admin'].includes(userAccount.role)) {
      toast('রিসেট করার অনুমতি শুধুমাত্র অ্যাডমিনের রয়েছে।', 'warning');
      return;
    }

    const isPersonalWorkspace = Boolean(getActiveWorkspacePrefix());
    const accountingCols = [
      'sales',
      'saleProfitSnapshots',
      'purchases',
      'services',
      'expenses',
      'customerPayments',
      'supplierPayments',
      'stockMovements',
      'salaries',
      'attendance',
      'notifications',
      ...(isPersonalWorkspace ? ['auditLogs'] : []),
    ];

    const fallbackIds: Record<string, string[]> = {
      sales: sales.map((x) => x.id),
      saleProfitSnapshots: Object.keys(saleProfitSnapshots),
      purchases: purchases.map((x) => x.id),
      services: services.map((x) => x.id),
      expenses: expenses.map((x) => x.id),
      customerPayments: customerPayments.map((x) => x.id),
      supplierPayments: supplierPayments.map((x) => x.id),
      stockMovements: stockMovements.map((x) => x.id),
      salaries: salaries.map((x) => x.id),
      attendance: attendance.map((x) => x.id),
      notifications: persistedNotifs.map((x) => x.id),
      ...(isPersonalWorkspace ? { auditLogs: auditLogs.map((x) => x.id) } : {}),
    };

    try {
      await deleteWorkspaceCollections(accountingCols, fallbackIds);

      // Reset customer & supplier running balances to 0 while keeping their master profiles intact
      const ts = nowISO();
      const updates: Array<{ col: 'customers' | 'suppliers'; id: string; data: Record<string, unknown> }> = [];
      customers.forEach((c) => {
        updates.push({
          col: 'customers',
          id: c.id,
          data: {
            totalPurchase: 0,
            totalPaid: 0,
            totalDue: 0,
            totalDiscount: 0,
            loyaltyPoints: 0,
            updatedAt: ts,
          },
        });
      });
      suppliers.forEach((s) => {
        updates.push({
          col: 'suppliers',
          id: s.id,
          data: {
            totalPurchase: 0,
            totalPaid: 0,
            totalDue: 0,
            updatedAt: ts,
          },
        });
      });

      for (let i = 0; i < updates.length; i += 350) {
        const chunk = updates.slice(i, i + 350);
        const batch = writeBatch(db);
        chunk.forEach((u) => batch.update(doc(db, u.col, u.id), u.data));
        await batch.commit();
      }

      setSales([]);
      setSaleProfitSnapshots({});
      setPurchases([]);
      setServices([]);
      setExpenses([]);
      setCustomerPayments([]);
      setSupplierPayments([]);
      setStockMovements([]);
      setSalaries([]);
      setAttendance([]);
      setPersistedNotifs([]);
      if (isPersonalWorkspace) setAuditLogs([]);
      setCustomers((prev) =>
        prev.map((c) => ({
          ...c,
          totalPurchase: 0,
          totalPaid: 0,
          totalDue: 0,
          totalDiscount: 0,
          loyaltyPoints: 0,
          updatedAt: ts,
        }))
      );
      setSuppliers((prev) =>
        prev.map((s) => ({
          ...s,
          totalPurchase: 0,
          totalPaid: 0,
          totalDue: 0,
          updatedAt: ts,
        }))
      );
      setPosCart([]);

      logAudit('reset_accounts', 'system', 'Reset all accounting & transaction records (catalog & profiles kept)').catch(() => {});
      toast('সব হিসাব সফলভাবে রিসেট হয়েছে। পণ্য, কাস্টমার ও সেটিংস অক্ষুণ্ণ রয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'resetAccounts');
    }
  }, [
    userAccount,
    sales,
    saleProfitSnapshots,
    purchases,
    services,
    expenses,
    customerPayments,
    supplierPayments,
    stockMovements,
    salaries,
    attendance,
    persistedNotifs,
    auditLogs,
    customers,
    suppliers,
    deleteWorkspaceCollections,
    logAudit,
    toast,
  ]);

  const factoryResetData = useCallback(async () => {
    if (!userAccount || !['super_admin', 'admin'].includes(userAccount.role)) {
      toast('ফ্যাক্টরি রিসেট করার অনুমতি শুধুমাত্র অ্যাডমিনের রয়েছে।', 'warning');
      return;
    }

    const isPersonalWorkspace = Boolean(getActiveWorkspacePrefix());
    const allWorkspaceCols = [
      'products',
      'productCosts',
      'stockMovements',
      'suppliers',
      'supplierPayments',
      'purchases',
      'customers',
      'customerPayments',
      'sales',
      'saleProfitSnapshots',
      'services',
      'expenses',
      'employees',
      'salaries',
      'attendance',
      'notes',
      'notifications',
      ...(isPersonalWorkspace ? ['auditLogs'] : []),
    ];

    const fallbackIds: Record<string, string[]> = {
      products: products.map((x) => x.id),
      productCosts: Object.keys(productCosts),
      stockMovements: stockMovements.map((x) => x.id),
      suppliers: suppliers.map((x) => x.id),
      supplierPayments: supplierPayments.map((x) => x.id),
      purchases: purchases.map((x) => x.id),
      customers: customers.map((x) => x.id),
      customerPayments: customerPayments.map((x) => x.id),
      sales: sales.map((x) => x.id),
      saleProfitSnapshots: Object.keys(saleProfitSnapshots),
      services: services.map((x) => x.id),
      expenses: expenses.map((x) => x.id),
      employees: employees.map((x) => x.id),
      salaries: salaries.map((x) => x.id),
      attendance: attendance.map((x) => x.id),
      notes: notes.map((x) => x.id),
      notifications: persistedNotifs.map((x) => x.id),
      ...(isPersonalWorkspace ? { auditLogs: auditLogs.map((x) => x.id) } : {}),
    };

    try {
      await deleteWorkspaceCollections(allWorkspaceCols, fallbackIds);
      const freshSettings: GarageSettings = cleanForFirestore({
        ...DEFAULT_SETTINGS,
        id: 'main',
        email: userAccount.email || DEFAULT_SETTINGS.email,
      });
      await setDoc(doc(db, 'settings', 'main'), freshSettings);

      const keepUsers = users;
      const keepInvites = staffInvites;
      resetWorkspaceMemory();
      setSettings(freshSettings);
      if (!isPersonalWorkspace) {
        setUsers(keepUsers);
        setStaffInvites(keepInvites);
      } else {
        setUsers([userAccount]);
      }
      setPosCart([]);
      setTheme('light');
      setLang('bn');
      setActivePage('dashboard');

      toast('ফ্যাক্টরি রিসেট সম্পন্ন হয়েছে—সফটওয়্যারটি সম্পূর্ণ নতুন অবস্থায় ফিরে গেছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'factoryReset');
    }
  }, [
    userAccount,
    products,
    productCosts,
    stockMovements,
    suppliers,
    supplierPayments,
    purchases,
    customers,
    customerPayments,
    sales,
    saleProfitSnapshots,
    services,
    expenses,
    employees,
    salaries,
    attendance,
    notes,
    persistedNotifs,
    auditLogs,
    users,
    staffInvites,
    deleteWorkspaceCollections,
    resetWorkspaceMemory,
    toast,
  ]);

  useEffect(() => {
    if (userAccount) {
      refreshAll();
    }
  }, [userAccount, refreshAll]);

  // Automatic cloud sync when internet returns after working offline (zero data loss)
  const wasOfflineRef = useRef(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  useEffect(() => {
    const onOffline = () => {
      wasOfflineRef.current = true;
    };
    const onOnline = async () => {
      const hadPending = getPendingWriteCount() > 0;
      const wasOff = wasOfflineRef.current;
      wasOfflineRef.current = false;
      if (!userAccount) return;
      if (hadPending || wasOff) {
        await waitForCloudSync(12000);
        await refreshAll();
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [userAccount, refreshAll]);

  // Run automatic 90-day purge once per login session after initial data load
  useEffect(() => {
    if (!userAccount || loadingData) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!['super_admin', 'admin'].includes(userAccount.role)) return;
    const sessionKey = `${userAccount.uid}_${todayISO()}`;
    if (autoPurgeRanRef.current === sessionKey) return;
    const hasOld =
      sales.some((x) => isOlderThanDays(x.date, 90)) ||
      purchases.some((x) => isOlderThanDays(x.date, 90)) ||
      services.some((x) => isOlderThanDays(x.date, 90)) ||
      expenses.some((x) => isOlderThanDays(x.date, 90)) ||
      customerPayments.some((x) => isOlderThanDays(x.date, 90)) ||
      supplierPayments.some((x) => isOlderThanDays(x.date, 90)) ||
      stockMovements.some((x) => isOlderThanDays(x.date, 90)) ||
      salaries.some((x) => isOlderThanDays(x.date, 90)) ||
      attendance.some((x) => isOlderThanDays(x.date, 90)) ||
      persistedNotifs.some((x) => isOlderThanDays(x.date, 90));
    autoPurgeRanRef.current = sessionKey;
    if (hasOld) {
      purgeOldRecords(false);
    }
  }, [
    userAccount,
    loadingData,
    sales,
    purchases,
    services,
    expenses,
    customerPayments,
    supplierPayments,
    stockMovements,
    salaries,
    attendance,
    persistedNotifs,
    purgeOldRecords,
  ]);

  // Dynamic + Persisted Notifications
  const notifications = useMemo<NotificationItem[]>(() => {
    const readMap = new Map<string, boolean>();
    persistedNotifs.forEach((n) => readMap.set(n.id, n.read));
    const list: NotificationItem[] = [];

    if (settings.lowStockAlertEnabled) {
      products.forEach((p) => {
        if (p.currentStock <= 0) {
          const id = `dyn_oos_${p.id}`;
          list.push({
            id,
            title: `স্টক শেষ: ${p.name}`,
            message: `বর্তমান স্টক 0 ${p.unit}। অবিলম্বে রিস্টক করুন (সীমা: ${p.minStockLimit})।`,
            type: 'out_of_stock',
            read: readMap.get(id) ?? false,
            date: nowISO(),
            actionPage: 'stock',
            entityId: p.id,
            isDynamic: true,
          });
        } else if (p.currentStock <= p.minStockLimit) {
          const id = `dyn_low_${p.id}`;
          const need = Math.max((p.maxStockLimit || p.minStockLimit * 2) - p.currentStock, p.minStockLimit - p.currentStock);
          list.push({
            id,
            title: `কম স্টক: ${p.name}`,
            message: `বর্তমান স্টক ${p.currentStock} ${p.unit} (সীমা ${p.minStockLimit})। কমপক্ষে ${need} টি ক্রয় প্রয়োজন।`,
            type: 'low_stock',
            read: readMap.get(id) ?? false,
            date: nowISO(),
            actionPage: 'stock',
            entityId: p.id,
            isDynamic: true,
          });
        }
        if (p.expiryDate && isWithinDays(p.expiryDate, settings.expiryAlertDays || 30)) {
          const id = `dyn_exp_${p.id}`;
          list.push({
            id,
            title: `মেয়াদ সতর্কতা: ${p.name}`,
            message: `মেয়াদ শেষের তারিখ: ${p.expiryDate}`,
            type: 'expiry',
            read: readMap.get(id) ?? false,
            date: nowISO(),
            actionPage: 'products',
            entityId: p.id,
            isDynamic: true,
          });
        }
      });
    }

    customers.forEach((c) => {
      if (c.totalDue > 0) {
        const id = `dyn_cdue_${c.id}`;
        list.push({
          id,
          title: `কাস্টমার বকেয়া: ${c.name}`,
          message: `মোট বকেয়া ৳${c.totalDue} · ফোন: ${c.phone}`,
          type: 'customer_due',
          read: readMap.get(id) ?? false,
          date: c.updatedAt || nowISO(),
          actionPage: 'dues',
          entityId: c.id,
          isDynamic: true,
        });
      }
    });

    if (permissions.managePurchases) {
      suppliers.forEach((s) => {
        if (s.totalDue > 0) {
          const id = `dyn_sdue_${s.id}`;
          list.push({
            id,
            title: `সাপ্লায়ার বকেয়া: ${s.name}`,
            message: `সাপ্লায়ারকে বকেয়া ৳${s.totalDue} · ফোন: ${s.phone}`,
            type: 'supplier_due',
            read: readMap.get(id) ?? false,
            date: s.updatedAt || nowISO(),
            actionPage: 'purchases',
            entityId: s.id,
            isDynamic: true,
          });
        }
      });
    }

    if (permissions.manageEmployees) {
      employees.forEach((e) => {
        if (e.salaryDue > 0) {
          const id = `dyn_sal_${e.id}`;
          list.push({
            id,
            title: `বেতন বকেয়া: ${e.name}`,
            message: `বকেয়া বেতন ৳${e.salaryDue} (${e.designation})`,
            type: 'salary_due',
            read: readMap.get(id) ?? false,
            date: nowISO(),
            actionPage: 'employees',
            entityId: e.id,
            isDynamic: true,
          });
        }
      });
    }

    services.forEach((s) => {
      if (s.status === 'Completed') {
        const id = `dyn_srv_${s.id}`;
        list.push({
          id,
          title: `ডেলিভারির জন্য প্রস্তুত: ${s.jobCardNumber}`,
          message: `${s.customerName} · ${s.bikeBrand} ${s.bikeModel}`,
          type: 'service',
          read: readMap.get(id) ?? false,
          date: s.date,
          actionPage: 'services',
          entityId: s.id,
          isDynamic: true,
        });
      }
    });

    // Today's summary notification
    const todaySalesAmt = sales
      .filter((s) => isSameDay(s.date))
      .reduce((sum, s) => sum + s.grandTotal - (s.refundedAmount || 0), 0);
    if (todaySalesAmt > 0) {
      const id = `dyn_sum_${todayISO()}`;
      list.push({
        id,
        title: `আজকের বিক্রয় সারাংশ (${todayISO()})`,
        message: `আজ মোট বিক্রয় হয়েছে ৳${todaySalesAmt}।`,
        type: 'summary',
        read: readMap.get(id) ?? false,
        date: nowISO(),
        actionPage: 'dashboard',
        isDynamic: true,
      });
    }

    // Backup reminder
    const daysSinceBackup = settings.lastBackupAt
      ? (Date.now() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24)
      : 999;
    if (permissions.manageBackup && daysSinceBackup > 7) {
      const id = `dyn_backup_${todayISO()}`;
      list.push({
        id,
        title: 'ব্যাকআপ রিমাইন্ডার',
        message: 'গত ৭ দিনে কোনো সম্পূর্ণ ব্যাকআপ নেওয়া হয়নি। নিরাপদ থাকতে এখনই ZIP ব্যাকআপ নিন।',
        type: 'backup',
        read: readMap.get(id) ?? false,
        date: nowISO(),
        actionPage: 'backup',
        isDynamic: true,
      });
    }

    // Persisted non-dynamic notifications
    persistedNotifs
      .filter((n) => !n.id.startsWith('dyn_'))
      .forEach((n) => list.push(n));

    return list;
  }, [
    products,
    customers,
    suppliers,
    employees,
    services,
    sales,
    persistedNotifs,
    settings.lowStockAlertEnabled,
    settings.expiryAlertDays,
    settings.lastBackupAt,
    permissions.managePurchases,
    permissions.manageEmployees,
    permissions.manageBackup,
  ]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Auth actions (strictly real Google Sign-In — zero bypass; first login requires internet)
  const handleLogin = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoginError('প্রথমবার লগইন করার জন্য ইন্টারনেট সংযোগ প্রয়োজন। নেট চালু করে আবার চেষ্টা করুন।');
      return;
    }
    if (isPopupAuthBlocked) {
      setLoginError(
        'Google নিরাপত্তা নীতির কারণে সাধারণ WebView APK বা ফাইল ভিউয়ারের ভেতরে Google সাইন-ইন অনুমোদিত নয়। অনুগ্রহ করে পাবলিশ করা HTTPS লিংকটি ফোনের Chrome ব্রাউজারে খুলে Google দিয়ে সাইন-ইন করুন।'
      );
      return;
    }
    setLoginLoading(true);
    setLoginError(null);
    setUnauthorizedDomainHost(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      if (msg.includes('popup-closed')) {
        setLoginError('লগইন উইন্ডো বন্ধ করা হয়েছে।');
      } else if (msg.includes('popup-blocked')) {
        setLoginError('ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।');
      } else if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomainHost(host || 'this-domain');
        setLoginError(
          `এই ডোমেইনটি (${host || 'বর্তমান সাইট'}) Firebase-এ এখনো অনুমোদিত নয়। নিচের বাটন থেকে ডোমেইনটি কপি করে Firebase Console → Authentication → Settings → Authorized domains-এ যোগ করুন।`
        );
      } else if (
        msg.includes('operation-not-supported-in-this-environment') ||
        msg.includes('disallowed-useragent') ||
        msg.includes('web-storage-unsupported')
      ) {
        setLoginError(
          'এই পরিবেশে Google সাইন-ইন চালু করা যায় না। অনুগ্রহ করে ফোনের Chrome ব্রাউজার থেকে পাবলিশ করা HTTPS লিংকটি খুলুন।'
        );
      } else if (msg.includes('network-request-failed')) {
        setLoginError('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। নেট চালু করে আবার চেষ্টা করুন।');
      } else {
        setLoginError('Google সাইন-ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    clearVerifiedSession();
    setActiveWorkspacePrefix('');
    resetWorkspaceMemory();
    setPendingAccessEmail(null);
    setLoginError(null);
    setUnauthorizedDomainHost(null);
    setUserAccount(null);
    setPreviewRole(null);
    try {
      await logoutUser();
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // === MUTATIONS ===

  const saveSettings = async (next: Partial<GarageSettings>) => {
    const merged: GarageSettings = cleanForFirestore({ ...settings, ...next, id: 'main' });
    try {
      await setDoc(doc(db, 'settings', 'main'), merged, { merge: true });
      setSettings(merged);
      if (next.theme) setTheme(next.theme);
      if (next.language) setLang(next.language);
      await logAudit('update', 'settings', 'Updated garage settings', 'main');
      toast('সেটিংস সংরক্ষিত হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/main');
    }
  };

  const saveProduct = async (product: Omit<Product, 'id'> & { id?: string }, purchasePrice?: number): Promise<string> => {
    const isEdit = Boolean(product.id);
    const id = product.id || makeId('prd');
    const clean: Product = {
      ...product,
      id,
      code: product.code || makeDocNumber('PRD'),
      sku: product.sku || product.code || id.slice(-6).toUpperCase(),
      barcode: product.barcode || String(Date.now()).slice(-10),
      qrCode: product.qrCode || `AMGMS:${product.code || id}`,
      sellingPrice: Number(product.sellingPrice) || 0,
      wholesalePrice: Number(product.wholesalePrice) || Number(product.sellingPrice) || 0,
      currentStock: Number(product.currentStock) || 0,
      minStockLimit: Number(product.minStockLimit) || 0,
      maxStockLimit: Number(product.maxStockLimit) || Math.max(Number(product.minStockLimit) * 3, 20),
      entryDate: product.entryDate || todayISO(),
      updatedAt: nowISO(),
      createdAt: product.createdAt || nowISO(),
    };
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'products', id), cleanForFirestore(clean), { merge: true });

      if (typeof purchasePrice === 'number' && ['super_admin', 'admin', 'manager'].includes(realRole)) {
        const costDoc: ProductCost = {
          id,
          productId: id,
          purchasePrice: Math.max(0, Number(purchasePrice) || 0),
          updatedBy: firebaseUser?.uid || '',
          updatedAt: nowISO(),
        };
        batch.set(doc(db, 'productCosts', id), cleanForFirestore(costDoc), { merge: true });
      }

      let initialMov: StockMovement | null = null;
      if (!isEdit && clean.currentStock > 0) {
        const movId = makeId('mov');
        initialMov = {
          id: movId,
          productId: id,
          productName: clean.name,
          type: 'manual',
          quantityChange: clean.currentStock,
          previousStock: 0,
          newStock: clean.currentStock,
          reason: 'প্রাথমিক স্টক এন্ট্রি',
          unitCost: typeof purchasePrice === 'number' ? Number(purchasePrice) || 0 : 0,
          lossAmount: 0,
          date: nowISO(),
          createdBy: firebaseUser?.uid || '',
          createdByName: userAccount?.displayName || '',
        };
        batch.set(doc(db, 'stockMovements', movId), cleanForFirestore(initialMov));
      }

      await batch.commit();
      setProducts((prev) =>
        isEdit
          ? prev.map((p) => (p.id === id ? clean : p))
          : [...prev, clean].sort((a, b) => a.name.localeCompare(b.name))
      );
      if (initialMov) {
        setStockMovements((prev) => [initialMov!, ...prev]);
      }
      if (typeof purchasePrice === 'number' && ['super_admin', 'admin', 'manager'].includes(realRole)) {
        setProductCosts((prev) => ({ ...prev, [id]: Math.max(0, Number(purchasePrice) || 0) }));
      }
      await logAudit(isEdit ? 'update' : 'create', 'product', `${clean.name} (SKU: ${clean.sku})`, id);
      toast(isEdit ? 'পণ্য আপডেট হয়েছে।' : 'নতুন পণ্য যোগ হয়েছে।', 'success');
      return id;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
      throw error;
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'products', id));
      if (isRealAdmin) batch.delete(doc(db, 'productCosts', id));
      await batch.commit();
      const target = products.find((p) => p.id === id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      await logAudit('delete', 'product', `Deleted ${target?.name || id}`, id);
      toast('পণ্য মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
    }
  };

  const adjustStock = async (input: {
    productId: string;
    quantityChange: number;
    type: StockMovementType;
    reason: string;
  }) => {
    const prod = products.find((p) => p.id === input.productId);
    if (!prod) throw new Error('পণ্য পাওয়া যায়নি');
    const prevStock = Number(prod.currentStock) || 0;
    const newStock = Math.max(0, prevStock + input.quantityChange);
    const unitCost = productCosts[prod.id] || 0;
    const isLoss = input.type === 'damaged' || input.type === 'lost';
    const lossAmount = isLoss ? Math.abs(input.quantityChange) * unitCost : 0;

    const movId = makeId('mov');
    const mov: StockMovement = {
      id: movId,
      productId: prod.id,
      productName: prod.name,
      type: input.type,
      quantityChange: newStock - prevStock,
      previousStock: prevStock,
      newStock,
      reason: input.reason.trim(),
      unitCost,
      lossAmount,
      date: nowISO(),
      createdBy: firebaseUser?.uid || '',
      createdByName: userAccount?.displayName || '',
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'products', prod.id), { currentStock: newStock, updatedAt: nowISO() });
      batch.set(doc(db, 'stockMovements', movId), cleanForFirestore(mov));
      await batch.commit();
      setProducts((prev) => prev.map((p) => (p.id === prod.id ? { ...p, currentStock: newStock } : p)));
      setStockMovements((prev) => [mov, ...prev]);
      await logAudit('stock_adjust', 'product', `${prod.name}: ${prevStock} -> ${newStock} (${input.reason})`, prod.id);
      toast('স্টক সফলভাবে আপডেট হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${prod.id}`);
    }
  };

  const saveSupplier = async (s: Omit<Supplier, 'id'> & { id?: string }): Promise<string> => {
    const isEdit = Boolean(s.id);
    const id = s.id || makeId('sup');
    const clean: Supplier = {
      ...s,
      id,
      totalPurchase: Number(s.totalPurchase) || 0,
      totalPaid: Number(s.totalPaid) || 0,
      totalDue: Number(s.totalDue) || 0,
      createdAt: s.createdAt || nowISO(),
      updatedAt: nowISO(),
    };
    try {
      await setDoc(doc(db, 'suppliers', id), cleanForFirestore(clean), { merge: true });
      setSuppliers((prev) =>
        isEdit
          ? prev.map((x) => (x.id === id ? clean : x))
          : [...prev, clean].sort((a, b) => a.name.localeCompare(b.name))
      );
      await logAudit(isEdit ? 'update' : 'create', 'supplier', clean.name, id);
      toast(isEdit ? 'সাপ্লায়ার আপডেট হয়েছে।' : 'নতুন সাপ্লায়ার যোগ হয়েছে।', 'success');
      return id;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `suppliers/${id}`);
    }
  };

  const deleteSupplier = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'suppliers', id));
      setSuppliers((prev) => prev.filter((x) => x.id !== id));
      await logAudit('delete', 'supplier', `Deleted supplier ${id}`, id);
      toast('সাপ্লায়ার মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `suppliers/${id}`);
    }
  };

  const recordPurchase = async (input: Omit<Purchase, 'id'>): Promise<Purchase> => {
    const id = makeId('pur');
    const safeItems = (Array.isArray(input.items) ? input.items : []).map((it) => ({
      productId: String(it.productId || ''),
      productName: String(it.productName || 'পণ্য').slice(0, 160),
      sku: it.sku ? String(it.sku) : '',
      quantity: Math.max(1, Number(it.quantity) || 1),
      rate: Math.max(0, Number(it.rate) || 0),
      total: Math.max(0, Number(it.total) || (Math.max(1, Number(it.quantity) || 1) * Math.max(0, Number(it.rate) || 0))),
    }));
    const purchase: Purchase = cleanForFirestore({
      ...input,
      id,
      invoiceNumber: (input.invoiceNumber || makeDocNumber('PUR')).slice(0, 64),
      supplierId: String(input.supplierId || ''),
      supplierName: String(input.supplierName || 'Supplier').slice(0, 160),
      supplierPhone: input.supplierPhone ? String(input.supplierPhone) : '',
      supplierAddress: input.supplierAddress ? String(input.supplierAddress) : '',
      items: safeItems,
      subtotal: Math.max(0, Number(input.subtotal) || 0),
      discount: Math.max(0, Number(input.discount) || 0),
      transportCost: Math.max(0, Number(input.transportCost) || 0),
      otherExpenses: Math.max(0, Number(input.otherExpenses) || 0),
      grandTotal: Math.max(0, Number(input.grandTotal) || 0),
      paidAmount: Math.max(0, Number(input.paidAmount) || 0),
      dueAmount: Math.max(0, Number(input.dueAmount) || 0),
      date: (input.date || nowISO()).slice(0, 40),
      note: input.note ? String(input.note) : '',
      createdBy: firebaseUser?.uid || '',
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'purchases', id), purchase);

      const newProducts = [...products];
      const newCosts = { ...productCosts };
      const newMovs: StockMovement[] = [];
      const ts = nowISO();

      for (const item of purchase.items) {
        const idx = newProducts.findIndex((p) => p.id === item.productId);
        if (idx >= 0) {
          const prevStock = Number(newProducts[idx].currentStock) || 0;
          const qty = Math.max(1, Number(item.quantity) || 0);
          const rate = Math.max(0, Number(item.rate) || 0);
          const nextStock = prevStock + qty;
          newProducts[idx] = { ...newProducts[idx], currentStock: nextStock, updatedAt: ts };
          batch.update(doc(db, 'products', item.productId), {
            currentStock: nextStock,
            updatedAt: ts,
          });
          batch.set(
            doc(db, 'productCosts', item.productId),
            cleanForFirestore({
              id: item.productId,
              productId: item.productId,
              purchasePrice: rate,
              updatedBy: firebaseUser?.uid || '',
              updatedAt: ts,
            }),
            { merge: true }
          );
          newCosts[item.productId] = rate;

          const movId = makeId('mov');
          const mov: StockMovement = cleanForFirestore({
            id: movId,
            productId: item.productId,
            productName: item.productName.slice(0, 160),
            type: 'purchase',
            quantityChange: qty,
            previousStock: prevStock,
            newStock: nextStock,
            reason: `ক্রয় ইনভয়েস ${purchase.invoiceNumber}`.slice(0, 300),
            referenceId: id,
            unitCost: rate,
            lossAmount: 0,
            date: purchase.date,
            createdBy: firebaseUser?.uid || '',
            createdByName: userAccount?.displayName || '',
          });
          batch.set(doc(db, 'stockMovements', movId), mov);
          newMovs.push(mov);
        }
      }

      const sup = suppliers.find((s) => s.id === purchase.supplierId);
      let nextSup: Supplier | null = null;
      if (sup) {
        nextSup = cleanForFirestore({
          ...sup,
          totalPurchase: (Number(sup.totalPurchase) || 0) + purchase.grandTotal,
          totalPaid: (Number(sup.totalPaid) || 0) + purchase.paidAmount,
          totalDue: Math.max(0, (Number(sup.totalDue) || 0) + purchase.dueAmount),
          updatedAt: ts,
        });
        batch.set(doc(db, 'suppliers', sup.id), nextSup, { merge: true });
      }

      await batch.commit();
      setPurchases((prev) => [purchase, ...prev]);
      setProducts(newProducts);
      setProductCosts(newCosts);
      setStockMovements((prev) => [...newMovs, ...prev]);
      if (nextSup) {
        setSuppliers((prev) => prev.map((x) => (x.id === nextSup!.id ? nextSup! : x)));
      }
      await logAudit('create', 'purchase', `${purchase.invoiceNumber} · ${purchase.supplierName} · ৳${purchase.grandTotal}`, id);
      toast('ক্রয় সম্পন্ন হয়েছে এবং স্টক স্বয়ংক্রিয়ভাবে বৃদ্ধি পেয়েছে।', 'success');
      return purchase;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `purchases/${id}`);
    }
  };

  const recordSupplierPayment = async (input: {
    supplierId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    date: string;
    note?: string;
  }) => {
    const sup = suppliers.find((s) => s.id === input.supplierId);
    if (!sup) throw new Error('সাপ্লায়ার পাওয়া যায়নি');
    const prevDue = sup.totalDue || 0;
    const remDue = Math.max(0, prevDue - input.amount);
    const id = makeId('spay');
    const payment: SupplierPayment = {
      id,
      supplierId: sup.id,
      supplierName: sup.name,
      previousDue: prevDue,
      amount: input.amount,
      remainingDue: remDue,
      paymentMethod: input.paymentMethod,
      date: input.date,
      note: input.note || '',
      createdBy: firebaseUser?.uid || '',
    };
    const nextSup: Supplier = {
      ...sup,
      totalPaid: (sup.totalPaid || 0) + input.amount,
      totalDue: remDue,
      updatedAt: nowISO(),
    };
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'supplierPayments', id), cleanForFirestore(payment));
      batch.set(doc(db, 'suppliers', sup.id), cleanForFirestore(nextSup), { merge: true });
      await batch.commit();
      setSupplierPayments((prev) => [payment, ...prev]);
      setSuppliers((prev) => prev.map((x) => (x.id === sup.id ? nextSup : x)));
      await logAudit('payment', 'supplier', `${sup.name} paid ৳${input.amount}`, id);
      toast('সাপ্লায়ার পেমেন্ট সংরক্ষিত হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `supplierPayments/${id}`);
    }
  };

  const saveCustomer = async (c: Omit<Customer, 'id'> & { id?: string }): Promise<string> => {
    const isEdit = Boolean(c.id);
    const id = c.id || makeId('cus');
    const clean: Customer = {
      ...c,
      id,
      code: c.code || makeDocNumber('CUS'),
      totalPurchase: Number(c.totalPurchase) || 0,
      totalPaid: Number(c.totalPaid) || 0,
      totalDue: Number(c.totalDue) || 0,
      totalDiscount: Number(c.totalDiscount) || 0,
      loyaltyPoints: Number(c.loyaltyPoints) || 0,
      createdAt: c.createdAt || nowISO(),
      updatedAt: nowISO(),
    };
    try {
      await setDoc(doc(db, 'customers', id), cleanForFirestore(clean), { merge: true });
      const nextList = isEdit
        ? customersRef.current.map((x) => (x.id === id ? clean : x))
        : [...customersRef.current, clean].sort((a, b) => a.name.localeCompare(b.name));
      customersRef.current = nextList;
      setCustomers(nextList);
      await logAudit(isEdit ? 'update' : 'create', 'customer', `${clean.name} (${clean.phone})`, id);
      toast(isEdit ? 'কাস্টমার তথ্য আপডেট হয়েছে।' : 'নতুন কাস্টমার যোগ হয়েছে।', 'success');
      return id;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `customers/${id}`);
    }
  };

  const deleteCustomer = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'customers', id));
      setCustomers((prev) => prev.filter((x) => x.id !== id));
      await logAudit('delete', 'customer', `Deleted customer ${id}`, id);
      toast('কাস্টমার মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `customers/${id}`);
    }
  };

  const recordSale = async (input: Omit<Sale, 'id'>): Promise<Sale> => {
    const id = makeId('sal');
    const safeItems = (Array.isArray(input.items) ? input.items : []).map((it) =>
      cleanForFirestore({
        productId: String(it.productId || ''),
        productName: String(it.productName || 'পণ্য').slice(0, 160),
        photo: it.photo ? String(it.photo) : '',
        sku: it.sku ? String(it.sku) : '',
        quantity: Math.max(1, Number(it.quantity) || 1),
        returnedQty: Number(it.returnedQty) || 0,
        originalPrice: it.originalPrice !== undefined ? Math.max(0, Number(it.originalPrice) || 0) : undefined,
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
        discountType: it.discountType || 'none',
        discountValue: Math.max(0, Number(it.discountValue) || 0),
        discountAmount: Math.max(0, Number(it.discountAmount) || 0),
        total: Math.max(0, Number(it.total) || 0),
        warranty: it.warranty ? String(it.warranty) : '',
      })
    );

    const sale: Sale = cleanForFirestore({
      ...input,
      id,
      invoiceNumber: (input.invoiceNumber || makeDocNumber('INV')).slice(0, 64),
      customerName: String(input.customerName || 'Walk-in Customer').slice(0, 160),
      customerPhone: input.customerPhone ? String(input.customerPhone) : '',
      customerWhatsapp: input.customerWhatsapp ? String(input.customerWhatsapp) : '',
      customerAddress: input.customerAddress ? String(input.customerAddress) : '',
      items: safeItems,
      subtotal: Math.max(0, Number(input.subtotal) || 0),
      discountValue: Math.max(0, Number(input.discountValue) || 0),
      discountAmount: Math.max(0, Number(input.discountAmount) || 0),
      serviceCharge: Math.max(0, Number(input.serviceCharge) || 0),
      additionalCharge: Math.max(0, Number(input.additionalCharge) || 0),
      grandTotal: Math.max(0, Number(input.grandTotal) || 0),
      paidAmount: Math.max(0, Number(input.paidAmount) || 0),
      dueAmount: Math.max(0, Number(input.dueAmount) || 0),
      refundedAmount: 0,
      status: 'completed',
      paymentMethod: input.paymentMethod || 'Cash',
      date: (input.date || nowISO()).slice(0, 40),
      note: input.note ? String(input.note) : '',
      createdBy: firebaseUser?.uid || '',
      createdByName: userAccount?.displayName || '',
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'sales', id), sale);

      const newProducts = [...products];
      const newMovs: StockMovement[] = [];
      const ts = nowISO();

      for (const item of sale.items) {
        const idx = newProducts.findIndex((p) => p.id === item.productId);
        if (idx >= 0) {
          const prevStock = Number(newProducts[idx].currentStock) || 0;
          const qty = Math.max(1, Number(item.quantity) || 0);
          const nextStock = Math.max(0, prevStock - qty);
          newProducts[idx] = { ...newProducts[idx], currentStock: nextStock, updatedAt: ts };
          batch.update(doc(db, 'products', item.productId), {
            currentStock: nextStock,
            updatedAt: ts,
          });
          const movId = makeId('mov');
          const mov: StockMovement = cleanForFirestore({
            id: movId,
            productId: item.productId,
            productName: item.productName.slice(0, 160),
            type: 'sale',
            quantityChange: -qty,
            previousStock: prevStock,
            newStock: nextStock,
            reason: `বিক্রয় ইনভয়েস ${sale.invoiceNumber}`.slice(0, 300),
            referenceId: id,
            unitCost: Number(productCosts[item.productId]) || 0,
            lossAmount: 0,
            date: sale.date,
            createdBy: firebaseUser?.uid || '',
            createdByName: userAccount?.displayName || '',
          });
          batch.set(doc(db, 'stockMovements', movId), mov);
          newMovs.push(mov);
        }
      }

      // Lock immutable historical cost price snapshot when Manager/Admin sells
      let newSnap: SaleProfitSnapshot | null = null;
      if (['super_admin', 'admin', 'manager'].includes(realRole)) {
        const itemCosts = sale.items.map((it) => {
          const qty = Math.max(1, Number(it.quantity) || 1);
          return {
            productId: it.productId,
            productName: it.productName,
            quantity: qty,
            returnedQty: 0,
            unitCostAtSale: Number(productCosts[it.productId]) || 0,
            unitSellPrice: qty > 0 ? Math.max(0, Number(it.total) || 0) / qty : Number(it.unitPrice) || 0,
          };
        });
        const totalCogs = itemCosts.reduce((sum, ic) => sum + ic.quantity * ic.unitCostAtSale, 0);
        const rawServiceIncome = (sale.serviceCharge || 0) + (sale.additionalCharge || 0);
        const isServiceOnly = sale.items.length === 0 && sale.subtotal <= 0;
        const netProductRevenue = isServiceOnly ? 0 : Math.max(0, sale.subtotal - sale.discountAmount);
        const serviceIncome = isServiceOnly
          ? Math.max(0, rawServiceIncome - sale.discountAmount)
          : rawServiceIncome;
        newSnap = cleanForFirestore({
          id,
          saleId: id,
          invoiceNumber: sale.invoiceNumber,
          totalCogs,
          refundedCogs: 0,
          netProductRevenue,
          grossProfit: netProductRevenue - totalCogs,
          serviceIncome,
          itemCosts,
          date: sale.date,
        });
        batch.set(doc(db, 'saleProfitSnapshots', id), newSnap);
      }

      // Update customer ledger + loyalty points (1 point per ৳100 paid)
      let nextCust: Customer | null = null;
      if (sale.customerId) {
        const cust = customersRef.current.find((c) => c.id === sale.customerId);
        if (cust) {
          const earnedPoints = Math.floor(sale.paidAmount / 100);
          nextCust = cleanForFirestore({
            ...cust,
            totalPurchase: (Number(cust.totalPurchase) || 0) + sale.grandTotal,
            totalPaid: (Number(cust.totalPaid) || 0) + sale.paidAmount,
            totalDue: Math.max(0, (Number(cust.totalDue) || 0) + sale.dueAmount),
            totalDiscount: (Number(cust.totalDiscount) || 0) + sale.discountAmount,
            loyaltyPoints: (Number(cust.loyaltyPoints) || 0) + earnedPoints,
            updatedAt: ts,
          });
          batch.set(doc(db, 'customers', cust.id), nextCust, { merge: true });
        }
      }

      await batch.commit();
      setSales((prev) => [sale, ...prev]);
      setProducts(newProducts);
      setStockMovements((prev) => [...newMovs, ...prev]);
      if (newSnap) {
        setSaleProfitSnapshots((prev) => ({ ...prev, [id]: newSnap! }));
      }
      if (nextCust) {
        setCustomers((prev) => prev.map((x) => (x.id === nextCust!.id ? nextCust! : x)));
      }
      await logAudit('create', 'sale', `${sale.invoiceNumber} · ${sale.customerName} · ৳${sale.grandTotal}`, id);
      toast(
        sale.items.length === 0
          ? 'সার্ভিস বিল সম্পন্ন হয়েছে।'
          : 'বিক্রয় সম্পন্ন হয়েছে ও স্টক কমেছে।',
        'success'
      );
      return sale;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `sales/${id}`);
    }
  };

  const refundSale = async (input: {
    sale: Sale;
    returns: Array<{ productId: string; qty: number }>;
    reason: string;
    customRefundAmount?: number;
  }) => {
    const { sale, returns, reason, customRefundAmount } = input;
    const validReturns = returns.filter((r) => Number(r.qty) > 0);
    if (validReturns.length === 0) return;

    const batch = writeBatch(db);
    const ts = nowISO();
    const invDiscRatio = sale.subtotal > 0 ? (Number(sale.discountAmount) || 0) / sale.subtotal : 0;
    let autoRefund = 0;
    const returnItemsLog: SaleReturnRecord['items'] = [];
    const actualReturnQtyMap = new Map<string, number>();

    const updatedItems = sale.items.map((item) => {
      const r = validReturns.find((x) => x.productId === item.productId);
      if (!r) return item;
      const already = Number(item.returnedQty) || 0;
      const maxReturn = Math.max(0, Number(item.quantity) - already);
      const actual = Math.min(Math.floor(Number(r.qty) || 0), maxReturn);
      if (actual <= 0) return item;

      // Use item's net total (respecting item-level discount) then apply invoice-level discount ratio
      const itemNetUnit =
        item.quantity > 0 && Number.isFinite(Number(item.total))
          ? (Number(item.total) / item.quantity) * (1 - invDiscRatio)
          : (Number(item.unitPrice) || 0) * (1 - invDiscRatio);
      const lineAuto = Math.max(0, Math.round(itemNetUnit * actual));
      autoRefund += lineAuto;
      actualReturnQtyMap.set(item.productId, actual);
      returnItemsLog.push({
        productId: item.productId,
        productName: item.productName,
        qty: actual,
        autoAmount: lineAuto,
      });
      return { ...item, returnedQty: already + actual };
    });

    if (returnItemsLog.length === 0) return;

    const maxRefundAllowed = Math.max(0, (Number(sale.grandTotal) || 0) - (Number(sale.refundedAmount) || 0));
    const hasCustom =
      typeof customRefundAmount === 'number' && Number.isFinite(customRefundAmount) && customRefundAmount >= 0;
    const chosenRefund = hasCustom ? Math.round(customRefundAmount!) : autoRefund;
    const actualRefund = Math.min(maxRefundAllowed, Math.max(0, chosenRefund));
    const isCustomAmount = hasCustom && actualRefund !== autoRefund;

    // Smart settlement: reduce due on this bill first, then customer's OTHER open dues (sales/services), then cash refund
    const cust = sale.customerId
      ? customersRef.current.find((c) => c.id === sale.customerId)
      : undefined;
    const prevDue = Math.max(0, Number(sale.dueAmount) || 0);
    const prevPaid = Math.max(0, Number(sale.paidAmount) || 0);
    const custPrevDue = cust ? Math.max(0, Number(cust.totalDue) || 0) : prevDue;

    const saleDueReduced = Math.min(prevDue, actualRefund);
    const salePaidReduced = Math.min(prevPaid, Math.max(0, actualRefund - saleDueReduced));
    const otherCustDueAvailable = cust ? Math.max(0, custPrevDue - saleDueReduced) : 0;
    const otherDueReduced = cust ? Math.min(otherCustDueAvailable, salePaidReduced) : 0;

    const dueReduced = saleDueReduced + otherDueReduced;
    const cashRefunded = Math.max(0, salePaidReduced - otherDueReduced);
    const nextDue = Math.max(0, prevDue - saleDueReduced);
    const nextPaid = Math.max(0, prevPaid - salePaidReduced);
    const newRefundedTotal = Math.min(
      Number(sale.grandTotal) || 0,
      (Number(sale.refundedAmount) || 0) + actualRefund
    );
    const allReturned = updatedItems.every((i) => (Number(i.returnedQty) || 0) >= Number(i.quantity));

    const returnRecord: SaleReturnRecord = cleanForFirestore({
      id: makeId('ret'),
      date: ts,
      items: returnItemsLog,
      autoRefundAmount: autoRefund,
      actualRefundAmount: actualRefund,
      isCustomAmount,
      dueReduced,
      cashRefunded,
      reason: (reason || 'কাস্টমার পণ্য ফেরত').slice(0, 240),
      createdByName: userAccount?.displayName || '',
    });

    const updatedSale: Sale = cleanForFirestore({
      ...sale,
      items: updatedItems,
      paidAmount: nextPaid,
      dueAmount: nextDue,
      refundedAmount: newRefundedTotal,
      returnHistory: [...(sale.returnHistory || []), returnRecord],
      status: allReturned ? 'refunded' : 'partial_refund',
    });
    batch.set(doc(db, 'sales', sale.id), updatedSale, { merge: true });

    const newProducts = [...products];
    const newMovs: StockMovement[] = [];
    for (const [productId, actualQty] of actualReturnQtyMap.entries()) {
      const idx = newProducts.findIndex((p) => p.id === productId);
      if (idx >= 0) {
        const prevStock = Number(newProducts[idx].currentStock) || 0;
        const nextStock = prevStock + actualQty;
        newProducts[idx] = { ...newProducts[idx], currentStock: nextStock, updatedAt: ts };
        batch.update(doc(db, 'products', productId), { currentStock: nextStock, updatedAt: ts });
        const movId = makeId('mov');
        const mov: StockMovement = cleanForFirestore({
          id: movId,
          productId,
          productName: newProducts[idx].name,
          type: 'refund',
          quantityChange: actualQty,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `রিটার্ন (${sale.invoiceNumber}, -৳${actualRefund}): ${reason || 'পণ্য ফেরত'}`.slice(0, 300),
          referenceId: sale.id,
          unitCost: productCosts[productId] || 0,
          lossAmount: 0,
          date: ts,
          createdBy: firebaseUser?.uid || '',
          createdByName: userAccount?.displayName || '',
        });
        batch.set(doc(db, 'stockMovements', movId), mov);
        newMovs.push(mov);
      }
    }

    // FIFO-allocate any excess return value against the customer's OTHER open sales & service jobs
    const updatedSalesMap = new Map<string, Sale>([[sale.id, updatedSale]]);
    const updatedServicesMap = new Map<string, ServiceJob>();
    if (cust && otherDueReduced > 0) {
      let leftToCredit = otherDueReduced;
      const canUpdateSales = ['super_admin', 'admin', 'manager'].includes(realRole);
      const canUpdateServices = ['super_admin', 'admin', 'manager', 'mechanic'].includes(realRole);

      if (canUpdateSales && leftToCredit > 0) {
        const otherSales = sales
          .filter((x) => x.customerId === cust.id && x.id !== sale.id && (Number(x.dueAmount) || 0) > 0)
          .sort((a, b) => a.date.localeCompare(b.date));
        for (const os of otherSales) {
          if (leftToCredit <= 0) break;
          const apply = Math.min(leftToCredit, Number(os.dueAmount) || 0);
          const nextOs: Sale = cleanForFirestore({
            ...os,
            paidAmount: (Number(os.paidAmount) || 0) + apply,
            dueAmount: Math.max(0, (Number(os.dueAmount) || 0) - apply),
          });
          batch.set(doc(db, 'sales', os.id), nextOs, { merge: true });
          updatedSalesMap.set(os.id, nextOs);
          leftToCredit -= apply;
        }
      }
      if (canUpdateServices && leftToCredit > 0) {
        const openSvcs = services
          .filter((j) => j.customerId === cust.id && (Number(j.dueAmount) || 0) > 0)
          .sort((a, b) => a.date.localeCompare(b.date));
        for (const j of openSvcs) {
          if (leftToCredit <= 0) break;
          const apply = Math.min(leftToCredit, Number(j.dueAmount) || 0);
          const nextJob: ServiceJob = cleanForFirestore({
            ...j,
            paidAmount: (Number(j.paidAmount) || 0) + apply,
            dueAmount: Math.max(0, (Number(j.dueAmount) || 0) - apply),
          });
          batch.set(doc(db, 'services', j.id), nextJob, { merge: true });
          updatedServicesMap.set(j.id, nextJob);
          leftToCredit -= apply;
        }
      }
    }

    // Update customer ledger & log an adjustment entry if linked to a customer
    let nextCust: Customer | null = null;
    let adjPayment: CustomerPayment | null = null;
    if (cust) {
      const custDueDrop = Math.min(custPrevDue, dueReduced);
      nextCust = cleanForFirestore({
        ...cust,
        totalPurchase: Math.max(0, (Number(cust.totalPurchase) || 0) - actualRefund),
        totalPaid: Math.max(0, (Number(cust.totalPaid) || 0) - cashRefunded),
        totalDue: Math.max(0, custPrevDue - custDueDrop),
        updatedAt: ts,
      });
      batch.set(doc(db, 'customers', cust.id), nextCust, { merge: true });

      if (actualRefund > 0) {
        const payId = makeId('cpay');
        adjPayment = cleanForFirestore({
          id: payId,
          receiptNumber: makeDocNumber('RET'),
          customerId: cust.id,
          customerName: cust.name,
          customerPhone: cust.phone || '',
          previousDue: custPrevDue,
          paymentAmount: 0,
          returnedAmount: actualRefund,
          dueReducedByReturn: dueReduced,
          customerRefunded: cashRefunded,
          returnSummary: returnItemsLog.map((x) => `${x.productName}×${x.qty}`).join(', '),
          remainingDue: nextCust.totalDue,
          paymentMethod: sale.paymentMethod,
          date: ts,
          note: `পণ্য ফেরত সমন্বয় (${sale.invoiceNumber}${isCustomAmount ? ', কাস্টম মূল্য' : ''}): ${returnItemsLog.map((x) => `${x.productName}×${x.qty}`).join(', ')}`,
          entryType: 'adjustment',
          createdBy: firebaseUser?.uid || '',
          createdByName: userAccount?.displayName || '',
        });
        batch.set(doc(db, 'customerPayments', payId), adjPayment);
      }
    }

    // Adjust locked profit snapshot proportionally (NEVER changing original unitCostAtSale)
    const oldSnap = saleProfitSnapshots[sale.id];
    let updatedSnap: SaleProfitSnapshot | null = null;
    if (oldSnap && ['super_admin', 'admin', 'manager'].includes(realRole)) {
      const updatedItemCosts = oldSnap.itemCosts.map((ic) => {
        const addQty = actualReturnQtyMap.get(ic.productId) || 0;
        return addQty > 0 ? { ...ic, returnedQty: (ic.returnedQty || 0) + addQty } : ic;
      });
      const refundedCogs = updatedItemCosts.reduce(
        (sum, ic) => sum + (ic.returnedQty || 0) * ic.unitCostAtSale,
        0
      );
      const netProductRevenue = Math.max(0, sale.subtotal - sale.discountAmount - newRefundedTotal);
      updatedSnap = cleanForFirestore({
        ...oldSnap,
        itemCosts: updatedItemCosts,
        refundedCogs,
        netProductRevenue,
        grossProfit: netProductRevenue - (oldSnap.totalCogs - refundedCogs),
      });
      batch.set(doc(db, 'saleProfitSnapshots', sale.id), updatedSnap, { merge: true });
    }

    try {
      await batch.commit();
      setSales((prev) => prev.map((s) => updatedSalesMap.get(s.id) || s));
      if (updatedServicesMap.size > 0) {
        setServices((prev) => prev.map((j) => updatedServicesMap.get(j.id) || j));
      }
      setProducts(newProducts);
      setStockMovements((prev) => [...newMovs, ...prev]);
      if (nextCust) {
        const updatedList = customersRef.current.map((c) => (c.id === nextCust!.id ? nextCust! : c));
        customersRef.current = updatedList;
        setCustomers(updatedList);
      }
      if (adjPayment) {
        setCustomerPayments((prev) => [adjPayment!, ...prev]);
      }
      if (updatedSnap) {
        setSaleProfitSnapshots((prev) => ({ ...prev, [sale.id]: updatedSnap! }));
      }
      await logAudit(
        'refund',
        'sale',
        `${sale.invoiceNumber} returned -৳${actualRefund} (auto: ৳${autoRefund}, due↓ ৳${dueReduced}, cash↓ ৳${cashRefunded}): ${reason}`,
        sale.id
      );
      toast(
        `পণ্য ফেরত সম্পন্ন (-৳${actualRefund}${dueReduced > 0 ? `, বকেয়া কমল ৳${dueReduced}` : ''}${cashRefunded > 0 ? `, নগদ ফেরত ৳${cashRefunded}` : ''})।`,
        'success'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sales/${sale.id}`);
    }
  };

  const recordCustomerPayment = async (input: {
    customerId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    date: string;
    note?: string;
    entryType?: 'payment' | 'adjustment';
    targetBill?: { kind: 'sale' | 'service'; id: string };
  }): Promise<CustomerPayment> => {
    const cust = customersRef.current.find((c) => c.id === input.customerId);
    if (!cust) throw new Error('কাস্টমার পাওয়া যায়নি');
    const prevDue = Math.max(0, Number(cust.totalDue) || 0);
    const entryType = input.entryType || 'payment';
    const payAmt = Math.max(0, Number(input.amount) || 0);
    const remDue = Math.max(0, prevDue - payAmt);
    const id = makeId('cpay');
    const ts = nowISO();
    const payment: CustomerPayment = cleanForFirestore({
      id,
      receiptNumber: makeDocNumber('PAY'),
      customerId: cust.id,
      customerName: cust.name,
      customerPhone: cust.phone || '',
      previousDue: prevDue,
      paymentAmount: payAmt,
      remainingDue: remDue,
      paymentMethod: input.paymentMethod,
      transactionId: input.transactionId || `TXN-${Date.now().toString().slice(-8)}`,
      date: input.date || ts,
      note: input.note || '',
      entryType,
      createdBy: firebaseUser?.uid || '',
      createdByName: userAccount?.displayName || '',
    });
    const nextCust: Customer = cleanForFirestore({
      ...cust,
      totalPaid: entryType === 'payment' ? (Number(cust.totalPaid) || 0) + payAmt : Number(cust.totalPaid) || 0,
      totalDue: remDue,
      updatedAt: ts,
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'customerPayments', id), payment);
      batch.set(doc(db, 'customers', cust.id), nextCust, { merge: true });

      // Apply payment to open due Sale & Service bills (Rule-safe: only Manager/Admin can update sales; Admin/Manager/Mechanic can update services)
      const canUpdateSales = ['super_admin', 'admin', 'manager'].includes(realRole);
      const canUpdateServices = ['super_admin', 'admin', 'manager', 'mechanic'].includes(realRole);
      let leftToApply = payAmt;
      const updatedSalesMap = new Map<string, Sale>();
      const updatedServicesMap = new Map<string, ServiceJob>();

      if (input.targetBill && leftToApply > 0) {
        if (input.targetBill.kind === 'sale' && canUpdateSales) {
          const s = sales.find((x) => x.id === input.targetBill!.id && (Number(x.dueAmount) || 0) > 0);
          if (s) {
            const apply = Math.min(leftToApply, Number(s.dueAmount) || 0);
            const nextSale: Sale = cleanForFirestore({
              ...s,
              paidAmount: (Number(s.paidAmount) || 0) + (entryType === 'payment' ? apply : 0),
              dueAmount: Math.max(0, (Number(s.dueAmount) || 0) - apply),
            });
            batch.set(doc(db, 'sales', s.id), nextSale, { merge: true });
            updatedSalesMap.set(s.id, nextSale);
            leftToApply -= apply;
          }
        } else if (input.targetBill.kind === 'service' && canUpdateServices) {
          const j = services.find((x) => x.id === input.targetBill!.id && (Number(x.dueAmount) || 0) > 0);
          if (j) {
            const apply = Math.min(leftToApply, Number(j.dueAmount) || 0);
            const nextJob: ServiceJob = cleanForFirestore({
              ...j,
              paidAmount: (Number(j.paidAmount) || 0) + (entryType === 'payment' ? apply : 0),
              dueAmount: Math.max(0, (Number(j.dueAmount) || 0) - apply),
            });
            batch.set(doc(db, 'services', j.id), nextJob, { merge: true });
            updatedServicesMap.set(j.id, nextJob);
            leftToApply -= apply;
          }
        }
      }

      // FIFO allocate remaining amount across customer's open due bills (oldest first)
      if (leftToApply > 0 && canUpdateSales) {
        const openSales = sales
          .filter((s) => s.customerId === cust.id && (Number(s.dueAmount) || 0) > 0 && !updatedSalesMap.has(s.id))
          .sort((a, b) => a.date.localeCompare(b.date));
        for (const s of openSales) {
          if (leftToApply <= 0) break;
          const apply = Math.min(leftToApply, Number(s.dueAmount) || 0);
          const nextSale: Sale = cleanForFirestore({
            ...s,
            paidAmount: (Number(s.paidAmount) || 0) + (entryType === 'payment' ? apply : 0),
            dueAmount: Math.max(0, (Number(s.dueAmount) || 0) - apply),
          });
          batch.set(doc(db, 'sales', s.id), nextSale, { merge: true });
          updatedSalesMap.set(s.id, nextSale);
          leftToApply -= apply;
        }
      }
      if (leftToApply > 0 && canUpdateServices) {
        const openServices = services
          .filter((j) => j.customerId === cust.id && (Number(j.dueAmount) || 0) > 0 && !updatedServicesMap.has(j.id))
          .sort((a, b) => a.date.localeCompare(b.date));
        for (const j of openServices) {
          if (leftToApply <= 0) break;
          const apply = Math.min(leftToApply, Number(j.dueAmount) || 0);
          const nextJob: ServiceJob = cleanForFirestore({
            ...j,
            paidAmount: (Number(j.paidAmount) || 0) + (entryType === 'payment' ? apply : 0),
            dueAmount: Math.max(0, (Number(j.dueAmount) || 0) - apply),
          });
          batch.set(doc(db, 'services', j.id), nextJob, { merge: true });
          updatedServicesMap.set(j.id, nextJob);
          leftToApply -= apply;
        }
      }

      await batch.commit();
      setCustomerPayments((prev) => [payment, ...prev]);
      setCustomers((prev) => prev.map((x) => (x.id === cust.id ? nextCust : x)));
      if (updatedSalesMap.size > 0) {
        setSales((prev) => prev.map((x) => updatedSalesMap.get(x.id) || x));
      }
      if (updatedServicesMap.size > 0) {
        setServices((prev) => prev.map((x) => updatedServicesMap.get(x.id) || x));
      }
      await logAudit(
        entryType === 'adjustment' ? 'due_adjustment' : 'payment',
        'customer',
        `${cust.name}: ৳${prevDue} -> ৳${remDue} (${input.note || input.paymentMethod})`,
        id
      );
      toast('পেমেন্ট/বকেয়া হিসাব সফলভাবে সংরক্ষিত হয়েছে।', 'success');
      return payment;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `customerPayments/${id}`);
    }
  };

  const settleUnlinkedBillDue = async (input: {
    kind: 'sale' | 'service';
    billId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    note?: string;
  }): Promise<CustomerPayment> => {
    const payAmt = Math.max(0, Number(input.amount) || 0);
    const ts = nowISO();
    const id = makeId('cpay');

    if (input.kind === 'sale') {
      const s = sales.find((x) => x.id === input.billId);
      if (!s) throw new Error('বিক্রয় বিল পাওয়া যায়নি');
      const prevDue = Math.max(0, Number(s.dueAmount) || 0);
      const actualPay = Math.min(payAmt, prevDue);
      const remDue = Math.max(0, prevDue - actualPay);
      const nextSale: Sale = cleanForFirestore({
        ...s,
        paidAmount: (Number(s.paidAmount) || 0) + actualPay,
        dueAmount: remDue,
      });
      const payment: CustomerPayment = cleanForFirestore({
        id,
        receiptNumber: makeDocNumber('PAY'),
        customerId: s.customerId || s.id,
        customerName: s.customerName,
        customerPhone: s.customerPhone || '',
        previousDue: prevDue,
        paymentAmount: actualPay,
        remainingDue: remDue,
        paymentMethod: input.paymentMethod,
        transactionId: input.transactionId || `TXN-${Date.now().toString().slice(-8)}`,
        date: ts,
        note: input.note || `ইনভয়েস ${s.invoiceNumber} বকেয়া পরিশোধ`,
        entryType: 'payment',
        createdBy: firebaseUser?.uid || '',
        createdByName: userAccount?.displayName || '',
      });
      const batch = writeBatch(db);
      batch.set(doc(db, 'sales', s.id), nextSale, { merge: true });
      batch.set(doc(db, 'customerPayments', id), payment);
      await batch.commit();
      setSales((prev) => prev.map((x) => (x.id === s.id ? nextSale : x)));
      setCustomerPayments((prev) => [payment, ...prev]);
      toast('বিক্রয় বিলের বকেয়া পরিশোধ হয়েছে।', 'success');
      return payment;
    } else {
      const j = services.find((x) => x.id === input.billId);
      if (!j) throw new Error('সার্ভিস জব কার্ড পাওয়া যায়নি');
      const prevDue = Math.max(0, Number(j.dueAmount) || 0);
      const actualPay = Math.min(payAmt, prevDue);
      const remDue = Math.max(0, prevDue - actualPay);
      const nextJob: ServiceJob = cleanForFirestore({
        ...j,
        paidAmount: (Number(j.paidAmount) || 0) + actualPay,
        dueAmount: remDue,
      });
      const payment: CustomerPayment = cleanForFirestore({
        id,
        receiptNumber: makeDocNumber('PAY'),
        customerId: j.customerId || j.id,
        customerName: j.customerName,
        customerPhone: j.customerPhone || '',
        previousDue: prevDue,
        paymentAmount: actualPay,
        remainingDue: remDue,
        paymentMethod: input.paymentMethod,
        transactionId: input.transactionId || `TXN-${Date.now().toString().slice(-8)}`,
        date: ts,
        note: input.note || `জব কার্ড ${j.jobCardNumber} বকেয়া পরিশোধ`,
        entryType: 'payment',
        createdBy: firebaseUser?.uid || '',
        createdByName: userAccount?.displayName || '',
      });
      const batch = writeBatch(db);
      batch.set(doc(db, 'services', j.id), nextJob, { merge: true });
      batch.set(doc(db, 'customerPayments', id), payment);
      await batch.commit();
      setServices((prev) => prev.map((x) => (x.id === j.id ? nextJob : x)));
      setCustomerPayments((prev) => [payment, ...prev]);
      toast('সার্ভিসিং বিলের বকেয়া পরিশোধ হয়েছে।', 'success');
      return payment;
    }
  };

  const collectDueWithReturn = async (input: {
    customerId?: string;
    saleId: string;
    returns: Array<{ productId: string; qty: number }>;
    customRefundAmount?: number;
    returnReason?: string;
    payAmount: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    note?: string;
  }) => {
    const sale = sales.find((x) => x.id === input.saleId);
    if (!sale) throw new Error('বিক্রয় বিল পাওয়া যায়নি');

    const cust = input.customerId
      ? customersRef.current.find((c) => c.id === input.customerId)
      : sale.customerId
      ? customersRef.current.find((c) => c.id === sale.customerId)
      : undefined;

    const ts = nowISO();
    const batch = writeBatch(db);
    const invDiscRatio = sale.subtotal > 0 ? (Number(sale.discountAmount) || 0) / sale.subtotal : 0;

    // 1. Compute product return portion
    const validReturns = (input.returns || []).filter((r) => Number(r.qty) > 0);
    let autoRefund = 0;
    const returnItemsLog: SaleReturnRecord['items'] = [];
    const actualReturnQtyMap = new Map<string, number>();

    const updatedItems = (sale.items || []).map((item) => {
      const r = validReturns.find((x) => x.productId === item.productId);
      if (!r) return item;
      const already = Number(item.returnedQty) || 0;
      const maxReturn = Math.max(0, Number(item.quantity) - already);
      const actual = Math.min(Math.floor(Number(r.qty) || 0), maxReturn);
      if (actual <= 0) return item;
      const itemNetUnit =
        item.quantity > 0 && Number.isFinite(Number(item.total))
          ? (Number(item.total) / item.quantity) * (1 - invDiscRatio)
          : (Number(item.unitPrice) || 0) * (1 - invDiscRatio);
      const lineAuto = Math.max(0, Math.round(itemNetUnit * actual));
      autoRefund += lineAuto;
      actualReturnQtyMap.set(item.productId, actual);
      returnItemsLog.push({
        productId: item.productId,
        productName: item.productName,
        qty: actual,
        autoAmount: lineAuto,
      });
      return { ...item, returnedQty: already + actual };
    });

    const maxRefundAllowed = Math.max(0, (Number(sale.grandTotal) || 0) - (Number(sale.refundedAmount) || 0));
    const hasCustom =
      returnItemsLog.length > 0 &&
      typeof input.customRefundAmount === 'number' &&
      Number.isFinite(input.customRefundAmount) &&
      input.customRefundAmount >= 0;
    const actualRefund =
      returnItemsLog.length > 0
        ? Math.min(maxRefundAllowed, Math.max(0, hasCustom ? Math.round(input.customRefundAmount!) : autoRefund))
        : 0;
    const isCustomRefund = hasCustom && actualRefund !== autoRefund;

    const prevBillDue = Math.max(0, Number(sale.dueAmount) || 0);
    const prevBillPaid = Math.max(0, Number(sale.paidAmount) || 0);
    const prevBillRefunded = Math.max(0, Number(sale.refundedAmount) || 0);
    const prevCustDue = cust ? Math.max(0, Number(cust.totalDue) || 0) : prevBillDue;

    // Smart settlement: reduce due on this bill first, then customer's OTHER open dues (sales/services), then cash refund
    const saleDueReduced = Math.min(prevBillDue, actualRefund);
    const salePaidReduced = Math.min(prevBillPaid, Math.max(0, actualRefund - saleDueReduced));
    const otherCustDueAvailable = cust ? Math.max(0, prevCustDue - saleDueReduced) : 0;
    const otherDueReduced = cust ? Math.min(otherCustDueAvailable, salePaidReduced) : 0;

    const dueReducedByReturn = saleDueReduced + otherDueReduced;
    const cashRefunded = Math.max(0, salePaidReduced - otherDueReduced);
    const billDueAfterReturn = Math.max(0, prevBillDue - saleDueReduced);
    const billPaidAfterReturn = Math.max(0, prevBillPaid - salePaidReduced);
    const billRefundedAfter = Math.min(Number(sale.grandTotal) || 0, prevBillRefunded + actualRefund);
    const custDueAfterReturn = Math.max(0, prevCustDue - dueReducedByReturn);

    // 2. Compute cash due payment portion on top of post-return due
    const requestedPay = Math.max(0, Number(input.payAmount) || 0);
    const maxPayableNow = cust ? custDueAfterReturn : billDueAfterReturn;
    const actualPay = Math.min(requestedPay, maxPayableNow);
    const applyPayToSale = Math.min(actualPay, billDueAfterReturn);

    const finalBillDue = Math.max(0, billDueAfterReturn - applyPayToSale);
    const finalBillPaid = billPaidAfterReturn + applyPayToSale;
    const finalCustDue = Math.max(0, custDueAfterReturn - actualPay);

    const allReturned = updatedItems.every((i) => (Number(i.returnedQty) || 0) >= Number(i.quantity));
    const returnHistoryNext = [...(sale.returnHistory || [])];
    if (returnItemsLog.length > 0) {
      returnHistoryNext.push(
        cleanForFirestore({
          id: makeId('ret'),
          date: ts,
          items: returnItemsLog,
          autoRefundAmount: autoRefund,
          actualRefundAmount: actualRefund,
          isCustomAmount: isCustomRefund,
          dueReduced: dueReducedByReturn,
          cashRefunded,
          reason: (input.returnReason || input.note || 'বকেয়া জমা ও পণ্য ফেরত').slice(0, 240),
          createdByName: userAccount?.displayName || '',
        })
      );
    }

    const updatedSale: Sale = cleanForFirestore({
      ...sale,
      items: updatedItems,
      paidAmount: finalBillPaid,
      dueAmount: finalBillDue,
      refundedAmount: billRefundedAfter,
      returnHistory: returnHistoryNext,
      status: returnItemsLog.length > 0 ? (allReturned ? 'refunded' : 'partial_refund') : sale.status,
    });
    batch.set(doc(db, 'sales', sale.id), updatedSale, { merge: true });

    // 3. Restore stock for returned items + stock movement logs
    const newProducts = [...products];
    const newMovs: StockMovement[] = [];
    for (const [productId, qty] of actualReturnQtyMap.entries()) {
      const idx = newProducts.findIndex((p) => p.id === productId);
      if (idx >= 0) {
        const prevStock = Number(newProducts[idx].currentStock) || 0;
        const nextStock = prevStock + qty;
        newProducts[idx] = { ...newProducts[idx], currentStock: nextStock, updatedAt: ts };
        batch.update(doc(db, 'products', productId), { currentStock: nextStock, updatedAt: ts });
        const movId = makeId('mov');
        const mov: StockMovement = cleanForFirestore({
          id: movId,
          productId,
          productName: newProducts[idx].name,
          type: 'refund',
          quantityChange: qty,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `রিটার্ন (${sale.invoiceNumber}, -৳${actualRefund}): ${input.returnReason || 'বকেয়া জমা ও ফেরত'}`.slice(0, 300),
          referenceId: sale.id,
          unitCost: productCosts[productId] || 0,
          lossAmount: 0,
          date: ts,
          createdBy: firebaseUser?.uid || '',
          createdByName: userAccount?.displayName || '',
        });
        batch.set(doc(db, 'stockMovements', movId), mov);
        newMovs.push(mov);
      }
    }

    // 4. FIFO-allocate excess return value + any extra cash payment across customer's other open bills
    const updatedSalesMap = new Map<string, Sale>([[sale.id, updatedSale]]);
    const updatedServicesMap = new Map<string, ServiceJob>();
    let leftToApply = otherDueReduced + Math.max(0, actualPay - applyPayToSale);
    const canUpdateSales = ['super_admin', 'admin', 'manager'].includes(realRole);
    const canUpdateServices = ['super_admin', 'admin', 'manager', 'mechanic'].includes(realRole);

    if (cust && leftToApply > 0 && canUpdateSales) {
      const otherSales = sales
        .filter((x) => x.customerId === cust.id && x.id !== sale.id && (Number(x.dueAmount) || 0) > 0)
        .sort((a, b) => a.date.localeCompare(b.date));
      for (const os of otherSales) {
        if (leftToApply <= 0) break;
        const apply = Math.min(leftToApply, Number(os.dueAmount) || 0);
        const nextOs: Sale = cleanForFirestore({
          ...os,
          paidAmount: (Number(os.paidAmount) || 0) + apply,
          dueAmount: Math.max(0, (Number(os.dueAmount) || 0) - apply),
        });
        batch.set(doc(db, 'sales', os.id), nextOs, { merge: true });
        updatedSalesMap.set(os.id, nextOs);
        leftToApply -= apply;
      }
    }
    if (cust && leftToApply > 0 && canUpdateServices) {
      const openSvcs = services
        .filter((j) => j.customerId === cust.id && (Number(j.dueAmount) || 0) > 0)
        .sort((a, b) => a.date.localeCompare(b.date));
      for (const j of openSvcs) {
        if (leftToApply <= 0) break;
        const apply = Math.min(leftToApply, Number(j.dueAmount) || 0);
        const nextJob: ServiceJob = cleanForFirestore({
          ...j,
          paidAmount: (Number(j.paidAmount) || 0) + apply,
          dueAmount: Math.max(0, (Number(j.dueAmount) || 0) - apply),
        });
        batch.set(doc(db, 'services', j.id), nextJob, { merge: true });
        updatedServicesMap.set(j.id, nextJob);
        leftToApply -= apply;
      }
    }

    // 5. Update customer ledger atomically
    let nextCust: Customer | null = null;
    if (cust) {
      nextCust = cleanForFirestore({
        ...cust,
        totalPurchase: Math.max(0, (Number(cust.totalPurchase) || 0) - actualRefund),
        totalPaid: Math.max(0, (Number(cust.totalPaid) || 0) - cashRefunded + actualPay),
        totalDue: finalCustDue,
        updatedAt: ts,
      });
      batch.set(doc(db, 'customers', cust.id), nextCust, { merge: true });
    }

    // 6. Update locked profit snapshot proportionally (if Manager/Admin & items returned)
    const oldSnap = saleProfitSnapshots[sale.id];
    let updatedSnap: SaleProfitSnapshot | null = null;
    if (returnItemsLog.length > 0 && oldSnap && ['super_admin', 'admin', 'manager'].includes(realRole)) {
      const updatedItemCosts = oldSnap.itemCosts.map((ic) => {
        const addQty = actualReturnQtyMap.get(ic.productId) || 0;
        return addQty > 0 ? { ...ic, returnedQty: (ic.returnedQty || 0) + addQty } : ic;
      });
      const refundedCogs = updatedItemCosts.reduce(
        (sum, ic) => sum + (ic.returnedQty || 0) * ic.unitCostAtSale,
        0
      );
      const netProductRevenue = Math.max(0, sale.subtotal - sale.discountAmount - billRefundedAfter);
      updatedSnap = cleanForFirestore({
        ...oldSnap,
        itemCosts: updatedItemCosts,
        refundedCogs,
        netProductRevenue,
        grossProfit: netProductRevenue - (oldSnap.totalCogs - refundedCogs),
      });
      batch.set(doc(db, 'saleProfitSnapshots', sale.id), updatedSnap, { merge: true });
    }

    // 7. Create one unified CustomerPayment audit record
    const payId = makeId('cpay');
    const returnSummary =
      returnItemsLog.length > 0
        ? returnItemsLog.map((x) => `${x.productName}×${x.qty}`).join(', ')
        : undefined;
    const combinedNote = [
      input.note?.trim() || `${sale.invoiceNumber} ${actualPay > 0 && returnItemsLog.length > 0 ? 'বকেয়া জমা ও পণ্য ফেরত' : returnItemsLog.length > 0 ? 'পণ্য ফেরত সমন্বয়' : 'বকেয়া পরিশোধ'}`,
      returnSummary ? `ফেরত: ${returnSummary} (-৳${actualRefund}${isCustomRefund ? ', কাস্টম' : ''})` : '',
      cashRefunded > 0 ? `নগদ ফেরত: ৳${cashRefunded}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const payment: CustomerPayment = cleanForFirestore({
      id: payId,
      receiptNumber: makeDocNumber(actualPay > 0 ? 'PAY' : 'RET'),
      customerId: cust?.id || sale.customerId || sale.id,
      customerName: cust?.name || sale.customerName,
      customerPhone: cust?.phone || sale.customerPhone || '',
      previousDue: prevCustDue,
      paymentAmount: actualPay,
      ...(actualRefund > 0 ? { returnedAmount: actualRefund } : {}),
      ...(dueReducedByReturn > 0 ? { dueReducedByReturn } : {}),
      ...(cashRefunded > 0 ? { customerRefunded: cashRefunded } : {}),
      ...(returnSummary ? { returnSummary } : {}),
      remainingDue: finalCustDue,
      paymentMethod: input.paymentMethod,
      transactionId: input.transactionId || `TXN-${Date.now().toString().slice(-8)}`,
      date: ts,
      note: combinedNote.slice(0, 300),
      entryType: actualPay > 0 ? 'payment' : 'adjustment',
      createdBy: firebaseUser?.uid || '',
      createdByName: userAccount?.displayName || '',
    });
    batch.set(doc(db, 'customerPayments', payId), payment);

    try {
      await batch.commit();
      setSales((prev) => prev.map((x) => updatedSalesMap.get(x.id) || x));
      if (updatedServicesMap.size > 0) {
        setServices((prev) => prev.map((x) => updatedServicesMap.get(x.id) || x));
      }
      if (newMovs.length > 0) {
        setProducts(newProducts);
        setStockMovements((prev) => [...newMovs, ...prev]);
      }
      if (nextCust) {
        const nextList = customersRef.current.map((x) => (x.id === nextCust!.id ? nextCust! : x));
        customersRef.current = nextList;
        setCustomers(nextList);
      }
      setCustomerPayments((prev) => [payment, ...prev]);
      if (updatedSnap) {
        setSaleProfitSnapshots((prev) => ({ ...prev, [sale.id]: updatedSnap! }));
      }
      await logAudit(
        'due_and_return',
        'sale',
        `${sale.invoiceNumber}: paid ৳${actualPay}, returned -৳${actualRefund}, due ৳${prevCustDue} -> ৳${finalCustDue}`,
        sale.id
      );
      toast(
        actualPay > 0 && actualRefund > 0
          ? `বকেয়া জমা ৳${actualPay} ও পণ্য ফেরত (-৳${actualRefund}) সফলভাবে সম্পন্ন!`
          : actualRefund > 0
          ? `পণ্য ফেরত সম্পন্ন (-৳${actualRefund}${cashRefunded > 0 ? `, নগদ ফেরত ৳${cashRefunded}` : ''})।`
          : `বকেয়া জমা ৳${actualPay} সফলভাবে সংরক্ষিত হয়েছে।`,
        'success'
      );
      return {
        payment,
        returnedItems: returnItemsLog.map((x) => ({
          name: x.productName,
          qty: x.qty,
          autoAmount: x.autoAmount,
        })),
        autoRefund,
        actualRefund,
        isCustomRefund,
        dueReducedByReturn,
        cashRefunded,
        paidAmount: actualPay,
        previousDue: prevCustDue,
        remainingDue: finalCustDue,
        updatedSale,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `sales/${sale.id}`);
    }
  };

  const saveServiceJob = async (job: Omit<ServiceJob, 'id'> & { id?: string }): Promise<ServiceJob> => {
    const isEdit = Boolean(job.id);
    const id = job.id || makeId('srv');
    const prevJob = isEdit ? services.find((s) => s.id === id) : undefined;
    const ts = nowISO();
    const clean: ServiceJob = cleanForFirestore({
      ...job,
      id,
      jobCardNumber: job.jobCardNumber || makeDocNumber('JC'),
      totalBill: Math.max(0, Number(job.totalBill) || 0),
      paidAmount: Math.max(0, Number(job.paidAmount) || 0),
      dueAmount: Math.max(0, Number(job.dueAmount) || 0),
      partsCogs: (job.usedParts || []).reduce(
        (sum, p) => sum + (Number(p.quantity) || 0) * (p.unitCostAtUse ?? productCosts[p.productId] ?? 0),
        0
      ),
      createdBy: job.createdBy || firebaseUser?.uid || '',
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'services', id), clean, { merge: true });

    // Compute delta of used parts to auto-deduct stock accurately
    const prevMap = new Map<string, number>();
    prevJob?.usedParts?.forEach((p) => prevMap.set(p.productId, (prevMap.get(p.productId) || 0) + p.quantity));
    const nextMap = new Map<string, number>();
    (clean.usedParts || []).forEach((p) => nextMap.set(p.productId, (nextMap.get(p.productId) || 0) + p.quantity));

    const allPids = new Set([...prevMap.keys(), ...nextMap.keys()]);
    const newProducts = [...products];
    const newMovs: StockMovement[] = [];

    allPids.forEach((pid) => {
      const delta = (nextMap.get(pid) || 0) - (prevMap.get(pid) || 0);
      if (delta === 0) return;
      const idx = newProducts.findIndex((p) => p.id === pid);
      if (idx >= 0) {
        const prevStock = Number(newProducts[idx].currentStock) || 0;
        const nextStock = Math.max(0, prevStock - delta);
        newProducts[idx] = { ...newProducts[idx], currentStock: nextStock, updatedAt: ts };
        batch.update(doc(db, 'products', pid), { currentStock: nextStock, updatedAt: ts });
        const movId = makeId('mov');
        const mov: StockMovement = cleanForFirestore({
          id: movId,
          productId: pid,
          productName: newProducts[idx].name,
          type: 'service',
          quantityChange: -delta,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `সার্ভিসিং জব কার্ড ${clean.jobCardNumber}`,
          referenceId: id,
          unitCost: productCosts[pid] || 0,
          lossAmount: 0,
          date: clean.date,
          createdBy: firebaseUser?.uid || '',
          createdByName: userAccount?.displayName || '',
        });
        batch.set(doc(db, 'stockMovements', movId), mov);
        newMovs.push(mov);
      }
    });

    // Atomically sync linked Customer totalPurchase, totalPaid, and totalDue!
    const updatedCustomersMap = new Map<string, Customer>();
    const prevCustId = prevJob?.customerId || '';
    const nextCustId = clean.customerId || '';

    if (prevCustId && prevCustId !== nextCustId) {
      const oldCust = customersRef.current.find((c) => c.id === prevCustId);
      if (oldCust) {
        const reverted: Customer = cleanForFirestore({
          ...oldCust,
          totalPurchase: Math.max(0, (Number(oldCust.totalPurchase) || 0) - (Number(prevJob?.totalBill) || 0)),
          totalPaid: Math.max(0, (Number(oldCust.totalPaid) || 0) - (Number(prevJob?.paidAmount) || 0)),
          totalDue: Math.max(0, (Number(oldCust.totalDue) || 0) - (Number(prevJob?.dueAmount) || 0)),
          updatedAt: ts,
        });
        batch.set(doc(db, 'customers', oldCust.id), reverted, { merge: true });
        updatedCustomersMap.set(oldCust.id, reverted);
      }
    }

    if (nextCustId) {
      const baseCust = updatedCustomersMap.get(nextCustId) || customersRef.current.find((c) => c.id === nextCustId);
      if (baseCust) {
        const sameCust = prevCustId === nextCustId;
        const deltaBill = clean.totalBill - (sameCust ? Number(prevJob?.totalBill) || 0 : 0);
        const deltaPaid = clean.paidAmount - (sameCust ? Number(prevJob?.paidAmount) || 0 : 0);
        const deltaDue = clean.dueAmount - (sameCust ? Number(prevJob?.dueAmount) || 0 : 0);
        const nextCust: Customer = cleanForFirestore({
          ...baseCust,
          totalPurchase: Math.max(0, (Number(baseCust.totalPurchase) || 0) + deltaBill),
          totalPaid: Math.max(0, (Number(baseCust.totalPaid) || 0) + deltaPaid),
          totalDue: Math.max(0, (Number(baseCust.totalDue) || 0) + deltaDue),
          updatedAt: ts,
        });
        batch.set(doc(db, 'customers', baseCust.id), nextCust, { merge: true });
        updatedCustomersMap.set(baseCust.id, nextCust);
      }
    }

    try {
      await batch.commit();
      setServices((prev) => (isEdit ? prev.map((x) => (x.id === id ? clean : x)) : [clean, ...prev]));
      setProducts(newProducts);
      if (newMovs.length > 0) setStockMovements((prev) => [...newMovs, ...prev]);
      if (updatedCustomersMap.size > 0) {
        setCustomers((prev) => prev.map((x) => updatedCustomersMap.get(x.id) || x));
      }
      await logAudit(isEdit ? 'update' : 'create', 'service', `${clean.jobCardNumber} · ${clean.bikeBrand} ${clean.bikeModel} (${clean.status})`, id);
      toast(isEdit ? 'জব কার্ড আপডেট হয়েছে।' : 'নতুন সার্ভিস জব কার্ড তৈরি হয়েছে।', 'success');
      return clean;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `services/${id}`);
    }
  };

  const deleteServiceJob = async (id: string) => {
    const job = services.find((s) => s.id === id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'services', id));
      let updatedCust: Customer | null = null;
      if (job?.customerId) {
        const cust = customers.find((c) => c.id === job.customerId);
        if (cust) {
          updatedCust = cleanForFirestore({
            ...cust,
            totalPurchase: Math.max(0, (Number(cust.totalPurchase) || 0) - (Number(job.totalBill) || 0)),
            totalPaid: Math.max(0, (Number(cust.totalPaid) || 0) - (Number(job.paidAmount) || 0)),
            totalDue: Math.max(0, (Number(cust.totalDue) || 0) - (Number(job.dueAmount) || 0)),
            updatedAt: nowISO(),
          });
          batch.set(doc(db, 'customers', cust.id), updatedCust, { merge: true });
        }
      }
      await batch.commit();
      setServices((prev) => prev.filter((x) => x.id !== id));
      if (updatedCust) {
        setCustomers((prev) => prev.map((x) => (x.id === updatedCust!.id ? updatedCust! : x)));
      }
      await logAudit('delete', 'service', `Deleted service job ${id}`, id);
      toast('জব কার্ড মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `services/${id}`);
    }
  };

  const saveExpense = async (e: Omit<Expense, 'id'> & { id?: string }) => {
    const isEdit = Boolean(e.id);
    const id = e.id || makeId('exp');
    const clean: Expense = { ...e, id, amount: Number(e.amount) || 0, createdBy: e.createdBy || firebaseUser?.uid || '' };
    try {
      await setDoc(doc(db, 'expenses', id), cleanForFirestore(clean), { merge: true });
      setExpenses((prev) =>
        isEdit ? prev.map((x) => (x.id === id ? clean : x)) : [clean, ...prev].sort((a, b) => b.date.localeCompare(a.date))
      );
      await logAudit(isEdit ? 'update' : 'create', 'expense', `${clean.name} · ৳${clean.amount}`, id);
      toast(isEdit ? 'খরচ আপডেট হয়েছে।' : 'নতুন খরচ যোগ হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `expenses/${id}`);
    }
  };

  const deleteExpense = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'expenses', id));
      setExpenses((prev) => prev.filter((x) => x.id !== id));
      await logAudit('delete', 'expense', `Deleted expense ${id}`, id);
      toast('খরচ মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `expenses/${id}`);
    }
  };

  const saveEmployee = async (e: Omit<Employee, 'id'> & { id?: string }) => {
    const isEdit = Boolean(e.id);
    const id = e.id || makeId('emp');
    const clean: Employee = {
      ...e,
      id,
      code: e.code || makeDocNumber('EMP'),
      dailySalary: Number(e.dailySalary) || 0,
      monthlySalary: Number(e.monthlySalary) || 0,
      advanceSalary: Number(e.advanceSalary) || 0,
      paidSalary: Number(e.paidSalary) || 0,
      salaryDue: Number(e.salaryDue) || 0,
    };
    try {
      await setDoc(doc(db, 'employees', id), cleanForFirestore(clean), { merge: true });
      setEmployees((prev) => (isEdit ? prev.map((x) => (x.id === id ? clean : x)) : [...prev, clean]));
      await logAudit(isEdit ? 'update' : 'create', 'employee', clean.name, id);
      toast(isEdit ? 'কর্মচারী তথ্য আপডেট হয়েছে।' : 'নতুন কর্মচারী যোগ হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `employees/${id}`);
    }
  };

  const deleteEmployee = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'employees', id));
      setEmployees((prev) => prev.filter((x) => x.id !== id));
      await logAudit('delete', 'employee', `Deleted employee ${id}`, id);
      toast('কর্মচারী মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `employees/${id}`);
    }
  };

  const recordSalaryPayment = async (input: {
    employeeId: string;
    type: 'salary' | 'advance';
    amount: number;
    monthLabel: string;
    paymentMethod: PaymentMethod;
    date: string;
    note?: string;
    alsoAddExpense: boolean;
  }): Promise<SalaryPayment> => {
    const emp = employees.find((e) => e.id === input.employeeId);
    if (!emp) throw new Error('কর্মচারী পাওয়া যায়নি');
    const id = makeId('salp');
    const payment: SalaryPayment = {
      id,
      receiptNumber: makeDocNumber('SLR'),
      employeeId: emp.id,
      employeeName: emp.name,
      type: input.type,
      amount: input.amount,
      monthLabel: input.monthLabel,
      paymentMethod: input.paymentMethod,
      date: input.date,
      note: input.note || '',
      createdBy: firebaseUser?.uid || '',
    };
    const nextEmp: Employee = {
      ...emp,
      advanceSalary: input.type === 'advance' ? (emp.advanceSalary || 0) + input.amount : emp.advanceSalary,
      paidSalary: (emp.paidSalary || 0) + input.amount,
      salaryDue: Math.max(0, (emp.salaryDue || 0) - input.amount),
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'salaries', id), cleanForFirestore(payment));
    batch.set(doc(db, 'employees', emp.id), cleanForFirestore(nextEmp), { merge: true });

    let newExp: Expense | null = null;
    if (input.alsoAddExpense) {
      const expId = makeId('exp');
      newExp = {
        id: expId,
        name: `${emp.name} - ${input.type === 'advance' ? 'অগ্রিম বেতন' : 'বেতন'} (${input.monthLabel})`,
        category: 'কর্মচারীর বেতন',
        amount: input.amount,
        date: input.date,
        paymentMethod: input.paymentMethod,
        description: input.note || `Receipt ${payment.receiptNumber}`,
        createdBy: firebaseUser?.uid || '',
      };
      batch.set(doc(db, 'expenses', expId), newExp);
    }

    try {
      await batch.commit();
      setSalaries((prev) => [payment, ...prev]);
      setEmployees((prev) => prev.map((x) => (x.id === emp.id ? nextEmp : x)));
      if (newExp) setExpenses((prev) => [newExp!, ...prev]);
      await logAudit('salary', 'employee', `${emp.name} ${input.type} ৳${input.amount}`, id);
      toast('বেতন পরিশোধ সম্পন্ন হয়েছে ও রসিদ তৈরি হয়েছে।', 'success');
      return payment;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `salaries/${id}`);
    }
  };

  const saveAttendance = async (input: Omit<AttendanceRecord, 'id'>) => {
    const id = `${input.employeeId}_${input.date}`;
    const record: AttendanceRecord = { ...input, id };
    try {
      await setDoc(doc(db, 'attendance', id), cleanForFirestore(record), { merge: true });
      setAttendance((prev) => [record, ...prev.filter((a) => a.id !== id)]);
      toast('হাজিরা সংরক্ষিত হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `attendance/${id}`);
    }
  };

  const saveNote = async (n: Omit<NoteItem, 'id'> & { id?: string }) => {
    const isEdit = Boolean(n.id);
    const id = n.id || makeId('nte');
    const clean: NoteItem = { ...n, id, updatedAt: nowISO() };
    try {
      await setDoc(doc(db, 'notes', id), cleanForFirestore(clean), { merge: true });
      setNotes((prev) => {
        const next = isEdit ? prev.map((x) => (x.id === id ? clean : x)) : [clean, ...prev];
        return next.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date));
      });
      toast(isEdit ? 'নোট আপডেট হয়েছে।' : 'নতুন নোট সংরক্ষিত হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `notes/${id}`);
    }
  };

  const deleteNote = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notes', id));
      setNotes((prev) => prev.filter((x) => x.id !== id));
      toast('নোট মুছে ফেলা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `notes/${id}`);
    }
  };

  const markNotificationRead = async (notif: NotificationItem, read = true) => {
    const updated: NotificationItem = {
      id: notif.id,
      title: notif.title,
      message: notif.message,
      type: notif.type,
      read,
      date: notif.date,
    };
    try {
      await setDoc(doc(db, 'notifications', notif.id), updated, { merge: true });
      setPersistedNotifs((prev) => [updated, ...prev.filter((n) => n.id !== notif.id)]);
    } catch {
      setPersistedNotifs((prev) => [updated, ...prev.filter((n) => n.id !== notif.id)]);
    }
  };

  const markAllNotificationsRead = async () => {
    const batch = writeBatch(db);
    const nextArr: NotificationItem[] = [];
    notifications.slice(0, 100).forEach((n) => {
      const updated = { id: n.id, title: n.title, message: n.message, type: n.type, read: true, date: n.date };
      batch.set(doc(db, 'notifications', n.id), updated, { merge: true });
      nextArr.push(updated);
    });
    try {
      await batch.commit();
      setPersistedNotifs(nextArr);
      toast('সব নোটিফিকেশন পঠিত হিসেবে চিহ্নিত হয়েছে।', 'success');
    } catch {
      toast('আপডেট করতে সমস্যা হয়েছে।', 'error');
    }
  };

  const saveStaffInvite = async (invite: {
    email: string;
    displayName: string;
    role: Exclude<UserRole, 'super_admin'>;
    active: boolean;
  }) => {
    if (getActiveWorkspacePrefix()) {
      toast('ব্যক্তিগত Gmail অ্যাকাউন্টে স্টাফ ইনভাইট চালু নয়।', 'error');
      return;
    }
    const normalized = invite.email.trim().toLowerCase();
    const id = emailToDocId(normalized);
    const record: StaffInvite = {
      id,
      email: normalized,
      displayName: invite.displayName.trim(),
      role: invite.role,
      active: invite.active,
      assignedBy: firebaseUser?.uid || '',
      createdAt: nowISO(),
    };
    try {
      await setDoc(doc(db, 'staffInvites', id), record, { merge: true });
      setStaffInvites((prev) => [record, ...prev.filter((x) => x.id !== id)]);
      await logAudit('invite', 'staff', `${normalized} -> ${invite.role}`, id);
      toast('স্টাফ অ্যাক্সেস সংরক্ষিত হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `staffInvites/${id}`);
    }
  };

  const deleteStaffInvite = async (id: string) => {
    if (getActiveWorkspacePrefix()) {
      toast('ব্যক্তিগত Gmail অ্যাকাউন্টে স্টাফ ইনভাইট বাতিল করা যায় না।', 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'staffInvites', id));
      setStaffInvites((prev) => prev.filter((x) => x.id !== id));
      toast('স্টাফ ইনভাইট বাতিল করা হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `staffInvites/${id}`);
    }
  };

  const updateUserRole = async (uid: string, role: UserRole, active: boolean) => {
    if (getActiveWorkspacePrefix()) {
      toast('ব্যক্তিগত Gmail অ্যাকাউন্টে ইউজার রোল পরিবর্তন করা যায় না।', 'error');
      return;
    }
    const target = users.find((u) => u.uid === uid || u.id === uid);
    if (!target) return;
    const updated: UserAccount = { ...target, role, active };
    try {
      await setDoc(doc(db, 'users', uid), updated, { merge: true });
      setUsers((prev) => prev.map((u) => (u.uid === uid ? updated : u)));
      await logAudit('role_change', 'user', `${target.email} -> ${role} (active: ${active})`, uid);
      toast('ইউজার রোল আপডেট হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  // Optional one-click starter catalog (NEVER auto-seeded on mount; strictly user-initiated)
  const loadSampleCatalog = async () => {
    const batch = writeBatch(db);
    const supId = 'sup_starter_01';
    batch.set(doc(db, 'suppliers', supId), {
      id: supId,
      name: 'রহমান অটো ডিস্ট্রিবিউটর',
      phone: '01711-223344',
      address: 'বংশাল, ঢাকা',
      totalPurchase: 0,
      totalPaid: 0,
      totalDue: 0,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    });

    const starters: Array<{ data: Omit<Product, 'id'>; id: string; cost: number }> = [
      {
        id: 'prd_starter_oil10w40',
        cost: 420,
        data: {
          code: 'OIL-1040',
          name: 'Synthetic 4T Engine Oil 10W-40 (1L)',
          photo: GENERATED_ASSETS.engineOil,
          category: 'Engine Oil',
          brand: 'Motul',
          model: '7100 10W-40',
          unit: 'Bottle',
          sku: 'OIL-10W40-1L',
          barcode: '890123450011',
          qrCode: 'AMGMS:OIL-1040',
          description: 'ফুল সিন্থেটিক ৪-স্ট্রোক মোটরসাইকেল ইঞ্জিন অয়েল।',
          supplierId: supId,
          supplierName: 'রহমান অটো ডিস্ট্রিবিউটর',
          sellingPrice: 580,
          wholesalePrice: 520,
          currentStock: 8,
          minStockLimit: 10,
          maxStockLimit: 40,
          rackNumber: 'R-01',
          entryDate: todayISO(),
          expiryDate: '2028-12-31',
          warranty: 'Original Seal',
          status: 'active',
        },
      },
      {
        id: 'prd_starter_helmet',
        cost: 2400,
        data: {
          code: 'HLM-FF01',
          name: 'Aerodynamic Full-Face Helmet (Amber/Charcoal)',
          photo: GENERATED_ASSETS.helmet,
          category: 'Helmet',
          brand: 'Vega',
          model: 'Bolt Pro',
          unit: 'Pcs',
          sku: 'HLM-BOLT-L',
          barcode: '890123450022',
          qrCode: 'AMGMS:HLM-FF01',
          description: 'সার্টিফায়েড ফুল-ফেস হেলমেট, টিন্টেড ভাইজরসহ।',
          supplierId: supId,
          supplierName: 'রহমান অটো ডিস্ট্রিবিউটর',
          sellingPrice: 3250,
          wholesalePrice: 2900,
          currentStock: 6,
          minStockLimit: 3,
          maxStockLimit: 15,
          rackNumber: 'H-02',
          entryDate: todayISO(),
          warranty: '6 Months Shell',
          status: 'active',
        },
      },
      {
        id: 'prd_starter_tire',
        cost: 2850,
        data: {
          code: 'TIR-140',
          name: 'Sport Tubeless Rear Tire 140/70-17',
          photo: GENERATED_ASSETS.tire,
          category: 'Tire',
          brand: 'MRF',
          model: 'Masseter-X',
          unit: 'Pcs',
          sku: 'TIR-14070-17',
          barcode: '890123450033',
          qrCode: 'AMGMS:TIR-140',
          description: 'হাই-গ্রিপ টিউবলেস স্পোর্ট মোটরসাইকেল টায়ার।',
          supplierId: supId,
          supplierName: 'রহমান অটো ডিস্ট্রিবিউটর',
          sellingPrice: 3650,
          wholesalePrice: 3350,
          currentStock: 4,
          minStockLimit: 2,
          maxStockLimit: 12,
          rackNumber: 'T-01',
          entryDate: todayISO(),
          warranty: '1 Year Manufacturing',
          status: 'active',
        },
      },
      {
        id: 'prd_starter_battery',
        cost: 1150,
        data: {
          code: 'BAT-12V5',
          name: 'Sealed AGM 12V 5Ah Motorcycle Battery',
          photo: GENERATED_ASSETS.battery,
          category: 'Battery',
          brand: 'Yuasa',
          model: 'YTX5L-BS',
          unit: 'Pcs',
          sku: 'BAT-YTX5L',
          barcode: '890123450044',
          qrCode: 'AMGMS:BAT-12V5',
          description: 'মেইনটেন্যান্স ফ্রি AGM ১২ ভোল্ট ব্যাটারি।',
          supplierId: supId,
          supplierName: 'রহমান অটো ডিস্ট্রিবিউটর',
          sellingPrice: 1650,
          wholesalePrice: 1450,
          currentStock: 0,
          minStockLimit: 4,
          maxStockLimit: 16,
          rackNumber: 'B-01',
          entryDate: todayISO(),
          warranty: '12 Months Replacement',
          status: 'active',
        },
      },
    ];

    for (const s of starters) {
      batch.set(doc(db, 'products', s.id), { ...s.data, id: s.id, createdAt: nowISO(), updatedAt: nowISO() });
      batch.set(doc(db, 'productCosts', s.id), {
        id: s.id,
        productId: s.id,
        purchasePrice: s.cost,
        updatedBy: firebaseUser?.uid || '',
        updatedAt: nowISO(),
      });
    }

    batch.set(doc(db, 'customers', 'cus_starter_01'), {
      id: 'cus_starter_01',
      code: 'CUS-001',
      name: 'তানভীর আহমেদ',
      phone: '01811-556677',
      whatsapp: '01811556677',
      address: 'মিরপুর ১০, ঢাকা',
      type: 'retail',
      totalPurchase: 0,
      totalPaid: 0,
      totalDue: 0,
      totalDiscount: 0,
      loyaltyPoints: 0,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    });

    batch.set(doc(db, 'employees', 'emp_starter_01'), {
      id: 'emp_starter_01',
      code: 'EMP-001',
      name: 'রফিকুল ইসলাম',
      phone: '01911-889900',
      designation: 'সিনিয়র মেকানিক',
      joiningDate: todayISO(),
      salaryType: 'monthly',
      dailySalary: 0,
      monthlySalary: 16000,
      advanceSalary: 0,
      paidSalary: 0,
      salaryDue: 0,
      status: 'active',
    });

    try {
      await batch.commit();
      await logAudit('seed_starter', 'system', 'Loaded initial starter garage catalog');
      await refreshAll();
      toast('প্রারম্ভিক ৪টি পণ্য, সাপ্লায়ার, কাস্টমার ও মেকানিক যোগ হয়েছে।', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_starter');
    }
  };

  // Backup export helper
  const getAllBackupData = useCallback((): Record<string, unknown[]> => {
    return {
      products,
      productCosts: Object.entries(productCosts).map(([productId, purchasePrice]) => ({
        id: productId,
        productId,
        purchasePrice,
      })),
      stockMovements,
      suppliers,
      supplierPayments,
      purchases,
      customers,
      customerPayments,
      sales,
      saleProfitSnapshots: Object.values(saleProfitSnapshots),
      services,
      expenses,
      employees,
      salaries,
      attendance,
      notes,
      notifications: persistedNotifs,
      auditLogs,
      users,
      staffInvites,
      settings: [settings],
    };
  }, [
    products,
    productCosts,
    stockMovements,
    suppliers,
    supplierPayments,
    purchases,
    customers,
    customerPayments,
    sales,
    saleProfitSnapshots,
    services,
    expenses,
    employees,
    salaries,
    attendance,
    notes,
    persistedNotifs,
    auditLogs,
    users,
    staffInvites,
    settings,
  ]);

  const restoreBackupData = async (
    payload: Record<string, unknown[]>,
    mode: 'skip' | 'overwrite'
  ): Promise<{ restored: number; skipped: number }> => {
    let restored = 0;
    let skipped = 0;
    const allowedCollections = [
      'products',
      'productCosts',
      'stockMovements',
      'suppliers',
      'supplierPayments',
      'purchases',
      'customers',
      'customerPayments',
      'sales',
      'saleProfitSnapshots',
      'services',
      'expenses',
      'employees',
      'salaries',
      'attendance',
      'notes',
      'notifications',
      'settings',
    ];

    for (const colName of allowedCollections) {
      const items = payload[colName];
      if (!Array.isArray(items) || items.length === 0) continue;

      const existingIds = new Set<string>();
      if (mode === 'skip') {
        const curSnap = await getDocs(collection(db, colName));
        curSnap.forEach((d) => existingIds.add(d.id));
      }

      const chunks: Record<string, unknown>[][] = [];
      for (let i = 0; i < items.length; i += 200) {
        chunks.push(items.slice(i, i + 200) as Record<string, unknown>[]);
      }

      for (const chunk of chunks) {
        const batch = writeBatch(db);
        let ops = 0;
        for (const row of chunk) {
          const id = String(row.id || row.productId || row.saleId || makeId('rst'));
          if (mode === 'skip' && existingIds.has(id)) {
            skipped++;
            continue;
          }
          batch.set(doc(db, colName, id), { ...row, id }, { merge: true });
          restored++;
          ops++;
        }
        if (ops > 0) await batch.commit();
      }
    }

    await saveSettings({ lastBackupAt: nowISO() });
    await logAudit('restore', 'backup', `Restored ${restored} docs (${skipped} skipped), mode=${mode}`);
    await refreshAll();
    return { restored, skipped };
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  const toggleLang = () => {
    const next: AppLanguage = lang === 'bn' ? 'en' : 'bn';
    setLang(next);
  };

  const value: AMGMSContextValue = {
    firebaseUser,
    authReady,
    userAccount,
    pendingAccessEmail,
    effectiveRole,
    previewRole,
    setPreviewRole,
    permissions,
    isRealAdmin,
    loginError,
    unauthorizedDomainHost,
    loginLoading,
    handleLogin,
    handleLogout,
    activePage,
    setActivePage,
    lang,
    toggleLang,
    theme,
    toggleTheme,
    activeReceipt,
    setActiveReceipt,
    posCart,
    setPosCart,
    posSaleType,
    setPosSaleType,
    cartModalOpen,
    setCartModalOpen,
    registerBackInterceptor,
    loadingData,
    refreshAll,
    settings,
    products,
    productCosts,
    stockMovements,
    suppliers,
    supplierPayments,
    purchases,
    customers,
    customerPayments,
    sales,
    saleProfitSnapshots,
    services,
    expenses,
    employees,
    salaries,
    attendance,
    notes,
    notifications,
    auditLogs,
    users,
    staffInvites,
    unreadNotifCount,
    saveSettings,
    saveProduct,
    deleteProduct,
    adjustStock,
    saveSupplier,
    deleteSupplier,
    recordPurchase,
    recordSupplierPayment,
    saveCustomer,
    deleteCustomer,
    recordSale,
    refundSale,
    recordCustomerPayment,
    settleUnlinkedBillDue,
    collectDueWithReturn,
    purgeOldRecords,
    resetAccountsData,
    factoryResetData,
    saveServiceJob,
    deleteServiceJob,
    saveExpense,
    deleteExpense,
    saveEmployee,
    deleteEmployee,
    recordSalaryPayment,
    saveAttendance,
    saveNote,
    deleteNote,
    markNotificationRead,
    markAllNotificationsRead,
    saveStaffInvite,
    deleteStaffInvite,
    updateUserRole,
    logAudit,
    loadSampleCatalog,
    getAllBackupData,
    restoreBackupData,
    restockProductId,
    setRestockProductId,
  };

  return <AMGMSContext.Provider value={value}>{children}</AMGMSContext.Provider>;
}

export function useAMGMS() {
  const ctx = useContext(AMGMSContext);
  if (!ctx) throw new Error('useAMGMS must be used within AMGMSProvider');
  return ctx;
}
