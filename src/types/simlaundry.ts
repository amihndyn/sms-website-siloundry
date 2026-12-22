export type RoleCode = 'ADMIN' | 'PETUGAS' | 'KASIR' | 'ORANG_TUA';

export type PricingMethod = 'PER_KG' | 'PER_ITEM';

export type ServiceCategory = 'KILOAN' | 'SATUAN' | 'KHUSUS';

export type PaymentStatus =
  | 'BELUM_DIBAYAR'
  | 'MENUNGGU_VERIFIKASI'
  | 'DIBAYAR_SEBAGIAN'
  | 'LUNAS'
  | 'REFUND'
  | 'DIBATALKAN';

export type HandoverMethod =
  | 'AMBIL_SISWA'
  | 'AMBIL_ORANG_TUA'
  | 'ANTAR_KELAS'
  | 'ANTAR_ASRAMA';

export type ComplaintStatus =
  | 'PENGADUAN_BARU'
  | 'SEDANG_DITINJAU'
  | 'DALAM_PENANGANAN'
  | 'SELESAI'
  | 'DITOLAK';

export type ComplaintCategory =
  | 'Pakaian Hilang'
  | 'Pakaian Tertukar'
  | 'Pakaian Rusak'
  | 'Pakaian Kurang Bersih'
  | 'Keterlambatan'
  | 'Kesalahan Tagihan'
  | 'Pelayanan Lainnya';

export interface AuthUser {
  id: string;
  role: RoleCode;
  roleName: string;
  fullName: string;
  email: string;
  phone: string;
  staffCode?: string;
  position?: string;
  parentId?: string;
  linkedStudentIds?: string[];
}

export interface ClassRoom {
  id: string;
  name: string;
  gradeLevel: number;
  academicYear: string;
  homeroom: string;
  isActive: boolean;
}

export interface ParentRecord {
  id: string;
  userId?: string;
  fullName: string;
  whatsapp: string;
  email: string;
  address: string;
  studentIds: string[];
}

export interface StudentRecord {
  id: string;
  nis: string;
  fullName: string;
  photoInitials: string;
  classId: string;
  className: string;
  academicYear: string;
  parentId: string;
  parentName: string;
  parentWhatsapp: string;
  dormitory: string;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  totalOrders?: number;
  totalPaid?: number;
  unpaidBalance?: number;
}

export interface LaundryServiceRecord {
  id: string;
  code: string;
  name: string;
  category: ServiceCategory;
  pricingMethod: PricingMethod;
  unitPrice: number;
  minWeightKg: number;
  estimatedHours: number;
  surchargeAmount: number;
  description: string;
  isActive: boolean;
  deletedAt: string | null;
  priceHistory: Array<{
    id: string;
    unitPrice: number;
    minWeightKg: number;
    effectiveFrom: string;
  }>;
}

export interface LaundryStatusConfig {
  id: string;
  code: string;
  label: string;
  sequence: number;
  isActive: boolean;
  isTerminal: boolean;
}

export interface OrderItemSnapshot {
  id: string;
  serviceId: string;
  serviceNameSnapshot: string;
  serviceCategorySnapshot: ServiceCategory;
  pricingMethodSnapshot: PricingMethod;
  unitPriceSnapshot: number;
  minWeightSnapshot: number;
  quantity: number;
  weightKg: number;
  itemName?: string;
  lineTotal: number;
  notes?: string;
}

export interface OrderConditionRecord {
  id: string;
  itemCount: number;
  colorSummary: string;
  initialState: string;
  visibleStains: string;
  preExistingDamage: string;
  specialItems: string;
  photoDataUrl?: string;
  createdAt: string;
}

export interface OrderStatusHistoryRecord {
  id: string;
  prevStatusCode: string | null;
  prevStatusLabel: string | null;
  nextStatusCode: string;
  nextStatusLabel: string;
  changedById: string;
  changedByName: string;
  changedByRole: RoleCode;
  notes: string;
  changedAt: string;
}

export interface OrderLabelRecord {
  id: string;
  labelType: 'KANTONG' | 'ITEM';
  labelCode: string;
  itemSummary: string;
  printedAt: string | null;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  paymentNumber: string;
  orderId: string;
  orderNumber: string;
  studentName: string;
  methodCode: string;
  methodName: string;
  amount: number;
  status: PaymentStatus;
  proofDataUrl?: string;
  referenceCode?: string;
  notes?: string;
  recordedById: string;
  recordedByName: string;
  paidAt: string;
  verifications: Array<{
    id: string;
    verifiedById: string;
    verifiedByName: string;
    approved: boolean;
    notes: string;
    verifiedAt: string;
  }>;
}

export interface RefundRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  amount: number;
  reason: string;
  processedById: string;
  processedByName: string;
  refundedAt: string;
}

export interface LaundryOrderRecord {
  id: string;
  orderNumber: string;
  studentId: string;
  studentNis: string;
  studentName: string;
  classNameSnapshot: string;
  academicYearSnapshot: string;
  parentName: string;
  parentWhatsapp: string;
  dormitory: string;
  statusCode: string;
  statusLabel: string;
  paymentStatus: PaymentStatus;
  receivedAt: string;
  estimatedReadyAt: string;
  completedAt: string | null;
  totalWeightKg: number;
  totalItemCount: number;
  subtotalAmount: number;
  surchargeAmount: number;
  discountAmount: number;
  voucherCode?: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  customerNotes: string;
  staffNotes: string;
  handover?: {
    method: HandoverMethod;
    recipientName: string;
    confirmedAt: string;
    staffName: string;
    verifiedItemCount: number;
    checklistConfirmed: boolean;
    notes: string;
  };
  items: OrderItemSnapshot[];
  condition: OrderConditionRecord;
  statusHistory: OrderStatusHistoryRecord[];
  labels: OrderLabelRecord[];
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  review?: {
    id: string;
    rating: number;
    comment: string;
    createdAt: string;
  };
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintRecord {
  id: string;
  ticketCode: string;
  orderId: string;
  orderNumber: string;
  studentId: string;
  studentName: string;
  className: string;
  category: ComplaintCategory;
  description: string;
  photoDataUrl?: string;
  status: ComplaintStatus;
  resolution: string;
  createdAt: string;
  updatedAt: string;
  histories: Array<{
    id: string;
    status: ComplaintStatus;
    note: string;
    actorName: string;
    createdAt: string;
  }>;
}

export interface InventoryItemRecord {
  id: string;
  name: string;
  category: string;
  stockQty: number;
  unit: string;
  minStockQty: number;
  lastBuyDate: string;
  unitPrice: number;
  supplier: string;
  isActive: boolean;
  transactions: Array<{
    id: string;
    type: 'MASUK' | 'KELUAR';
    quantity: number;
    notes: string;
    actorName: string;
    createdAt: string;
  }>;
}

export interface StaffRecord {
  id: string;
  userId: string;
  staffCode: string;
  fullName: string;
  position: string;
  role: RoleCode;
  whatsapp: string;
  email: string;
  isActive: boolean;
  processedOrdersCount: number;
  statusChangesCount: number;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  channel: 'INTERNAL' | 'EMAIL' | 'WHATSAPP';
  orderNumber?: string;
  isRead: boolean;
  whatsappStatus: 'DISABLED' | 'SENT' | 'SKIPPED';
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface PaymentMethodRecord {
  id: string;
  code: string;
  name: string;
  accountNumber: string;
  accountHolder: string;
  isActive: boolean;
}

export interface SchoolSettingsRecord {
  schoolName: string;
  unitName: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  operatingHours: string;
  dropOffSchedule: string;
  deliverySchedule: string;
  orderNumberPrefix: string;
  minOrderAmount: number;
  inventoryEnabled: boolean;
  emailNotifyEnabled: boolean;
  whatsappConfigured: boolean;
  storageEngine: string;
  vouchers: Array<{
    code: string;
    label: string;
    discountPercent: number;
    maxDiscount: number;
    isActive: boolean;
  }>;
  paymentMethods: PaymentMethodRecord[];
}

export interface DashboardPayload {
  kpis: {
    ordersToday: number;
    newOrders: number;
    inProgressOrders: number;
    readyForPickup: number;
    completedOrders: number;
    unpaidOrders: number;
    revenueToday: number;
    totalReceivables: number;
  };
  charts: {
    dailyOrders: Array<{ date: string; orders: number; revenue: number }>;
    monthlyOrders: Array<{ month: string; orders: number; revenue: number }>;
    ordersByStatus: Array<{ status: string; count: number }>;
    topServices: Array<{ name: string; count: number; revenue: number }>;
    transactionsByClass: Array<{ className: string; orders: number; revenue: number }>;
    customerTrend: Array<{ month: string; activeStudents: number; orders: number }>;
  };
  recentActivity: Array<{
    id: string;
    orderNumber: string;
    studentName: string;
    className: string;
    serviceSummary: string;
    weightKg: number;
    itemCount: number;
    totalAmount: number;
    statusCode: string;
    statusLabel: string;
    paymentStatus: PaymentStatus;
    createdAt: string;
  }>;
}
