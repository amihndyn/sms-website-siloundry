import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  PackageCheck,
  QrCode,
  Scale,
  Truck,
} from 'lucide-react';
import type {
  AuthUser,
  HandoverMethod,
  LaundryOrderRecord,
  LaundryStatusConfig,
} from '../../types/simlaundry';
import { apiRequest, formatDateTime } from '../../lib/api';
import {
  EmptyState,
  Modal,
  OrderStatusBadge,
  PaymentStatusBadge,
} from '../ui/Common';

const WORKFLOW_GROUPS = [
  { key: 'ALL', label: 'Semua Aktif' },
  { key: 'INBOUND', label: 'Penerimaan & Timbang', codes: ['PESANAN_DIBUAT', 'MENUNGGU_PENERIMAAN', 'CUCIAN_DITERIMA', 'SEDANG_DITIMBANG'] },
  { key: 'WASH', label: 'Cuci & Kering', codes: ['MENUNGGU_PENCUCIAN', 'SEDANG_DICUCI', 'PROSES_PENGERINGAN'] },
  { key: 'FINISH', label: 'Setrika, Lipat & Kemas', codes: ['PROSES_PENYETRIKAAN', 'PROSES_PELIPATAN', 'PROSES_PENGEMASAN'] },
  { key: 'READY', label: 'Siap Diambil / Diantar', codes: ['SIAP_DIAMBIL', 'SEDANG_DIANTAR'] },
];

export function WorkflowView({
  user,
  orders,
  statuses,
  onUpdated,
  onOpenLabel,
  onNotify,
}: {
  user: AuthUser;
  orders: LaundryOrderRecord[];
  statuses: LaundryStatusConfig[];
  onUpdated: () => void;
  onOpenLabel: (order: LaundryOrderRecord) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [groupKey, setGroupKey] = useState('ALL');
  const [statusModalOrder, setStatusModalOrder] = useState<LaundryOrderRecord | null>(null);
  const [nextStatusCode, setNextStatusCode] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [actualWeight, setActualWeight] = useState<number>(0);
  const [actualItems, setActualItems] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  // Handover modal state
  const [handoverOrder, setHandoverOrder] = useState<LaundryOrderRecord | null>(null);
  const [handoverMethod, setHandoverMethod] = useState<HandoverMethod>('AMBIL_SISWA');
  const [recipientName, setRecipientName] = useState('');
  const [verifiedItemCount, setVerifiedItemCount] = useState(0);
  const [checklistConfirmed, setChecklistConfirmed] = useState(false);
  const [handoverNotes, setHandoverNotes] = useState('');

  const activeOrders = useMemo(
    () => orders.filter((o) => o.statusCode !== 'SELESAI' && o.statusCode !== 'DIBATALKAN'),
    [orders]
  );

  const visibleOrders = useMemo(() => {
    const grp = WORKFLOW_GROUPS.find((g) => g.key === groupKey);
    if (!grp || !grp.codes) return activeOrders;
    return activeOrders.filter((o) => grp.codes!.includes(o.statusCode));
  }, [activeOrders, groupKey]);

  const activeStages = useMemo(
    () => statuses.filter((s) => s.isActive && s.code !== 'SELESAI').sort((a, b) => a.sequence - b.sequence),
    [statuses]
  );

  function openStageModal(order: LaundryOrderRecord) {
    const currentIdx = activeStages.findIndex((s) => s.code === order.statusCode);
    const suggestedNext =
      currentIdx >= 0 && currentIdx < activeStages.length - 1
        ? activeStages[currentIdx + 1].code
        : 'SIAP_DIAMBIL';
    setStatusModalOrder(order);
    setNextStatusCode(suggestedNext);
    setActualWeight(order.totalWeightKg);
    setActualItems(order.totalItemCount);
    setStatusNotes('');
  }

  function openHandoverModal(order: LaundryOrderRecord) {
    setHandoverOrder(order);
    setHandoverMethod('AMBIL_SISWA');
    setRecipientName(order.studentName);
    setVerifiedItemCount(order.totalItemCount);
    setChecklistConfirmed(false);
    setHandoverNotes('');
  }

  async function handleStatusSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!statusModalOrder) return;
    setSaving(true);
    try {
      await apiRequest(`/orders/${statusModalOrder.id}/status`, {
        method: 'POST',
        body: {
          nextStatusCode,
          notes: statusNotes,
          actualWeightKg: actualWeight > 0 ? actualWeight : undefined,
          actualItemCount: actualItems > 0 ? actualItems : undefined,
        },
      });
      onNotify('success', `Tahap pengerjaan ${statusModalOrder.orderNumber} berhasil diperbarui.`);
      setStatusModalOrder(null);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui status.');
    } finally {
      setSaving(false);
    }
  }

  async function handleHandoverSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!handoverOrder) return;
    setSaving(true);
    try {
      await apiRequest(`/orders/${handoverOrder.id}/handover`, {
        method: 'POST',
        body: {
          method: handoverMethod,
          recipientName,
          verifiedItemCount,
          checklistConfirmed,
          notes: handoverNotes,
        },
      });
      onNotify('success', `Penyerahan ${handoverOrder.orderNumber} dikonfirmasi. Status kini Selesai.`);
      setHandoverOrder(null);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal konfirmasi penyerahan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Stage Filter Tabs */}
      <div className="bg-white rounded-xl border border-[#EAE2D3] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {WORKFLOW_GROUPS.map((grp) => {
            const count = grp.codes
              ? activeOrders.filter((o) => grp.codes!.includes(o.statusCode)).length
              : activeOrders.length;
            const active = groupKey === grp.key;
            return (
              <button
                key={grp.key}
                type="button"
                onClick={() => setGroupKey(grp.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#243B64] text-white'
                    : 'bg-[#FAF8F3] text-[#4B515C] hover:bg-[#EFEAE0]'
                }`}
              >
                {grp.label} ({count})
              </button>
            );
          })}
        </div>
        <div className="text-xs text-[#6C7380]">
          Urutan tahap dijaga otomatis agar tidak ada prosedur yang terlewat
        </div>
      </div>

      {/* Queue Cards */}
      {visibleOrders.length === 0 ? (
        <EmptyState
          title="Tidak ada cucian pada antrean ini"
          description="Semua pesanan pada kelompok tahap ini telah diproses atau diserahkan."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleOrders.map((order) => {
            const currentSeq = statuses.find((s) => s.code === order.statusCode)?.sequence || 1;
            const progressPct = Math.min(100, Math.round((currentSeq / 13) * 100));
            const readyForHandover =
              order.statusCode === 'SIAP_DIAMBIL' || order.statusCode === 'SEDANG_DIANTAR';

            return (
              <div
                key={order.id}
                className="bg-white rounded-xl border border-[#EAE2D3] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#243B64]">
                          {order.orderNumber}
                        </span>
                        <span className="text-xs text-[#6C7380]">· Kelas {order.classNameSnapshot}</span>
                      </div>
                      <h4 className="font-heading text-base font-semibold text-[#30343B] mt-0.5">
                        {order.studentName}
                      </h4>
                      <div className="text-xs text-[#6C7380]">{order.dormitory}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <OrderStatusBadge code={order.statusCode} label={order.statusLabel} />
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[11px] text-[#6C7380] mb-1">
                      <span>Progres Operasional (Tahap {currentSeq} dari 13)</span>
                      <span className="font-mono font-medium text-[#243B64]">{progressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F2F3F5] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C6A66B] transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3.5 grid grid-cols-3 gap-2 p-3 rounded-lg bg-[#FAF8F3] text-xs">
                    <div>
                      <div className="text-[10px] text-[#6C7380]">Berat / Jumlah</div>
                      <div className="font-mono font-medium text-[#30343B]">
                        {order.totalWeightKg > 0 ? `${order.totalWeightKg} kg` : 'Satuan'} · {order.totalItemCount} pcs
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6C7380]">Estimasi Selesai</div>
                      <div className="font-mono text-[#30343B]">{formatDateTime(order.estimatedReadyAt)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6C7380]">Catatan</div>
                      <div className="text-[#4B515C] truncate">{order.customerNotes || order.staffNotes || '-'}</div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F2F3F5]">
                  <button
                    type="button"
                    onClick={() => onOpenLabel(order)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCD5C7] text-xs font-medium text-[#4B515C] hover:bg-[#FAF8F3]"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Label QR
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openStageModal(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#243B64] text-[#243B64] hover:bg-[#F3F6FA] text-xs font-medium"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      Perbarui Tahap
                    </button>
                    {readyForHandover && (
                      <button
                        type="button"
                        onClick={() => openHandoverModal(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#243B64] hover:bg-[#1D3052] text-white text-xs font-medium"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Serah Terima
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Update Stage Modal */}
      <Modal
        open={Boolean(statusModalOrder)}
        onClose={() => setStatusModalOrder(null)}
        title={`Perbarui Tahap — ${statusModalOrder?.orderNumber}`}
        subtitle={`${statusModalOrder?.studentName} · Tahap saat ini: ${statusModalOrder?.statusLabel}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1.5">Tahap Pengerjaan Berikutnya</label>
            <select
              value={nextStatusCode}
              onChange={(e) => setNextStatusCode(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
            >
              {activeStages
                .filter((s) => user.role === 'ADMIN' || s.code !== 'DIBATALKAN')
                .map((s) => (
                  <option key={s.id} value={s.code}>
                    {s.sequence}. {s.label}
                  </option>
                ))}
            </select>
            <p className="text-[11px] text-[#6C7380] mt-1">
              Untuk menyelesaikan pesanan (Selesai), gunakan tombol Serah Terima setelah tahap Siap Diambil / Sedang Diantar.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 font-medium text-[#243B64] mb-1">
                <Scale className="w-3.5 h-3.5" />
                Verifikasi Berat (kg)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={actualWeight}
                onChange={(e) => setActualWeight(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Verifikasi Jumlah Pakaian</label>
              <input
                type="number"
                min="1"
                value={actualItems}
                onChange={(e) => setActualItems(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Catatan Petugas</label>
            <textarea
              rows={3}
              value={statusNotes}
              onChange={(e) => setStatusNotes(e.target.value)}
              placeholder="Contoh: Masuk mesin cuci #2, noda tinta sudah dibersihkan, atau tersimpan di Rak A-03."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setStatusModalOrder(null)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7] text-[#30343B]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052] disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan Tahap'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Handover / Pickup Confirmation Modal */}
      <Modal
        open={Boolean(handoverOrder)}
        onClose={() => setHandoverOrder(null)}
        title={`Konfirmasi Penyerahan — ${handoverOrder?.orderNumber}`}
        subtitle="Status pesanan akan menjadi Selesai setelah serah terima pakaian dikonfirmasi"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleHandoverSubmit} className="space-y-4 text-xs">
          {handoverOrder && handoverOrder.remainingAmount > 0 && (
            <div className="p-3 rounded-lg bg-[#FDF3E6] border border-[#EED0A7] text-[#935B1A]">
              Perhatian: Pesanan ini masih memiliki sisa tagihan belum lunas sebesar{' '}
              <strong>Rp {handoverOrder.remainingAmount.toLocaleString('id-ID')}</strong>. Pastikan koordinasi dengan kasir.
            </div>
          )}

          <div>
            <label className="flex items-center gap-1.5 font-medium text-[#243B64] mb-1.5">
              <Truck className="w-3.5 h-3.5" />
              Metode Penyerahan
            </label>
            <select
              value={handoverMethod}
              onChange={(e) => setHandoverMethod(e.target.value as HandoverMethod)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
            >
              <option value="AMBIL_SISWA">Diambil Langsung oleh Siswa</option>
              <option value="AMBIL_ORANG_TUA">Diambil oleh Orang Tua / Wali</option>
              <option value="ANTAR_KELAS">Diantar ke Kelas</option>
              <option value="ANTAR_ASRAMA">Diantar ke Asrama</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Nama Penerima</label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Nama siswa, wali, atau pembina"
                className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Konfirmasi Jumlah Item</label>
              <input
                type="number"
                required
                min="1"
                value={verifiedItemCount}
                onChange={(e) => setVerifiedItemCount(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Catatan Serah Terima</label>
            <input
              type="text"
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              placeholder="Contoh: Label QR cocok, seluruh seragam lengkap."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FAF8F3] border border-[#EAE2D3] cursor-pointer">
            <input
              type="checkbox"
              required
              checked={checklistConfirmed}
              onChange={(e) => setChecklistConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-[#30343B] leading-relaxed">
              <CheckSquare className="w-3.5 h-3.5 inline mr-1 text-[#243B64]" />
              Saya mengonfirmasi nomor pesanan, label QR, dan jumlah pakaian telah diperiksa bersama penerima tanpa ada item tertukar.
            </span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setHandoverOrder(null)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7] text-[#30343B]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !checklistConfirmed}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052] disabled:opacity-50"
            >
              {saving ? 'Menyelesaikan...' : 'Konfirmasi Selesai'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
