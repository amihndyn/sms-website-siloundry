import React, { useMemo, useState } from 'react';
import {
  Camera,
  Eye,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  AuthUser,
  ClassRoom,
  LaundryOrderRecord,
  LaundryServiceRecord,
  LaundryStatusConfig,
  SchoolSettingsRecord,
  StudentRecord,
} from '../../types/simlaundry';
import { apiRequest, formatDateTime, formatRupiah } from '../../lib/api';
import {
  EmptyState,
  Modal,
  OrderStatusBadge,
  PaymentStatusBadge,
  QRCodeCanvas,
  SkeletonTable,
} from '../ui/Common';

interface DraftOrderItem {
  serviceId: string;
  weightKg: number;
  quantity: number;
  itemName: string;
  notes: string;
}

export function OrdersView({
  user,
  orders,
  students,
  classes,
  services,
  statuses,
  settings,
  loading,
  openCreateExternal,
  onClearOpenCreate,
  onOrderCreated,
  onSelectOrder,
  onOpenReceipt,
  onOpenLabel,
  onNotify,
}: {
  user: AuthUser;
  orders: LaundryOrderRecord[];
  students: StudentRecord[];
  classes: ClassRoom[];
  services: LaundryServiceRecord[];
  statuses: LaundryStatusConfig[];
  settings: SchoolSettingsRecord | null;
  loading: boolean;
  openCreateExternal: boolean;
  onClearOpenCreate: () => void;
  onOrderCreated: () => void;
  onSelectOrder: (order: LaundryOrderRecord) => void;
  onOpenReceipt: (order: LaundryOrderRecord) => void;
  onOpenLabel: (order: LaundryOrderRecord) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const isModalOpen = createOpen || openCreateExternal;

  function closeCreate() {
    setCreateOpen(false);
    onClearOpenCreate();
  }

  // Create order form state
  const activeServices = useMemo(() => services.filter((s) => s.isActive), [services]);
  const [studentId, setStudentId] = useState('');
  const [items, setItems] = useState<DraftOrderItem[]>([]);
  const [itemCount, setItemCount] = useState(5);
  const [colorSummary, setColorSummary] = useState('Putih, Navy, Campuran');
  const [initialState, setInitialState] = useState('Baik');
  const [visibleStains, setVisibleStains] = useState('Tidak ada');
  const [preExistingDamage, setPreExistingDamage] = useState('Tidak ada');
  const [specialItems, setSpecialItems] = useState('-');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [extraFee, setExtraFee] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [voucherCode, setVoucherCode] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [staffNotes, setStaffNotes] = useState('');
  const [generatePerItemLabels, setGeneratePerItemLabels] = useState(true);
  const [initialPayAmount, setInitialPayAmount] = useState(0);
  const [initialPayMethod, setInitialPayMethod] = useState('TUNAI');
  const [submitting, setSubmitting] = useState(false);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter && o.statusCode !== statusFilter) return false;
      if (paymentFilter && o.paymentStatus !== paymentFilter) return false;
      if (classFilter && o.classNameSnapshot !== classFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.studentName.toLowerCase().includes(q) ||
        o.studentNis.toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter, paymentFilter, classFilter]);

  function openNewOrderModal() {
    if (!studentId && students[0]) setStudentId(students[0].id);
    if (items.length === 0 && activeServices[0]) {
      setItems([
        {
          serviceId: activeServices[0].id,
          weightKg: Math.max(2, activeServices[0].minWeightKg),
          quantity: 1,
          itemName: '',
          notes: '',
        },
      ]);
    }
    setCreateOpen(true);
  }

  function addItemRow() {
    const fallback = activeServices[0];
    if (!fallback) return;
    setItems((prev) => [
      ...prev,
      {
        serviceId: fallback.id,
        weightKg: fallback.pricingMethod === 'PER_KG' ? Math.max(1, fallback.minWeightKg) : 0,
        quantity: 1,
        itemName: '',
        notes: '',
      },
    ]);
  }

  const pricePreview = useMemo(() => {
    let subtotal = 0;
    let serviceSurcharge = 0;
    let totalWeight = 0;
    const lines = items.map((row) => {
      const svc = activeServices.find((s) => s.id === row.serviceId);
      if (!svc) return { label: '-', lineTotal: 0, note: '' };
      if (svc.pricingMethod === 'PER_KG') {
        const effWeight = Math.max(Number(row.weightKg) || 0, svc.minWeightKg);
        const lineTotal = Math.round(effWeight * svc.unitPrice);
        subtotal += lineTotal;
        serviceSurcharge += svc.surchargeAmount;
        totalWeight += Number(row.weightKg) || 0;
        return {
          label: `${svc.name} (${effWeight} kg × ${formatRupiah(svc.unitPrice)})`,
          lineTotal,
          note:
            row.weightKg < svc.minWeightKg
              ? `Diterapkan minimum ${svc.minWeightKg} kg`
              : '',
        };
      }
      const lineTotal = (Number(row.quantity) || 1) * svc.unitPrice;
      subtotal += lineTotal;
      serviceSurcharge += svc.surchargeAmount;
      return {
        label: `${svc.name}${row.itemName ? ` — ${row.itemName}` : ''} (${row.quantity} × ${formatRupiah(svc.unitPrice)})`,
        lineTotal,
        note: '',
      };
    });

    const surchargeTotal = serviceSurcharge + (Number(extraFee) || 0);
    let appliedDisc = Number(discountAmount) || 0;
    const foundVoucher = settings?.vouchers.find(
      (v) => v.isActive && v.code === voucherCode.trim().toUpperCase()
    );
    if (foundVoucher) {
      const vDisc = Math.min(Math.round((subtotal * foundVoucher.discountPercent) / 100), foundVoucher.maxDiscount);
      appliedDisc = Math.max(appliedDisc, vDisc);
    }

    const minOrder = settings?.minOrderAmount || 0;
    const rawTotal = Math.max(0, subtotal + surchargeTotal - appliedDisc);
    const total = Math.max(rawTotal, items.length > 0 ? minOrder : 0);

    return {
      lines,
      subtotal,
      surchargeTotal,
      appliedDisc,
      voucherLabel: foundVoucher?.label || '',
      total,
      totalWeight,
      minOrderApplied: items.length > 0 && rawTotal < minOrder,
    };
  }, [items, activeServices, extraFee, discountAmount, voucherCode, settings]);

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('error', 'Ukuran foto maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const chosenStudent = studentId || students[0]?.id;
    if (!chosenStudent) {
      onNotify('error', 'Pilih siswa pelanggan terlebih dahulu.');
      return;
    }
    if (items.length === 0) {
      onNotify('error', 'Tambahkan minimal satu layanan laundry.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest<LaundryOrderRecord>('/orders', {
        method: 'POST',
        body: {
          studentId: chosenStudent,
          items,
          condition: {
            itemCount,
            colorSummary,
            initialState,
            visibleStains,
            preExistingDamage,
            specialItems,
            photoDataUrl: photoDataUrl || undefined,
          },
          extraFee,
          discountAmount,
          voucherCode: voucherCode.trim() || undefined,
          customerNotes,
          staffNotes,
          generatePerItemLabels,
          initialPayment:
            initialPayAmount > 0 && (user.role === 'ADMIN' || user.role === 'KASIR')
              ? { amount: initialPayAmount, methodCode: initialPayMethod }
              : undefined,
        },
      });
      onNotify('success', `Pesanan ${created.orderNumber} berhasil dibuat beserta label QR.`);
      closeCreate();
      setItems([]);
      setPhotoDataUrl('');
      setVoucherCode('');
      setDiscountAmount(0);
      setExtraFee(0);
      setInitialPayAmount(0);
      setCustomerNotes('');
      setStaffNotes('');
      onOrderCreated();
      onOpenLabel(created);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat pesanan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-[#EAE2D3] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-[#6C7380] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor pesanan, nama siswa, atau NIS..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] focus:outline-none focus:border-[#243B64] focus:bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-white text-[#30343B]"
          >
            <option value="">Semua Status Proses</option>
            {statuses.filter((s) => s.isActive).map((s) => (
              <option key={s.id} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-white text-[#30343B]"
          >
            <option value="">Semua Pembayaran</option>
            <option value="BELUM_DIBAYAR">Belum Dibayar</option>
            <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
            <option value="DIBAYAR_SEBAGIAN">Dibayar Sebagian</option>
            <option value="LUNAS">Lunas</option>
            <option value="REFUND">Refund</option>
          </select>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-white text-[#30343B]"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                Kelas {c.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openNewOrderModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#243B64] hover:bg-[#1D3052] text-white text-xs font-medium transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Buat Pesanan Laundry
        </button>
      </div>

      {/* Table */}
      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          title="Belum ada pesanan yang sesuai filter"
          description="Coba ubah kriteria pencarian atau buat pesanan laundry baru untuk siswa SD Islam Al Ikhlas."
          action={
            <button
              type="button"
              onClick={openNewOrderModal}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium"
            >
              Buat Pesanan Pertama
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                  <th className="py-3 px-4 text-left font-medium">No. Pesanan</th>
                  <th className="py-3 px-4 text-left font-medium">Pelanggan Siswa</th>
                  <th className="py-3 px-4 text-left font-medium">Layanan</th>
                  <th className="py-3 px-4 text-right font-medium">Berat / Item</th>
                  <th className="py-3 px-4 text-right font-medium">Total & Sisa</th>
                  <th className="py-3 px-4 text-left font-medium">Tahap Proses</th>
                  <th className="py-3 px-4 text-left font-medium">Pembayaran</th>
                  <th className="py-3 px-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5]">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#FAF8F3] transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#243B64]">{order.orderNumber}</div>
                      <div className="text-[11px] text-[#6C7380] font-mono">{formatDateTime(order.receivedAt)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#30343B]">{order.studentName}</div>
                      <div className="text-[11px] text-[#6C7380]">
                        NIS {order.studentNis} · Kelas {order.classNameSnapshot}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <div className="text-[#30343B] truncate">
                        {order.items.map((i) => i.serviceNameSnapshot).join(', ')}
                      </div>
                      <div className="text-[11px] text-[#6C7380]">{order.labels.length} label QR</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div>{order.totalWeightKg > 0 ? `${order.totalWeightKg} kg` : 'Satuan'}</div>
                      <div className="text-[11px] text-[#6C7380]">{order.totalItemCount} pcs</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[#243B64]">{formatRupiah(order.totalAmount)}</div>
                      {order.remainingAmount > 0 && (
                        <div className="text-[11px] text-[#992B2B]">Sisa {formatRupiah(order.remainingAmount)}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <OrderStatusBadge code={order.statusCode} label={order.statusLabel} />
                    </td>
                    <td className="py-3 px-4">
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectOrder(order)}
                          className="p-1.5 rounded-lg border border-[#E5DEC9] text-[#243B64] hover:bg-[#F3F6FA]"
                          title="Detail & Tracking"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenLabel(order)}
                          className="p-1.5 rounded-lg border border-[#E5DEC9] text-[#8D703B] hover:bg-[#FAF8F3]"
                          title="Cetak Label QR"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(order)}
                          className="p-1.5 rounded-lg border border-[#E5DEC9] text-[#4B515C] hover:bg-[#F2F3F5]"
                          title="Cetak Nota"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Order Wizard Modal */}
      <Modal
        open={isModalOpen}
        onClose={closeCreate}
        title="Formulir Pembuatan Pesanan Laundry"
        subtitle="Nomor pesanan unik & label QR akan dibuat otomatis saat transaksi dikonfirmasi"
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-6">
          {/* Step 1: Student Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#243B64] mb-1.5">Pilih Siswa Pelanggan</label>
              <select
                required
                value={studentId || students[0]?.id || ''}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] focus:bg-white focus:border-[#243B64]"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — NIS {s.nis} (Kelas {s.className})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#243B64] mb-1.5">Voucher Diskon (Opsional)</label>
              <input
                type="text"
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                placeholder="Contoh: SANTRI10 atau KELUARGA5"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] focus:bg-white focus:border-[#243B64]"
              />
              {pricePreview.voucherLabel && (
                <div className="text-[11px] text-[#8D703B] mt-1">Voucher aktif: {pricePreview.voucherLabel}</div>
              )}
            </div>
          </div>

          {/* Step 2: Services & Weight/Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-heading text-xs font-semibold text-[#243B64]">Rincian Layanan Laundry</h4>
              <button
                type="button"
                onClick={addItemRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243B64] text-[#243B64] text-xs font-medium hover:bg-[#F3F6FA]"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Layanan
              </button>
            </div>

            {items.length === 0 && (
              <div className="p-4 rounded-lg border border-dashed border-[#DCD5C7] text-center text-xs text-[#6C7380]">
                Klik "Tambah Layanan" untuk memilih paket kiloan, satuan, atau layanan khusus.
              </div>
            )}

            {items.map((row, idx) => {
              const svc = activeServices.find((s) => s.id === row.serviceId);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 p-3 rounded-lg bg-[#FAF8F3] border border-[#EAE2D3] items-end"
                >
                  <div className="md:col-span-5">
                    <label className="block text-[11px] text-[#6C7380] mb-1">Jenis Layanan</label>
                    <select
                      value={row.serviceId}
                      onChange={(e) => {
                        const nextSvc = activeServices.find((s) => s.id === e.target.value);
                        setItems((prev) =>
                          prev.map((it, i) =>
                            i === idx
                              ? {
                                  ...it,
                                  serviceId: e.target.value,
                                  weightKg: nextSvc?.pricingMethod === 'PER_KG' ? Math.max(1, nextSvc.minWeightKg) : 0,
                                }
                              : it
                          )
                        );
                      }}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-white"
                    >
                      {activeServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.category}] {s.name} — {formatRupiah(s.unitPrice)}/{s.pricingMethod === 'PER_KG' ? 'kg' : 'pcs'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {svc?.pricingMethod === 'PER_KG' ? (
                    <div className="md:col-span-2">
                      <label className="block text-[11px] text-[#6C7380] mb-1">
                        Berat (kg) {svc.minWeightKg > 0 ? `· Min ${svc.minWeightKg}` : ''}
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={row.weightKg}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, weightKg: Number(e.target.value) } : it))
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-[#DCD5C7] bg-white"
                      />
                    </div>
                  ) : (
                    <div className="md:col-span-2">
                      <label className="block text-[11px] text-[#6C7380] mb-1">Jumlah Item</label>
                      <input
                        type="number"
                        min="1"
                        value={row.quantity}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, quantity: Number(e.target.value) } : it))
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-[#DCD5C7] bg-white"
                      />
                    </div>
                  )}

                  <div className="md:col-span-4">
                    <label className="block text-[11px] text-[#6C7380] mb-1">Keterangan Item / Catatan</label>
                    <input
                      type="text"
                      value={row.itemName}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, itemName: e.target.value } : it))
                        )
                      }
                      placeholder={svc?.pricingMethod === 'PER_ITEM' ? 'Contoh: Seragam Putih Merah' : 'Pakaian harian asrama'}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-white"
                    />
                  </div>

                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 rounded-lg text-[#992B2B] hover:bg-[#FBECEC]"
                      aria-label="Hapus layanan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Step 3: Condition Checklist & Photo Documentation */}
          <div className="border-t border-[#EFEAE0] pt-4 space-y-3">
            <h4 className="font-heading text-xs font-semibold text-[#243B64]">
              Pemeriksaan Kondisi Pakaian & Dokumentasi Awal
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Total Jumlah Pakaian (pcs)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={itemCount}
                  onChange={(e) => setItemCount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCD5C7]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Dominasi Warna Pakaian</label>
                <input
                  type="text"
                  value={colorSummary}
                  onChange={(e) => setColorSummary(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Kondisi Awal</label>
                <input
                  type="text"
                  value={initialState}
                  onChange={(e) => setInitialState(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Noda yang Terlihat</label>
                <input
                  type="text"
                  value={visibleStains}
                  onChange={(e) => setVisibleStains(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Kerusakan Sebelum Cuci</label>
                <input
                  type="text"
                  value={preExistingDamage}
                  onChange={(e) => setPreExistingDamage(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Barang Khusus / Sensitif</label>
                <input
                  type="text"
                  value={specialItems}
                  onChange={(e) => setSpecialItems(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Foto Dokumentasi Pakaian (Opsional)</label>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] hover:bg-[#F2F3F5] cursor-pointer text-xs text-[#243B64]">
                  <Camera className="w-4 h-4" />
                  <span>{photoDataUrl ? 'Foto terlampir (ganti)' : 'Unggah Foto Kondisi Awal'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#30343B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={generatePerItemLabels}
                  onChange={(e) => setGeneratePerItemLabels(e.target.checked)}
                  className="rounded border-[#DCD5C7]"
                />
                <span>Buat label QR individual per item pakaian khusus</span>
              </label>
            </div>
          </div>

          {/* Step 4: Notes, Adjustments, and Transparent Cost Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 border-t border-[#EFEAE0] pt-4">
            <div className="lg:col-span-6 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#6C7380] mb-1">Biaya Tambahan (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={extraFee}
                    onChange={(e) => setExtraFee(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCD5C7]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#6C7380] mb-1">Diskon Manual (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCD5C7]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[#6C7380] mb-1">Catatan Pelanggan</label>
                <input
                  type="text"
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="Permintaan khusus pelembut, gantungan, dll."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7]"
                />
              </div>
              {(user.role === 'ADMIN' || user.role === 'KASIR') && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] text-[#6C7380] mb-1">Pembayaran Awal / DP (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      max={pricePreview.total}
                      step="1000"
                      value={initialPayAmount}
                      onChange={(e) => setInitialPayAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCD5C7]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6C7380] mb-1">Metode Bayar Awal</label>
                    <select
                      value={initialPayMethod}
                      onChange={(e) => setInitialPayMethod(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-white"
                    >
                      {(settings?.paymentMethods || []).map((pm) => (
                        <option key={pm.code} value={pm.code}>
                          {pm.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-[#FAF8F3] border border-[#E5DEC9] rounded-xl p-4 space-y-2 text-xs">
              <div className="font-heading font-semibold text-[#243B64] pb-2 border-b border-[#E5DEC9]">
                Rincian Perhitungan Biaya Transparan
              </div>
              {pricePreview.lines.map((l, i) => (
                <div key={i} className="flex justify-between gap-2 text-[#4B515C]">
                  <div>
                    <div>{l.label}</div>
                    {l.note && <div className="text-[10px] text-[#8D703B]">{l.note}</div>}
                  </div>
                  <span className="font-mono tabular-nums shrink-0">{formatRupiah(l.lineTotal)}</span>
                </div>
              ))}
              <div className="pt-2 border-t border-[#E5DEC9] space-y-1">
                <div className="flex justify-between text-[#6C7380]">
                  <span>Biaya Tambahan & Khusus</span>
                  <span className="font-mono tabular-nums">{formatRupiah(pricePreview.surchargeTotal)}</span>
                </div>
                <div className="flex justify-between text-[#8D703B]">
                  <span>Diskon / Voucher</span>
                  <span className="font-mono tabular-nums">- {formatRupiah(pricePreview.appliedDisc)}</span>
                </div>
                {pricePreview.minOrderApplied && (
                  <div className="text-[11px] text-[#935B1A]">
                    Diterapkan minimum transaksi sekolah ({formatRupiah(settings?.minOrderAmount || 0)}).
                  </div>
                )}
                <div className="flex justify-between text-base font-heading font-semibold text-[#243B64] pt-2 border-t border-[#E5DEC9]">
                  <span>Total Biaya</span>
                  <span className="font-mono tabular-nums">{formatRupiah(pricePreview.total)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-[#EFEAE0]">
            <button
              type="button"
              onClick={closeCreate}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7] text-xs font-medium text-[#30343B] hover:bg-[#F2F3F5]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#243B64] hover:bg-[#1D3052] text-white text-xs font-medium disabled:opacity-60"
            >
              {submitting ? 'Menyimpan Transaksi...' : 'Konfirmasi & Buat Label QR'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// Reusable Order Detail Modal with Timeline, QR, Conditions & Payments
export function OrderDetailModal({
  order,
  onClose,
  onOpenReceipt,
  onOpenLabel,
}: {
  order: LaundryOrderRecord | null;
  onClose: () => void;
  onOpenReceipt: (order: LaundryOrderRecord) => void;
  onOpenLabel: (order: LaundryOrderRecord) => void;
}) {
  if (!order) return null;

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title={`Detail Pesanan ${order.orderNumber}`}
      subtitle={`${order.studentName} · NIS ${order.studentNis} · Kelas ${order.classNameSnapshot} (${order.academicYearSnapshot})`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#FAF8F3] border border-[#EAE2D3]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <OrderStatusBadge code={order.statusCode} label={order.statusLabel} />
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
            <div className="text-[#4B515C]">
              Diterima: <span className="font-mono">{formatDateTime(order.receivedAt)}</span> · Estimasi selesai:{' '}
              <span className="font-mono">{formatDateTime(order.estimatedReadyAt)}</span>
            </div>
            <div className="text-[#6C7380]">
              Orang Tua: {order.parentName} ({order.parentWhatsapp}) · {order.dormitory}
            </div>
          </div>
          <QRCodeCanvas value={order.orderNumber} size={84} />
        </div>

        {/* Items & Financial Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-[#EAE2D3] rounded-xl p-4 space-y-2">
            <h4 className="font-heading font-semibold text-[#243B64]">Rincian Layanan & Harga Snapshot</h4>
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-2 py-1.5 border-b border-[#F2F3F5] last:border-0">
                <div>
                  <div className="font-medium text-[#30343B]">{item.serviceNameSnapshot}</div>
                  <div className="text-[11px] text-[#6C7380]">
                    {item.pricingMethodSnapshot === 'PER_KG' ? `${item.weightKg} kg` : `${item.quantity} pcs`} ×{' '}
                    {formatRupiah(item.unitPriceSnapshot)}
                    {item.itemName ? ` · ${item.itemName}` : ''}
                  </div>
                </div>
                <span className="font-mono tabular-nums font-medium text-[#243B64]">
                  {formatRupiah(item.lineTotal)}
                </span>
              </div>
            ))}
            <div className="pt-2 space-y-1">
              <div className="flex justify-between font-semibold text-[#243B64]">
                <span>Total Tagihan</span>
                <span className="font-mono tabular-nums">{formatRupiah(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[#4B515C]">
                <span>Sudah Dibayar</span>
                <span className="font-mono tabular-nums">{formatRupiah(order.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-semibold text-[#992B2B]">
                <span>Sisa Tagihan</span>
                <span className="font-mono tabular-nums">{formatRupiah(order.remainingAmount)}</span>
              </div>
            </div>
          </div>

          <div className="border border-[#EAE2D3] rounded-xl p-4 space-y-2">
            <h4 className="font-heading font-semibold text-[#243B64]">Kondisi Pakaian Awal</h4>
            <dl className="grid grid-cols-2 gap-y-1.5 text-[11px]">
              <dt className="text-[#6C7380]">Jumlah Pakaian</dt>
              <dd className="font-mono font-medium text-[#30343B]">{order.condition.itemCount} pcs</dd>
              <dt className="text-[#6C7380]">Warna</dt>
              <dd className="text-[#30343B]">{order.condition.colorSummary}</dd>
              <dt className="text-[#6C7380]">Kondisi Awal</dt>
              <dd className="text-[#30343B]">{order.condition.initialState}</dd>
              <dt className="text-[#6C7380]">Noda Terlihat</dt>
              <dd className="text-[#30343B]">{order.condition.visibleStains}</dd>
              <dt className="text-[#6C7380]">Kerusakan Awal</dt>
              <dd className="text-[#30343B]">{order.condition.preExistingDamage}</dd>
              <dt className="text-[#6C7380]">Barang Khusus</dt>
              <dd className="text-[#30343B]">{order.condition.specialItems}</dd>
            </dl>
            {order.condition.photoDataUrl && (
              <img
                src={order.condition.photoDataUrl}
                alt="Dokumentasi kondisi awal pakaian"
                className="w-full h-28 object-cover rounded-lg border border-[#EAE2D3] mt-2"
              />
            )}
          </div>
        </div>

        {/* Handover Proof if completed */}
        {order.handover && (
          <div className="p-4 rounded-xl bg-[#F3F6FA] border border-[#D3DFEE] space-y-1">
            <div className="font-heading font-semibold text-[#243B64]">Bukti Serah Terima Selesai</div>
            <div className="text-[#30343B]">
              Penerima: <strong>{order.handover.recipientName}</strong> · Metode:{' '}
              {order.handover.method.replace(/_/g, ' ')} · Terverifikasi {order.handover.verifiedItemCount} item
            </div>
            <div className="text-[11px] text-[#6C7380]">
              Diserahkan oleh {order.handover.staffName} pada {formatDateTime(order.handover.confirmedAt)} —{' '}
              {order.handover.notes || 'Checklist lengkap.'}
            </div>
          </div>
        )}

        {/* Status Timeline */}
        <div className="border border-[#EAE2D3] rounded-xl p-4">
          <h4 className="font-heading font-semibold text-[#243B64] mb-3">Histori Perubahan Tahap Pengerjaan</h4>
          <ol className="space-y-3">
            {[...order.statusHistory].reverse().map((h) => (
              <li key={h.id} className="flex items-start justify-between gap-4 pb-2.5 border-b border-[#F2F3F5] last:border-0">
                <div>
                  <div className="font-medium text-[#243B64]">
                    {h.prevStatusLabel ? `${h.prevStatusLabel} → ` : ''}
                    {h.nextStatusLabel}
                  </div>
                  <div className="text-[#4B515C] mt-0.5">{h.notes}</div>
                  <div className="text-[11px] text-[#6C7380] mt-0.5">Oleh {h.changedByName}</div>
                </div>
                <span className="font-mono text-[11px] text-[#6C7380] shrink-0">
                  {formatDateTime(h.changedAt)}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => onOpenLabel(order)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#243B64] text-[#243B64] font-medium hover:bg-[#F3F6FA]"
          >
            <Printer className="w-3.5 h-3.5" />
            Label QR
          </button>
          <button
            type="button"
            onClick={() => onOpenReceipt(order)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
          >
            <Receipt className="w-3.5 h-3.5" />
            Nota Transaksi
          </button>
        </div>
      </div>
    </Modal>
  );
}
