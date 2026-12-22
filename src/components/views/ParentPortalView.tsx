import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  MessageSquareWarning,
  Plus,
  Receipt,
  Star,
  Upload,
} from 'lucide-react';
import type {
  AuthUser,
  ComplaintCategory,
  ComplaintRecord,
  LaundryOrderRecord,
  LaundryServiceRecord,
  LaundryStatusConfig,
  SchoolSettingsRecord,
  StudentRecord,
} from '../../types/simlaundry';
import { apiRequest, formatDateTime, formatRupiah } from '../../lib/api';
import {
  ComplaintStatusBadge,
  EmptyState,
  Modal,
  OrderStatusBadge,
  PaymentStatusBadge,
} from '../ui/Common';

const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'Pakaian Hilang',
  'Pakaian Tertukar',
  'Pakaian Rusak',
  'Pakaian Kurang Bersih',
  'Keterlambatan',
  'Kesalahan Tagihan',
  'Pelayanan Lainnya',
];

export function ParentPortalView({
  user,
  childrenList,
  orders,
  complaints,
  services,
  statuses,
  settings,
  onUpdated,
  onOpenReceipt,
  onNotify,
}: {
  user: AuthUser;
  childrenList: StudentRecord[];
  orders: LaundryOrderRecord[];
  complaints: ComplaintRecord[];
  services: LaundryServiceRecord[];
  statuses: LaundryStatusConfig[];
  settings: SchoolSettingsRecord | null;
  onUpdated: () => void;
  onOpenReceipt: (order: LaundryOrderRecord) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [selectedChildId, setSelectedChildId] = useState<string>('ALL');
  const [requestOpen, setRequestOpen] = useState(false);
  const [payOrder, setPayOrder] = useState<LaundryOrderRecord | null>(null);
  const [complaintOrder, setComplaintOrder] = useState<LaundryOrderRecord | null>(null);
  const [reviewOrder, setReviewOrder] = useState<LaundryOrderRecord | null>(null);
  const [busy, setBusy] = useState(false);

  // Create request state
  const activeServices = useMemo(() => services.filter((s) => s.isActive), [services]);
  const [reqStudentId, setReqStudentId] = useState(childrenList[0]?.id || '');
  const [reqServiceId, setReqServiceId] = useState(activeServices[0]?.id || '');
  const [reqWeight, setReqWeight] = useState(2);
  const [reqQty, setReqQty] = useState(1);
  const [reqItemCount, setReqItemCount] = useState(6);
  const [reqNotes, setReqNotes] = useState('');

  // Pay modal state
  const [payMethod, setPayMethod] = useState('TRANSFER_BSI');
  const [payAmount, setPayAmount] = useState(0);
  const [payRef, setPayRef] = useState('');
  const [proofUrl, setProofUrl] = useState('');

  // Complaint state
  const [cmpCategory, setCmpCategory] = useState<ComplaintCategory>('Pakaian Kurang Bersih');
  const [cmpDesc, setCmpDesc] = useState('');

  // Review state
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const scopedOrders = useMemo(
    () =>
      selectedChildId === 'ALL'
        ? orders
        : orders.filter((o) => o.studentId === selectedChildId),
    [orders, selectedChildId]
  );

  const stats = useMemo(() => {
    const inProcess = scopedOrders.filter(
      (o) => !['SELESAI', 'DIBATALKAN', 'SIAP_DIAMBIL'].includes(o.statusCode)
    ).length;
    const ready = scopedOrders.filter((o) => o.statusCode === 'SIAP_DIAMBIL').length;
    const unpaid = scopedOrders
      .filter((o) => o.statusCode !== 'DIBATALKAN')
      .reduce((s, o) => s + o.remainingAmount, 0);
    return { total: scopedOrders.length, inProcess, ready, unpaid };
  }, [scopedOrders]);

  const chosenService = activeServices.find((s) => s.id === (reqServiceId || activeServices[0]?.id));

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    const sid = reqStudentId || childrenList[0]?.id;
    const svc = chosenService;
    if (!sid || !svc) return;
    setBusy(true);
    try {
      const created = await apiRequest<LaundryOrderRecord>('/orders', {
        method: 'POST',
        body: {
          studentId: sid,
          items: [
            {
              serviceId: svc.id,
              weightKg: svc.pricingMethod === 'PER_KG' ? reqWeight : 0,
              quantity: svc.pricingMethod === 'PER_ITEM' ? reqQty : 1,
            },
          ],
          condition: {
            itemCount: reqItemCount,
            colorSummary: 'Campuran pakaian siswa',
            initialState: 'Menunggu pemeriksaan petugas',
            visibleStains: '-',
            preExistingDamage: '-',
            specialItems: '-',
          },
          customerNotes: reqNotes,
        },
      });
      onNotify('success', `Permintaan laundry ${created.orderNumber} berhasil dikirim ke petugas.`);
      setRequestOpen(false);
      setReqNotes('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat permintaan laundry.');
    } finally {
      setBusy(false);
    }
  }

  async function submitParentPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payOrder) return;
    setBusy(true);
    try {
      await apiRequest(`/orders/${payOrder.id}/payments`, {
        method: 'POST',
        body: {
          methodCode: payMethod,
          amount: payAmount,
          referenceCode: payRef,
          proofDataUrl: proofUrl || undefined,
          notes: 'Bukti transfer/QRIS dikirim melalui Portal Orang Tua',
        },
      });
      onNotify('success', 'Bukti pembayaran berhasil dikirim dan sedang menunggu verifikasi kasir.');
      setPayOrder(null);
      setProofUrl('');
      setPayRef('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim pembayaran.');
    } finally {
      setBusy(false);
    }
  }

  async function submitComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!complaintOrder) return;
    setBusy(true);
    try {
      await apiRequest('/complaints', {
        method: 'POST',
        body: {
          orderId: complaintOrder.id,
          category: cmpCategory,
          description: cmpDesc,
        },
      });
      onNotify('success', 'Pengaduan berhasil dikirim. Admin laundry akan segera menindaklanjuti.');
      setComplaintOrder(null);
      setCmpDesc('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim pengaduan.');
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewOrder) return;
    setBusy(true);
    try {
      await apiRequest(`/orders/${reviewOrder.id}/review`, {
        method: 'POST',
        body: { rating, comment: reviewComment },
      });
      onNotify('success', 'Terima kasih atas ulasan layanan Anda.');
      setReviewOrder(null);
      setReviewComment('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setBusy(false);
    }
  }

  function handleProofFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setProofUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-6">
      {/* Welcome & Multi-Child Switcher */}
      <div className="bg-[#243B64] text-white rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#DFC99B]">Portal Siswa & Orang Tua · SD Islam Al Ikhlas</div>
          <h2 className="font-heading text-xl font-semibold mt-1">Assalamu'alaikum, {user.fullName}</h2>
          <p className="text-xs text-[#D6E0F0] mt-1">
            Pantau status cucian, rincian biaya, nota transaksi, serta ajukan permintaan laundry untuk putra-putri Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!reqStudentId && childrenList[0]) setReqStudentId(childrenList[0].id);
            if (!reqServiceId && activeServices[0]) setReqServiceId(activeServices[0].id);
            setRequestOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6A66B] text-[#162540] text-xs font-semibold hover:bg-[#B89759] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Buat Permintaan Laundry
        </button>
      </div>

      {/* Multi-Child Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedChildId('ALL')}
          className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
            selectedChildId === 'ALL'
              ? 'bg-[#243B64] text-white border-[#243B64]'
              : 'bg-white text-[#30343B] border-[#EAE2D3] hover:bg-[#FAF8F3]'
          }`}
        >
          Semua Anak ({childrenList.length})
        </button>
        {childrenList.map((child) => (
          <button
            key={child.id}
            type="button"
            onClick={() => setSelectedChildId(child.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
              selectedChildId === child.id
                ? 'bg-[#243B64] text-white border-[#243B64]'
                : 'bg-white text-[#30343B] border-[#EAE2D3] hover:bg-[#FAF8F3]'
            }`}
          >
            {child.fullName} · Kelas {child.className}
          </button>
        ))}
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
          <div className="text-xs text-[#6C7380]">Total Pesanan</div>
          <div className="font-heading text-2xl font-semibold text-[#243B64] tabular-nums mt-1">{stats.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
          <div className="text-xs text-[#6C7380]">Sedang Diproses</div>
          <div className="font-heading text-2xl font-semibold text-[#2F4B7C] tabular-nums mt-1">{stats.inProcess}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#DFC99B] p-4">
          <div className="text-xs text-[#6C7380]">Siap Diambil</div>
          <div className="font-heading text-2xl font-semibold text-[#8D703B] tabular-nums mt-1">{stats.ready}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
          <div className="text-xs text-[#6C7380]">Tagihan Belum Dibayar</div>
          <div className="font-heading text-xl font-semibold text-[#992B2B] tabular-nums mt-1">
            {formatRupiah(stats.unpaid)}
          </div>
        </div>
      </div>

      {/* Live Order Cards with Step-by-Step Progress */}
      <div className="space-y-4">
        <h3 className="font-heading text-base font-semibold text-[#243B64]">Pelacakan & Riwayat Laundry</h3>
        {scopedOrders.length === 0 ? (
          <EmptyState
            title="Belum ada pesanan laundry"
            description="Buat permintaan laundry baru untuk mulai melacak proses pencucian pakaian anak Anda."
          />
        ) : (
          scopedOrders.map((order) => {
            const seq = statuses.find((s) => s.code === order.statusCode)?.sequence || 1;
            const pct = order.statusCode === 'SELESAI' ? 100 : Math.min(95, Math.round((seq / 13) * 100));

            return (
              <div key={order.id} className="bg-white rounded-xl border border-[#EAE2D3] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-semibold text-[#243B64]">{order.orderNumber}</span>
                      <span className="text-xs text-[#6C7380]">
                        · {order.studentName} (Kelas {order.classNameSnapshot})
                      </span>
                    </div>
                    <div className="text-xs text-[#6C7380] mt-1">
                      {order.items.map((i) => i.serviceNameSnapshot).join(', ')} ·{' '}
                      {order.totalWeightKg > 0 ? `${order.totalWeightKg} kg · ` : ''}
                      {order.totalItemCount} pcs
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <OrderStatusBadge code={order.statusCode} label={order.statusLabel} />
                    <PaymentStatusBadge status={order.paymentStatus} />
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="bg-[#FAF8F3] rounded-xl p-3.5 border border-[#EFEAE0]">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#243B64]">Tahap: {order.statusLabel}</span>
                    <span className="font-mono text-[#6C7380]">
                      Estimasi selesai: {formatDateTime(order.estimatedReadyAt)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E8DFCE] overflow-hidden">
                    <div className="h-full rounded-full bg-[#243B64] transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] text-[#6C7380]">
                    <span>Diterima: {formatDateTime(order.receivedAt)}</span>
                    <span>
                      Total: <strong className="font-mono text-[#243B64]">{formatRupiah(order.totalAmount)}</strong>
                      {order.remainingAmount > 0 && (
                        <> · Sisa: <strong className="font-mono text-[#992B2B]">{formatRupiah(order.remainingAmount)}</strong></>
                      )}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCD5C7] text-xs font-medium text-[#30343B] hover:bg-[#FAF8F3]"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Unduh Nota
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComplaintOrder(order);
                        setCmpDesc('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFC99B] text-xs font-medium text-[#7D602B] hover:bg-[#FAF8F3]"
                    >
                      <MessageSquareWarning className="w-3.5 h-3.5" />
                      Ajukan Keluhan
                    </button>
                    {order.statusCode === 'SELESAI' && !order.review && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewOrder(order);
                          setRating(5);
                          setReviewComment('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243B64] text-xs font-medium text-[#243B64] hover:bg-[#F3F6FA]"
                      >
                        <Star className="w-3.5 h-3.5" />
                        Beri Ulasan
                      </button>
                    )}
                    {order.review && (
                      <span className="text-xs text-[#8D703B] font-medium">
                        Ulasan Anda: {order.review.rating}/5 ★ — "{order.review.comment}"
                      </span>
                    )}
                  </div>

                  {order.remainingAmount > 0 && order.statusCode !== 'DIBATALKAN' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayOrder(order);
                        setPayAmount(order.remainingAmount);
                        setPayMethod('TRANSFER_BSI');
                        setPayRef('');
                        setProofUrl('');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1D3052]"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Bayar Tagihan
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Parent Complaints History */}
      {complaints.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-heading text-base font-semibold text-[#243B64]">Status Pengaduan Anda</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {complaints.map((c) => (
              <div key={c.id} className="bg-white rounded-xl border border-[#EAE2D3] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#243B64]">{c.ticketCode} · {c.orderNumber}</span>
                  <ComplaintStatusBadge status={c.status} />
                </div>
                <div className="font-medium text-[#8D703B]">{c.category}</div>
                <p className="text-[#4B515C]">{c.description}</p>
                {c.resolution && (
                  <div className="p-2.5 rounded-lg bg-[#F3F6FA] text-[#243B64]">
                    <strong>Tanggapan Sekolah:</strong> {c.resolution}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal: Create Laundry Request */}
      <Modal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Buat Permintaan Laundry Baru"
        subtitle="Petugas akan menerima dan menimbang ulang pakaian saat penyerahan"
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitRequest} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Pilih Putra / Putri</label>
            <select
              value={reqStudentId || childrenList[0]?.id || ''}
              onChange={(e) => setReqStudentId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
            >
              {childrenList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} (Kelas {c.className} · NIS {c.nis})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Jenis Layanan</label>
            <select
              value={reqServiceId || activeServices[0]?.id || ''}
              onChange={(e) => setReqServiceId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
            >
              {activeServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {formatRupiah(s.unitPrice)}/{s.pricingMethod === 'PER_KG' ? 'kg' : 'item'}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {chosenService?.pricingMethod === 'PER_KG' ? (
              <div>
                <label className="block font-medium text-[#243B64] mb-1">Estimasi Berat (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  min={chosenService.minWeightKg || 1}
                  value={reqWeight}
                  onChange={(e) => setReqWeight(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
                />
              </div>
            ) : (
              <div>
                <label className="block font-medium text-[#243B64] mb-1">Jumlah Item</label>
                <input
                  type="number"
                  min="1"
                  value={reqQty}
                  onChange={(e) => setReqQty(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
                />
              </div>
            )}
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Perkiraan Jumlah Pakaian (pcs)</label>
              <input
                type="number"
                min="1"
                value={reqItemCount}
                onChange={(e) => setReqItemCount(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Catatan untuk Petugas</label>
            <textarea
              rows={2}
              value={reqNotes}
              onChange={(e) => setReqNotes(e.target.value)}
              placeholder="Contoh: Mohon seragam putih dipisahkan, ambil di loker asrama..."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setRequestOpen(false)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium">
              {busy ? 'Mengirim...' : 'Kirim Permintaan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Parent Payment Upload */}
      <Modal
        open={Boolean(payOrder)}
        onClose={() => setPayOrder(null)}
        title={`Pembayaran Tagihan — ${payOrder?.orderNumber}`}
        subtitle={`Sisa tagihan: ${formatRupiah(payOrder?.remainingAmount || 0)}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitParentPayment} className="space-y-4 text-xs">
          <div className="p-3.5 rounded-lg bg-[#FAF8F3] border border-[#EAE2D3] space-y-1">
            <div className="font-semibold text-[#243B64]">Rekening Resmi Unit Laundry SD Islam Al Ikhlas</div>
            {(settings?.paymentMethods || [])
              .filter((m) => m.code !== 'TUNAI' && m.isActive)
              .map((m) => (
                <div key={m.code} className="text-[#4B515C]">
                  {m.name}: <span className="font-mono font-semibold text-[#243B64]">{m.accountNumber}</span> ({m.accountHolder})
                </div>
              ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Metode</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
              >
                {(settings?.paymentMethods || [])
                  .filter((m) => m.code !== 'TUNAI' && m.isActive)
                  .map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Nominal Transfer (Rp)</label>
              <input
                type="number"
                required
                min="1000"
                max={payOrder?.remainingAmount || 10000000}
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nomor Referensi Transaksi</label>
            <input
              type="text"
              required
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder="Contoh: BSI-2612-8841"
              className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
            />
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Unggah Bukti Pembayaran</label>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] cursor-pointer text-[#243B64]">
              <Upload className="w-4 h-4" />
              <span>{proofUrl ? 'Bukti terlampir (ganti)' : 'Pilih Foto Struk / Bukti Transfer'}</span>
              <input type="file" accept="image/*" onChange={handleProofFile} className="hidden" />
            </label>
          </div>

          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setPayOrder(null)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium">
              {busy ? 'Mengirim...' : 'Kirim Bukti Pembayaran'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Submit Complaint */}
      <Modal
        open={Boolean(complaintOrder)}
        onClose={() => setComplaintOrder(null)}
        title={`Ajukan Keluhan — ${complaintOrder?.orderNumber}`}
        subtitle={`Pelanggan: ${complaintOrder?.studentName}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitComplaint} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Kategori Keluhan</label>
            <select
              value={cmpCategory}
              onChange={(e) => setCmpCategory(e.target.value as ComplaintCategory)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
            >
              {COMPLAINT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Detail Keluhan</label>
            <textarea
              rows={3}
              required
              minLength={6}
              value={cmpDesc}
              onChange={(e) => setCmpDesc(e.target.value)}
              placeholder="Jelaskan detail kendala yang dialami agar tim laundry dapat segera menangani..."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setComplaintOrder(null)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium">
              {busy ? 'Mengirim...' : 'Kirim Pengaduan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Service Review */}
      <Modal
        open={Boolean(reviewOrder)}
        onClose={() => setReviewOrder(null)}
        title={`Ulasan Layanan — ${reviewOrder?.orderNumber}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitReview} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-2">Penilaian Kualitas Laundry</label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className={`px-3 py-1.5 rounded-lg border font-mono font-semibold ${
                    rating >= star
                      ? 'bg-[#C6A66B] border-[#A9894E] text-[#162540]'
                      : 'bg-white border-[#DCD5C7] text-[#6C7380]'
                  }`}
                >
                  {star} ★
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Komentar / Masukan</label>
            <textarea
              rows={3}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Bagikan pengalaman pelayanan laundry untuk peningkatan mutu kami..."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setReviewOrder(null)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium">
              Kirim Ulasan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
