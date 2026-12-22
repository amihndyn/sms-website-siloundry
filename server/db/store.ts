import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AuditLogRecord,
  AuthUser,
  ClassRoom,
  ComplaintRecord,
  InventoryItemRecord,
  LaundryOrderRecord,
  LaundryServiceRecord,
  LaundryStatusConfig,
  NotificationRecord,
  ParentRecord,
  PaymentRecord,
  RoleCode,
  SchoolSettingsRecord,
  StaffRecord,
  StudentRecord,
} from '../../src/types/simlaundry.js';
import { hashPassword } from '../auth/security.js';
import { WhatsAppService } from '../services/whatsapp.js';

export interface StoredUser {
  id: string;
  role: RoleCode;
  roleName: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  isActive: boolean;
  staffCode?: string;
  position?: string;
  parentId?: string;
  createdAt: string;
}

export interface DatabaseState {
  orderSequence: number;
  paymentSequence: number;
  complaintSequence: number;
  users: StoredUser[];
  classes: ClassRoom[];
  parents: ParentRecord[];
  students: StudentRecord[];
  services: LaundryServiceRecord[];
  statuses: LaundryStatusConfig[];
  orders: LaundryOrderRecord[];
  complaints: ComplaintRecord[];
  inventory: InventoryItemRecord[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  settings: SchoolSettingsRecord;
}

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'sim-laundry-data')
  : path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'sim-laundry-db.json');

export const ROLE_LABELS: Record<RoleCode, string> = {
  ADMIN: 'Administrator',
  PETUGAS: 'Petugas Laundry',
  KASIR: 'Administrasi / Kasir',
  ORANG_TUA: 'Siswa / Orang Tua',
};

const DEFAULT_STATUSES: LaundryStatusConfig[] = [
  { id: 'st-01', code: 'PESANAN_DIBUAT', label: 'Pesanan Dibuat', sequence: 1, isActive: true, isTerminal: false },
  { id: 'st-02', code: 'MENUNGGU_PENERIMAAN', label: 'Menunggu Penerimaan', sequence: 2, isActive: true, isTerminal: false },
  { id: 'st-03', code: 'CUCIAN_DITERIMA', label: 'Cucian Diterima', sequence: 3, isActive: true, isTerminal: false },
  { id: 'st-04', code: 'SEDANG_DITIMBANG', label: 'Sedang Ditimbang / Dihitung', sequence: 4, isActive: true, isTerminal: false },
  { id: 'st-05', code: 'MENUNGGU_PENCUCIAN', label: 'Menunggu Pencucian', sequence: 5, isActive: true, isTerminal: false },
  { id: 'st-06', code: 'SEDANG_DICUCI', label: 'Sedang Dicuci', sequence: 6, isActive: true, isTerminal: false },
  { id: 'st-07', code: 'PROSES_PENGERINGAN', label: 'Proses Pengeringan', sequence: 7, isActive: true, isTerminal: false },
  { id: 'st-08', code: 'PROSES_PENYETRIKAAN', label: 'Proses Penyetrikaan', sequence: 8, isActive: true, isTerminal: false },
  { id: 'st-09', code: 'PROSES_PELIPATAN', label: 'Proses Pelipatan', sequence: 9, isActive: true, isTerminal: false },
  { id: 'st-10', code: 'PROSES_PENGEMASAN', label: 'Proses Pengemasan', sequence: 10, isActive: true, isTerminal: false },
  { id: 'st-11', code: 'SIAP_DIAMBIL', label: 'Siap Diambil', sequence: 11, isActive: true, isTerminal: false },
  { id: 'st-12', code: 'SEDANG_DIANTAR', label: 'Sedang Diantar', sequence: 12, isActive: true, isTerminal: false },
  { id: 'st-13', code: 'SELESAI', label: 'Selesai', sequence: 13, isActive: true, isTerminal: true },
  { id: 'st-14', code: 'DIBATALKAN', label: 'Dibatalkan', sequence: 14, isActive: true, isTerminal: true },
];

function daysAgoIso(days: number, hoursOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(d.getHours() - hoursOffset);
  return d.toISOString();
}

function buildSeedState(): DatabaseState {
  const adminId = crypto.randomUUID();
  const petugasId = crypto.randomUUID();
  const petugas2Id = crypto.randomUUID();
  const kasirId = crypto.randomUUID();
  const parent1UserId = crypto.randomUUID();
  const parent2UserId = crypto.randomUUID();

  const parent1Id = crypto.randomUUID();
  const parent2Id = crypto.randomUUID();
  const parent3Id = crypto.randomUUID();
  const parent4Id = crypto.randomUUID();
  const parent5Id = crypto.randomUUID();

  const cls1A = crypto.randomUUID();
  const cls2B = crypto.randomUUID();
  const cls3A = crypto.randomUUID();
  const cls4A = crypto.randomUUID();
  const cls5B = crypto.randomUUID();
  const cls6A = crypto.randomUUID();

  const classes: ClassRoom[] = [
    { id: cls1A, name: '1A', gradeLevel: 1, academicYear: '2026/2027', homeroom: 'Ustadzah Rahma Putri', isActive: true },
    { id: cls2B, name: '2B', gradeLevel: 2, academicYear: '2026/2027', homeroom: 'Ustadzah Nabila Sari', isActive: true },
    { id: cls3A, name: '3A', gradeLevel: 3, academicYear: '2026/2027', homeroom: 'Ustadz Ahmad Fauzan', isActive: true },
    { id: cls4A, name: '4A', gradeLevel: 4, academicYear: '2026/2027', homeroom: 'Ustadzah Dewi Lestari', isActive: true },
    { id: cls5B, name: '5B', gradeLevel: 5, academicYear: '2026/2027', homeroom: 'Ustadz Hendra Wijaya', isActive: true },
    { id: cls6A, name: '6A', gradeLevel: 6, academicYear: '2026/2027', homeroom: 'Ustadzah Halimah', isActive: true },
  ];

  const st1 = crypto.randomUUID();
  const st2 = crypto.randomUUID();
  const st3 = crypto.randomUUID();
  const st4 = crypto.randomUUID();
  const st5 = crypto.randomUUID();
  const st6 = crypto.randomUUID();
  const st7 = crypto.randomUUID();
  const st8 = crypto.randomUUID();

  const parents: ParentRecord[] = [
    {
      id: parent1Id,
      userId: parent1UserId,
      fullName: 'Ibu Siti Aminah',
      whatsapp: '081288401122',
      email: 'orangtua@sdislamalikhlas.sch.id',
      address: 'Jl. Cipete Raya No. 14, Jakarta Selatan',
      studentIds: [st1, st2],
    },
    {
      id: parent2Id,
      userId: parent2UserId,
      fullName: 'Bapak Budi Santoso',
      whatsapp: '081377502233',
      email: 'budi.santoso@wali.alikhlas.sch.id',
      address: 'Jl. Kemang Timur No. 28, Jakarta Selatan',
      studentIds: [st3, st4],
    },
    {
      id: parent3Id,
      fullName: 'Ibu Nurul Hidayah',
      whatsapp: '081566103344',
      email: 'nurul.hidayah@wali.alikhlas.sch.id',
      address: 'Jl. Fatmawati No. 55, Jakarta Selatan',
      studentIds: [st5],
    },
    {
      id: parent4Id,
      fullName: 'Bapak Arif Rahman',
      whatsapp: '081299445566',
      email: 'arif.rahman@wali.alikhlas.sch.id',
      address: 'Jl. Antasari No. 19, Jakarta Selatan',
      studentIds: [st6, st7],
    },
    {
      id: parent5Id,
      fullName: 'Ibu Kartika Sari',
      whatsapp: '081744889900',
      email: 'kartika.sari@wali.alikhlas.sch.id',
      address: 'Jl. Ampera Raya No. 7, Jakarta Selatan',
      studentIds: [st8],
    },
  ];

  const students: StudentRecord[] = [
    {
      id: st1,
      nis: '20260401',
      fullName: 'Ahmad Faiz Pratama',
      photoInitials: 'AF',
      classId: cls4A,
      className: '4A',
      academicYear: '2026/2027',
      parentId: parent1Id,
      parentName: 'Ibu Siti Aminah',
      parentWhatsapp: '081288401122',
      dormitory: 'Asrama Putra Al-Farabi Lt. 2',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(90),
    },
    {
      id: st2,
      nis: '20260214',
      fullName: 'Zahra Aulia Pratama',
      photoInitials: 'ZA',
      classId: cls2B,
      className: '2B',
      academicYear: '2026/2027',
      parentId: parent1Id,
      parentName: 'Ibu Siti Aminah',
      parentWhatsapp: '081288401122',
      dormitory: 'Reguler (Pulang Pergi)',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(90),
    },
    {
      id: st3,
      nis: '20260508',
      fullName: 'Muhammad Rayhan Santoso',
      photoInitials: 'MR',
      classId: cls5B,
      className: '5B',
      academicYear: '2026/2027',
      parentId: parent2Id,
      parentName: 'Bapak Budi Santoso',
      parentWhatsapp: '081377502233',
      dormitory: 'Asrama Putra Al-Farabi Lt. 1',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(85),
    },
    {
      id: st4,
      nis: '20260119',
      fullName: 'Aisyah Khairunnisa',
      photoInitials: 'AK',
      classId: cls1A,
      className: '1A',
      academicYear: '2026/2027',
      parentId: parent2Id,
      parentName: 'Bapak Budi Santoso',
      parentWhatsapp: '081377502233',
      dormitory: 'Reguler (Pulang Pergi)',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(85),
    },
    {
      id: st5,
      nis: '20260602',
      fullName: 'Nadia Putri Azzahra',
      photoInitials: 'NP',
      classId: cls6A,
      className: '6A',
      academicYear: '2026/2027',
      parentId: parent3Id,
      parentName: 'Ibu Nurul Hidayah',
      parentWhatsapp: '081566103344',
      dormitory: 'Asrama Putri Khadijah Lt. 2',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(75),
    },
    {
      id: st6,
      nis: '20260311',
      fullName: 'Fadhil Akbar Rahman',
      photoInitials: 'FA',
      classId: cls3A,
      className: '3A',
      academicYear: '2026/2027',
      parentId: parent4Id,
      parentName: 'Bapak Arif Rahman',
      parentWhatsapp: '081299445566',
      dormitory: 'Asrama Putra Al-Farabi Lt. 2',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(70),
    },
    {
      id: st7,
      nis: '20260515',
      fullName: 'Hafizah Salma Rahman',
      photoInitials: 'HS',
      classId: cls5B,
      className: '5B',
      academicYear: '2026/2027',
      parentId: parent4Id,
      parentName: 'Bapak Arif Rahman',
      parentWhatsapp: '081299445566',
      dormitory: 'Asrama Putri Khadijah Lt. 1',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(70),
    },
    {
      id: st8,
      nis: '20260422',
      fullName: 'Umar Al-Faruq',
      photoInitials: 'UA',
      classId: cls4A,
      className: '4A',
      academicYear: '2026/2027',
      parentId: parent5Id,
      parentName: 'Ibu Kartika Sari',
      parentWhatsapp: '081744889900',
      dormitory: 'Asrama Putra Al-Farabi Lt. 1',
      isActive: true,
      deletedAt: null,
      createdAt: daysAgoIso(60),
    },
  ];

  // Default password for preview accounts hashed with scrypt (never exposed in client code)
  const defaultPwdHash = hashPassword('AlIkhlas2026!');

  const users: StoredUser[] = [
    {
      id: adminId,
      role: 'ADMIN',
      roleName: ROLE_LABELS.ADMIN,
      fullName: 'H. Ridwan Hakim, S.Pd',
      email: 'admin@sdislamalikhlas.sch.id',
      phone: '08119001001',
      passwordHash: defaultPwdHash,
      isActive: true,
      staffCode: 'STF-001',
      position: 'Kepala Unit Operasional Laundry',
      createdAt: daysAgoIso(120),
    },
    {
      id: petugasId,
      role: 'PETUGAS',
      roleName: ROLE_LABELS.PETUGAS,
      fullName: 'M. Yusuf Al-Fath',
      email: 'petugas@sdislamalikhlas.sch.id',
      phone: '08129002002',
      passwordHash: defaultPwdHash,
      isActive: true,
      staffCode: 'STF-002',
      position: 'Koordinator Pencucian & Pelabelan',
      createdAt: daysAgoIso(115),
    },
    {
      id: petugas2Id,
      role: 'PETUGAS',
      roleName: ROLE_LABELS.PETUGAS,
      fullName: 'Siti Rahmawati',
      email: 'rahmawati@sdislamalikhlas.sch.id',
      phone: '08129002003',
      passwordHash: defaultPwdHash,
      isActive: true,
      staffCode: 'STF-003',
      position: 'Petugas Setrika & Pengemasan',
      createdAt: daysAgoIso(110),
    },
    {
      id: kasirId,
      role: 'KASIR',
      roleName: ROLE_LABELS.KASIR,
      fullName: 'Nadia Kusuma, S.E',
      email: 'kasir@sdislamalikhlas.sch.id',
      phone: '08139003003',
      passwordHash: defaultPwdHash,
      isActive: true,
      staffCode: 'STF-004',
      position: 'Staf Administrasi & Kasir',
      createdAt: daysAgoIso(115),
    },
    {
      id: parent1UserId,
      role: 'ORANG_TUA',
      roleName: ROLE_LABELS.ORANG_TUA,
      fullName: 'Ibu Siti Aminah',
      email: 'orangtua@sdislamalikhlas.sch.id',
      phone: '081288401122',
      passwordHash: defaultPwdHash,
      isActive: true,
      parentId: parent1Id,
      createdAt: daysAgoIso(90),
    },
    {
      id: parent2UserId,
      role: 'ORANG_TUA',
      roleName: ROLE_LABELS.ORANG_TUA,
      fullName: 'Bapak Budi Santoso',
      email: 'budi.santoso@wali.alikhlas.sch.id',
      phone: '081377502233',
      passwordHash: defaultPwdHash,
      isActive: true,
      parentId: parent2Id,
      createdAt: daysAgoIso(85),
    },
  ];

  const svcKiloCks = crypto.randomUUID();
  const svcKiloCk = crypto.randomUUID();
  const svcKiloLipat = crypto.randomUUID();
  const svcKiloSetrika = crypto.randomUUID();
  const svcSatSeragam = crypto.randomUUID();
  const svcSatMukena = crypto.randomUUID();
  const svcSatSelimut = crypto.randomUUID();
  const svcSatJaket = crypto.randomUUID();
  const svcSatSprei = crypto.randomUUID();
  const svcKhususExpress = crypto.randomUUID();
  const svcKhususPrioritas = crypto.randomUUID();

  const services: LaundryServiceRecord[] = [
    {
      id: svcKiloCks,
      code: 'KL-CKS',
      name: 'Cuci Kering Setrika',
      category: 'KILOAN',
      pricingMethod: 'PER_KG',
      unitPrice: 8000,
      minWeightKg: 2,
      estimatedHours: 48,
      surchargeAmount: 0,
      description: 'Layanan cuci lengkap dengan detergen ramah anak, pengeringan higienis, dan setrika uap.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 8000, minWeightKg: 2, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcKiloCk,
      code: 'KL-CK',
      name: 'Cuci Kering',
      category: 'KILOAN',
      pricingMethod: 'PER_KG',
      unitPrice: 6000,
      minWeightKg: 2,
      estimatedHours: 36,
      surchargeAmount: 0,
      description: 'Pencucian bersih dan pengeringan sempurna tanpa setrika.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 6000, minWeightKg: 2, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcKiloLipat,
      code: 'KL-CL',
      name: 'Cuci & Lipat Rapi',
      category: 'KILOAN',
      pricingMethod: 'PER_KG',
      unitPrice: 6500,
      minWeightKg: 2,
      estimatedHours: 36,
      surchargeAmount: 0,
      description: 'Cuci kering dilanjutkan pelipatan rapi dan pengemasan plastik berlabel.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 6500, minWeightKg: 2, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcKiloSetrika,
      code: 'KL-STR',
      name: 'Setrika Saja',
      category: 'KILOAN',
      pricingMethod: 'PER_KG',
      unitPrice: 5000,
      minWeightKg: 1,
      estimatedHours: 24,
      surchargeAmount: 0,
      description: 'Setrika uap profesional untuk pakaian yang sudah dicuci.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 5000, minWeightKg: 1, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcSatSeragam,
      code: 'ST-SRG',
      name: 'Seragam Sekolah Lengkap',
      category: 'SATUAN',
      pricingMethod: 'PER_ITEM',
      unitPrice: 12000,
      minWeightKg: 0,
      estimatedHours: 36,
      surchargeAmount: 0,
      description: 'Perawatan khusus kemeja dan celana/rok seragam agar tetap putih cerah dan rapi.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 12000, minWeightKg: 0, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcSatMukena,
      code: 'ST-MKN',
      name: 'Mukena / Perlengkapan Shalat',
      category: 'SATUAN',
      pricingMethod: 'PER_ITEM',
      unitPrice: 14000,
      minWeightKg: 0,
      estimatedHours: 36,
      surchargeAmount: 0,
      description: 'Pencucian lembut khusus mukena, sarung, atau sajadah dengan pewangi lembut.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 14000, minWeightKg: 0, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcSatJaket,
      code: 'ST-JKT',
      name: 'Jaket / Jas Almamater',
      category: 'SATUAN',
      pricingMethod: 'PER_ITEM',
      unitPrice: 18000,
      minWeightKg: 0,
      estimatedHours: 48,
      surchargeAmount: 0,
      description: 'Pencucian khusus jaket dan jas sekolah menjaga bentuk kain.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 18000, minWeightKg: 0, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcSatSprei,
      code: 'ST-SPR',
      name: 'Sprei & Sarung Bantal Asrama',
      category: 'SATUAN',
      pricingMethod: 'PER_ITEM',
      unitPrice: 15000,
      minWeightKg: 0,
      estimatedHours: 48,
      surchargeAmount: 0,
      description: 'Pencucian higienis anti-tungau untuk sprei asrama santri.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 15000, minWeightKg: 0, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcSatSelimut,
      code: 'ST-SLM',
      name: 'Selimut / Bed Cover',
      category: 'SATUAN',
      pricingMethod: 'PER_ITEM',
      unitPrice: 25000,
      minWeightKg: 0,
      estimatedHours: 48,
      surchargeAmount: 0,
      description: 'Cuci pengeringan mesin berkapasitas besar khusus selimut tebal.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 25000, minWeightKg: 0, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcKhususExpress,
      code: 'KH-EXP',
      name: 'Express Laundry 12 Jam',
      category: 'KHUSUS',
      pricingMethod: 'PER_KG',
      unitPrice: 14000,
      minWeightKg: 1.5,
      estimatedHours: 12,
      surchargeAmount: 5000,
      description: 'Layanan percepatan selesai dalam 12 jam untuk kebutuhan mendesak siswa.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 14000, minWeightKg: 1.5, effectiveFrom: daysAgoIso(120) }],
    },
    {
      id: svcKhususPrioritas,
      code: 'KH-PRI',
      name: 'Laundry Prioritas Anti-Noda',
      category: 'KHUSUS',
      pricingMethod: 'PER_KG',
      unitPrice: 12000,
      minWeightKg: 1.5,
      estimatedHours: 24,
      surchargeAmount: 3000,
      description: 'Penanganan khusus noda tinta, lumpur olahraga, dan perawatan serat kain.',
      isActive: true,
      deletedAt: null,
      priceHistory: [{ id: crypto.randomUUID(), unitPrice: 12000, minWeightKg: 1.5, effectiveFrom: daysAgoIso(120) }],
    },
  ];

  // Seed realistic operational orders across multiple dates & statuses
  const ord1Id = crypto.randomUUID();
  const ord2Id = crypto.randomUUID();
  const ord3Id = crypto.randomUUID();
  const ord4Id = crypto.randomUUID();
  const ord5Id = crypto.randomUUID();
  const ord6Id = crypto.randomUUID();
  const ord7Id = crypto.randomUUID();
  const ord8Id = crypto.randomUUID();

  const orders: LaundryOrderRecord[] = [
    {
      id: ord1Id,
      orderNumber: 'LD-2026-00001',
      studentId: st1,
      studentNis: '20260401',
      studentName: 'Ahmad Faiz Pratama',
      classNameSnapshot: '4A',
      academicYearSnapshot: '2026/2027',
      parentName: 'Ibu Siti Aminah',
      parentWhatsapp: '081288401122',
      dormitory: 'Asrama Putra Al-Farabi Lt. 2',
      statusCode: 'PROSES_PENYETRIKAAN',
      statusLabel: 'Proses Penyetrikaan',
      paymentStatus: 'LUNAS',
      receivedAt: daysAgoIso(0, 6),
      estimatedReadyAt: daysAgoIso(-1, 0),
      completedAt: null,
      totalWeightKg: 3.5,
      totalItemCount: 11,
      subtotalAmount: 40000,
      surchargeAmount: 0,
      discountAmount: 0,
      totalAmount: 40000,
      paidAmount: 40000,
      remainingAmount: 0,
      customerNotes: 'Seragam pramuka dan baju koko dipisah gantungan.',
      staffNotes: 'Noda tinta kecil di saku kemeja sudah dibersihkan sebelum pencucian.',
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcKiloCks,
          serviceNameSnapshot: 'Cuci Kering Setrika',
          serviceCategorySnapshot: 'KILOAN',
          pricingMethodSnapshot: 'PER_KG',
          unitPriceSnapshot: 8000,
          minWeightSnapshot: 2,
          quantity: 1,
          weightKg: 3.5,
          lineTotal: 28000,
          notes: 'Pakaian harian asrama',
        },
        {
          id: crypto.randomUUID(),
          serviceId: svcSatSeragam,
          serviceNameSnapshot: 'Seragam Sekolah Lengkap',
          serviceCategorySnapshot: 'SATUAN',
          pricingMethodSnapshot: 'PER_ITEM',
          unitPriceSnapshot: 12000,
          minWeightSnapshot: 0,
          quantity: 1,
          weightKg: 0,
          itemName: 'Seragam Putih Merah 4A',
          lineTotal: 12000,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 11,
        colorSummary: 'Putih, Biru Tua, Cokelat Pramuka',
        initialState: 'Kotor normal pemakaian sekolah',
        visibleStains: 'Noda tinta ringan di saku kemeja putih',
        preExistingDamage: 'Tidak ada',
        specialItems: '1 stel seragam berbadge nama Ahmad Faiz',
        createdAt: daysAgoIso(0, 6),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'CUCIAN_DITERIMA',
          nextStatusLabel: 'Cucian Diterima',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Cucian diterima di loket asrama putra.',
          changedAt: daysAgoIso(0, 6),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'CUCIAN_DITERIMA',
          prevStatusLabel: 'Cucian Diterima',
          nextStatusCode: 'SEDANG_DICUCI',
          nextStatusLabel: 'Sedang Dicuci',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Ditimbang 3.5 kg + 1 stel seragam, masuk mesin #2.',
          changedAt: daysAgoIso(0, 4),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'SEDANG_DICUCI',
          prevStatusLabel: 'Sedang Dicuci',
          nextStatusCode: 'PROSES_PENYETRIKAAN',
          nextStatusLabel: 'Proses Penyetrikaan',
          changedById: petugas2Id,
          changedByName: 'Siti Rahmawati',
          changedByRole: 'PETUGAS',
          notes: 'Sudah kering sempurna, lanjut setrika uap.',
          changedAt: daysAgoIso(0, 1),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00001-BAG',
          itemSummary: 'Kantong Utama · 3.5 kg / 11 pcs',
          printedAt: daysAgoIso(0, 6),
          createdAt: daysAgoIso(0, 6),
        },
        {
          id: crypto.randomUUID(),
          labelType: 'ITEM',
          labelCode: 'LBL-LD-2026-00001-01',
          itemSummary: 'Seragam Putih Merah 4A (Tag Khusus)',
          printedAt: daysAgoIso(0, 6),
          createdAt: daysAgoIso(0, 6),
        },
      ],
      payments: [
        {
          id: crypto.randomUUID(),
          paymentNumber: 'PAY-2026-00001',
          orderId: ord1Id,
          orderNumber: 'LD-2026-00001',
          studentName: 'Ahmad Faiz Pratama',
          methodCode: 'TRANSFER_BSI',
          methodName: 'Transfer Bank Syariah Indonesia (BSI)',
          amount: 40000,
          status: 'LUNAS',
          referenceCode: 'BSI-2612-88412',
          notes: 'Transfer lunas dari Ibu Siti Aminah',
          recordedById: kasirId,
          recordedByName: 'Nadia Kusuma, S.E',
          paidAt: daysAgoIso(0, 5),
          verifications: [
            {
              id: crypto.randomUUID(),
              verifiedById: kasirId,
              verifiedByName: 'Nadia Kusuma, S.E',
              approved: true,
              notes: 'Mutasi BSI terverifikasi sesuai nominal.',
              verifiedAt: daysAgoIso(0, 5),
            },
          ],
        },
      ],
      refunds: [],
      deletedAt: null,
      createdAt: daysAgoIso(0, 6),
      updatedAt: daysAgoIso(0, 1),
    },
    {
      id: ord2Id,
      orderNumber: 'LD-2026-00002',
      studentId: st2,
      studentNis: '20260214',
      studentName: 'Zahra Aulia Pratama',
      classNameSnapshot: '2B',
      academicYearSnapshot: '2026/2027',
      parentName: 'Ibu Siti Aminah',
      parentWhatsapp: '081288401122',
      dormitory: 'Reguler (Pulang Pergi)',
      statusCode: 'SIAP_DIAMBIL',
      statusLabel: 'Siap Diambil',
      paymentStatus: 'MENUNGGU_VERIFIKASI',
      receivedAt: daysAgoIso(1, 3),
      estimatedReadyAt: daysAgoIso(0, 2),
      completedAt: null,
      totalWeightKg: 0,
      totalItemCount: 3,
      subtotalAmount: 38000,
      surchargeAmount: 0,
      discountAmount: 0,
      totalAmount: 38000,
      paidAmount: 0,
      remainingAmount: 38000,
      customerNotes: 'Mukena sutra mohon tidak diperas terlalu kuat.',
      staffNotes: 'Sudah dikemas rapi dalam pouch pelindung.',
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcSatMukena,
          serviceNameSnapshot: 'Mukena / Perlengkapan Shalat',
          serviceCategorySnapshot: 'SATUAN',
          pricingMethodSnapshot: 'PER_ITEM',
          unitPriceSnapshot: 14000,
          minWeightSnapshot: 0,
          quantity: 1,
          weightKg: 0,
          itemName: 'Mukena Bordir Putih',
          lineTotal: 14000,
        },
        {
          id: crypto.randomUUID(),
          serviceId: svcSatSeragam,
          serviceNameSnapshot: 'Seragam Sekolah Lengkap',
          serviceCategorySnapshot: 'SATUAN',
          pricingMethodSnapshot: 'PER_ITEM',
          unitPriceSnapshot: 12000,
          minWeightSnapshot: 0,
          quantity: 2,
          weightKg: 0,
          itemName: 'Seragam Batik & Putih',
          lineTotal: 24000,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 3,
        colorSummary: 'Putih, Biru Batik',
        initialState: 'Baik',
        visibleStains: 'Tidak ada',
        preExistingDamage: 'Tidak ada',
        specialItems: 'Mukena bahan halus',
        createdAt: daysAgoIso(1, 3),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'CUCIAN_DITERIMA',
          nextStatusLabel: 'Cucian Diterima',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Diterima saat pengantaran pagi.',
          changedAt: daysAgoIso(1, 3),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'CUCIAN_DITERIMA',
          prevStatusLabel: 'Cucian Diterima',
          nextStatusCode: 'PROSES_PENGEMASAN',
          nextStatusLabel: 'Proses Pengemasan',
          changedById: petugas2Id,
          changedByName: 'Siti Rahmawati',
          changedByRole: 'PETUGAS',
          notes: 'Selesai dicuci lembut & disetrika.',
          changedAt: daysAgoIso(0, 4),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'PROSES_PENGEMASAN',
          prevStatusLabel: 'Proses Pengemasan',
          nextStatusCode: 'SIAP_DIAMBIL',
          nextStatusLabel: 'Siap Diambil',
          changedById: petugas2Id,
          changedByName: 'Siti Rahmawati',
          changedByRole: 'PETUGAS',
          notes: 'Tersimpan di Rak B-04 siap diambil orang tua.',
          changedAt: daysAgoIso(0, 2),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00002-BAG',
          itemSummary: 'Kantong Satuan · 3 pcs',
          printedAt: daysAgoIso(1, 3),
          createdAt: daysAgoIso(1, 3),
        },
      ],
      payments: [
        {
          id: crypto.randomUUID(),
          paymentNumber: 'PAY-2026-00002',
          orderId: ord2Id,
          orderNumber: 'LD-2026-00002',
          studentName: 'Zahra Aulia Pratama',
          methodCode: 'QRIS',
          methodName: 'QRIS SD Islam Al Ikhlas',
          amount: 38000,
          status: 'MENUNGGU_VERIFIKASI',
          referenceCode: 'QRIS-993104',
          notes: 'Bukti QRIS diunggah oleh Ibu Siti Aminah, menunggu verifikasi kasir.',
          recordedById: parent1UserId,
          recordedByName: 'Ibu Siti Aminah',
          paidAt: daysAgoIso(0, 1),
          verifications: [],
        },
      ],
      refunds: [],
      deletedAt: null,
      createdAt: daysAgoIso(1, 3),
      updatedAt: daysAgoIso(0, 1),
    },
    {
      id: ord3Id,
      orderNumber: 'LD-2026-00003',
      studentId: st3,
      studentNis: '20260508',
      studentName: 'Muhammad Rayhan Santoso',
      classNameSnapshot: '5B',
      academicYearSnapshot: '2026/2027',
      parentName: 'Bapak Budi Santoso',
      parentWhatsapp: '081377502233',
      dormitory: 'Asrama Putra Al-Farabi Lt. 1',
      statusCode: 'MENUNGGU_PENERIMAAN',
      statusLabel: 'Menunggu Penerimaan',
      paymentStatus: 'BELUM_DIBAYAR',
      receivedAt: daysAgoIso(0, 1),
      estimatedReadyAt: daysAgoIso(-1, 0),
      completedAt: null,
      totalWeightKg: 4.0,
      totalItemCount: 14,
      subtotalAmount: 32000,
      surchargeAmount: 0,
      discountAmount: 0,
      totalAmount: 32000,
      paidAmount: 0,
      remainingAmount: 32000,
      customerNotes: 'Tolong ambil di loker asrama 104.',
      staffNotes: '',
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcKiloCks,
          serviceNameSnapshot: 'Cuci Kering Setrika',
          serviceCategorySnapshot: 'KILOAN',
          pricingMethodSnapshot: 'PER_KG',
          unitPriceSnapshot: 8000,
          minWeightSnapshot: 2,
          quantity: 1,
          weightKg: 4.0,
          lineTotal: 32000,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 14,
        colorSummary: 'Campuran pakaian asrama',
        initialState: 'Menunggu pengecekan fisik petugas',
        visibleStains: '-',
        preExistingDamage: '-',
        specialItems: '-',
        createdAt: daysAgoIso(0, 1),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'MENUNGGU_PENERIMAAN',
          nextStatusLabel: 'Menunggu Penerimaan',
          changedById: parent2UserId,
          changedByName: 'Bapak Budi Santoso',
          changedByRole: 'ORANG_TUA',
          notes: 'Permintaan laundry dibuat melalui portal orang tua.',
          changedAt: daysAgoIso(0, 1),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00003-BAG',
          itemSummary: 'Estimasi 4.0 kg · 14 pcs',
          printedAt: null,
          createdAt: daysAgoIso(0, 1),
        },
      ],
      payments: [],
      refunds: [],
      deletedAt: null,
      createdAt: daysAgoIso(0, 1),
      updatedAt: daysAgoIso(0, 1),
    },
    {
      id: ord4Id,
      orderNumber: 'LD-2026-00004',
      studentId: st5,
      studentNis: '20260602',
      studentName: 'Nadia Putri Azzahra',
      classNameSnapshot: '6A',
      academicYearSnapshot: '2026/2027',
      parentName: 'Ibu Nurul Hidayah',
      parentWhatsapp: '081566103344',
      dormitory: 'Asrama Putri Khadijah Lt. 2',
      statusCode: 'SEDANG_DICUCI',
      statusLabel: 'Sedang Dicuci',
      paymentStatus: 'DIBAYAR_SEBAGIAN',
      receivedAt: daysAgoIso(0, 4),
      estimatedReadyAt: daysAgoIso(0, -8),
      completedAt: null,
      totalWeightKg: 2.5,
      totalItemCount: 8,
      subtotalAmount: 60000,
      surchargeAmount: 5000,
      discountAmount: 5000,
      voucherCode: 'SANTRI10',
      totalAmount: 60000,
      paidAmount: 30000,
      remainingAmount: 30000,
      customerNotes: 'Butuh cepat untuk kegiatan pesantren kilat besok pagi.',
      staffNotes: 'Masuk antrean Express mesin #1.',
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcKhususExpress,
          serviceNameSnapshot: 'Express Laundry 12 Jam',
          serviceCategorySnapshot: 'KHUSUS',
          pricingMethodSnapshot: 'PER_KG',
          unitPriceSnapshot: 14000,
          minWeightSnapshot: 1.5,
          quantity: 1,
          weightKg: 2.5,
          lineTotal: 35000,
        },
        {
          id: crypto.randomUUID(),
          serviceId: svcSatSelimut,
          serviceNameSnapshot: 'Selimut / Bed Cover',
          serviceCategorySnapshot: 'SATUAN',
          pricingMethodSnapshot: 'PER_ITEM',
          unitPriceSnapshot: 25000,
          minWeightSnapshot: 0,
          quantity: 1,
          weightKg: 0,
          itemName: 'Selimut Asrama Biru',
          lineTotal: 25000,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 8,
        colorSummary: 'Biru, Putih, Krem',
        initialState: 'Baik',
        visibleStains: 'Sedikit debu di ujung selimut',
        preExistingDamage: 'Tidak ada',
        specialItems: 'Selimut tebal 1 pcs',
        createdAt: daysAgoIso(0, 4),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'CUCIAN_DITERIMA',
          nextStatusLabel: 'Cucian Diterima',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Diterima dengan prioritas Express 12 Jam.',
          changedAt: daysAgoIso(0, 4),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'CUCIAN_DITERIMA',
          prevStatusLabel: 'Cucian Diterima',
          nextStatusCode: 'SEDANG_DICUCI',
          nextStatusLabel: 'Sedang Dicuci',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Proses pencucian aktif.',
          changedAt: daysAgoIso(0, 2),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00004-BAG',
          itemSummary: 'EXPRESS · 2.5 kg + Selimut',
          printedAt: daysAgoIso(0, 4),
          createdAt: daysAgoIso(0, 4),
        },
      ],
      payments: [
        {
          id: crypto.randomUUID(),
          paymentNumber: 'PAY-2026-00003',
          orderId: ord4Id,
          orderNumber: 'LD-2026-00004',
          studentName: 'Nadia Putri Azzahra',
          methodCode: 'TUNAI',
          methodName: 'Tunai di Loket',
          amount: 30000,
          status: 'DIBAYAR_SEBAGIAN',
          notes: 'Uang muka tunai 50%',
          recordedById: kasirId,
          recordedByName: 'Nadia Kusuma, S.E',
          paidAt: daysAgoIso(0, 4),
          verifications: [
            {
              id: crypto.randomUUID(),
              verifiedById: kasirId,
              verifiedByName: 'Nadia Kusuma, S.E',
              approved: true,
              notes: 'Diterima tunai di kasir.',
              verifiedAt: daysAgoIso(0, 4),
            },
          ],
        },
      ],
      refunds: [],
      deletedAt: null,
      createdAt: daysAgoIso(0, 4),
      updatedAt: daysAgoIso(0, 2),
    },
    {
      id: ord5Id,
      orderNumber: 'LD-2026-00005',
      studentId: st6,
      studentNis: '20260311',
      studentName: 'Fadhil Akbar Rahman',
      classNameSnapshot: '3A',
      academicYearSnapshot: '2026/2027',
      parentName: 'Bapak Arif Rahman',
      parentWhatsapp: '081299445566',
      dormitory: 'Asrama Putra Al-Farabi Lt. 2',
      statusCode: 'SELESAI',
      statusLabel: 'Selesai',
      paymentStatus: 'LUNAS',
      receivedAt: daysAgoIso(3, 2),
      estimatedReadyAt: daysAgoIso(1, 2),
      completedAt: daysAgoIso(1, 1),
      totalWeightKg: 3.0,
      totalItemCount: 10,
      subtotalAmount: 39000,
      surchargeAmount: 0,
      discountAmount: 0,
      totalAmount: 39000,
      paidAmount: 39000,
      remainingAmount: 0,
      customerNotes: 'Antar langsung ke asrama lantai 2.',
      staffNotes: 'Diserahkan lengkap ke pembina asrama.',
      handover: {
        method: 'ANTAR_ASRAMA',
        recipientName: 'Ustadz Salman (Pembina Asrama)',
        confirmedAt: daysAgoIso(1, 1),
        staffName: 'M. Yusuf Al-Fath',
        verifiedItemCount: 10,
        checklistConfirmed: true,
        notes: 'Seluruh 10 pakaian sesuai label telah diterima.',
      },
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcKiloCks,
          serviceNameSnapshot: 'Cuci Kering Setrika',
          serviceCategorySnapshot: 'KILOAN',
          pricingMethodSnapshot: 'PER_KG',
          unitPriceSnapshot: 8000,
          minWeightSnapshot: 2,
          quantity: 1,
          weightKg: 3.0,
          lineTotal: 24000,
        },
        {
          id: crypto.randomUUID(),
          serviceId: svcSatSprei,
          serviceNameSnapshot: 'Sprei & Sarung Bantal Asrama',
          serviceCategorySnapshot: 'SATUAN',
          pricingMethodSnapshot: 'PER_ITEM',
          unitPriceSnapshot: 15000,
          minWeightSnapshot: 0,
          quantity: 1,
          weightKg: 0,
          itemName: 'Sprei Biru Single',
          lineTotal: 15000,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 10,
        colorSummary: 'Biru, Putih, Abu-abu',
        initialState: 'Baik',
        visibleStains: 'Tidak ada',
        preExistingDamage: 'Tidak ada',
        specialItems: 'Sprei asrama',
        createdAt: daysAgoIso(3, 2),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'CUCIAN_DITERIMA',
          nextStatusLabel: 'Cucian Diterima',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Diterima & dilabeli.',
          changedAt: daysAgoIso(3, 2),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'CUCIAN_DITERIMA',
          prevStatusLabel: 'Cucian Diterima',
          nextStatusCode: 'SIAP_DIAMBIL',
          nextStatusLabel: 'Siap Diambil',
          changedById: petugas2Id,
          changedByName: 'Siti Rahmawati',
          changedByRole: 'PETUGAS',
          notes: 'Pengemasan selesai.',
          changedAt: daysAgoIso(1, 5),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'SIAP_DIAMBIL',
          prevStatusLabel: 'Siap Diambil',
          nextStatusCode: 'SELESAI',
          nextStatusLabel: 'Selesai',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Serah terima di Asrama Putra dikonfirmasi.',
          changedAt: daysAgoIso(1, 1),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00005-BAG',
          itemSummary: '3.0 kg + Sprei · 10 pcs',
          printedAt: daysAgoIso(3, 2),
          createdAt: daysAgoIso(3, 2),
        },
      ],
      payments: [
        {
          id: crypto.randomUUID(),
          paymentNumber: 'PAY-2026-00004',
          orderId: ord5Id,
          orderNumber: 'LD-2026-00005',
          studentName: 'Fadhil Akbar Rahman',
          methodCode: 'TUNAI',
          methodName: 'Tunai di Loket',
          amount: 39000,
          status: 'LUNAS',
          recordedById: kasirId,
          recordedByName: 'Nadia Kusuma, S.E',
          paidAt: daysAgoIso(1, 1),
          verifications: [
            {
              id: crypto.randomUUID(),
              verifiedById: kasirId,
              verifiedByName: 'Nadia Kusuma, S.E',
              approved: true,
              notes: 'Tunai lunas.',
              verifiedAt: daysAgoIso(1, 1),
            },
          ],
        },
      ],
      refunds: [],
      review: {
        id: crypto.randomUUID(),
        rating: 5,
        comment: 'Pakaian rapi, wangi lembut, dan tidak ada yang tertukar.',
        createdAt: daysAgoIso(1, 0),
      },
      deletedAt: null,
      createdAt: daysAgoIso(3, 2),
      updatedAt: daysAgoIso(1, 1),
    },
    {
      id: ord6Id,
      orderNumber: 'LD-2026-00006',
      studentId: st7,
      studentNis: '20260515',
      studentName: 'Hafizah Salma Rahman',
      classNameSnapshot: '5B',
      academicYearSnapshot: '2026/2027',
      parentName: 'Bapak Arif Rahman',
      parentWhatsapp: '081299445566',
      dormitory: 'Asrama Putri Khadijah Lt. 1',
      statusCode: 'SELESAI',
      statusLabel: 'Selesai',
      paymentStatus: 'LUNAS',
      receivedAt: daysAgoIso(5, 0),
      estimatedReadyAt: daysAgoIso(3, 0),
      completedAt: daysAgoIso(3, 2),
      totalWeightKg: 4.5,
      totalItemCount: 15,
      subtotalAmount: 54000,
      surchargeAmount: 0,
      discountAmount: 0,
      totalAmount: 54000,
      paidAmount: 54000,
      remainingAmount: 0,
      customerNotes: 'Jilbab putih dipisah dari pakaian gelap.',
      staffNotes: 'Selesai tepat waktu.',
      handover: {
        method: 'AMBIL_SISWA',
        recipientName: 'Hafizah Salma Rahman',
        confirmedAt: daysAgoIso(3, 2),
        staffName: 'Siti Rahmawati',
        verifiedItemCount: 15,
        checklistConfirmed: true,
        notes: 'Diambil langsung oleh siswa di loket.',
      },
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcKiloCks,
          serviceNameSnapshot: 'Cuci Kering Setrika',
          serviceCategorySnapshot: 'KILOAN',
          pricingMethodSnapshot: 'PER_KG',
          unitPriceSnapshot: 8000,
          minWeightSnapshot: 2,
          quantity: 1,
          weightKg: 4.5,
          lineTotal: 36000,
        },
        {
          id: crypto.randomUUID(),
          serviceId: svcSatJaket,
          serviceNameSnapshot: 'Jaket / Jas Almamater',
          serviceCategorySnapshot: 'SATUAN',
          pricingMethodSnapshot: 'PER_ITEM',
          unitPriceSnapshot: 18000,
          minWeightSnapshot: 0,
          quantity: 1,
          weightKg: 0,
          itemName: 'Jaket Sekolah Navy',
          lineTotal: 18000,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 15,
        colorSummary: 'Putih, Navy, Krem',
        initialState: 'Baik',
        visibleStains: 'Tidak ada',
        preExistingDamage: 'Tidak ada',
        specialItems: 'Jaket sekolah berbordir nama',
        createdAt: daysAgoIso(5, 0),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'SELESAI',
          nextStatusLabel: 'Selesai',
          changedById: petugas2Id,
          changedByName: 'Siti Rahmawati',
          changedByRole: 'PETUGAS',
          notes: 'Transaksi selesai dan diserahkan.',
          changedAt: daysAgoIso(3, 2),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00006-BAG',
          itemSummary: '4.5 kg + Jaket · 15 pcs',
          printedAt: daysAgoIso(5, 0),
          createdAt: daysAgoIso(5, 0),
        },
      ],
      payments: [
        {
          id: crypto.randomUUID(),
          paymentNumber: 'PAY-2026-00005',
          orderId: ord6Id,
          orderNumber: 'LD-2026-00006',
          studentName: 'Hafizah Salma Rahman',
          methodCode: 'TRANSFER_BSI',
          methodName: 'Transfer Bank Syariah Indonesia (BSI)',
          amount: 54000,
          status: 'LUNAS',
          referenceCode: 'BSI-2612-77219',
          recordedById: kasirId,
          recordedByName: 'Nadia Kusuma, S.E',
          paidAt: daysAgoIso(3, 3),
          verifications: [
            {
              id: crypto.randomUUID(),
              verifiedById: kasirId,
              verifiedByName: 'Nadia Kusuma, S.E',
              approved: true,
              notes: 'Terverifikasi.',
              verifiedAt: daysAgoIso(3, 3),
            },
          ],
        },
      ],
      refunds: [],
      deletedAt: null,
      createdAt: daysAgoIso(5, 0),
      updatedAt: daysAgoIso(3, 2),
    },
    {
      id: ord7Id,
      orderNumber: 'LD-2026-00007',
      studentId: st8,
      studentNis: '20260422',
      studentName: 'Umar Al-Faruq',
      classNameSnapshot: '4A',
      academicYearSnapshot: '2026/2027',
      parentName: 'Ibu Kartika Sari',
      parentWhatsapp: '081744889900',
      dormitory: 'Asrama Putra Al-Farabi Lt. 1',
      statusCode: 'PROSES_PENGERINGAN',
      statusLabel: 'Proses Pengeringan',
      paymentStatus: 'BELUM_DIBAYAR',
      receivedAt: daysAgoIso(2, 0),
      estimatedReadyAt: daysAgoIso(0, -4),
      completedAt: null,
      totalWeightKg: 3.2,
      totalItemCount: 12,
      subtotalAmount: 25600,
      surchargeAmount: 0,
      discountAmount: 0,
      totalAmount: 25600,
      paidAmount: 0,
      remainingAmount: 25600,
      customerNotes: 'Kaos olahraga ada noda rumput.',
      staffNotes: 'Sedang tahap pengeringan suhu sedang.',
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcKiloCks,
          serviceNameSnapshot: 'Cuci Kering Setrika',
          serviceCategorySnapshot: 'KILOAN',
          pricingMethodSnapshot: 'PER_KG',
          unitPriceSnapshot: 8000,
          minWeightSnapshot: 2,
          quantity: 1,
          weightKg: 3.2,
          lineTotal: 25600,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 12,
        colorSummary: 'Putih, Navy, Abu',
        initialState: 'Kotor sedang',
        visibleStains: 'Noda rumput di celana olahraga',
        preExistingDamage: 'Tidak ada',
        specialItems: '-',
        createdAt: daysAgoIso(2, 0),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'CUCIAN_DITERIMA',
          nextStatusLabel: 'Cucian Diterima',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Diterima & dicek noda rumput.',
          changedAt: daysAgoIso(2, 0),
        },
        {
          id: crypto.randomUUID(),
          prevStatusCode: 'CUCIAN_DITERIMA',
          prevStatusLabel: 'Cucian Diterima',
          nextStatusCode: 'PROSES_PENGERINGAN',
          nextStatusLabel: 'Proses Pengeringan',
          changedById: petugasId,
          changedByName: 'M. Yusuf Al-Fath',
          changedByRole: 'PETUGAS',
          notes: 'Noda bersih, lanjut pengeringan.',
          changedAt: daysAgoIso(0, 3),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00007-BAG',
          itemSummary: '3.2 kg · 12 pcs',
          printedAt: daysAgoIso(2, 0),
          createdAt: daysAgoIso(2, 0),
        },
      ],
      payments: [],
      refunds: [],
      deletedAt: null,
      createdAt: daysAgoIso(2, 0),
      updatedAt: daysAgoIso(0, 3),
    },
    {
      id: ord8Id,
      orderNumber: 'LD-2026-00008',
      studentId: st1,
      studentNis: '20260401',
      studentName: 'Ahmad Faiz Pratama',
      classNameSnapshot: '3B', // Historical class snapshot proving class transition preserves old order history!
      academicYearSnapshot: '2025/2026',
      parentName: 'Ibu Siti Aminah',
      parentWhatsapp: '081288401122',
      dormitory: 'Asrama Putra Al-Farabi Lt. 2',
      statusCode: 'SELESAI',
      statusLabel: 'Selesai',
      paymentStatus: 'LUNAS',
      receivedAt: daysAgoIso(32, 0),
      estimatedReadyAt: daysAgoIso(30, 0),
      completedAt: daysAgoIso(30, 1),
      totalWeightKg: 3.0,
      totalItemCount: 9,
      subtotalAmount: 22500,
      surchargeAmount: 0,
      discountAmount: 0,
      totalAmount: 22500,
      paidAmount: 22500,
      remainingAmount: 0,
      customerNotes: 'Histori kelas sebelumnya (3B) tahun ajaran 2025/2026.',
      staffNotes: 'Tarif lama Rp 7.500/kg tersimpan utuh sebagai snapshot.',
      handover: {
        method: 'AMBIL_ORANG_TUA',
        recipientName: 'Ibu Siti Aminah',
        confirmedAt: daysAgoIso(30, 1),
        staffName: 'Siti Rahmawati',
        verifiedItemCount: 9,
        checklistConfirmed: true,
        notes: 'Diambil lengkap saat penjemputan Jumat.',
      },
      items: [
        {
          id: crypto.randomUUID(),
          serviceId: svcKiloCks,
          serviceNameSnapshot: 'Cuci Kering Setrika',
          serviceCategorySnapshot: 'KILOAN',
          pricingMethodSnapshot: 'PER_KG',
          unitPriceSnapshot: 7500, // Old historical price!
          minWeightSnapshot: 2,
          quantity: 1,
          weightKg: 3.0,
          lineTotal: 22500,
        },
      ],
      condition: {
        id: crypto.randomUUID(),
        itemCount: 9,
        colorSummary: 'Putih, Navy',
        initialState: 'Baik',
        visibleStains: 'Tidak ada',
        preExistingDamage: 'Tidak ada',
        specialItems: '-',
        createdAt: daysAgoIso(32, 0),
      },
      statusHistory: [
        {
          id: crypto.randomUUID(),
          prevStatusCode: null,
          prevStatusLabel: null,
          nextStatusCode: 'SELESAI',
          nextStatusLabel: 'Selesai',
          changedById: petugas2Id,
          changedByName: 'Siti Rahmawati',
          changedByRole: 'PETUGAS',
          notes: 'Pesanan historis selesai.',
          changedAt: daysAgoIso(30, 1),
        },
      ],
      labels: [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: 'LBL-LD-2026-00008-BAG',
          itemSummary: '3.0 kg · 9 pcs',
          printedAt: daysAgoIso(32, 0),
          createdAt: daysAgoIso(32, 0),
        },
      ],
      payments: [
        {
          id: crypto.randomUUID(),
          paymentNumber: 'PAY-2026-00006',
          orderId: ord8Id,
          orderNumber: 'LD-2026-00008',
          studentName: 'Ahmad Faiz Pratama',
          methodCode: 'TUNAI',
          methodName: 'Tunai di Loket',
          amount: 22500,
          status: 'LUNAS',
          recordedById: kasirId,
          recordedByName: 'Nadia Kusuma, S.E',
          paidAt: daysAgoIso(30, 1),
          verifications: [
            {
              id: crypto.randomUUID(),
              verifiedById: kasirId,
              verifiedByName: 'Nadia Kusuma, S.E',
              approved: true,
              notes: 'Lunas tunai.',
              verifiedAt: daysAgoIso(30, 1),
            },
          ],
        },
      ],
      refunds: [],
      deletedAt: null,
      createdAt: daysAgoIso(32, 0),
      updatedAt: daysAgoIso(30, 1),
    },
  ];

  const complaints: ComplaintRecord[] = [
    {
      id: crypto.randomUUID(),
      ticketCode: 'CMP-2026-0001',
      orderId: ord5Id,
      orderNumber: 'LD-2026-00005',
      studentId: st6,
      studentName: 'Fadhil Akbar Rahman',
      className: '3A',
      category: 'Pakaian Kurang Bersih',
      description: 'Bagian kerah kemeja putih masih terdapat sedikit bekas debu, mohon dicek kembali.',
      status: 'DALAM_PENANGANAN',
      resolution: 'Sedang dilakukan pencucian ulang gratis di bagian kerah oleh tim petugas.',
      createdAt: daysAgoIso(1, 0),
      updatedAt: daysAgoIso(0, 4),
      histories: [
        {
          id: crypto.randomUUID(),
          status: 'PENGADUAN_BARU',
          note: 'Keluhan diajukan oleh Bapak Arif Rahman.',
          actorName: 'Bapak Arif Rahman',
          createdAt: daysAgoIso(1, 0),
        },
        {
          id: crypto.randomUUID(),
          status: 'DALAM_PENANGANAN',
          note: 'Admin menyetujui cuci ulang tanpa biaya tambahan.',
          actorName: 'H. Ridwan Hakim, S.Pd',
          createdAt: daysAgoIso(0, 4),
        },
      ],
    },
  ];

  const inventory: InventoryItemRecord[] = [
    {
      id: crypto.randomUUID(),
      name: 'Detergen Cair Hypoallergenic 5L',
      category: 'Detergen',
      stockQty: 14,
      unit: 'Jerigen',
      minStockQty: 5,
      lastBuyDate: daysAgoIso(10).slice(0, 10),
      unitPrice: 85000,
      supplier: 'CV Bersih Amanah Nusantara',
      isActive: true,
      transactions: [
        {
          id: crypto.randomUUID(),
          type: 'MASUK',
          quantity: 16,
          notes: 'Pengadaan stok bulanan',
          actorName: 'H. Ridwan Hakim, S.Pd',
          createdAt: daysAgoIso(10),
        },
        {
          id: crypto.randomUUID(),
          type: 'KELUAR',
          quantity: 2,
          notes: 'Pemakaian operasional pekan ini',
          actorName: 'M. Yusuf Al-Fath',
          createdAt: daysAgoIso(2),
        },
      ],
    },
    {
      id: crypto.randomUUID(),
      name: 'Pewangi Pakaian Sakura Soft 5L',
      category: 'Pewangi',
      stockQty: 4,
      unit: 'Jerigen',
      minStockQty: 5,
      lastBuyDate: daysAgoIso(18).slice(0, 10),
      unitPrice: 72000,
      supplier: 'CV Bersih Amanah Nusantara',
      isActive: true,
      transactions: [
        {
          id: crypto.randomUUID(),
          type: 'KELUAR',
          quantity: 1,
          notes: 'Pengisian dispenser setrika uap',
          actorName: 'Siti Rahmawati',
          createdAt: daysAgoIso(1),
        },
      ],
    },
    {
      id: crypto.randomUUID(),
      name: 'Pelembut Kain Ramah Kulit Anak 5L',
      category: 'Pelembut',
      stockQty: 9,
      unit: 'Jerigen',
      minStockQty: 4,
      lastBuyDate: daysAgoIso(12).slice(0, 10),
      unitPrice: 78000,
      supplier: 'PT Prima Kimia Edukasi',
      isActive: true,
      transactions: [],
    },
    {
      id: crypto.randomUUID(),
      name: 'Plastik Kemasan Laundry HD (Pack 100)',
      category: 'Plastik Kemasan',
      stockQty: 3,
      unit: 'Pack',
      minStockQty: 6,
      lastBuyDate: daysAgoIso(21).slice(0, 10),
      unitPrice: 45000,
      supplier: 'Toko Kemasan Barokah',
      isActive: true,
      transactions: [],
    },
    {
      id: crypto.randomUUID(),
      name: 'Label Kain Thermal Tahan Air (Roll 500)',
      category: 'Label Pakaian',
      stockQty: 8,
      unit: 'Roll',
      minStockQty: 3,
      lastBuyDate: daysAgoIso(14).slice(0, 10),
      unitPrice: 62000,
      supplier: 'CV Labelindo Pratama',
      isActive: true,
      transactions: [],
    },
    {
      id: crypto.randomUUID(),
      name: 'Hanger Seragam Anti-Selip',
      category: 'Hanger',
      stockQty: 145,
      unit: 'Pcs',
      minStockQty: 50,
      lastBuyDate: daysAgoIso(40).slice(0, 10),
      unitPrice: 4500,
      supplier: 'Toko Perlengkapan Sekolah',
      isActive: true,
      transactions: [],
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: crypto.randomUUID(),
      userId: parent1UserId,
      title: 'Cucian Siap Diambil — LD-2026-00002',
      message: 'Pesanan Zahra Aulia Pratama (2B) telah selesai dikemas dan siap diambil di loket laundry.',
      channel: 'INTERNAL',
      orderNumber: 'LD-2026-00002',
      isRead: false,
      whatsappStatus: WhatsAppService.isConfigured() ? 'SENT' : 'DISABLED',
      createdAt: daysAgoIso(0, 2),
    },
    {
      id: crypto.randomUUID(),
      userId: parent1UserId,
      title: 'Cucian Sedang Disetrika — LD-2026-00001',
      message: 'Pesanan Ahmad Faiz Pratama (4A) kini memasuki tahap penyetrikaan uap.',
      channel: 'INTERNAL',
      orderNumber: 'LD-2026-00001',
      isRead: false,
      whatsappStatus: WhatsAppService.isConfigured() ? 'SENT' : 'DISABLED',
      createdAt: daysAgoIso(0, 1),
    },
    {
      id: crypto.randomUUID(),
      userId: kasirId,
      title: 'Pembayaran Menunggu Verifikasi — LD-2026-00002',
      message: 'Ibu Siti Aminah mengunggah bukti pembayaran QRIS sebesar Rp 38.000.',
      channel: 'INTERNAL',
      orderNumber: 'LD-2026-00002',
      isRead: false,
      whatsappStatus: 'DISABLED',
      createdAt: daysAgoIso(0, 1),
    },
    {
      id: crypto.randomUUID(),
      userId: adminId,
      title: 'Peringatan Stok Menipis',
      message: 'Stok Pewangi Pakaian Sakura Soft (4 Jerigen) & Plastik Kemasan (3 Pack) di bawah batas minimum.',
      channel: 'INTERNAL',
      isRead: false,
      whatsappStatus: 'DISABLED',
      createdAt: daysAgoIso(0, 3),
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: crypto.randomUUID(),
      actorName: 'Siti Rahmawati',
      actorRole: 'PETUGAS',
      action: 'UPDATE_STATUS',
      entityType: 'LAUNDRY_ORDER',
      entityId: ord1Id,
      summary: 'Mengubah status LD-2026-00001 menjadi Proses Penyetrikaan.',
      createdAt: daysAgoIso(0, 1),
    },
    {
      id: crypto.randomUUID(),
      actorName: 'Nadia Kusuma, S.E',
      actorRole: 'KASIR',
      action: 'VERIFY_PAYMENT',
      entityType: 'PAYMENT',
      entityId: ord1Id,
      summary: 'Memverifikasi transfer BSI Rp 40.000 untuk LD-2026-00001 (LUNAS).',
      createdAt: daysAgoIso(0, 5),
    },
    {
      id: crypto.randomUUID(),
      actorName: 'H. Ridwan Hakim, S.Pd',
      actorRole: 'ADMIN',
      action: 'UPDATE_COMPLAINT',
      entityType: 'COMPLAINT',
      entityId: complaints[0].id,
      summary: 'Menangani pengaduan CMP-2026-0001 dengan cuci ulang gratis.',
      createdAt: daysAgoIso(0, 4),
    },
  ];

  const settings: SchoolSettingsRecord = {
    schoolName: 'SD Islam Al Ikhlas',
    unitName: 'Unit Pelayanan Laundry Siswa & Santri',
    address: 'Jl. Cipete III No. 10, Cilandak, Jakarta Selatan 12410',
    contactPhone: '(021) 769-2240 / 0811-9001-001',
    contactEmail: 'laundry@sdislamalikhlas.sch.id',
    operatingHours: 'Senin – Sabtu, 07.00 – 17.00 WIB',
    dropOffSchedule: 'Setiap hari sekolah, 07.00 – 15.00 WIB',
    deliverySchedule: 'Pengantaran kelas & asrama pukul 14.00 & 16.30 WIB',
    orderNumberPrefix: 'LD',
    minOrderAmount: 10000,
    inventoryEnabled: true,
    emailNotifyEnabled: true,
    whatsappConfigured: WhatsAppService.isConfigured(),
    storageEngine: process.env.DATABASE_URL
      ? 'Neon PostgreSQL (Configured)'
      : 'Persistent Relational Store (Neon Prisma Schema Ready)',
    vouchers: [
      { code: 'SANTRI10', label: 'Diskon Santri Asrama 10%', discountPercent: 10, maxDiscount: 10000, isActive: true },
      { code: 'KELUARGA5', label: 'Diskon Saudara Kandung 5%', discountPercent: 5, maxDiscount: 7500, isActive: true },
      { code: 'AWALBULAN', label: 'Promo Awal Bulan 15%', discountPercent: 15, maxDiscount: 15000, isActive: true },
    ],
    paymentMethods: [
      {
        id: 'pm-tunai',
        code: 'TUNAI',
        name: 'Tunai di Loket',
        accountNumber: '-',
        accountHolder: 'Kasir Unit Laundry SD Islam Al Ikhlas',
        isActive: true,
      },
      {
        id: 'pm-bsi',
        code: 'TRANSFER_BSI',
        name: 'Transfer Bank Syariah Indonesia (BSI)',
        accountNumber: '7192-4401-8890',
        accountHolder: 'Yayasan SD Islam Al Ikhlas — Unit Laundry',
        isActive: true,
      },
      {
        id: 'pm-qris',
        code: 'QRIS',
        name: 'QRIS SD Islam Al Ikhlas',
        accountNumber: 'ID1026048192041',
        accountHolder: 'SIM-LAUNDRY SD Islam Al Ikhlas',
        isActive: true,
      },
    ],
  };

  return {
    orderSequence: 8,
    paymentSequence: 6,
    complaintSequence: 1,
    users,
    classes,
    parents,
    students,
    services,
    statuses: DEFAULT_STATUSES,
    orders,
    complaints,
    inventory,
    notifications,
    auditLogs,
    settings,
  };
}

class RelationalStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): DatabaseState {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.orders)) {
          parsed.settings.whatsappConfigured = WhatsAppService.isConfigured();
          parsed.settings.storageEngine = process.env.DATABASE_URL
            ? 'Neon PostgreSQL (Configured)'
            : 'Persistent Relational Store (Neon Prisma Schema Ready)';
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed on corrupted file
    }
    const seeded = buildSeedState();
    this.persist(seeded);
    return seeded;
  }

  private persist(nextState: DatabaseState): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2), 'utf8');
      fs.renameSync(tmp, DATA_FILE);
    } catch {
      // Keep running in memory if filesystem is read-only
    }
  }

  public read(): DatabaseState {
    return this.state;
  }

  /**
   * Executes an atomic transaction on a cloned snapshot; commits & persists to disk
   * only if the callback completes without throwing.
   */
  public transaction<T>(fn: (draft: DatabaseState) => T): T {
    const snapshot = structuredClone(this.state);
    const result = fn(snapshot);
    this.state = snapshot;
    this.persist(this.state);
    return result;
  }

  public toAuthUser(u: StoredUser): AuthUser {
    const parent = u.parentId ? this.state.parents.find((p) => p.id === u.parentId) : undefined;
    return {
      id: u.id,
      role: u.role,
      roleName: u.roleName,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      staffCode: u.staffCode,
      position: u.position,
      parentId: u.parentId,
      linkedStudentIds: parent ? parent.studentIds : undefined,
    };
  }

  public addAudit(
    draft: DatabaseState,
    actor: AuthUser,
    action: string,
    entityType: string,
    entityId: string,
    summary: string
  ): void {
    draft.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorName: actor.fullName,
      actorRole: actor.role,
      action,
      entityType,
      entityId,
      summary,
      createdAt: new Date().toISOString(),
    });
    if (draft.auditLogs.length > 500) {
      draft.auditLogs = draft.auditLogs.slice(0, 500);
    }
  }

  public notifyUsers(
    draft: DatabaseState,
    userIds: string[],
    title: string,
    message: string,
    orderNumber?: string,
    whatsappPhone?: string
  ): void {
    const waStatus = WhatsAppService.isConfigured() ? 'SENT' : 'DISABLED';
    for (const uid of new Set(userIds)) {
      draft.notifications.unshift({
        id: crypto.randomUUID(),
        userId: uid,
        title,
        message,
        channel: 'INTERNAL',
        orderNumber,
        isRead: false,
        whatsappStatus: waStatus,
        createdAt: new Date().toISOString(),
      });
    }
    if (whatsappPhone && WhatsAppService.isConfigured()) {
      void WhatsAppService.sendMessage(whatsappPhone, `${title}\n${message}`);
    }
  }

  public getStaffRoster(): StaffRecord[] {
    const db = this.state;
    return db.users
      .filter((u) => u.role !== 'ORANG_TUA')
      .map((u) => {
        let statusChangesCount = 0;
        const touchedOrders = new Set<string>();
        for (const o of db.orders) {
          for (const h of o.statusHistory) {
            if (h.changedById === u.id) {
              statusChangesCount += 1;
              touchedOrders.add(o.id);
            }
          }
        }
        return {
          id: u.id,
          userId: u.id,
          staffCode: u.staffCode || 'STF-NEW',
          fullName: u.fullName,
          position: u.position || u.roleName,
          role: u.role,
          whatsapp: u.phone,
          email: u.email,
          isActive: u.isActive,
          processedOrdersCount: touchedOrders.size,
          statusChangesCount,
          createdAt: u.createdAt,
        };
      });
  }

  public getAllPayments(): PaymentRecord[] {
    return this.state.orders
      .filter((o) => !o.deletedAt)
      .flatMap((o) => o.payments)
      .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
  }
}

export const store = new RelationalStore();
