export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'manager'
  | 'cashier'
  | 'mechanic'
  | 'inventory_staff';

export type PaymentMethod = 'Cash' | 'bKash' | 'Nagad' | 'Rocket' | 'Bank';

export type PaperSize = '58mm' | '80mm' | 'a4';

export type AppLanguage = 'bn' | 'en';

export type AppPage =
  | 'dashboard'
  | 'products'
  | 'stock'
  | 'sales'
  | 'sales_list'
  | 'purchases'
  | 'customers'
  | 'dues'
  | 'services'
  | 'profit_loss'
  | 'expenses'
  | 'employees'
  | 'notebook'
  | 'reports'
  | 'three_month_report'
  | 'notifications'
  | 'backup'
  | 'settings'
  | 'admin';

export interface RolePermissions {
  viewDashboard: boolean;
  viewPurchasePrice: boolean;
  viewProfitReport: boolean;
  manageProducts: boolean;
  manageStock: boolean;
  manageSales: boolean;
  managePurchases: boolean;
  manageCustomers: boolean;
  manageSuppliers: boolean;
  manageServices: boolean;
  manageExpenses: boolean;
  manageEmployees: boolean;
  manageNotebook: boolean;
  viewReports: boolean;
  manageBackup: boolean;
  manageAdmin: boolean;
  canDelete: boolean;
}

export const ROLE_LABELS: Record<UserRole, { bn: string; en: string }> = {
  super_admin: { bn: 'সুপার অ্যাডমিন', en: 'Super Admin' },
  admin: { bn: 'অ্যাডমিন', en: 'Admin' },
  manager: { bn: 'ম্যানেজার', en: 'Manager' },
  cashier: { bn: 'ক্যাশিয়ার', en: 'Cashier' },
  mechanic: { bn: 'মেকানিক', en: 'Mechanic' },
  inventory_staff: { bn: 'ইনভেন্টরি স্টাফ', en: 'Inventory Staff' },
};

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  super_admin: {
    viewDashboard: true,
    viewPurchasePrice: true,
    viewProfitReport: true,
    manageProducts: true,
    manageStock: true,
    manageSales: true,
    managePurchases: true,
    manageCustomers: true,
    manageSuppliers: true,
    manageServices: true,
    manageExpenses: true,
    manageEmployees: true,
    manageNotebook: true,
    viewReports: true,
    manageBackup: true,
    manageAdmin: true,
    canDelete: true,
  },
  admin: {
    viewDashboard: true,
    viewPurchasePrice: true,
    viewProfitReport: true,
    manageProducts: true,
    manageStock: true,
    manageSales: true,
    managePurchases: true,
    manageCustomers: true,
    manageSuppliers: true,
    manageServices: true,
    manageExpenses: true,
    manageEmployees: true,
    manageNotebook: true,
    viewReports: true,
    manageBackup: true,
    manageAdmin: true,
    canDelete: true,
  },
  manager: {
    viewDashboard: true,
    viewPurchasePrice: true,
    viewProfitReport: true,
    manageProducts: true,
    manageStock: true,
    manageSales: true,
    managePurchases: true,
    manageCustomers: true,
    manageSuppliers: true,
    manageServices: true,
    manageExpenses: true,
    manageEmployees: true,
    manageNotebook: true,
    viewReports: true,
    manageBackup: false,
    manageAdmin: false,
    canDelete: false,
  },
  cashier: {
    viewDashboard: true,
    viewPurchasePrice: false,
    viewProfitReport: false,
    manageProducts: false,
    manageStock: false,
    manageSales: true,
    managePurchases: false,
    manageCustomers: true,
    manageSuppliers: false,
    manageServices: false,
    manageExpenses: false,
    manageEmployees: false,
    manageNotebook: true,
    viewReports: false,
    manageBackup: false,
    manageAdmin: false,
    canDelete: false,
  },
  mechanic: {
    viewDashboard: true,
    viewPurchasePrice: false,
    viewProfitReport: false,
    manageProducts: false,
    manageStock: false,
    manageSales: false,
    managePurchases: false,
    manageCustomers: true,
    manageSuppliers: false,
    manageServices: true,
    manageExpenses: false,
    manageEmployees: false,
    manageNotebook: true,
    viewReports: false,
    manageBackup: false,
    manageAdmin: false,
    canDelete: false,
  },
  inventory_staff: {
    viewDashboard: true,
    viewPurchasePrice: false,
    viewProfitReport: false,
    manageProducts: true,
    manageStock: true,
    manageSales: false,
    managePurchases: false,
    manageCustomers: false,
    manageSuppliers: true,
    manageServices: false,
    manageExpenses: false,
    manageEmployees: false,
    manageNotebook: true,
    viewReports: false,
    manageBackup: false,
    manageAdmin: false,
    canDelete: false,
  },
};

export interface UserAccount {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  active: boolean;
  phone?: string;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName?: string;
  role: Exclude<UserRole, 'super_admin'>;
  active: boolean;
  assignedBy?: string;
  createdAt?: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  photo?: string;
  category: string;
  brand: string;
  model: string;
  variant?: string;
  unit: string;
  sku: string;
  barcode: string;
  qrCode: string;
  description?: string;
  supplierId?: string;
  supplierName?: string;
  sellingPrice: number;
  wholesalePrice: number;
  currentStock: number;
  minStockLimit: number;
  maxStockLimit: number;
  rackNumber?: string;
  entryDate: string;
  expiryDate?: string;
  warranty?: string;
  status: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductCost {
  id: string;
  productId: string;
  purchasePrice: number;
  updatedBy?: string;
  updatedAt?: string;
}

export type StockMovementType =
  | 'purchase'
  | 'sale'
  | 'service'
  | 'damaged'
  | 'lost'
  | 'correction'
  | 'return'
  | 'manual'
  | 'refund';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  quantityChange: number;
  previousStock: number;
  newStock: number;
  reason: string;
  referenceId?: string;
  unitCost?: number;
  lossAmount?: number;
  date: string;
  createdBy?: string;
  createdByName?: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address?: string;
  totalPurchase: number;
  totalPaid: number;
  totalDue: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SupplierPayment {
  id: string;
  supplierId: string;
  supplierName: string;
  previousDue: number;
  amount: number;
  remainingDue: number;
  paymentMethod: PaymentMethod;
  date: string;
  note?: string;
  createdBy?: string;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  sku?: string;
  quantity: number;
  rate: number;
  total: number;
}

export interface Purchase {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  supplierAddress?: string;
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  transportCost: number;
  otherExpenses: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  date: string;
  note?: string;
  createdBy?: string;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  whatsapp?: string;
  address?: string;
  type: 'retail' | 'wholesale' | 'vip';
  totalPurchase: number;
  totalPaid: number;
  totalDue: number;
  totalDiscount: number;
  loyaltyPoints: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerPayment {
  id: string;
  receiptNumber: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  previousDue: number;
  paymentAmount: number;
  returnedAmount?: number;
  dueReducedByReturn?: number;
  customerRefunded?: number;
  returnSummary?: string;
  remainingDue: number;
  paymentMethod: PaymentMethod;
  transactionId?: string;
  date: string;
  note?: string;
  entryType: 'payment' | 'adjustment';
  createdBy?: string;
  createdByName?: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  photo?: string;
  sku?: string;
  quantity: number;
  returnedQty?: number;
  originalPrice?: number;
  unitPrice: number;
  discountType?: 'none' | 'fixed' | 'percent';
  discountValue?: number;
  discountAmount?: number;
  total: number;
  warranty?: string;
}

export interface SaleReturnRecord {
  id: string;
  date: string;
  items: Array<{
    productId: string;
    productName: string;
    qty: number;
    autoAmount: number;
  }>;
  autoRefundAmount: number;
  actualRefundAmount: number;
  isCustomAmount: boolean;
  dueReduced: number;
  cashRefunded: number;
  reason: string;
  createdByName?: string;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerWhatsapp?: string;
  customerAddress?: string;
  saleType: 'retail' | 'wholesale';
  items: SaleItem[];
  subtotal: number;
  discountType: 'none' | 'fixed' | 'percent';
  discountValue: number;
  discountAmount: number;
  serviceCharge: number;
  additionalCharge: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  refundedAmount: number;
  returnHistory?: SaleReturnRecord[];
  status: 'completed' | 'partial_refund' | 'refunded';
  paymentMethod: PaymentMethod;
  date: string;
  note?: string;
  createdBy?: string;
  createdByName?: string;
}

export interface SaleProfitSnapshot {
  id: string;
  saleId: string;
  invoiceNumber: string;
  totalCogs: number;
  netProductRevenue: number;
  grossProfit: number;
  serviceIncome: number;
  refundedCogs: number;
  itemCosts: Array<{
    productId: string;
    productName: string;
    quantity: number;
    returnedQty: number;
    unitCostAtSale: number;
    unitSellPrice: number;
  }>;
  date: string;
}

export interface ServiceUsedPart {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCostAtUse?: number;
  total: number;
}

export type ServiceStatus = 'Pending' | 'In Progress' | 'Completed' | 'Delivered';

export interface ServiceJob {
  id: string;
  jobCardNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerWhatsapp?: string;
  bikeBrand: string;
  bikeModel: string;
  regNumber?: string;
  engineNumber?: string;
  chassisNumber?: string;
  mechanicName?: string;
  serviceType: string;
  usedParts: ServiceUsedPart[];
  partsCost: number;
  partsCogs?: number;
  serviceCharge: number;
  laborCharge: number;
  discount: number;
  totalBill: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  status: ServiceStatus;
  date: string;
  notes?: string;
  createdBy?: string;
}

export const EXPENSE_CATEGORIES = [
  'দোকান ভাড়া',
  'বিদ্যুৎ বিল',
  'কর্মচারীর বেতন',
  'পরিবহন',
  'পণ্য ক্রয়',
  'মেরামত',
  'খাবার খরচ',
  'অন্যান্য খরচ',
] as const;

export interface Expense {
  id: string;
  name: string;
  category: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  description?: string;
  receiptPhoto?: string;
  createdBy?: string;
}

export interface Employee {
  id: string;
  code: string;
  name: string;
  photo?: string;
  phone: string;
  email?: string;
  address?: string;
  designation: string;
  joiningDate: string;
  salaryType: 'daily' | 'monthly';
  dailySalary: number;
  monthlySalary: number;
  advanceSalary: number;
  paidSalary: number;
  salaryDue: number;
  status: 'active' | 'inactive';
}

export interface SalaryPayment {
  id: string;
  receiptNumber: string;
  employeeId: string;
  employeeName: string;
  type: 'salary' | 'advance';
  amount: number;
  monthLabel?: string;
  paymentMethod: PaymentMethod;
  date: string;
  note?: string;
  createdBy?: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  status: 'present' | 'absent' | 'half_day' | 'leave';
  note?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  description: string;
  date: string;
  category: string;
  priority: 'low' | 'medium' | 'high';
  reminderDate?: string;
  attachment?: string;
  pinned: boolean;
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type:
    | 'low_stock'
    | 'out_of_stock'
    | 'customer_due'
    | 'supplier_due'
    | 'salary_due'
    | 'expiry'
    | 'service'
    | 'backup'
    | 'payment'
    | 'summary';
  read: boolean;
  date: string;
  actionPage?: AppPage;
  entityId?: string;
  isDynamic?: boolean;
}

export interface AuditLog {
  id: string;
  action: string;
  entity: string;
  entityId?: string;
  details: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  timestamp: string;
}

export interface WhatsAppTemplates {
  salesReceipt: string;
  dueReminder: string;
  paymentConfirmation: string;
  serviceCompletion: string;
  warrantyMessage: string;
}

export interface GarageSettings {
  id: string;
  garageName: string;
  garageLogo?: string;
  garageBanner?: string;
  posShopName?: string;
  address: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  invoiceFooter: string;
  defaultPaperSize: PaperSize;
  language: AppLanguage;
  theme: 'light' | 'dark';
  autoLogoutMinutes: number;
  lowStockAlertEnabled: boolean;
  expiryAlertDays: number;
  lastBackupAt?: string;
  whatsappTemplates: WhatsAppTemplates;
}

export interface ReceiptDocument {
  kind: 'sale' | 'payment' | 'purchase' | 'salary' | 'service';
  title: string;
  number: string;
  date: string;
  partyLabel: string;
  partyName: string;
  partyPhone?: string;
  partyWhatsapp?: string;
  partyAddress?: string;
  items: Array<{
    name: string;
    qty: number;
    unitPrice: number;
    total: number;
    extra?: string;
  }>;
  subtotal: number;
  discount?: number;
  serviceCharge?: number;
  additionalCharge?: number;
  previousDue?: number;
  returnAmount?: number;
  dueReducedByReturn?: number;
  customerRefundAmount?: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: string;
  note?: string;
  extraMeta?: Array<{ label: string; value: string }>;
}

export const PRODUCT_CATEGORIES = [
  'Engine Oil',
  'Spare Parts',
  'Tire',
  'Tube',
  'Battery',
  'Helmet',
  'Lubricant',
  'Brake & Chain',
  'Filter & Spark Plug',
  'Lighting & Electrical',
  'Accessories',
  'Body Parts',
] as const;

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Bank'];

export const PRODUCT_UNITS = ['Pcs', 'Ltr', 'Set', 'Pair', 'Box', 'Bottle', 'Roll', 'Kg'] as const;
