import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Receipt,
  RotateCcw,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  LaundryOrderRecord,
  PaymentRecord,
  SchoolSettingsRecord,
} from '../../types/simlaundry';
import { apiRequest, formatDateTime, formatRupiah } from '../../lib/api';
import {
  EmptyState,
  Modal,
  PaymentStatusBadge,
} from '../ui/Common';

export function FinanceView({
  orders,
  payments,
  settings,
  onUpdated,
  onOpenReceipt,
  onNotify,
}: {
  orders: LaundryOrderRecord[];
  payments: PaymentRecord[];
  settings: SchoolSettingsRecord | null;
  onUpdated: () => void;
  onOpenReceipt: (order: LaundryOrderRecord) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [tab, setTab] = useState<'UNPAID' | 'VERIFY' | 'HISTORY'>('UNPAID');
  const [payOrder, setPayOrder] = useState<LaundryOrderRecord | null>(null);
  const [payMethod, setPayMethod] = useState('TUNAI');
  const [payAmount, setPayAmount] = useState(0);
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [proofDataUrl, setProofDataUrl] = useState('');

  const [refundOrder, setRefundOrder] = useState<LaundryOrderRecord | null>(null);
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundReason, setRefundReason] = useState('');

  const [verifyPayment, setVerifyPayment] = useState<PaymentRecord | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const unpaidOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.statusCode !== 'DIBATALKAN' && o.remainingAmount > 0
      ),
    [orders]
  );

  const pendingPayments = useMemo(
    () => payments.filter((p) => p.status === 'MENUNGGU_VERIFIKASI'),
    [payments]
  );

  const summary = useMemo(() => {
    const active = orders.filter((o) => o.statusCode !== 'DIBATALKAN');
    return {
      omzet: active.reduce((s, o) => s + o.totalAmount, 0),
      received: orders.reduce((s, o) => s + o.paidAmount, 0),
      receivables: active.reduce((s, o) => s + o.remainingAmount, 0),
      pendingCount: pendingPayments.length,
    };
  }, [orders, pendingPayments]);

  function openPayModal(order: LaundryOrderRecord) {
    setPayOrder(order);
    setPayMethod('TUNAI');
    setPayAmount(order.remainingAmount);
    setPayRef('');
    setPayNotes('');
    setProofDataUrl('');
  }

  function handleProofFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('error', 'Ukuran bukti transfer maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setProofDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payOrder) return;
    setBusy(true);
    try {
      await apiRequest(`/orders/${payOrder.id}/payments`, {
        method: 'POST',
        body: {
          methodCode: payMethod,
          amount: payAmount,
          referenceCode: payRef || undefined,
          proofDataUrl: proofDataUrl || undefined,
          notes: payNotes,
        },
      });
      onNotify(
        'success',
        payMethod === 'TUNAI'
          ? `Pembayaran tunai untuk ${payOrder.orderNumber} berhasil dicatat.`
          : `Bukti pembayaran ${payOrder.orderNumber} tercatat dan menunggu verifikasi kasir.`
      );
      setPayOrder(null);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pembayaran.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(approved: boolean) {
    if (!verifyPayment) return;
    setBusy(true);
    try {
      await apiRequest(`/payments/${verifyPayment.id}/verify`, {
        method: 'POST',
        body: { approved, notes: verifyNotes },
      });
      onNotify(
        'success',
        approved
          ? `Pembayaran ${verifyPayment.paymentNumber} telah diverifikasi.`
          : `Pembayaran ${verifyPayment.paymentNumber} ditolak.`
      );
      setVerifyPayment(null);
      setVerifyNotes('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses verifikasi.');
    } finally {
      setBusy(false);
    }
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundOrder) return;
    setBusy(true);
    try {
      await apiRequest(`/orders/${refundOrder.id}/refund`, {
        method: 'POST',
        body: { amount: refundAmount, reason: refundReason },
      });
      onNotify('success', `Refund ${refundOrder.orderNumber} berhasil dicatat.`);
      setRefundOrder(null);
      setRefundReason('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses refund.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Financial KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
          <div className="text-xs text-[#6C7380]">Total Omzet Transaksi</div>
          <div className="font-heading text-xl font-semibold text-[#243B64] tabular-nums mt-1">
            {formatRupiah(summary.omzet)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
          <div className="text-xs text-[#6C7380]">Pembayaran Terverifikasi</div>
          <div className="font-heading text-xl font-semibold text-[#243B64] tabular-nums mt-1">
            {formatRupiah(summary.received)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#DFC99B] p-4">
          <div className="text-xs text-[#6C7380]">Piutang / Belum Dibayar</div>
          <div className="font-heading text-xl font-semibold text-[#992B2B] tabular-nums mt-1">
            {formatRupiah(summary.receivables)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
          <div className="text-xs text-[#6C7380]">Menunggu Verifikasi Transfer/QRIS</div>
          <div className="font-heading text-xl font-semibold text-[#935B1A] tabular-nums mt-1">
            {summary.pendingCount} transaksi
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2.5 rounded-xl border border-[#EAE2D3]">
        <button
          type="button"
          onClick={() => setTab('UNPAID')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
            tab === 'UNPAID' ? 'bg-[#243B64] text-white' : 'text-[#4B515C] hover:bg-[#FAF8F3]'
          }`}
        >
          Tagihan Belum Lunas ({unpaidOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('VERIFY')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
            tab === 'VERIFY' ? 'bg-[#243B64] text-white' : 'text-[#4B515C] hover:bg-[#FAF8F3]'
          }`}
        >
          Verifikasi Transfer / QRIS ({pendingPayments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('HISTORY')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
            tab === 'HISTORY' ? 'bg-[#243B64] text-white' : 'text-[#4B515C] hover:bg-[#FAF8F3]'
          }`}
        >
          Seluruh Riwayat Pembayaran ({payments.length})
        </button>
      </div>

      {/* Tab 1: Unpaid Orders */}
      {tab === 'UNPAID' && (
        unpaidOrders.length === 0 ? (
          <EmptyState
            title="Seluruh tagihan telah lunas"
            description="Tidak ada transaksi laundry yang memiliki sisa tagihan saat ini."
          />
        ) : (
          <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                    <th className="py-3 px-4 text-left font-medium">No. Pesanan</th>
                    <th className="py-3 px-4 text-left font-medium">Siswa & Wali</th>
                    <th className="py-3 px-4 text-right font-medium">Total Tagihan</th>
                    <th className="py-3 px-4 text-right font-medium">Terbayar</th>
                    <th className="py-3 px-4 text-right font-medium">Sisa Tagihan</th>
                    <th className="py-3 px-4 text-left font-medium">Status</th>
                    <th className="py-3 px-4 text-right font-medium">Aksi Kasir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F3F5]">
                  {unpaidOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#FAF8F3]">
                      <td className="py-3 px-4 font-mono font-semibold text-[#243B64]">{order.orderNumber}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#30343B]">{order.studentName} (Kelas {order.classNameSnapshot})</div>
                        <div className="text-[11px] text-[#6C7380]">{order.parentName} · {order.parentWhatsapp}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(order.totalAmount)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#4B515C]">{formatRupiah(order.paidAmount)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#992B2B]">
                        {formatRupiah(order.remainingAmount)}
                      </td>
                      <td className="py-3 px-4"><PaymentStatusBadge status={order.paymentStatus} /></td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openPayModal(order)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Catat Bayar
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(order)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCD5C7] text-[#30343B] hover:bg-[#F2F3F5]"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Nota
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Tab 2: Pending Verification */}
      {tab === 'VERIFY' && (
        pendingPayments.length === 0 ? (
          <EmptyState
            title="Tidak ada pembayaran menunggu verifikasi"
            description="Semua bukti transfer bank dan QRIS telah ditinjau oleh kasir."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingPayments.map((p) => (
              <div key={p.id} className="bg-white rounded-xl border border-[#DFC99B] p-5 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-[#243B64]">{p.paymentNumber} · {p.orderNumber}</div>
                    <div className="font-heading text-sm font-semibold text-[#30343B] mt-0.5">{p.studentName}</div>
                  </div>
                  <PaymentStatusBadge status={p.status} />
                </div>
                <div className="p-3 rounded-lg bg-[#FAF8F3] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#6C7380]">Metode</span>
                    <span className="font-medium text-[#30343B]">{p.methodName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6C7380]">Nominal</span>
                    <span className="font-mono font-semibold text-[#243B64]">{formatRupiah(p.amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6C7380]">Referensi</span>
                    <span className="font-mono text-[#30343B]">{p.referenceCode || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6C7380]">Waktu Kirim</span>
                    <span className="font-mono text-[#6C7380]">{formatDateTime(p.paidAt)}</span>
                  </div>
                </div>
                {p.proofDataUrl && (
                  <img
                    src={p.proofDataUrl}
                    alt="Bukti pembayaran"
                    className="w-full h-36 object-cover rounded-lg border border-[#EAE2D3]"
                  />
                )}
                {p.notes && <p className="text-[#4B515C]">Catatan: {p.notes}</p>}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyPayment(p);
                      setVerifyNotes('');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
                  >
                    Tinjau & Verifikasi
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Tab 3: Payment History + Refund */}
      {tab === 'HISTORY' && (
        <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                  <th className="py-3 px-4 text-left font-medium">No. Bayar</th>
                  <th className="py-3 px-4 text-left font-medium">Pesanan & Siswa</th>
                  <th className="py-3 px-4 text-left font-medium">Metode</th>
                  <th className="py-3 px-4 text-right font-medium">Nominal</th>
                  <th className="py-3 px-4 text-left font-medium">Status</th>
                  <th className="py-3 px-4 text-left font-medium">Dicatat Oleh</th>
                  <th className="py-3 px-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5]">
                {payments.map((p) => {
                  const parentOrder = orders.find((o) => o.id === p.orderId);
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F3]">
                      <td className="py-3 px-4 font-mono font-medium text-[#243B64] whitespace-nowrap">
                        <div>{p.paymentNumber}</div>
                        <div className="text-[10px] text-[#6C7380]">{formatDateTime(p.paidAt)}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono font-medium text-[#30343B]">{p.orderNumber}</div>
                        <div className="text-[11px] text-[#6C7380]">{p.studentName}</div>
                      </td>
                      <td className="py-3 px-4 text-[#4B515C]">{p.methodName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#243B64]">
                        {formatRupiah(p.amount)}
                      </td>
                      <td className="py-3 px-4"><PaymentStatusBadge status={p.status} /></td>
                      <td className="py-3 px-4 text-[#6C7380]">{p.recordedByName}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {parentOrder && (
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(parentOrder)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#DCD5C7] text-[#30343B] hover:bg-[#F2F3F5]"
                          >
                            Nota
                          </button>
                        )}
                        {parentOrder && parentOrder.paidAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundOrder(parentOrder);
                              setRefundAmount(parentOrder.paidAmount);
                              setRefundReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#ECC4C4] text-[#992B2B] hover:bg-[#FBECEC]"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payOrder)}
        onClose={() => setPayOrder(null)}
        title={`Catat Pembayaran — ${payOrder?.orderNumber}`}
        subtitle={`Sisa tagihan: ${formatRupiah(payOrder?.remainingAmount || 0)} · Mendukung pembayaran sebagian atau pelunasan`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={submitPayment} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Metode Pembayaran</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
            >
              {(settings?.paymentMethods || []).filter((m) => m.isActive).map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name} {m.accountNumber !== '-' ? `(${m.accountNumber})` : ''}
                </option>
              ))}
            </select>
            {payMethod !== 'TUNAI' && (
              <p className="text-[11px] text-[#935B1A] mt-1">
                Pembayaran transfer/QRIS akan berstatus Menunggu Verifikasi hingga dikonfirmasi mutasi bank.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Nominal Pembayaran (Rp)</label>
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
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Kode Referensi (Opsional)</label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="No. referensi transfer/QRIS"
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Unggah Bukti Transfer (Opsional)</label>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] cursor-pointer text-[#243B64]">
              <Upload className="w-4 h-4" />
              <span>{proofDataUrl ? 'Bukti terunggah (ganti)' : 'Pilih Gambar Bukti Transfer'}</span>
              <input type="file" accept="image/*" onChange={handleProofFile} className="hidden" />
            </label>
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Catatan Pembayaran</label>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="Contoh: Pelunasan tunai oleh orang tua"
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setPayOrder(null)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7] text-[#30343B]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052] disabled:opacity-60"
            >
              {busy ? 'Menyimpan...' : 'Simpan Pembayaran'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Verify Transfer Modal */}
      <Modal
        open={Boolean(verifyPayment)}
        onClose={() => setVerifyPayment(null)}
        title={`Verifikasi Pembayaran — ${verifyPayment?.paymentNumber}`}
        subtitle={`${verifyPayment?.orderNumber} · ${verifyPayment?.studentName} · ${formatRupiah(verifyPayment?.amount || 0)}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-[#FAF8F3] border border-[#EAE2D3] space-y-1">
            <div>Metode: <strong>{verifyPayment?.methodName}</strong></div>
            <div>Referensi: <span className="font-mono">{verifyPayment?.referenceCode || '-'}</span></div>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Catatan Verifikasi Kasir</label>
            <textarea
              rows={2}
              value={verifyNotes}
              onChange={(e) => setVerifyNotes(e.target.value)}
              placeholder="Contoh: Mutasi rekening BSI terkonfirmasi cocok."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleVerify(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#ECC4C4] text-[#992B2B] hover:bg-[#FBECEC]"
            >
              <XCircle className="w-4 h-4" />
              Tolak
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleVerify(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#243B64] text-white hover:bg-[#1D3052]"
            >
              <CheckCircle2 className="w-4 h-4" />
              Setujui Pembayaran
            </button>
          </div>
        </div>
      </Modal>

      {/* Refund Modal */}
      <Modal
        open={Boolean(refundOrder)}
        onClose={() => setRefundOrder(null)}
        title={`Proses Refund — ${refundOrder?.orderNumber}`}
        subtitle={`Total dana yang telah dibayarkan: ${formatRupiah(refundOrder?.paidAmount || 0)}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitRefund} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nominal Refund (Rp)</label>
            <input
              type="number"
              required
              min="1000"
              max={refundOrder?.paidAmount || 0}
              value={refundAmount}
              onChange={(e) => setRefundAmount(Number(e.target.value))}
              className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Alasan Refund</label>
            <textarea
              rows={3}
              required
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Jelaskan alasan pengembalian dana..."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRefundOrder(null)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#992B2B] text-white font-medium hover:bg-[#7F2222]"
            >
              {busy ? 'Memproses...' : 'Konfirmasi Refund'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
