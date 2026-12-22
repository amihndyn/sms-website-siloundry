import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Printer,
  X,
} from 'lucide-react';
import type {
  ComplaintStatus,
  LaundryOrderRecord,
  PaymentStatus,
  SchoolSettingsRecord,
} from '../../types/simlaundry';
import { formatDateTime, formatRupiah, SCHOOL_EMBLEM_SRC } from '../../lib/api';

// Strict Zero-Green Institutional Status Badge
export function OrderStatusBadge({ code, label }: { code: string; label?: string }) {
  const display = label || code.replace(/_/g, ' ');
  let tone = 'bg-[#F3F6FA] text-[#2F4B7C] border-[#D3DFEE]';
  if (code === 'SELESAI') {
    tone = 'bg-[#243B64] text-white border-[#243B64]';
  } else if (code === 'SIAP_DIAMBIL' || code === 'SEDANG_DIANTAR' || code === 'PROSES_PENGEMASAN') {
    tone = 'bg-[#F7F1E3] text-[#7D602B] border-[#DFC99B]';
  } else if (code === 'MENUNGGU_PENERIMAAN' || code === 'PESANAN_DIBUAT') {
    tone = 'bg-[#FDF3E6] text-[#935B1A] border-[#EED0A7]';
  } else if (code === 'DIBATALKAN') {
    tone = 'bg-[#FBECEC] text-[#992B2B] border-[#ECC4C4]';
  }
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${tone}`}
    >
      {display}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map: Record<PaymentStatus, { label: string; cls: string }> = {
    LUNAS: { label: 'Lunas', cls: 'bg-[#E8EEF6] text-[#1D3052] border-[#C2D3EA]' },
    DIBAYAR_SEBAGIAN: { label: 'Dibayar Sebagian', cls: 'bg-[#F7F1E3] text-[#7D602B] border-[#DFC99B]' },
    MENUNGGU_VERIFIKASI: { label: 'Menunggu Verifikasi', cls: 'bg-[#FDF3E6] text-[#935B1A] border-[#EED0A7]' },
    BELUM_DIBAYAR: { label: 'Belum Dibayar', cls: 'bg-[#FBECEC] text-[#992B2B] border-[#ECC4C4]' },
    REFUND: { label: 'Refund', cls: 'bg-[#F2F3F5] text-[#4B515C] border-[#D2D6DC]' },
    DIBATALKAN: { label: 'Dibatalkan', cls: 'bg-[#F2F3F5] text-[#6C7380] border-[#D2D6DC]' },
  };
  const cfg = map[status] || map.BELUM_DIBAYAR;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }) {
  const map: Record<ComplaintStatus, { label: string; cls: string }> = {
    PENGADUAN_BARU: { label: 'Pengaduan Baru', cls: 'bg-[#FBECEC] text-[#992B2B] border-[#ECC4C4]' },
    SEDANG_DITINJAU: { label: 'Sedang Ditinjau', cls: 'bg-[#FDF3E6] text-[#935B1A] border-[#EED0A7]' },
    DALAM_PENANGANAN: { label: 'Dalam Penanganan', cls: 'bg-[#F7F1E3] text-[#7D602B] border-[#DFC99B]' },
    SELESAI: { label: 'Selesai', cls: 'bg-[#243B64] text-white border-[#243B64]' },
    DITOLAK: { label: 'Ditolak', cls: 'bg-[#F2F3F5] text-[#4B515C] border-[#D2D6DC]' },
  };
  const cfg = map[status] || map.PENGADUAN_BARU;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-2xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#162540]/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className={`w-full ${maxWidth} bg-white rounded-xl border border-[#E5DEC9] shadow-xl my-auto max-h-[90vh] flex flex-col`}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#EFEAE0] no-print">
          <div>
            <h3 className="font-heading text-lg font-semibold text-[#243B64]">{title}</h3>
            {subtitle && <p className="text-xs text-[#6C7380] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6C7380] hover:bg-[#F2F3F5] hover:text-[#30343B] transition-colors"
            aria-label="Tutup dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Konfirmasi',
  danger = false,
  loading = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#4B515C] leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-[#D8D2C5] text-[#30343B] hover:bg-[#F2F3F5] transition-colors whitespace-nowrap"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`px-4 py-2 text-sm font-medium rounded-lg text-white transition-colors whitespace-nowrap disabled:opacity-60 ${
            danger ? 'bg-[#992B2B] hover:bg-[#7F2222]' : 'bg-[#243B64] hover:bg-[#1D3052]'
          }`}
        >
          {loading ? 'Memproses...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error';
  message: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm ${
            t.type === 'error'
              ? 'bg-[#FBECEC] border-[#E6B8B8] text-[#7D2020]'
              : 'bg-[#243B64] border-[#1A2C4D] text-white'
          }`}
        >
          {t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#992B2B]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#C6A66B]" />
          )}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="opacity-75 hover:opacity-100"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function QRCodeCanvas({ value, size = 128 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: { dark: '#243B64', light: '#FFFFFF' },
    })
      .then((url) => {
        if (mounted) setDataUrl(url);
      })
      .catch(() => {
        if (mounted) setDataUrl('');
      });
    return () => {
      mounted = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="bg-[#F2F3F5] border border-[#E2E4E9] rounded flex items-center justify-center text-[10px] font-mono text-[#6C7380]"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR Code ${value}`}
      width={size}
      height={size}
      className="rounded border border-[#E8DFCE] bg-white p-1"
    />
  );
}

export function BarcodeSvg({ value }: { value: string }) {
  // Deterministic Code-128 style crisp vector barcode
  const bars: number[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    bars.push((code % 3) + 1, ((code >> 2) % 2) + 1, ((code >> 4) % 3) + 1, 1);
  }
  let x = 4;
  return (
    <div className="inline-flex flex-col items-center">
      <svg width="188" height="36" viewBox="0 0 188 36" aria-label={`Barcode ${value}`}>
        {bars.map((w, idx) => {
          const isBar = idx % 2 === 0;
          const rectX = x;
          x += w * 1.4;
          if (!isBar || rectX > 184) return null;
          return <rect key={idx} x={rectX} y={2} width={w * 1.25} height={32} fill="#243B64" />;
        })}
      </svg>
      <span className="font-mono text-[10px] tracking-widest text-[#30343B] mt-0.5">{value}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center bg-white rounded-xl border border-[#EAE2D3]">
      <h4 className="font-heading text-base font-semibold text-[#243B64]">{title}</h4>
      <p className="text-sm text-[#6C7380] max-w-md mx-auto mt-1.5">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-xl border border-[#EAE2D3] p-5 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg bg-[#F2F3F5] animate-pulse" />
      ))}
    </div>
  );
}

export function PrintableReceiptModal({
  order,
  settings,
  onClose,
}: {
  order: LaundryOrderRecord | null;
  settings: SchoolSettingsRecord | null;
  onClose: () => void;
}) {
  if (!order) return null;
  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title={`Nota Transaksi — ${order.orderNumber}`}
      subtitle="Bukti transaksi resmi Unit Laundry SD Islam Al Ikhlas"
      maxWidth="max-w-xl"
    >
      <div className="print-only-container bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E5DEC9]">
          <div className="flex items-center gap-3">
            <img
              src={SCHOOL_EMBLEM_SRC}
              alt="Logo SD Islam Al Ikhlas"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg object-cover border border-[#E5DEC9]"
            />
            <div>
              <h4 className="font-heading text-base font-semibold text-[#243B64]">
                {settings?.schoolName || 'SD Islam Al Ikhlas'}
              </h4>
              <p className="text-xs text-[#6C7380]">{settings?.unitName || 'Unit Pelayanan Laundry Siswa & Santri'}</p>
              <p className="text-[11px] text-[#6C7380]">{settings?.address}</p>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-sm font-semibold text-[#243B64]">{order.orderNumber}</div>
            <div className="text-xs text-[#6C7380] mt-0.5">{formatDateTime(order.receivedAt)}</div>
            <div className="mt-1">
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs bg-[#FAF8F3] p-3.5 rounded-lg border border-[#EFEAE0]">
          <div>
            <span className="text-[#6C7380]">Nama Siswa:</span>
            <div className="font-medium text-[#30343B]">{order.studentName}</div>
          </div>
          <div>
            <span className="text-[#6C7380]">NIS / Kelas:</span>
            <div className="font-mono font-medium text-[#30343B]">
              {order.studentNis} · Kelas {order.classNameSnapshot}
            </div>
          </div>
          <div>
            <span className="text-[#6C7380]">Orang Tua / Wali:</span>
            <div className="font-medium text-[#30343B]">{order.parentName}</div>
          </div>
          <div>
            <span className="text-[#6C7380]">Estimasi Selesai:</span>
            <div className="font-medium text-[#30343B]">{formatDateTime(order.estimatedReadyAt)}</div>
          </div>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#E5DEC9] text-[#6C7380]">
              <th className="py-2 text-left font-medium">Layanan</th>
              <th className="py-2 text-right font-medium">Qty / Berat</th>
              <th className="py-2 text-right font-medium">Tarif</th>
              <th className="py-2 text-right font-medium">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F3F5]">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-2.5 text-[#30343B]">
                  <div className="font-medium">{item.serviceNameSnapshot}</div>
                  {item.itemName && <div className="text-[11px] text-[#6C7380]">{item.itemName}</div>}
                </td>
                <td className="py-2.5 text-right font-mono tabular-nums text-[#30343B]">
                  {item.pricingMethodSnapshot === 'PER_KG' ? `${item.weightKg} kg` : `${item.quantity} pcs`}
                </td>
                <td className="py-2.5 text-right font-mono tabular-nums text-[#6C7380]">
                  {formatRupiah(item.unitPriceSnapshot)}
                </td>
                <td className="py-2.5 text-right font-mono tabular-nums font-medium text-[#30343B]">
                  {formatRupiah(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-[#E5DEC9] pt-3 space-y-1.5 text-xs">
          <div className="flex justify-between text-[#6C7380]">
            <span>Subtotal Layanan</span>
            <span className="font-mono tabular-nums">{formatRupiah(order.subtotalAmount)}</span>
          </div>
          {order.surchargeAmount > 0 && (
            <div className="flex justify-between text-[#6C7380]">
              <span>Biaya Layanan Tambahan</span>
              <span className="font-mono tabular-nums">{formatRupiah(order.surchargeAmount)}</span>
            </div>
          )}
          {order.discountAmount > 0 && (
            <div className="flex justify-between text-[#7D602B]">
              <span>Diskon {order.voucherCode ? `(${order.voucherCode})` : ''}</span>
              <span className="font-mono tabular-nums">- {formatRupiah(order.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-semibold text-[#243B64] pt-2 border-t border-[#F2F3F5]">
            <span>Total Tagihan</span>
            <span className="font-mono tabular-nums">{formatRupiah(order.totalAmount)}</span>
          </div>
          <div className="flex justify-between text-[#30343B]">
            <span>Total Dibayar (Terverifikasi)</span>
            <span className="font-mono tabular-nums">{formatRupiah(order.paidAmount)}</span>
          </div>
          <div className="flex justify-between font-semibold text-[#992B2B]">
            <span>Sisa Tagihan</span>
            <span className="font-mono tabular-nums">{formatRupiah(order.remainingAmount)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-[#E5DEC9]">
          <div className="text-[11px] text-[#6C7380] max-w-xs">
            Simpan nota ini sebagai bukti pengambilan cucian. Hubungi {settings?.contactPhone} untuk bantuan.
          </div>
          <QRCodeCanvas value={order.orderNumber} size={76} />
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-3 no-print">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-[#D8D2C5] text-[#30343B] hover:bg-[#F2F3F5]"
        >
          Tutup
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#243B64] text-white hover:bg-[#1D3052]"
        >
          <Printer className="w-4 h-4" />
          Cetak / Unduh PDF
        </button>
      </div>
    </Modal>
  );
}

export function PrintableLabelModal({
  order,
  onClose,
  onMarkPrinted,
}: {
  order: LaundryOrderRecord | null;
  onClose: () => void;
  onMarkPrinted?: (orderId: string, labelId: string) => void;
}) {
  if (!order) return null;
  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title={`Label & QR Identifikasi — ${order.orderNumber}`}
      subtitle="Tempelkan pada kantong laundry dan item pakaian khusus untuk mencegah tertukar"
      maxWidth="max-w-2xl"
    >
      <div className="print-only-container grid grid-cols-1 md:grid-cols-2 gap-4">
        {order.labels.map((lbl) => (
          <div
            key={lbl.id}
            className="border-2 border-dashed border-[#243B64] rounded-xl p-4 bg-white flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E5DEC9] pb-2">
              <div>
                <div className="text-[10px] font-semibold tracking-wider text-[#8D703B]">
                  SD ISLAM AL IKHLAS · {lbl.labelType === 'KANTONG' ? 'LABEL KANTONG' : 'LABEL ITEM'}
                </div>
                <div className="font-mono text-sm font-bold text-[#243B64] mt-0.5">{order.orderNumber}</div>
              </div>
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#243B64] text-white">
                {order.classNameSnapshot}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <QRCodeCanvas value={lbl.labelCode} size={86} />
              <div className="text-xs space-y-1 flex-1 min-w-0">
                <div className="font-heading font-semibold text-[#30343B] truncate">{order.studentName}</div>
                <div className="font-mono text-[11px] text-[#6C7380]">NIS: {order.studentNis}</div>
                <div className="text-[11px] text-[#4B515C]">{lbl.itemSummary}</div>
                <div className="text-[11px] text-[#6C7380] truncate">{order.dormitory}</div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#F2F3F5] flex flex-col items-center">
              <BarcodeSvg value={lbl.labelCode} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex justify-end gap-3 no-print">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-[#D8D2C5] text-[#30343B] hover:bg-[#F2F3F5]"
        >
          Tutup
        </button>
        <button
          type="button"
          onClick={() => {
            if (onMarkPrinted && order.labels[0]) {
              onMarkPrinted(order.id, order.labels[0].id);
            }
            window.print();
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#243B64] text-white hover:bg-[#1D3052]"
        >
          <Printer className="w-4 h-4" />
          Cetak Semua Label
        </button>
      </div>
    </Modal>
  );
}
