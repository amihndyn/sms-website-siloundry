import crypto from 'crypto';
import express, { type NextFunction, type Response } from 'express';
import { z } from 'zod';
import type {
  ComplaintCategory,
  ComplaintStatus,
  DashboardPayload,
  HandoverMethod,
  LaundryOrderRecord,
  OrderItemSnapshot,
  PaymentRecord,
  PaymentStatus,
  RoleCode,
} from '../../src/types/simlaundry.js';
import {
  type AuthedRequest,
  extractBearerToken,
  hashPassword,
  rateLimitAuth,
  requireRoles,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../auth/security.js';
import { ROLE_LABELS, store } from '../db/store.js';

export const apiRouter = express.Router();

// Attach authenticated user if valid Bearer token is provided
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi tidak ditemukan.' });
    return;
  }
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Sesi telah berakhir atau tidak valid.' });
    return;
  }
  const user = store.read().users.find((u) => u.id === verified.uid && u.isActive);
  if (!user) {
    res.status(401).json({ error: 'Akun pengguna tidak aktif.' });
    return;
  }
  req.authUser = store.toAuthUser(user);
  req.authToken = token;
  next();
}

function getScopedStudentIds(req: AuthedRequest): string[] | null {
  if (req.authUser?.role === 'ORANG_TUA') {
    return req.authUser.linkedStudentIds || [];
  }
  return null; // Full access for staff roles
}

function recalculateOrderFinancials(order: LaundryOrderRecord): void {
  const verifiedPaid = order.payments
    .filter((p) => p.status === 'LUNAS' || p.status === 'DIBAYAR_SEBAGIAN')
    .reduce((sum, p) => sum + p.amount, 0);
  const refundedTotal = order.refunds.reduce((sum, r) => sum + r.amount, 0);
  const hasPendingVerification = order.payments.some((p) => p.status === 'MENUNGGU_VERIFIKASI');

  order.paidAmount = Math.max(0, verifiedPaid - refundedTotal);
  order.remainingAmount = Math.max(0, order.totalAmount - order.paidAmount);

  if (order.statusCode === 'DIBATALKAN') {
    order.paymentStatus = refundedTotal > 0 ? 'REFUND' : 'DIBATALKAN';
  } else if (refundedTotal > 0 && order.paidAmount === 0) {
    order.paymentStatus = 'REFUND';
  } else if (order.paidAmount >= order.totalAmount && order.totalAmount > 0) {
    order.paymentStatus = 'LUNAS';
  } else if (hasPendingVerification) {
    order.paymentStatus = 'MENUNGGU_VERIFIKASI';
  } else if (order.paidAmount > 0) {
    order.paymentStatus = 'DIBAYAR_SEBAGIAN';
  } else {
    order.paymentStatus = 'BELUM_DIBAYAR';
  }
}

// ======================= AUTH ROUTES =======================

const loginSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(4, 'Kata sandi minimal 4 karakter'),
});

apiRouter.post('/auth/login', rateLimitAuth, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input login tidak valid.' });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const user = store.read().users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user || !user.isActive || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
    return;
  }

  const token = signSessionToken(user.id, user.role);
  const authUser = store.toAuthUser(user);
  res.json({ token, user: authUser });
});

const quickRoleSchema = z.object({
  role: z.enum(['ADMIN', 'PETUGAS', 'KASIR', 'ORANG_TUA']),
});

apiRouter.post('/auth/quick-role', rateLimitAuth, (req, res) => {
  const parsed = quickRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Peran tidak dikenali.' });
    return;
  }
  const target = store.read().users.find((u) => u.role === parsed.data.role && u.isActive);
  if (!target) {
    res.status(404).json({ error: 'Akun peran tidak ditemukan.' });
    return;
  }
  const token = signSessionToken(target.id, target.role);
  res.json({ token, user: store.toAuthUser(target) });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.authUser });
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authToken) {
    revokeSessionToken(req.authToken);
  }
  res.json({ ok: true });
});

// ======================= DASHBOARD & ANALYTICS =======================

apiRouter.get('/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const db = store.read();
  const scopedIds = getScopedStudentIds(req);
  const activeOrders = db.orders.filter(
    (o) => !o.deletedAt && (!scopedIds || scopedIds.includes(o.studentId))
  );

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const ordersToday = activeOrders.filter((o) => o.createdAt.slice(0, 10) === todayPrefix).length;
  const newOrders = activeOrders.filter((o) =>
    ['PESANAN_DIBUAT', 'MENUNGGU_PENERIMAAN'].includes(o.statusCode)
  ).length;
  const inProgressOrders = activeOrders.filter((o) =>
    [
      'CUCIAN_DITERIMA',
      'SEDANG_DITIMBANG',
      'MENUNGGU_PENCUCIAN',
      'SEDANG_DICUCI',
      'PROSES_PENGERINGAN',
      'PROSES_PENYETRIKAAN',
      'PROSES_PELIPATAN',
      'PROSES_PENGEMASAN',
      'SEDANG_DIANTAR',
    ].includes(o.statusCode)
  ).length;
  const readyForPickup = activeOrders.filter((o) => o.statusCode === 'SIAP_DIAMBIL').length;
  const completedOrders = activeOrders.filter((o) => o.statusCode === 'SELESAI').length;
  const unpaidOrders = activeOrders.filter(
    (o) =>
      o.statusCode !== 'DIBATALKAN' &&
      ['BELUM_DIBAYAR', 'DIBAYAR_SEBAGIAN', 'MENUNGGU_VERIFIKASI'].includes(o.paymentStatus)
  ).length;

  const revenueToday = activeOrders
    .flatMap((o) => o.payments)
    .filter(
      (p) =>
        (p.status === 'LUNAS' || p.status === 'DIBAYAR_SEBAGIAN') &&
        p.paidAt.slice(0, 10) === todayPrefix
    )
    .reduce((sum, p) => sum + p.amount, 0);

  const totalReceivables = activeOrders
    .filter((o) => o.statusCode !== 'DIBATALKAN')
    .reduce((sum, o) => sum + o.remainingAmount, 0);

  // Daily orders (last 7 days)
  const dailyOrders: Array<{ date: string; orders: number; revenue: number }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
    const dayOrders = activeOrders.filter((o) => o.createdAt.slice(0, 10) === iso);
    dailyOrders.push({
      date: label,
      orders: dayOrders.length,
      revenue: dayOrders.reduce((s, o) => s + o.totalAmount, 0),
    });
  }

  // Monthly orders (last 6 months)
  const monthlyOrders: Array<{ month: string; orders: number; revenue: number }> = [];
  const customerTrend: Array<{ month: string; activeStudents: number; orders: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const ym = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
    const mOrders = activeOrders.filter((o) => o.createdAt.slice(0, 7) === ym);
    const uniqueStudents = new Set(mOrders.map((o) => o.studentId)).size;
    monthlyOrders.push({
      month: label,
      orders: mOrders.length,
      revenue: mOrders.reduce((s, o) => s + o.totalAmount, 0),
    });
    customerTrend.push({
      month: label,
      activeStudents: uniqueStudents,
      orders: mOrders.length,
    });
  }

  // Orders by status
  const statusMap = new Map<string, number>();
  for (const o of activeOrders) {
    statusMap.set(o.statusLabel, (statusMap.get(o.statusLabel) || 0) + 1);
  }
  const ordersByStatus = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

  // Top services
  const serviceMap = new Map<string, { count: number; revenue: number }>();
  for (const o of activeOrders) {
    for (const item of o.items) {
      const prev = serviceMap.get(item.serviceNameSnapshot) || { count: 0, revenue: 0 };
      prev.count += 1;
      prev.revenue += item.lineTotal;
      serviceMap.set(item.serviceNameSnapshot, prev);
    }
  }
  const topServices = Array.from(serviceMap.entries())
    .map(([name, val]) => ({ name, ...val }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Transactions per class
  const classMap = new Map<string, { orders: number; revenue: number }>();
  for (const o of activeOrders) {
    const prev = classMap.get(o.classNameSnapshot) || { orders: 0, revenue: 0 };
    prev.orders += 1;
    prev.revenue += o.totalAmount;
    classMap.set(o.classNameSnapshot, prev);
  }
  const transactionsByClass = Array.from(classMap.entries())
    .map(([className, val]) => ({ className: `Kelas ${className}`, ...val }))
    .sort((a, b) => b.orders - a.orders);

  const recentActivity = [...activeOrders]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 10)
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      studentName: o.studentName,
      className: o.classNameSnapshot,
      serviceSummary: o.items.map((i) => i.serviceNameSnapshot).join(', '),
      weightKg: o.totalWeightKg,
      itemCount: o.totalItemCount,
      totalAmount: o.totalAmount,
      statusCode: o.statusCode,
      statusLabel: o.statusLabel,
      paymentStatus: o.paymentStatus,
      createdAt: o.createdAt,
    }));

  const payload: DashboardPayload = {
    kpis: {
      ordersToday,
      newOrders,
      inProgressOrders,
      readyForPickup,
      completedOrders,
      unpaidOrders,
      revenueToday,
      totalReceivables,
    },
    charts: {
      dailyOrders,
      monthlyOrders,
      ordersByStatus,
      topServices,
      transactionsByClass,
      customerTrend,
    },
    recentActivity,
  };

  res.json(payload);
});

// ======================= CLASSES & STUDENTS =======================

apiRouter.get('/classes', requireAuth, (_req, res) => {
  res.json(store.read().classes);
});

apiRouter.post('/classes', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().min(1),
    gradeLevel: z.coerce.number().int().min(1).max(6),
    academicYear: z.string().min(4),
    homeroom: z.string().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data kelas tidak valid.' });
    return;
  }
  const created = store.transaction((draft) => {
    const cls = {
      id: crypto.randomUUID(),
      ...parsed.data,
      isActive: true,
    };
    draft.classes.push(cls);
    store.addAudit(draft, req.authUser!, 'CREATE_CLASS', 'CLASS', cls.id, `Menambahkan kelas ${cls.name}`);
    return cls;
  });
  res.status(201).json(created);
});

apiRouter.get('/students', requireAuth, (req: AuthedRequest, res) => {
  const db = store.read();
  const scopedIds = getScopedStudentIds(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const classFilter = String(req.query.className || '').trim();
  const includeInactive = req.query.includeInactive === 'true';

  const result = db.students
    .filter((s) => !s.deletedAt)
    .filter((s) => !scopedIds || scopedIds.includes(s.id))
    .filter((s) => (includeInactive ? true : s.isActive))
    .filter((s) => !classFilter || s.className === classFilter)
    .filter(
      (s) =>
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
    )
    .map((s) => {
      const sOrders = db.orders.filter((o) => !o.deletedAt && o.studentId === s.id);
      return {
        ...s,
        totalOrders: sOrders.length,
        totalPaid: sOrders.reduce((sum, o) => sum + o.paidAmount, 0),
        unpaidBalance: sOrders
          .filter((o) => o.statusCode !== 'DIBATALKAN')
          .reduce((sum, o) => sum + o.remainingAmount, 0),
      };
    });

  res.json(result);
});

apiRouter.get('/students/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = store.read();
  const scopedIds = getScopedStudentIds(req);
  const student = db.students.find((s) => s.id === req.params.id && !s.deletedAt);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  if (scopedIds && !scopedIds.includes(student.id)) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke data siswa ini.' });
    return;
  }
  const orders = db.orders
    .filter((o) => !o.deletedAt && o.studentId === student.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({
    student: {
      ...student,
      totalOrders: orders.length,
      totalPaid: orders.reduce((s, o) => s + o.paidAmount, 0),
      unpaidBalance: orders
        .filter((o) => o.statusCode !== 'DIBATALKAN')
        .reduce((s, o) => s + o.remainingAmount, 0),
    },
    orders,
  });
});

const studentSchema = z.object({
  nis: z.string().min(3, 'NIS wajib diisi'),
  fullName: z.string().min(2, 'Nama siswa wajib diisi'),
  classId: z.string().min(1, 'Kelas wajib dipilih'),
  academicYear: z.string().default('2026/2027'),
  parentName: z.string().min(2, 'Nama orang tua wajib diisi'),
  parentWhatsapp: z.string().min(8, 'Nomor WhatsApp orang tua wajib diisi'),
  dormitory: z.string().default('Reguler (Pulang Pergi)'),
  isActive: z.boolean().optional(),
});

apiRouter.post('/students', requireAuth, requireRoles('ADMIN', 'KASIR'), (req: AuthedRequest, res) => {
  const parsed = studentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data siswa tidak valid.' });
    return;
  }

  try {
    const created = store.transaction((draft) => {
      if (draft.students.some((s) => s.nis === parsed.data.nis && !s.deletedAt)) {
        throw new Error('NIS sudah terdaftar dalam sistem.');
      }
      const cls = draft.classes.find((c) => c.id === parsed.data.classId);
      if (!cls) throw new Error('Kelas yang dipilih tidak ditemukan.');

      let parent = draft.parents.find((p) => p.whatsapp === parsed.data.parentWhatsapp);
      const studentId = crypto.randomUUID();
      if (!parent) {
        parent = {
          id: crypto.randomUUID(),
          fullName: parsed.data.parentName,
          whatsapp: parsed.data.parentWhatsapp,
          email: '',
          address: '',
          studentIds: [studentId],
        };
        draft.parents.push(parent);
      } else {
        parent.studentIds.push(studentId);
      }

      const initials = parsed.data.fullName
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');

      const student = {
        id: studentId,
        nis: parsed.data.nis.trim(),
        fullName: parsed.data.fullName.trim(),
        photoInitials: initials || 'SW',
        classId: cls.id,
        className: cls.name,
        academicYear: parsed.data.academicYear,
        parentId: parent.id,
        parentName: parsed.data.parentName.trim(),
        parentWhatsapp: parsed.data.parentWhatsapp.trim(),
        dormitory: parsed.data.dormitory.trim() || 'Reguler (Pulang Pergi)',
        isActive: true,
        deletedAt: null,
        createdAt: new Date().toISOString(),
      };
      draft.students.unshift(student);
      store.addAudit(
        draft,
        req.authUser!,
        'CREATE_STUDENT',
        'STUDENT',
        student.id,
        `Mendaftarkan siswa ${student.fullName} (NIS ${student.nis}, Kelas ${student.className})`
      );
      return student;
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah siswa.' });
  }
});

apiRouter.put('/students/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const parsed = studentSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data pembaruan siswa tidak valid.' });
    return;
  }

  try {
    const updated = store.transaction((draft) => {
      const student = draft.students.find((s) => s.id === req.params.id && !s.deletedAt);
      if (!student) throw new Error('Siswa tidak ditemukan.');

      if (parsed.data.nis && parsed.data.nis !== student.nis) {
        if (draft.students.some((s) => s.nis === parsed.data.nis && s.id !== student.id && !s.deletedAt)) {
          throw new Error('NIS sudah digunakan siswa lain.');
        }
        student.nis = parsed.data.nis.trim();
      }
      if (parsed.data.fullName) student.fullName = parsed.data.fullName.trim();
      if (parsed.data.classId) {
        const cls = draft.classes.find((c) => c.id === parsed.data.classId);
        if (!cls) throw new Error('Kelas tidak ditemukan.');
        student.classId = cls.id;
        student.className = cls.name;
      }
      if (parsed.data.academicYear) student.academicYear = parsed.data.academicYear;
      if (parsed.data.parentName) student.parentName = parsed.data.parentName.trim();
      if (parsed.data.parentWhatsapp) student.parentWhatsapp = parsed.data.parentWhatsapp.trim();
      if (parsed.data.dormitory !== undefined) student.dormitory = parsed.data.dormitory.trim();
      if (parsed.data.isActive !== undefined) student.isActive = parsed.data.isActive;

      // Note: Existing historical orders intentionally retain classNameSnapshot & academicYearSnapshot
      store.addAudit(
        draft,
        req.authUser!,
        'UPDATE_STUDENT',
        'STUDENT',
        student.id,
        `Memperbarui data siswa ${student.fullName} (Kelas ${student.className})`
      );
      return student;
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui siswa.' });
  }
});

apiRouter.post('/students/import', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const schema = z.object({
    csvText: z.string().min(5, 'Isi CSV kosong'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format CSV tidak valid.' });
    return;
  }

  const lines = parsed.data.csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let importedCount = 0;
  const skipped: string[] = [];

  store.transaction((draft) => {
    for (let idx = 0; idx < lines.length; idx += 1) {
      const cols = lines[idx].split(',').map((c) => c.trim());
      if (idx === 0 && cols[0]?.toLowerCase() === 'nis') continue;
      if (cols.length < 5) {
        skipped.push(`Baris ${idx + 1}: kolom kurang dari 5`);
        continue;
      }
      const [nis, fullName, className, parentName, parentWhatsapp, dormitory = 'Reguler (Pulang Pergi)'] = cols;
      if (draft.students.some((s) => s.nis === nis && !s.deletedAt)) {
        skipped.push(`NIS ${nis}: sudah terdaftar`);
        continue;
      }
      let cls = draft.classes.find((c) => c.name.toLowerCase() === className.toLowerCase());
      if (!cls) {
        cls = {
          id: crypto.randomUUID(),
          name: className,
          gradeLevel: parseInt(className, 10) || 1,
          academicYear: '2026/2027',
          homeroom: '-',
          isActive: true,
        };
        draft.classes.push(cls);
      }

      const studentId = crypto.randomUUID();
      let parent = draft.parents.find((p) => p.whatsapp === parentWhatsapp);
      if (!parent) {
        parent = {
          id: crypto.randomUUID(),
          fullName: parentName,
          whatsapp: parentWhatsapp,
          email: '',
          address: '',
          studentIds: [studentId],
        };
        draft.parents.push(parent);
      } else {
        parent.studentIds.push(studentId);
      }

      draft.students.unshift({
        id: studentId,
        nis,
        fullName,
        photoInitials: fullName.slice(0, 2).toUpperCase(),
        classId: cls.id,
        className: cls.name,
        academicYear: '2026/2027',
        parentId: parent.id,
        parentName,
        parentWhatsapp,
        dormitory,
        isActive: true,
        deletedAt: null,
        createdAt: new Date().toISOString(),
      });
      importedCount += 1;
    }

    store.addAudit(
      draft,
      req.authUser!,
      'IMPORT_STUDENTS',
      'STUDENT',
      'BULK',
      `Impor CSV siswa: ${importedCount} berhasil, ${skipped.length} dilewati.`
    );
  });

  res.json({ importedCount, skipped });
});

// ======================= SERVICES & PRICING =======================

apiRouter.get('/services', requireAuth, (req, res) => {
  const onlyActive = req.query.activeOnly === 'true';
  const list = store
    .read()
    .services.filter((s) => !s.deletedAt && (onlyActive ? s.isActive : true));
  res.json(list);
});

const serviceSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  category: z.enum(['KILOAN', 'SATUAN', 'KHUSUS']),
  pricingMethod: z.enum(['PER_KG', 'PER_ITEM']),
  unitPrice: z.coerce.number().int().min(500),
  minWeightKg: z.coerce.number().min(0).default(0),
  estimatedHours: z.coerce.number().int().min(1).default(24),
  surchargeAmount: z.coerce.number().int().min(0).default(0),
  description: z.string().default(''),
  isActive: z.boolean().default(true),
});

apiRouter.post('/services', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const parsed = serviceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data layanan tidak valid.' });
    return;
  }

  try {
    const created = store.transaction((draft) => {
      if (draft.services.some((s) => s.code.toLowerCase() === parsed.data.code.toLowerCase() && !s.deletedAt)) {
        throw new Error('Kode layanan sudah digunakan.');
      }
      const svc = {
        id: crypto.randomUUID(),
        ...parsed.data,
        deletedAt: null,
        priceHistory: [
          {
            id: crypto.randomUUID(),
            unitPrice: parsed.data.unitPrice,
            minWeightKg: parsed.data.minWeightKg,
            effectiveFrom: new Date().toISOString(),
          },
        ],
      };
      draft.services.push(svc);
      store.addAudit(
        draft,
        req.authUser!,
        'CREATE_SERVICE',
        'LAUNDRY_SERVICE',
        svc.id,
        `Menambahkan layanan ${svc.name} (Rp ${svc.unitPrice.toLocaleString('id-ID')})`
      );
      return svc;
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah layanan.' });
  }
});

apiRouter.put('/services/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const parsed = serviceSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data layanan tidak valid.' });
    return;
  }

  try {
    const updated = store.transaction((draft) => {
      const svc = draft.services.find((s) => s.id === req.params.id && !s.deletedAt);
      if (!svc) throw new Error('Layanan tidak ditemukan.');

      const priceChanged =
        (parsed.data.unitPrice !== undefined && parsed.data.unitPrice !== svc.unitPrice) ||
        (parsed.data.minWeightKg !== undefined && parsed.data.minWeightKg !== svc.minWeightKg);

      Object.assign(svc, parsed.data);

      if (priceChanged) {
        svc.priceHistory.unshift({
          id: crypto.randomUUID(),
          unitPrice: svc.unitPrice,
          minWeightKg: svc.minWeightKg,
          effectiveFrom: new Date().toISOString(),
        });
      }

      // IMPORTANT: Historical orders are NOT modified; they keep their unitPriceSnapshot.
      store.addAudit(
        draft,
        req.authUser!,
        'UPDATE_SERVICE',
        'LAUNDRY_SERVICE',
        svc.id,
        `Memperbarui layanan ${svc.name} — tarif baru Rp ${svc.unitPrice.toLocaleString('id-ID')} (transaksi lama tetap utuh)`
      );
      return svc;
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui layanan.' });
  }
});

// ======================= ORDERS, QR LABELS, WORKFLOW & HANDOVER =======================

apiRouter.get('/orders', requireAuth, (req: AuthedRequest, res) => {
  const db = store.read();
  const scopedIds = getScopedStudentIds(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || '').trim();
  const paymentStatus = String(req.query.paymentStatus || '').trim();
  const className = String(req.query.className || '').trim();

  const orders = db.orders
    .filter((o) => !o.deletedAt)
    .filter((o) => !scopedIds || scopedIds.includes(o.studentId))
    .filter((o) => !status || o.statusCode === status)
    .filter((o) => !paymentStatus || o.paymentStatus === paymentStatus)
    .filter((o) => !className || o.classNameSnapshot === className)
    .filter(
      (o) =>
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.studentName.toLowerCase().includes(q) ||
        o.studentNis.toLowerCase().includes(q) ||
        o.labels.some((l) => l.labelCode.toLowerCase().includes(q))
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json(orders);
});

apiRouter.get('/orders/scan/:code', requireAuth, (req: AuthedRequest, res) => {
  const code = decodeURIComponent(req.params.code).trim().toLowerCase();
  const scopedIds = getScopedStudentIds(req);
  const order = store
    .read()
    .orders.find(
      (o) =>
        !o.deletedAt &&
        (o.orderNumber.toLowerCase() === code ||
          o.labels.some((l) => l.labelCode.toLowerCase() === code))
    );
  if (!order) {
    res.status(404).json({ error: `Kode pesanan atau label "${req.params.code}" tidak ditemukan.` });
    return;
  }
  if (scopedIds && !scopedIds.includes(order.studentId)) {
    res.status(403).json({ error: 'Anda tidak berwenang melihat pesanan ini.' });
    return;
  }
  res.json(order);
});

apiRouter.get('/orders/:id', requireAuth, (req: AuthedRequest, res) => {
  const scopedIds = getScopedStudentIds(req);
  const order = store.read().orders.find((o) => o.id === req.params.id && !o.deletedAt);
  if (!order) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }
  if (scopedIds && !scopedIds.includes(order.studentId)) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke pesanan siswa lain.' });
    return;
  }
  res.json(order);
});

const createOrderSchema = z.object({
  studentId: z.string().min(1, 'Siswa wajib dipilih'),
  items: z
    .array(
      z.object({
        serviceId: z.string().min(1),
        weightKg: z.coerce.number().min(0).default(0),
        quantity: z.coerce.number().int().min(1).default(1),
        itemName: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .min(1, 'Minimal pilih satu layanan laundry'),
  condition: z.object({
    itemCount: z.coerce.number().int().min(1, 'Jumlah pakaian minimal 1'),
    colorSummary: z.string().default('Campuran'),
    initialState: z.string().default('Baik'),
    visibleStains: z.string().default('Tidak ada'),
    preExistingDamage: z.string().default('Tidak ada'),
    specialItems: z.string().default('-'),
    photoDataUrl: z.string().optional(),
  }),
  extraFee: z.coerce.number().int().min(0).default(0),
  discountAmount: z.coerce.number().int().min(0).default(0),
  voucherCode: z.string().optional(),
  customerNotes: z.string().default(''),
  staffNotes: z.string().default(''),
  generatePerItemLabels: z.boolean().default(false),
  initialPayment: z
    .object({
      amount: z.coerce.number().int().min(0),
      methodCode: z.string(),
      referenceCode: z.string().optional(),
    })
    .optional(),
});

apiRouter.post('/orders', requireAuth, (req: AuthedRequest, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Formulir pesanan tidak valid.' });
    return;
  }

  const actor = req.authUser!;
  const scopedIds = getScopedStudentIds(req);
  if (scopedIds && !scopedIds.includes(parsed.data.studentId)) {
    res.status(403).json({ error: 'Orang tua hanya dapat membuat pesanan untuk anak yang terhubung.' });
    return;
  }

  try {
    const order = store.transaction((draft) => {
      const student = draft.students.find((s) => s.id === parsed.data.studentId && !s.deletedAt && s.isActive);
      if (!student) throw new Error('Pelanggan siswa tidak ditemukan atau tidak aktif.');

      const orderItems: OrderItemSnapshot[] = [];
      let subtotal = 0;
      let serviceSurcharge = 0;
      let totalWeightKg = 0;
      let maxEstHours = 24;

      for (const reqItem of parsed.data.items) {
        const svc = draft.services.find((s) => s.id === reqItem.serviceId && s.isActive && !s.deletedAt);
        if (!svc) throw new Error('Salah satu layanan yang dipilih sudah tidak aktif.');

        let lineTotal = 0;
        let effectiveWeight = reqItem.weightKg;
        if (svc.pricingMethod === 'PER_KG') {
          effectiveWeight = Math.max(reqItem.weightKg, svc.minWeightKg);
          lineTotal = Math.round(effectiveWeight * svc.unitPrice);
          totalWeightKg += reqItem.weightKg;
        } else {
          lineTotal = reqItem.quantity * svc.unitPrice;
        }

        subtotal += lineTotal;
        serviceSurcharge += svc.surchargeAmount;
        if (svc.estimatedHours > maxEstHours) maxEstHours = svc.estimatedHours;

        orderItems.push({
          id: crypto.randomUUID(),
          serviceId: svc.id,
          serviceNameSnapshot: svc.name,
          serviceCategorySnapshot: svc.category,
          pricingMethodSnapshot: svc.pricingMethod,
          unitPriceSnapshot: svc.unitPrice,
          minWeightSnapshot: svc.minWeightKg,
          quantity: reqItem.quantity,
          weightKg: svc.pricingMethod === 'PER_KG' ? reqItem.weightKg : 0,
          itemName: reqItem.itemName?.trim() || undefined,
          lineTotal,
          notes: reqItem.notes?.trim() || undefined,
        });
      }

      const totalSurcharge = serviceSurcharge + parsed.data.extraFee;

      // Apply voucher if provided
      let finalDiscount = actor.role === 'ORANG_TUA' ? 0 : parsed.data.discountAmount;
      let appliedVoucher: string | undefined;
      if (parsed.data.voucherCode?.trim()) {
        const code = parsed.data.voucherCode.trim().toUpperCase();
        const v = draft.settings.vouchers.find((item) => item.code === code && item.isActive);
        if (v) {
          const vDiscount = Math.min(Math.round((subtotal * v.discountPercent) / 100), v.maxDiscount);
          finalDiscount = Math.max(finalDiscount, vDiscount);
          appliedVoucher = v.code;
        }
      }

      const gross = Math.max(subtotal + totalSurcharge - finalDiscount, draft.settings.minOrderAmount);
      const totalAmount = Math.max(0, gross);

      draft.orderSequence += 1;
      const year = new Date().getFullYear();
      const prefix = draft.settings.orderNumberPrefix || 'LD';
      const orderNumber = `${prefix}-${year}-${String(draft.orderSequence).padStart(5, '0')}`;

      const initialStatusCode = actor.role === 'ORANG_TUA' ? 'MENUNGGU_PENERIMAAN' : 'CUCIAN_DITERIMA';
      const statusCfg = draft.statuses.find((s) => s.code === initialStatusCode) || draft.statuses[0];

      const nowIso = new Date().toISOString();
      const estReady = new Date(Date.now() + maxEstHours * 3600 * 1000).toISOString();
      const orderId = crypto.randomUUID();

      const labels: LaundryOrderRecord['labels'] = [
        {
          id: crypto.randomUUID(),
          labelType: 'KANTONG',
          labelCode: `LBL-${orderNumber}-BAG`,
          itemSummary: `${totalWeightKg > 0 ? `${totalWeightKg.toFixed(1)} kg · ` : ''}${parsed.data.condition.itemCount} pcs`,
          printedAt: null,
          createdAt: nowIso,
        },
      ];

      if (parsed.data.generatePerItemLabels) {
        orderItems.forEach((it, idx) => {
          labels.push({
            id: crypto.randomUUID(),
            labelType: 'ITEM',
            labelCode: `LBL-${orderNumber}-${String(idx + 1).padStart(2, '0')}`,
            itemSummary: `${it.itemName || it.serviceNameSnapshot} (${it.quantity}x)`,
            printedAt: null,
            createdAt: nowIso,
          });
        });
      }

      const newOrder: LaundryOrderRecord = {
        id: orderId,
        orderNumber,
        studentId: student.id,
        studentNis: student.nis,
        studentName: student.fullName,
        classNameSnapshot: student.className,
        academicYearSnapshot: student.academicYear,
        parentName: student.parentName,
        parentWhatsapp: student.parentWhatsapp,
        dormitory: student.dormitory,
        statusCode: statusCfg.code,
        statusLabel: statusCfg.label,
        paymentStatus: 'BELUM_DIBAYAR',
        receivedAt: nowIso,
        estimatedReadyAt: estReady,
        completedAt: null,
        totalWeightKg: Number(totalWeightKg.toFixed(2)),
        totalItemCount: parsed.data.condition.itemCount,
        subtotalAmount: subtotal,
        surchargeAmount: totalSurcharge,
        discountAmount: finalDiscount,
        voucherCode: appliedVoucher,
        totalAmount,
        paidAmount: 0,
        remainingAmount: totalAmount,
        customerNotes: parsed.data.customerNotes.trim(),
        staffNotes: parsed.data.staffNotes.trim(),
        items: orderItems,
        condition: {
          id: crypto.randomUUID(),
          ...parsed.data.condition,
          createdAt: nowIso,
        },
        statusHistory: [
          {
            id: crypto.randomUUID(),
            prevStatusCode: null,
            prevStatusLabel: null,
            nextStatusCode: statusCfg.code,
            nextStatusLabel: statusCfg.label,
            changedById: actor.id,
            changedByName: actor.fullName,
            changedByRole: actor.role,
            notes:
              actor.role === 'ORANG_TUA'
                ? 'Permintaan laundry dibuat oleh orang tua/siswa.'
                : 'Pesanan diterima dan dicatat di loket laundry.',
            changedAt: nowIso,
          },
        ],
        labels,
        payments: [],
        refunds: [],
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      // Optional initial payment if recorded by Admin or Kasir
      if (
        parsed.data.initialPayment &&
        parsed.data.initialPayment.amount > 0 &&
        (actor.role === 'ADMIN' || actor.role === 'KASIR')
      ) {
        const method = draft.settings.paymentMethods.find(
          (m) => m.code === parsed.data.initialPayment!.methodCode
        );
        const isCash = parsed.data.initialPayment.methodCode === 'TUNAI';
        draft.paymentSequence += 1;
        const payNum = `PAY-${year}-${String(draft.paymentSequence).padStart(5, '0')}`;
        const payAmount = Math.min(parsed.data.initialPayment.amount, totalAmount);
        const payStatus: PaymentStatus = isCash
          ? payAmount >= totalAmount
            ? 'LUNAS'
            : 'DIBAYAR_SEBAGIAN'
          : 'MENUNGGU_VERIFIKASI';

        newOrder.payments.push({
          id: crypto.randomUUID(),
          paymentNumber: payNum,
          orderId,
          orderNumber,
          studentName: student.fullName,
          methodCode: method?.code || parsed.data.initialPayment.methodCode,
          methodName: method?.name || parsed.data.initialPayment.methodCode,
          amount: payAmount,
          status: payStatus,
          referenceCode: parsed.data.initialPayment.referenceCode,
          notes: 'Pembayaran awal saat pembuatan pesanan.',
          recordedById: actor.id,
          recordedByName: actor.fullName,
          paidAt: nowIso,
          verifications: isCash
            ? [
                {
                  id: crypto.randomUUID(),
                  verifiedById: actor.id,
                  verifiedByName: actor.fullName,
                  approved: true,
                  notes: 'Pembayaran tunai diterima langsung.',
                  verifiedAt: nowIso,
                },
              ]
            : [],
        });
        recalculateOrderFinancials(newOrder);
      }

      draft.orders.unshift(newOrder);

      // Notify parent + operational staff
      const parentUser = draft.users.find((u) => u.parentId === student.parentId);
      const staffIds = draft.users.filter((u) => u.role === 'ADMIN' || u.role === 'PETUGAS').map((u) => u.id);
      const targetUserIds = [...staffIds, ...(parentUser ? [parentUser.id] : [])];
      store.notifyUsers(
        draft,
        targetUserIds,
        `Pesanan Baru — ${orderNumber}`,
        `Pesanan laundry ${student.fullName} (Kelas ${student.className}) senilai Rp ${totalAmount.toLocaleString('id-ID')} berhasil dibuat.`,
        orderNumber,
        student.parentWhatsapp
      );

      store.addAudit(
        draft,
        actor,
        'CREATE_ORDER',
        'LAUNDRY_ORDER',
        orderId,
        `Membuat pesanan ${orderNumber} untuk ${student.fullName} (Rp ${totalAmount.toLocaleString('id-ID')})`
      );

      return newOrder;
    });

    res.status(201).json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat pesanan.' });
  }
});

// Update order processing stage with workflow guardrails
apiRouter.post(
  '/orders/:id/status',
  requireAuth,
  requireRoles('ADMIN', 'PETUGAS'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      nextStatusCode: z.string().min(1),
      notes: z.string().default(''),
      actualWeightKg: z.coerce.number().min(0).optional(),
      actualItemCount: z.coerce.number().int().min(1).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Input perubahan status tidak valid.' });
      return;
    }

    const actor = req.authUser!;
    try {
      const updated = store.transaction((draft) => {
        const order = draft.orders.find((o) => o.id === req.params.id && !o.deletedAt);
        if (!order) throw new Error('Pesanan tidak ditemukan.');
        if (order.statusCode === 'SELESAI' || order.statusCode === 'DIBATALKAN') {
          throw new Error('Pesanan yang sudah Selesai atau Dibatalkan tidak dapat diubah tahapannya.');
        }

        const currentCfg = draft.statuses.find((s) => s.code === order.statusCode);
        const nextCfg = draft.statuses.find((s) => s.code === parsed.data.nextStatusCode && s.isActive);
        if (!nextCfg) throw new Error('Status tujuan tidak valid atau sedang dinonaktifkan.');

        // Enforce handover flow for SELESAI
        if (nextCfg.code === 'SELESAI') {
          throw new Error(
            'Status Selesai hanya dapat ditetapkan melalui Modul Penyerahan & Konfirmasi Pengambilan.'
          );
        }

        // Prevent Petugas from cancelling finalized/paid orders without Admin
        if (nextCfg.code === 'DIBATALKAN' && actor.role !== 'ADMIN') {
          throw new Error('Hanya Administrator yang berwenang membatalkan pesanan.');
        }

        // Guardrail: Petugas cannot skip more than 3 sequential stages at once without Admin
        if (
          actor.role === 'PETUGAS' &&
          currentCfg &&
          !nextCfg.isTerminal &&
          nextCfg.sequence - currentCfg.sequence > 3
        ) {
          throw new Error(
            'Prosedur operasional melarang melompati terlalu banyak tahap sekaligus. Proses sesuai urutan tahap pengerjaan.'
          );
        }

        const prevCode = order.statusCode;
        const prevLabel = order.statusLabel;

        order.statusCode = nextCfg.code;
        order.statusLabel = nextCfg.label;
        order.updatedAt = new Date().toISOString();

        if (parsed.data.actualWeightKg !== undefined && parsed.data.actualWeightKg > 0) {
          order.totalWeightKg = parsed.data.actualWeightKg;
        }
        if (parsed.data.actualItemCount !== undefined) {
          order.totalItemCount = parsed.data.actualItemCount;
        }
        if (parsed.data.notes.trim()) {
          order.staffNotes = parsed.data.notes.trim();
        }
        if (nextCfg.code === 'DIBATALKAN') {
          recalculateOrderFinancials(order);
        }

        order.statusHistory.push({
          id: crypto.randomUUID(),
          prevStatusCode: prevCode,
          prevStatusLabel: prevLabel,
          nextStatusCode: nextCfg.code,
          nextStatusLabel: nextCfg.label,
          changedById: actor.id,
          changedByName: actor.fullName,
          changedByRole: actor.role,
          notes: parsed.data.notes.trim() || `Tahap diperbarui ke ${nextCfg.label}.`,
          changedAt: order.updatedAt,
        });

        // Notify parent on key milestones
        const student = draft.students.find((s) => s.id === order.studentId);
        const parentUser = student ? draft.users.find((u) => u.parentId === student.parentId) : undefined;
        if (parentUser) {
          store.notifyUsers(
            draft,
            [parentUser.id],
            `${nextCfg.label} — ${order.orderNumber}`,
            `Cucian ${order.studentName} (Kelas ${order.classNameSnapshot}) kini pada tahap: ${nextCfg.label}.`,
            order.orderNumber,
            order.parentWhatsapp
          );
        }

        store.addAudit(
          draft,
          actor,
          'UPDATE_ORDER_STATUS',
          'LAUNDRY_ORDER',
          order.id,
          `${order.orderNumber}: ${prevLabel} → ${nextCfg.label}`
        );

        return order;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui status.' });
    }
  }
);

// Handover / Pickup Confirmation -> transitions to SELESAI
apiRouter.post(
  '/orders/:id/handover',
  requireAuth,
  requireRoles('ADMIN', 'PETUGAS', 'KASIR'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      method: z.enum(['AMBIL_SISWA', 'AMBIL_ORANG_TUA', 'ANTAR_KELAS', 'ANTAR_ASRAMA']),
      recipientName: z.string().min(2, 'Nama penerima wajib diisi'),
      verifiedItemCount: z.coerce.number().int().min(1),
      checklistConfirmed: z.boolean().refine((v) => v === true, 'Checklist pakaian wajib dikonfirmasi'),
      notes: z.string().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data serah terima tidak valid.' });
      return;
    }

    const actor = req.authUser!;
    try {
      const updated = store.transaction((draft) => {
        const order = draft.orders.find((o) => o.id === req.params.id && !o.deletedAt);
        if (!order) throw new Error('Pesanan tidak ditemukan.');
        if (order.statusCode === 'SELESAI') throw new Error('Pesanan sudah diselesaikan sebelumnya.');
        if (order.statusCode === 'DIBATALKAN') throw new Error('Pesanan dibatalkan tidak dapat diserahkan.');

        const nowIso = new Date().toISOString();
        const prevCode = order.statusCode;
        const prevLabel = order.statusLabel;

        order.handover = {
          method: parsed.data.method as HandoverMethod,
          recipientName: parsed.data.recipientName.trim(),
          confirmedAt: nowIso,
          staffName: actor.fullName,
          verifiedItemCount: parsed.data.verifiedItemCount,
          checklistConfirmed: true,
          notes: parsed.data.notes.trim(),
        };
        order.statusCode = 'SELESAI';
        order.statusLabel = 'Selesai';
        order.completedAt = nowIso;
        order.updatedAt = nowIso;

        order.statusHistory.push({
          id: crypto.randomUUID(),
          prevStatusCode: prevCode,
          prevStatusLabel: prevLabel,
          nextStatusCode: 'SELESAI',
          nextStatusLabel: 'Selesai',
          changedById: actor.id,
          changedByName: actor.fullName,
          changedByRole: actor.role,
          notes: `Diserahkan kepada ${parsed.data.recipientName} (${parsed.data.verifiedItemCount} item terverifikasi).`,
          changedAt: nowIso,
        });

        const student = draft.students.find((s) => s.id === order.studentId);
        const parentUser = student ? draft.users.find((u) => u.parentId === student.parentId) : undefined;
        if (parentUser) {
          store.notifyUsers(
            draft,
            [parentUser.id],
            `Cucian Selesai & Diserahkan — ${order.orderNumber}`,
            `Pesanan ${order.studentName} telah diterima oleh ${parsed.data.recipientName} (${parsed.data.verifiedItemCount} item).`,
            order.orderNumber,
            order.parentWhatsapp
          );
        }

        store.addAudit(
          draft,
          actor,
          'CONFIRM_HANDOVER',
          'LAUNDRY_ORDER',
          order.id,
          `Serah terima ${order.orderNumber} kepada ${parsed.data.recipientName} selesai.`
        );

        return order;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal konfirmasi penyerahan.' });
    }
  }
);

// Mark label printed
apiRouter.post('/orders/:id/labels/:labelId/print', requireAuth, (req: AuthedRequest, res) => {
  try {
    const order = store.transaction((draft) => {
      const o = draft.orders.find((item) => item.id === req.params.id && !item.deletedAt);
      if (!o) throw new Error('Pesanan tidak ditemukan.');
      const lbl = o.labels.find((l) => l.id === req.params.labelId);
      if (lbl) lbl.printedAt = new Date().toISOString();
      return o;
    });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mencatat cetak label.' });
  }
});

// Parent / Student review
apiRouter.post('/orders/:id/review', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().min(3, 'Ulasan minimal 3 karakter'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ulasan tidak valid.' });
    return;
  }

  const scopedIds = getScopedStudentIds(req);
  try {
    const updated = store.transaction((draft) => {
      const order = draft.orders.find((o) => o.id === req.params.id && !o.deletedAt);
      if (!order) throw new Error('Pesanan tidak ditemukan.');
      if (scopedIds && !scopedIds.includes(order.studentId)) {
        throw new Error('Tidak berwenang mengulas pesanan ini.');
      }
      order.review = {
        id: crypto.randomUUID(),
        rating: parsed.data.rating,
        comment: parsed.data.comment.trim(),
        createdAt: new Date().toISOString(),
      };
      return order;
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengirim ulasan.' });
  }
});

// ======================= PAYMENTS & REFUNDS =======================

apiRouter.get('/payments', requireAuth, (req: AuthedRequest, res) => {
  const scopedIds = getScopedStudentIds(req);
  const db = store.read();
  const payments = db.orders
    .filter((o) => !o.deletedAt && (!scopedIds || scopedIds.includes(o.studentId)))
    .flatMap((o) => o.payments)
    .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
  res.json(payments);
});

apiRouter.post('/orders/:id/payments', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    methodCode: z.string().min(1),
    amount: z.coerce.number().int().min(1000, 'Nominal pembayaran minimal Rp 1.000'),
    referenceCode: z.string().optional(),
    proofDataUrl: z.string().optional(),
    notes: z.string().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pembayaran tidak valid.' });
    return;
  }

  const actor = req.authUser!;
  if (actor.role === 'PETUGAS') {
    res.status(403).json({ error: 'Petugas laundry tidak berwenang mencatat transaksi pembayaran.' });
    return;
  }

  const scopedIds = getScopedStudentIds(req);
  try {
    const updated = store.transaction((draft) => {
      const order = draft.orders.find((o) => o.id === req.params.id && !o.deletedAt);
      if (!order) throw new Error('Pesanan tidak ditemukan.');
      if (scopedIds && !scopedIds.includes(order.studentId)) {
        throw new Error('Anda hanya dapat membayar tagihan anak yang terhubung.');
      }
      if (order.statusCode === 'DIBATALKAN') throw new Error('Pesanan dibatalkan tidak dapat dibayar.');
      if (order.remainingAmount <= 0) throw new Error('Tagihan pesanan ini sudah lunas.');

      const method = draft.settings.paymentMethods.find((m) => m.code === parsed.data.methodCode);
      if (!method) throw new Error('Metode pembayaran tidak dikenali.');

      const isCashByStaff = method.code === 'TUNAI' && (actor.role === 'ADMIN' || actor.role === 'KASIR');
      const amount = Math.min(parsed.data.amount, order.remainingAmount);

      draft.paymentSequence += 1;
      const year = new Date().getFullYear();
      const paymentNumber = `PAY-${year}-${String(draft.paymentSequence).padStart(5, '0')}`;
      const nowIso = new Date().toISOString();

      // Bank transfers and QRIS always require cashier verification before marked LUNAS
      const paymentStatus: PaymentStatus = isCashByStaff
        ? amount >= order.remainingAmount
          ? 'LUNAS'
          : 'DIBAYAR_SEBAGIAN'
        : 'MENUNGGU_VERIFIKASI';

      const payment = {
        id: crypto.randomUUID(),
        paymentNumber,
        orderId: order.id,
        orderNumber: order.orderNumber,
        studentName: order.studentName,
        methodCode: method.code,
        methodName: method.name,
        amount,
        status: paymentStatus,
        proofDataUrl: parsed.data.proofDataUrl,
        referenceCode: parsed.data.referenceCode?.trim() || undefined,
        notes: parsed.data.notes.trim(),
        recordedById: actor.id,
        recordedByName: actor.fullName,
        paidAt: nowIso,
        verifications: isCashByStaff
          ? [
              {
                id: crypto.randomUUID(),
                verifiedById: actor.id,
                verifiedByName: actor.fullName,
                approved: true,
                notes: 'Pembayaran tunai diterima langsung oleh kasir.',
                verifiedAt: nowIso,
              },
            ]
          : [],
      };

      order.payments.unshift(payment);
      recalculateOrderFinancials(order);
      order.updatedAt = nowIso;

      const kasirAdminIds = draft.users
        .filter((u) => u.role === 'ADMIN' || u.role === 'KASIR')
        .map((u) => u.id);
      const student = draft.students.find((s) => s.id === order.studentId);
      const parentUser = student ? draft.users.find((u) => u.parentId === student.parentId) : undefined;

      if (paymentStatus === 'MENUNGGU_VERIFIKASI') {
        store.notifyUsers(
          draft,
          kasirAdminIds,
          `Verifikasi Pembayaran — ${order.orderNumber}`,
          `${actor.fullName} mengirim bukti ${method.name} Rp ${amount.toLocaleString('id-ID')} untuk ${order.studentName}.`,
          order.orderNumber
        );
      } else if (parentUser) {
        store.notifyUsers(
          draft,
          [parentUser.id],
          `Pembayaran Diterima — ${order.orderNumber}`,
          `Pembayaran Rp ${amount.toLocaleString('id-ID')} (${method.name}) telah tercatat. Sisa tagihan: Rp ${order.remainingAmount.toLocaleString('id-ID')}.`,
          order.orderNumber,
          order.parentWhatsapp
        );
      }

      store.addAudit(
        draft,
        actor,
        'RECORD_PAYMENT',
        'PAYMENT',
        payment.id,
        `Mencatat ${method.name} Rp ${amount.toLocaleString('id-ID')} untuk ${order.orderNumber} (${paymentStatus})`
      );

      return order;
    });
    res.status(201).json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mencatat pembayaran.' });
  }
});

apiRouter.post(
  '/payments/:paymentId/verify',
  requireAuth,
  requireRoles('ADMIN', 'KASIR'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      approved: z.boolean(),
      notes: z.string().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Input verifikasi tidak valid.' });
      return;
    }

    const actor = req.authUser!;
    try {
      const updated = store.transaction((draft) => {
        let targetOrder: LaundryOrderRecord | undefined;
        let targetPayment: PaymentRecord | undefined;
        for (const o of draft.orders) {
          const found = o.payments.find((p) => p.id === req.params.paymentId);
          if (found) {
            targetOrder = o;
            targetPayment = found;
            break;
          }
        }
        if (!targetOrder || !targetPayment) throw new Error('Data pembayaran tidak ditemukan.');
        if (targetPayment.status !== 'MENUNGGU_VERIFIKASI') {
          throw new Error('Pembayaran ini sudah diproses sebelumnya.');
        }

        const nowIso = new Date().toISOString();
        targetPayment.verifications.push({
          id: crypto.randomUUID(),
          verifiedById: actor.id,
          verifiedByName: actor.fullName,
          approved: parsed.data.approved,
          notes: parsed.data.notes.trim() || (parsed.data.approved ? 'Terverifikasi kasir.' : 'Ditolak kasir.'),
          verifiedAt: nowIso,
        });

        if (parsed.data.approved) {
          targetPayment.status =
            targetPayment.amount >= targetOrder.remainingAmount ? 'LUNAS' : 'DIBAYAR_SEBAGIAN';
        } else {
          targetPayment.status = 'DIBATALKAN';
        }

        recalculateOrderFinancials(targetOrder);
        targetOrder.updatedAt = nowIso;

        const student = draft.students.find((s) => s.id === targetOrder!.studentId);
        const parentUser = student ? draft.users.find((u) => u.parentId === student.parentId) : undefined;
        if (parentUser) {
          store.notifyUsers(
            draft,
            [parentUser.id],
            parsed.data.approved
              ? `Pembayaran Terverifikasi — ${targetOrder.orderNumber}`
              : `Pembayaran Ditolak — ${targetOrder.orderNumber}`,
            parsed.data.approved
              ? `Pembayaran Rp ${targetPayment.amount.toLocaleString('id-ID')} telah disetujui kasir. Status tagihan: ${targetOrder.paymentStatus}.`
              : `Pembayaran Rp ${targetPayment.amount.toLocaleString('id-ID')} ditolak. Catatan: ${parsed.data.notes || 'Bukti belum sesuai'}.`,
            targetOrder.orderNumber,
            targetOrder.parentWhatsapp
          );
        }

        store.addAudit(
          draft,
          actor,
          parsed.data.approved ? 'APPROVE_PAYMENT' : 'REJECT_PAYMENT',
          'PAYMENT',
          targetPayment.id,
          `${parsed.data.approved ? 'Menyetujui' : 'Menolak'} ${targetPayment.paymentNumber} (${targetOrder.orderNumber}) Rp ${targetPayment.amount.toLocaleString('id-ID')}`
        );

        return targetOrder;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.' });
    }
  }
);

apiRouter.post(
  '/orders/:id/refund',
  requireAuth,
  requireRoles('ADMIN', 'KASIR'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      amount: z.coerce.number().int().min(1000),
      reason: z.string().min(4, 'Alasan refund wajib diisi'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data refund tidak valid.' });
      return;
    }

    const actor = req.authUser!;
    try {
      const updated = store.transaction((draft) => {
        const order = draft.orders.find((o) => o.id === req.params.id && !o.deletedAt);
        if (!order) throw new Error('Pesanan tidak ditemukan.');
        if (parsed.data.amount > order.paidAmount) {
          throw new Error('Nominal refund melebihi total dana yang sudah dibayarkan.');
        }

        const refund = {
          id: crypto.randomUUID(),
          orderId: order.id,
          orderNumber: order.orderNumber,
          amount: parsed.data.amount,
          reason: parsed.data.reason.trim(),
          processedById: actor.id,
          processedByName: actor.fullName,
          refundedAt: new Date().toISOString(),
        };
        order.refunds.unshift(refund);
        recalculateOrderFinancials(order);
        order.updatedAt = refund.refundedAt;

        store.addAudit(
          draft,
          actor,
          'PROCESS_REFUND',
          'REFUND',
          refund.id,
          `Refund Rp ${refund.amount.toLocaleString('id-ID')} untuk ${order.orderNumber}: ${refund.reason}`
        );

        return order;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memproses refund.' });
    }
  }
);

// ======================= COMPLAINTS =======================

apiRouter.get('/complaints', requireAuth, (req: AuthedRequest, res) => {
  const scopedIds = getScopedStudentIds(req);
  const list = store
    .read()
    .complaints.filter((c) => !scopedIds || scopedIds.includes(c.studentId))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(list);
});

apiRouter.post('/complaints', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    orderId: z.string().min(1),
    category: z.enum([
      'Pakaian Hilang',
      'Pakaian Tertukar',
      'Pakaian Rusak',
      'Pakaian Kurang Bersih',
      'Keterlambatan',
      'Kesalahan Tagihan',
      'Pelayanan Lainnya',
    ]),
    description: z.string().min(6, 'Deskripsi keluhan minimal 6 karakter'),
    photoDataUrl: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Form pengaduan tidak valid.' });
    return;
  }

  const actor = req.authUser!;
  const scopedIds = getScopedStudentIds(req);
  try {
    const created = store.transaction((draft) => {
      const order = draft.orders.find((o) => o.id === parsed.data.orderId && !o.deletedAt);
      if (!order) throw new Error('Pesanan terkait tidak ditemukan.');
      if (scopedIds && !scopedIds.includes(order.studentId)) {
        throw new Error('Anda hanya dapat mengajukan keluhan untuk pesanan anak sendiri.');
      }

      draft.complaintSequence += 1;
      const ticketCode = `CMP-${new Date().getFullYear()}-${String(draft.complaintSequence).padStart(4, '0')}`;
      const nowIso = new Date().toISOString();

      const complaint = {
        id: crypto.randomUUID(),
        ticketCode,
        orderId: order.id,
        orderNumber: order.orderNumber,
        studentId: order.studentId,
        studentName: order.studentName,
        className: order.classNameSnapshot,
        category: parsed.data.category as ComplaintCategory,
        description: parsed.data.description.trim(),
        photoDataUrl: parsed.data.photoDataUrl,
        status: 'PENGADUAN_BARU' as ComplaintStatus,
        resolution: '',
        createdAt: nowIso,
        updatedAt: nowIso,
        histories: [
          {
            id: crypto.randomUUID(),
            status: 'PENGADUAN_BARU' as ComplaintStatus,
            note: `Pengaduan dibuat oleh ${actor.fullName}.`,
            actorName: actor.fullName,
            createdAt: nowIso,
          },
        ],
      };

      draft.complaints.unshift(complaint);
      const adminIds = draft.users.filter((u) => u.role === 'ADMIN').map((u) => u.id);
      store.notifyUsers(
        draft,
        adminIds,
        `Pengaduan Baru — ${ticketCode}`,
        `${order.studentName} (${order.orderNumber}): ${complaint.category}.`,
        order.orderNumber
      );
      store.addAudit(
        draft,
        actor,
        'CREATE_COMPLAINT',
        'COMPLAINT',
        complaint.id,
        `Membuat pengaduan ${ticketCode} untuk ${order.orderNumber} (${complaint.category})`
      );
      return complaint;
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat pengaduan.' });
  }
});

apiRouter.post(
  '/complaints/:id/respond',
  requireAuth,
  requireRoles('ADMIN', 'PETUGAS'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      status: z.enum(['PENGADUAN_BARU', 'SEDANG_DITINJAU', 'DALAM_PENANGANAN', 'SELESAI', 'DITOLAK']),
      resolution: z.string().min(3, 'Catatan tanggapan wajib diisi'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Tanggapan tidak valid.' });
      return;
    }

    const actor = req.authUser!;
    try {
      const updated = store.transaction((draft) => {
        const cmp = draft.complaints.find((c) => c.id === req.params.id);
        if (!cmp) throw new Error('Tiket pengaduan tidak ditemukan.');
        const nowIso = new Date().toISOString();
        cmp.status = parsed.data.status;
        cmp.resolution = parsed.data.resolution.trim();
        cmp.updatedAt = nowIso;
        cmp.histories.push({
          id: crypto.randomUUID(),
          status: parsed.data.status,
          note: parsed.data.resolution.trim(),
          actorName: actor.fullName,
          createdAt: nowIso,
        });

        const student = draft.students.find((s) => s.id === cmp.studentId);
        const parentUser = student ? draft.users.find((u) => u.parentId === student.parentId) : undefined;
        if (parentUser) {
          store.notifyUsers(
            draft,
            [parentUser.id],
            `Pembaruan Pengaduan — ${cmp.ticketCode}`,
            `Status: ${cmp.status}. Tanggapan: ${cmp.resolution}`,
            cmp.orderNumber
          );
        }

        store.addAudit(
          draft,
          actor,
          'RESPOND_COMPLAINT',
          'COMPLAINT',
          cmp.id,
          `Memperbarui ${cmp.ticketCode} menjadi ${cmp.status}`
        );
        return cmp;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui pengaduan.' });
    }
  }
);

// ======================= INVENTORY =======================

apiRouter.get('/inventory', requireAuth, requireRoles('ADMIN', 'PETUGAS'), (_req, res) => {
  res.json(store.read().inventory.filter((i) => i.isActive));
});

apiRouter.post('/inventory', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().min(2),
    category: z.string().min(2),
    stockQty: z.coerce.number().min(0),
    unit: z.string().min(1),
    minStockQty: z.coerce.number().min(0),
    lastBuyDate: z.string().default(() => new Date().toISOString().slice(0, 10)),
    unitPrice: z.coerce.number().int().min(0),
    supplier: z.string().default('-'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data barang inventaris tidak valid.' });
    return;
  }

  const created = store.transaction((draft) => {
    const item = {
      id: crypto.randomUUID(),
      ...parsed.data,
      isActive: true,
      transactions: [
        {
          id: crypto.randomUUID(),
          type: 'MASUK' as const,
          quantity: parsed.data.stockQty,
          notes: 'Stok awal pendaftaran barang',
          actorName: req.authUser!.fullName,
          createdAt: new Date().toISOString(),
        },
      ],
    };
    draft.inventory.unshift(item);
    store.addAudit(
      draft,
      req.authUser!,
      'CREATE_INVENTORY',
      'INVENTORY',
      item.id,
      `Menambahkan perlengkapan ${item.name} (${item.stockQty} ${item.unit})`
    );
    return item;
  });
  res.status(201).json(created);
});

apiRouter.post(
  '/inventory/:id/transaction',
  requireAuth,
  requireRoles('ADMIN', 'PETUGAS'),
  (req: AuthedRequest, res) => {
    const schema = z.object({
      type: z.enum(['MASUK', 'KELUAR']),
      quantity: z.coerce.number().positive(),
      notes: z.string().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Input mutasi stok tidak valid.' });
      return;
    }

    try {
      const updated = store.transaction((draft) => {
        const item = draft.inventory.find((i) => i.id === req.params.id && i.isActive);
        if (!item) throw new Error('Barang inventaris tidak ditemukan.');

        if (parsed.data.type === 'KELUAR' && item.stockQty < parsed.data.quantity) {
          throw new Error(`Stok tidak mencukupi. Tersedia ${item.stockQty} ${item.unit}.`);
        }

        item.stockQty =
          parsed.data.type === 'MASUK'
            ? Number((item.stockQty + parsed.data.quantity).toFixed(2))
            : Number((item.stockQty - parsed.data.quantity).toFixed(2));
        if (parsed.data.type === 'MASUK') {
          item.lastBuyDate = new Date().toISOString().slice(0, 10);
        }

        item.transactions.unshift({
          id: crypto.randomUUID(),
          type: parsed.data.type,
          quantity: parsed.data.quantity,
          notes: parsed.data.notes.trim() || (parsed.data.type === 'MASUK' ? 'Penambahan stok' : 'Pemakaian operasional'),
          actorName: req.authUser!.fullName,
          createdAt: new Date().toISOString(),
        });

        store.addAudit(
          draft,
          req.authUser!,
          'INVENTORY_TXN',
          'INVENTORY',
          item.id,
          `${parsed.data.type} ${parsed.data.quantity} ${item.unit} ${item.name} (sisa ${item.stockQty})`
        );
        return item;
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui stok.' });
    }
  }
);

// ======================= STAFF & AUDIT LOGS =======================

apiRouter.get('/staff', requireAuth, requireRoles('ADMIN'), (_req, res) => {
  res.json(store.getStaffRoster());
});

apiRouter.post('/staff', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().min(2),
    position: z.string().min(2),
    role: z.enum(['ADMIN', 'PETUGAS', 'KASIR']),
    whatsapp: z.string().min(8),
    email: z.string().email(),
    password: z.string().min(6, 'Kata sandi minimal 6 karakter'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data petugas tidak valid.' });
    return;
  }

  try {
    const staff = store.transaction((draft) => {
      if (draft.users.some((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase())) {
        throw new Error('Email sudah digunakan akun lain.');
      }
      const staffCount = draft.users.filter((u) => u.role !== 'ORANG_TUA').length + 1;
      const newUser = {
        id: crypto.randomUUID(),
        role: parsed.data.role as RoleCode,
        roleName: ROLE_LABELS[parsed.data.role as RoleCode],
        fullName: parsed.data.fullName.trim(),
        email: parsed.data.email.trim().toLowerCase(),
        phone: parsed.data.whatsapp.trim(),
        passwordHash: hashPassword(parsed.data.password),
        isActive: true,
        staffCode: `STF-${String(staffCount).padStart(3, '0')}`,
        position: parsed.data.position.trim(),
        createdAt: new Date().toISOString(),
      };
      draft.users.push(newUser);
      store.addAudit(
        draft,
        req.authUser!,
        'CREATE_STAFF',
        'USER',
        newUser.id,
        `Menambahkan petugas ${newUser.fullName} (${newUser.roleName})`
      );
      return newUser;
    });
    res.status(201).json(store.toAuthUser(staff));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah petugas.' });
  }
});

apiRouter.put('/staff/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().min(2).optional(),
    position: z.string().min(2).optional(),
    role: z.enum(['ADMIN', 'PETUGAS', 'KASIR']).optional(),
    whatsapp: z.string().min(8).optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Data pembaruan petugas tidak valid.' });
    return;
  }

  try {
    const updated = store.transaction((draft) => {
      const u = draft.users.find((user) => user.id === req.params.id && user.role !== 'ORANG_TUA');
      if (!u) throw new Error('Petugas tidak ditemukan.');
      if (parsed.data.fullName) u.fullName = parsed.data.fullName.trim();
      if (parsed.data.position) u.position = parsed.data.position.trim();
      if (parsed.data.whatsapp) u.phone = parsed.data.whatsapp.trim();
      if (parsed.data.role) {
        u.role = parsed.data.role;
        u.roleName = ROLE_LABELS[parsed.data.role];
      }
      if (parsed.data.isActive !== undefined) {
        if (u.id === req.authUser!.id && !parsed.data.isActive) {
          throw new Error('Anda tidak dapat menonaktifkan akun sendiri.');
        }
        u.isActive = parsed.data.isActive;
      }
      store.addAudit(
        draft,
        req.authUser!,
        'UPDATE_STAFF',
        'USER',
        u.id,
        `Memperbarui akun petugas ${u.fullName} (Peran: ${u.roleName}, Aktif: ${u.isActive ? 'Ya' : 'Tidak'})`
      );
      return store.toAuthUser(u);
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui petugas.' });
  }
});

apiRouter.get('/audit-logs', requireAuth, requireRoles('ADMIN'), (_req, res) => {
  res.json(store.read().auditLogs.slice(0, 100));
});

// ======================= NOTIFICATIONS =======================

apiRouter.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.authUser!.id;
  const items = store
    .read()
    .notifications.filter((n) => n.userId === uid)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 40);
  res.json(items);
});

apiRouter.post('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  store.transaction((draft) => {
    const item = draft.notifications.find((n) => n.id === req.params.id && n.userId === req.authUser!.id);
    if (item) item.isRead = true;
  });
  res.json({ ok: true });
});

apiRouter.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  store.transaction((draft) => {
    draft.notifications
      .filter((n) => n.userId === req.authUser!.id)
      .forEach((n) => {
        n.isRead = true;
      });
  });
  res.json({ ok: true });
});

// ======================= REPORTS =======================

apiRouter.get('/reports', requireAuth, requireRoles('ADMIN', 'KASIR'), (req, res) => {
  const db = store.read();
  const from = String(req.query.from || '').trim();
  const to = String(req.query.to || '').trim();
  const className = String(req.query.className || '').trim();
  const serviceId = String(req.query.serviceId || '').trim();
  const statusCode = String(req.query.statusCode || '').trim();
  const paymentStatus = String(req.query.paymentStatus || '').trim();

  const filtered = db.orders
    .filter((o) => !o.deletedAt)
    .filter((o) => (!from ? true : o.createdAt.slice(0, 10) >= from))
    .filter((o) => (!to ? true : o.createdAt.slice(0, 10) <= to))
    .filter((o) => (!className ? true : o.classNameSnapshot === className))
    .filter((o) => (!serviceId ? true : o.items.some((i) => i.serviceId === serviceId)))
    .filter((o) => (!statusCode ? true : o.statusCode === statusCode))
    .filter((o) => (!paymentStatus ? true : o.paymentStatus === paymentStatus));

  const activeNonCancelled = filtered.filter((o) => o.statusCode !== 'DIBATALKAN');
  const omzet = activeNonCancelled.reduce((s, o) => s + o.totalAmount, 0);
  const receivedPayments = filtered.reduce((s, o) => s + o.paidAmount, 0);
  const receivables = activeNonCancelled.reduce((s, o) => s + o.remainingAmount, 0);
  const totalRefunds = filtered.flatMap((o) => o.refunds).reduce((s, r) => s + r.amount, 0);
  const totalDiscounts = activeNonCancelled.reduce((s, o) => s + o.discountAmount, 0);

  // Operational metrics
  const completed = filtered.filter((o) => o.statusCode === 'SELESAI');
  const lateOrders = filtered.filter(
    (o) =>
      o.statusCode !== 'DIBATALKAN' &&
      ((o.completedAt && new Date(o.completedAt) > new Date(o.estimatedReadyAt)) ||
        (!o.completedAt && new Date() > new Date(o.estimatedReadyAt)))
  ).length;
  const cancelled = filtered.filter((o) => o.statusCode === 'DIBATALKAN').length;
  const inProcess = filtered.filter(
    (o) => o.statusCode !== 'SELESAI' && o.statusCode !== 'DIBATALKAN'
  ).length;

  const avgHours =
    completed.length > 0
      ? Number(
          (
            completed.reduce((sum, o) => {
              const start = new Date(o.receivedAt).getTime();
              const end = new Date(o.completedAt || o.updatedAt).getTime();
              return sum + Math.max(1, (end - start) / 3600000);
            }, 0) / completed.length
          ).toFixed(1)
        )
      : 0;

  // Service ranking
  const svcAgg = new Map<string, { name: string; count: number; revenue: number }>();
  for (const o of activeNonCancelled) {
    for (const item of o.items) {
      const cur = svcAgg.get(item.serviceNameSnapshot) || {
        name: item.serviceNameSnapshot,
        count: 0,
        revenue: 0,
      };
      cur.count += 1;
      cur.revenue += item.lineTotal;
      svcAgg.set(item.serviceNameSnapshot, cur);
    }
  }

  // Customer summary
  const custAgg = new Map<
    string,
    { studentId: string; nis: string; name: string; className: string; orders: number; totalAmount: number; paidAmount: number }
  >();
  for (const o of activeNonCancelled) {
    const cur = custAgg.get(o.studentId) || {
      studentId: o.studentId,
      nis: o.studentNis,
      name: o.studentName,
      className: o.classNameSnapshot,
      orders: 0,
      totalAmount: 0,
      paidAmount: 0,
    };
    cur.orders += 1;
    cur.totalAmount += o.totalAmount;
    cur.paidAmount += o.paidAmount;
    custAgg.set(o.studentId, cur);
  }

  res.json({
    financial: {
      omzet,
      receivedPayments,
      receivables,
      totalRefunds,
      totalDiscounts,
      totalTransactions: filtered.length,
    },
    operational: {
      totalOrders: filtered.length,
      completedOrders: completed.length,
      lateOrders,
      cancelledOrders: cancelled,
      inProcessOrders: inProcess,
      avgTurnaroundHours: avgHours,
      topServices: Array.from(svcAgg.values()).sort((a, b) => b.count - a.count),
    },
    customers: Array.from(custAgg.values()).sort((a, b) => b.totalAmount - a.totalAmount),
    transactions: filtered.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      studentName: o.studentName,
      nis: o.studentNis,
      className: o.classNameSnapshot,
      createdAt: o.createdAt,
      serviceSummary: o.items.map((i) => i.serviceNameSnapshot).join(', '),
      totalWeightKg: o.totalWeightKg,
      totalItemCount: o.totalItemCount,
      totalAmount: o.totalAmount,
      paidAmount: o.paidAmount,
      remainingAmount: o.remainingAmount,
      statusLabel: o.statusLabel,
      paymentStatus: o.paymentStatus,
    })),
  });
});

// ======================= SETTINGS & WORKFLOW STATUSES =======================

apiRouter.get('/settings', requireAuth, (_req, res) => {
  const db = store.read();
  res.json({
    settings: db.settings,
    statuses: db.statuses,
  });
});

apiRouter.put('/settings', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const schema = z.object({
    schoolName: z.string().min(2).optional(),
    unitName: z.string().min(2).optional(),
    address: z.string().min(3).optional(),
    contactPhone: z.string().min(4).optional(),
    contactEmail: z.string().email().optional(),
    operatingHours: z.string().optional(),
    dropOffSchedule: z.string().optional(),
    deliverySchedule: z.string().optional(),
    orderNumberPrefix: z.string().min(2).max(6).optional(),
    minOrderAmount: z.coerce.number().int().min(0).optional(),
    inventoryEnabled: z.boolean().optional(),
    emailNotifyEnabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Pengaturan tidak valid.' });
    return;
  }

  const updated = store.transaction((draft) => {
    Object.assign(draft.settings, parsed.data);
    store.addAudit(
      draft,
      req.authUser!,
      'UPDATE_SETTINGS',
      'SCHOOL_SETTINGS',
      'GLOBAL',
      'Memperbarui konfigurasi sistem dan identitas sekolah.'
    );
    return draft.settings;
  });
  res.json(updated);
});

apiRouter.put('/settings/statuses', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const schema = z.object({
    statuses: z.array(
      z.object({
        id: z.string(),
        label: z.string().min(2),
        isActive: z.boolean(),
      })
    ),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Daftar status tidak valid.' });
    return;
  }

  const updated = store.transaction((draft) => {
    for (const incoming of parsed.data.statuses) {
      const target = draft.statuses.find((s) => s.id === incoming.id);
      if (target) {
        target.label = incoming.label.trim();
        if (!target.isTerminal && target.code !== 'CUCIAN_DITERIMA' && target.code !== 'SIAP_DIAMBIL') {
          target.isActive = incoming.isActive;
        }
      }
    }
    store.addAudit(
      draft,
      req.authUser!,
      'UPDATE_WORKFLOW_STATUSES',
      'LAUNDRY_STATUS',
      'GLOBAL',
      'Memperbarui konfigurasi tahapan alur kerja laundry.'
    );
    return draft.statuses;
  });
  res.json(updated);
});
