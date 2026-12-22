import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  MessageSquare,
  Plus,
  Printer,
  Save,
  Shield,
} from 'lucide-react';
import type {
  AuditLogRecord,
  ClassRoom,
  ComplaintRecord,
  ComplaintStatus,
  InventoryItemRecord,
  LaundryServiceRecord,
  LaundryStatusConfig,
  PaymentStatus,
  RoleCode,
  SchoolSettingsRecord,
  StaffRecord,
} from '../../types/simlaundry';
import {
  apiRequest,
  downloadCsv,
  downloadExcelHtml,
  formatDate,
  formatDateTime,
  formatRupiah,
} from '../../lib/api';
import {
  ComplaintStatusBadge,
  EmptyState,
  Modal,
  PaymentStatusBadge,
} from '../ui/Common';

// ======================== COMPLAINTS VIEW ========================

export function ComplaintsView({
  complaints,
  onUpdated,
  onNotify,
}: {
  complaints: ComplaintRecord[];
  onUpdated: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [selected, setSelected] = useState<ComplaintRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<ComplaintStatus>('DALAM_PENANGANAN');
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState(false);

  function openRespond(c: ComplaintRecord) {
    setSelected(c);
    setNextStatus(c.status === 'PENGADUAN_BARU' ? 'SEDANG_DITINJAU' : c.status);
    setResolution(c.resolution || '');
  }

  async function handleRespond(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await apiRequest(`/complaints/${selected.id}/respond`, {
        method: 'POST',
        body: { status: nextStatus, resolution },
      });
      onNotify('success', `Pengaduan ${selected.ticketCode} diperbarui dan orang tua telah dinotifikasi.`);
      setSelected(null);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui pengaduan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {complaints.length === 0 ? (
        <EmptyState
          title="Belum ada pengaduan pelanggan"
          description="Keluhan yang diajukan oleh siswa atau orang tua melalui portal akan tampil di sini."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {complaints.map((c) => (
            <div key={c.id} className="bg-white rounded-xl border border-[#EAE2D3] p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono font-semibold text-[#243B64]">
                    {c.ticketCode} · {c.orderNumber}
                  </div>
                  <div className="font-heading text-sm font-semibold text-[#30343B] mt-0.5">
                    {c.studentName} (Kelas {c.className})
                  </div>
                  <div className="text-[11px] text-[#8D703B] font-medium mt-0.5">{c.category}</div>
                </div>
                <ComplaintStatusBadge status={c.status} />
              </div>

              <p className="text-[#4B515C] leading-relaxed bg-[#FAF8F3] p-3 rounded-lg border border-[#EFEAE0]">
                {c.description}
              </p>

              {c.resolution && (
                <div className="p-3 rounded-lg bg-[#F3F6FA] border border-[#D3DFEE] text-[#243B64]">
                  <strong>Tanggapan Admin:</strong> {c.resolution}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#F2F3F5]">
                <span className="font-mono text-[11px] text-[#6C7380]">{formatDateTime(c.createdAt)}</span>
                <button
                  type="button"
                  onClick={() => openRespond(c)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Tanggapi / Ubah Status
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Penanganan Pengaduan — ${selected?.ticketCode}`}
        subtitle={`${selected?.studentName} · ${selected?.category}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleRespond} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Status Penanganan</label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as ComplaintStatus)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
            >
              <option value="PENGADUAN_BARU">Pengaduan Baru</option>
              <option value="SEDANG_DITINJAU">Sedang Ditinjau</option>
              <option value="DALAM_PENANGANAN">Dalam Penanganan</option>
              <option value="SELESAI">Selesai</option>
              <option value="DITOLAK">Ditolak dengan Alasan</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Catatan Penyelesaian / Tanggapan ke Orang Tua</label>
            <textarea
              rows={3}
              required
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="Tuliskan tindakan perbaikan atau alasan penyelesaian..."
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setSelected(null)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
            >
              {busy ? 'Menyimpan...' : 'Kirim Tanggapan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== INVENTORY VIEW ========================

export function InventoryView({
  role,
  items,
  onUpdated,
  onNotify,
}: {
  role: RoleCode;
  items: InventoryItemRecord[];
  onUpdated: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [txnItem, setTxnItem] = useState<InventoryItemRecord | null>(null);
  const [txnType, setTxnType] = useState<'MASUK' | 'KELUAR'>('KELUAR');
  const [txnQty, setTxnQty] = useState(1);
  const [txnNotes, setTxnNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Detergen');
  const [stockQty, setStockQty] = useState(10);
  const [unit, setUnit] = useState('Jerigen');
  const [minStockQty, setMinStockQty] = useState(4);
  const [unitPrice, setUnitPrice] = useState(75000);
  const [supplier, setSupplier] = useState('');

  const lowStockItems = items.filter((i) => i.stockQty <= i.minStockQty);

  async function submitNewItem(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/inventory', {
        method: 'POST',
        body: { name, category, stockQty, unit, minStockQty, unitPrice, supplier },
      });
      onNotify('success', `Perlengkapan ${name} ditambahkan ke inventaris.`);
      setAddOpen(false);
      setName('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menambah barang.');
    } finally {
      setBusy(false);
    }
  }

  async function submitTxn(e: React.FormEvent) {
    e.preventDefault();
    if (!txnItem) return;
    setBusy(true);
    try {
      await apiRequest(`/inventory/${txnItem.id}/transaction`, {
        method: 'POST',
        body: { type: txnType, quantity: txnQty, notes: txnNotes },
      });
      onNotify('success', `Mutasi stok ${txnItem.name} berhasil dicatat.`);
      setTxnItem(null);
      setTxnNotes('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mencatat mutasi stok.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {lowStockItems.length > 0 && (
        <div className="bg-[#FDF3E6] border border-[#EED0A7] rounded-xl p-4 flex items-start gap-3 text-xs text-[#935B1A]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Peringatan Stok Menipis ({lowStockItems.length} barang):</strong>{' '}
            {lowStockItems.map((i) => `${i.name} (${i.stockQty} ${i.unit})`).join(', ')}. Segera lakukan pengadaan ulang.
          </div>
        </div>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h3 className="font-heading text-sm font-semibold text-[#243B64]">Stok Perlengkapan Operasional Laundry</h3>
          <p className="text-xs text-[#6C7380]">Detergen, pewangi, pelembut, plastik kemasan, label pakaian, dan hanger</p>
        </div>
        {role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1D3052]"
          >
            <Plus className="w-4 h-4" />
            Tambah Barang
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                <th className="py-3 px-4 text-left font-medium">Nama Barang & Kategori</th>
                <th className="py-3 px-4 text-right font-medium">Stok Saat Ini</th>
                <th className="py-3 px-4 text-right font-medium">Batas Minimum</th>
                <th className="py-3 px-4 text-right font-medium">Harga Beli</th>
                <th className="py-3 px-4 text-left font-medium">Supplier</th>
                <th className="py-3 px-4 text-left font-medium">Status</th>
                <th className="py-3 px-4 text-right font-medium">Mutasi Stok</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F3F5]">
              {items.map((item) => {
                const isLow = item.stockQty <= item.minStockQty;
                return (
                  <tr key={item.id} className="hover:bg-[#FAF8F3]">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#30343B]">{item.name}</div>
                      <div className="text-[11px] text-[#6C7380]">
                        {item.category} · Beli terakhir {item.lastBuyDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#243B64]">
                      {item.stockQty} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#6C7380]">
                      {item.minStockQty} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#30343B]">
                      {formatRupiah(item.unitPrice)}
                    </td>
                    <td className="py-3 px-4 text-[#4B515C]">{item.supplier}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-medium ${
                          isLow
                            ? 'bg-[#FBECEC] text-[#992B2B] border-[#ECC4C4]'
                            : 'bg-[#E8EEF6] text-[#1D3052] border-[#C2D3EA]'
                        }`}
                      >
                        {isLow ? 'Stok Menipis' : 'Aman'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTxnItem(item);
                          setTxnType('MASUK');
                          setTxnQty(1);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#243B64] text-[#243B64] hover:bg-[#F3F6FA]"
                      >
                        <ArrowDownLeft className="w-3 h-3" />
                        Masuk
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTxnItem(item);
                          setTxnType('KELUAR');
                          setTxnQty(1);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DFC99B] text-[#7D602B] hover:bg-[#FAF8F3]"
                      >
                        <ArrowUpRight className="w-3 h-3" />
                        Pakai
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Inventory Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah Perlengkapan Inventaris" maxWidth="max-w-lg">
        <form onSubmit={submitNewItem} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nama Barang</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Kategori</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white">
                <option value="Detergen">Detergen</option>
                <option value="Pewangi">Pewangi</option>
                <option value="Pelembut">Pelembut</option>
                <option value="Plastik Kemasan">Plastik Kemasan</option>
                <option value="Label Pakaian">Label Pakaian</option>
                <option value="Hanger">Hanger</option>
                <option value="Kebersihan">Perlengkapan Kebersihan</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Satuan</label>
              <input type="text" required value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Stok Awal</label>
              <input type="number" min="0" value={stockQty} onChange={(e) => setStockQty(Number(e.target.value))} className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]" />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Stok Minimum</label>
              <input type="number" min="0" value={minStockQty} onChange={(e) => setMinStockQty(Number(e.target.value))} className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]" />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Harga Satuan (Rp)</label>
              <input type="number" min="0" step="500" value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Supplier</label>
            <input type="text" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium">Simpan Barang</button>
          </div>
        </form>
      </Modal>

      {/* Stock Transaction Modal */}
      <Modal
        open={Boolean(txnItem)}
        onClose={() => setTxnItem(null)}
        title={`${txnType === 'MASUK' ? 'Stok Masuk' : 'Stok Keluar'} — ${txnItem?.name}`}
        subtitle={`Stok saat ini: ${txnItem?.stockQty} ${txnItem?.unit}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitTxn} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Jumlah ({txnItem?.unit})</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              required
              value={txnQty}
              onChange={(e) => setTxnQty(Number(e.target.value))}
              className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Catatan</label>
            <input
              type="text"
              value={txnNotes}
              onChange={(e) => setTxnNotes(e.target.value)}
              placeholder={txnType === 'MASUK' ? 'Pengadaan rutin bulanan' : 'Pemakaian mesin cuci harian'}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setTxnItem(null)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium">
              Simpan Mutasi
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== STAFF & AUDIT LOG VIEW ========================

export function StaffView({
  staff,
  auditLogs,
  onUpdated,
  onNotify,
}: {
  staff: StaffRecord[];
  auditLogs: AuditLogRecord[];
  onUpdated: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'PETUGAS' | 'KASIR'>('PETUGAS');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitStaff(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/staff', {
        method: 'POST',
        body: { fullName, position, role, whatsapp, email, password },
      });
      onNotify('success', `Akun petugas ${fullName} berhasil dibuat dengan kata sandi terenkripsi.`);
      setAddOpen(false);
      setFullName('');
      setPosition('');
      setWhatsapp('');
      setEmail('');
      setPassword('');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menambah petugas.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(member: StaffRecord) {
    try {
      await apiRequest(`/staff/${member.id}`, {
        method: 'PUT',
        body: { isActive: !member.isActive },
      });
      onNotify('success', `Status akun ${member.fullName} diperbarui.`);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengubah status petugas.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-heading text-sm font-semibold text-[#243B64]">Manajemen Petugas & Hak Akses (RBAC)</h3>
          <p className="text-xs text-[#6C7380]">Pantau produktivitas petugas serta seluruh riwayat perubahan melalui audit log</p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1D3052]"
        >
          <Plus className="w-4 h-4" />
          Tambah Petugas
        </button>
      </div>

      <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                <th className="py-3 px-4 text-left font-medium">ID & Nama Petugas</th>
                <th className="py-3 px-4 text-left font-medium">Jabatan & Peran</th>
                <th className="py-3 px-4 text-left font-medium">Kontak</th>
                <th className="py-3 px-4 text-right font-medium">Pesanan Diproses</th>
                <th className="py-3 px-4 text-right font-medium">Update Tahap</th>
                <th className="py-3 px-4 text-left font-medium">Status</th>
                <th className="py-3 px-4 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F3F5]">
              {staff.map((m) => (
                <tr key={m.id} className="hover:bg-[#FAF8F3]">
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#30343B]">{m.fullName}</div>
                    <div className="font-mono text-[11px] text-[#6C7380]">{m.staffCode}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-[#30343B]">{m.position}</div>
                    <div className="text-[11px] font-medium text-[#8D703B]">{m.role}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-[#4B515C]">{m.email}</div>
                    <div className="font-mono text-[11px] text-[#6C7380]">{m.whatsapp}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#243B64]">
                    {m.processedOrdersCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#30343B]">
                    {m.statusChangesCount}x
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                        m.isActive
                          ? 'bg-[#E8EEF6] text-[#1D3052] border-[#C2D3EA]'
                          : 'bg-[#F2F3F5] text-[#6C7380] border-[#D2D6DC]'
                      }`}
                    >
                      {m.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleActive(m)}
                      className="px-3 py-1 rounded-lg border border-[#DCD5C7] text-[#30343B] hover:bg-[#F2F3F5]"
                    >
                      {m.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EFEAE0] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#8D703B]" />
          <h4 className="font-heading text-sm font-semibold text-[#243B64]">Audit Log Aktivitas Operasional</h4>
        </div>
        <div className="divide-y divide-[#F2F3F5] max-h-80 overflow-y-auto text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-4">
              <div>
                <span className="font-medium text-[#243B64]">{log.actorName}</span>{' '}
                <span className="text-[11px] text-[#8D703B]">({log.actorRole})</span>
                <p className="text-[#4B515C] mt-0.5">{log.summary}</p>
              </div>
              <span className="font-mono text-[11px] text-[#6C7380] shrink-0">
                {formatDateTime(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah Akun Petugas Baru" maxWidth="max-w-lg">
        <form onSubmit={submitStaff} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nama Lengkap</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Jabatan</label>
              <input type="text" required value={position} onChange={(e) => setPosition(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Peran Sistem (RBAC)</label>
              <select value={role} onChange={(e) => setRole(e.target.value as 'ADMIN' | 'PETUGAS' | 'KASIR')} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white">
                <option value="PETUGAS">Petugas Laundry</option>
                <option value="KASIR">Administrasi / Kasir</option>
                <option value="ADMIN">Administrator</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Email Akun</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">No. WhatsApp</label>
              <input type="text" required value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Kata Sandi Awal (Minimal 6 karakter)</label>
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-lg border border-[#DCD5C7]">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium">Simpan Petugas</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== REPORTS VIEW ========================

interface ReportPayload {
  financial: {
    omzet: number;
    receivedPayments: number;
    receivables: number;
    totalRefunds: number;
    totalDiscounts: number;
    totalTransactions: number;
  };
  operational: {
    totalOrders: number;
    completedOrders: number;
    lateOrders: number;
    cancelledOrders: number;
    inProcessOrders: number;
    avgTurnaroundHours: number;
    topServices: Array<{ name: string; count: number; revenue: number }>;
  };
  customers: Array<{
    studentId: string;
    nis: string;
    name: string;
    className: string;
    orders: number;
    totalAmount: number;
    paidAmount: number;
  }>;
  transactions: Array<{
    id: string;
    orderNumber: string;
    studentName: string;
    nis: string;
    className: string;
    createdAt: string;
    serviceSummary: string;
    totalWeightKg: number;
    totalItemCount: number;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    statusLabel: string;
    paymentStatus: PaymentStatus;
  }>;
}

export function ReportsView({
  classes,
  services,
  statuses,
  onNotify,
}: {
  classes: ClassRoom[];
  services: LaundryServiceRecord[];
  statuses: LaundryStatusConfig[];
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [className, setClassName] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [statusCode, setStatusCode] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [tab, setTab] = useState<'TXN' | 'OPS' | 'CUST'>('TXN');

  async function loadReport() {
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      if (className) qs.set('className', className);
      if (serviceId) qs.set('serviceId', serviceId);
      if (statusCode) qs.set('statusCode', statusCode);
      if (paymentStatus) qs.set('paymentStatus', paymentStatus);
      const data = await apiRequest<ReportPayload>(`/reports?${qs.toString()}`);
      setReport(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat laporan.');
    }
  }

  useEffect(() => {
    void loadReport();
  }, [from, to, className, serviceId, statusCode, paymentStatus]);

  function handleExportCsv() {
    if (!report) return;
    downloadCsv(
      `laporan-sim-laundry-${new Date().toISOString().slice(0, 10)}.csv`,
      ['No Pesanan', 'Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Layanan', 'Berat (kg)', 'Item', 'Total Tagihan', 'Dibayar', 'Sisa', 'Status Proses', 'Status Bayar'],
      report.transactions.map((t) => [
        t.orderNumber,
        formatDate(t.createdAt),
        t.nis,
        t.studentName,
        t.className,
        t.serviceSummary,
        t.totalWeightKg,
        t.totalItemCount,
        t.totalAmount,
        t.paidAmount,
        t.remainingAmount,
        t.statusLabel,
        t.paymentStatus,
      ])
    );
    onNotify('success', 'Laporan CSV berhasil diunduh.');
  }

  function handleExportExcel() {
    if (!report) return;
    downloadExcelHtml(
      `laporan-sim-laundry-${new Date().toISOString().slice(0, 10)}.xls`,
      'Laporan Operasional & Keuangan SIM-LAUNDRY SD Islam Al Ikhlas',
      ['No Pesanan', 'Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Layanan', 'Total Tagihan', 'Dibayar', 'Piutang', 'Status'],
      report.transactions.map((t) => [
        t.orderNumber,
        formatDate(t.createdAt),
        t.nis,
        t.studentName,
        t.className,
        t.serviceSummary,
        t.totalAmount,
        t.paidAmount,
        t.remainingAmount,
        `${t.statusLabel} / ${t.paymentStatus}`,
      ])
    );
    onNotify('success', 'Laporan Excel (.xls) berhasil diunduh.');
  }

  return (
    <div className="space-y-5">
      {/* Multi-Filter & Export Bar */}
      <div className="bg-white rounded-xl border border-[#EAE2D3] p-4 space-y-3 no-print">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div>
            <label className="block text-[11px] text-[#6C7380] mb-1">Dari Tanggal</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block text-[11px] text-[#6C7380] mb-1">Sampai Tanggal</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block text-[11px] text-[#6C7380] mb-1">Kelas</label>
            <select value={className} onChange={(e) => setClassName(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[#DCD5C7] bg-white">
              <option value="">Semua Kelas</option>
              {classes.map((c) => <option key={c.id} value={c.name}>Kelas {c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#6C7380] mb-1">Jenis Layanan</label>
            <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[#DCD5C7] bg-white">
              <option value="">Semua Layanan</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#6C7380] mb-1">Status Proses</label>
            <select value={statusCode} onChange={(e) => setStatusCode(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[#DCD5C7] bg-white">
              <option value="">Semua Status</option>
              {statuses.map((s) => <option key={s.id} value={s.code}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#6C7380] mb-1">Status Bayar</label>
            <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[#DCD5C7] bg-white">
              <option value="">Semua Bayar</option>
              <option value="LUNAS">Lunas</option>
              <option value="BELUM_DIBAYAR">Belum Dibayar</option>
              <option value="DIBAYAR_SEBAGIAN">Dibayar Sebagian</option>
              <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F2F3F5]">
          <div className="flex items-center gap-1.5">
            {([
              ['TXN', 'Laporan Transaksi'],
              ['OPS', 'Laporan Operasional'],
              ['CUST', 'Laporan Pelanggan'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  tab === key ? 'bg-[#243B64] text-white' : 'bg-[#FAF8F3] text-[#4B515C]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCD5C7] text-xs font-medium text-[#30343B] hover:bg-[#FAF8F3]"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243B64] text-xs font-medium text-[#243B64] hover:bg-[#F3F6FA]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1D3052]"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF
            </button>
          </div>
        </div>
      </div>

      {/* Revenue Breakdown Cards (Explicitly separates Omzet, Received, Receivables, Refunds, Discounts) */}
      {report && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
              <div className="text-[11px] text-[#6C7380]">Omzet Kotor (Tagihan)</div>
              <div className="font-heading text-lg font-semibold text-[#243B64] tabular-nums mt-1">
                {formatRupiah(report.financial.omzet)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
              <div className="text-[11px] text-[#6C7380]">Pembayaran Diterima</div>
              <div className="font-heading text-lg font-semibold text-[#243B64] tabular-nums mt-1">
                {formatRupiah(report.financial.receivedPayments)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#DFC99B] p-4">
              <div className="text-[11px] text-[#6C7380]">Piutang Belum Dibayar</div>
              <div className="font-heading text-lg font-semibold text-[#992B2B] tabular-nums mt-1">
                {formatRupiah(report.financial.receivables)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
              <div className="text-[11px] text-[#6C7380]">Total Diskon & Voucher</div>
              <div className="font-heading text-lg font-semibold text-[#8D703B] tabular-nums mt-1">
                {formatRupiah(report.financial.totalDiscounts)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#EAE2D3] p-4">
              <div className="text-[11px] text-[#6C7380]">Total Refund</div>
              <div className="font-heading text-lg font-semibold text-[#4B515C] tabular-nums mt-1">
                {formatRupiah(report.financial.totalRefunds)}
              </div>
            </div>
          </div>

          {tab === 'TXN' && (
            <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                      <th className="py-3 px-4 text-left">No. Pesanan</th>
                      <th className="py-3 px-4 text-left">Pelanggan</th>
                      <th className="py-3 px-4 text-left">Tanggal</th>
                      <th className="py-3 px-4 text-left">Layanan</th>
                      <th className="py-3 px-4 text-right">Tagihan</th>
                      <th className="py-3 px-4 text-right">Dibayar</th>
                      <th className="py-3 px-4 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F3F5]">
                    {report.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-4 font-mono font-medium text-[#243B64]">{t.orderNumber}</td>
                        <td className="py-2.5 px-4">{t.studentName} ({t.className})</td>
                        <td className="py-2.5 px-4 font-mono text-[#6C7380]">{formatDate(t.createdAt)}</td>
                        <td className="py-2.5 px-4 max-w-[200px] truncate text-[#4B515C]">{t.serviceSummary}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatRupiah(t.totalAmount)}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatRupiah(t.paidAmount)}</td>
                        <td className="py-2.5 px-4"><PaymentStatusBadge status={t.paymentStatus} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'OPS' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-xl border border-[#EAE2D3] p-5 space-y-3 text-xs">
                <h4 className="font-heading text-sm font-semibold text-[#243B64]">Metrik Kinerja Operasional</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-[#FAF8F3]">Total Pesanan: <strong className="font-mono">{report.operational.totalOrders}</strong></div>
                  <div className="p-3 rounded-lg bg-[#FAF8F3]">Selesai: <strong className="font-mono">{report.operational.completedOrders}</strong></div>
                  <div className="p-3 rounded-lg bg-[#FAF8F3]">Dalam Proses: <strong className="font-mono">{report.operational.inProcessOrders}</strong></div>
                  <div className="p-3 rounded-lg bg-[#FAF8F3]">Terlambat SLA: <strong className="font-mono text-[#992B2B]">{report.operational.lateOrders}</strong></div>
                  <div className="p-3 rounded-lg bg-[#FAF8F3]">Dibatalkan: <strong className="font-mono">{report.operational.cancelledOrders}</strong></div>
                  <div className="p-3 rounded-lg bg-[#FAF8F3]">Rata-rata Pengerjaan: <strong className="font-mono">{report.operational.avgTurnaroundHours} jam</strong></div>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-[#EAE2D3] p-5 space-y-3 text-xs">
                <h4 className="font-heading text-sm font-semibold text-[#243B64]">Jenis Layanan Terlaris</h4>
                <div className="divide-y divide-[#F2F3F5]">
                  {report.operational.topServices.map((s) => (
                    <div key={s.name} className="py-2.5 flex justify-between">
                      <span className="font-medium text-[#30343B]">{s.name}</span>
                      <span className="font-mono tabular-nums text-[#243B64]">
                        {s.count}x · {formatRupiah(s.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'CUST' && (
            <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                      <th className="py-3 px-4 text-left">NIS</th>
                      <th className="py-3 px-4 text-left">Nama Siswa</th>
                      <th className="py-3 px-4 text-left">Kelas</th>
                      <th className="py-3 px-4 text-right">Frekuensi Laundry</th>
                      <th className="py-3 px-4 text-right">Total Transaksi</th>
                      <th className="py-3 px-4 text-right">Total Terbayar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F3F5]">
                    {report.customers.map((c) => (
                      <tr key={c.studentId}>
                        <td className="py-2.5 px-4 font-mono text-[#6C7380]">{c.nis}</td>
                        <td className="py-2.5 px-4 font-medium text-[#30343B]">{c.name}</td>
                        <td className="py-2.5 px-4">Kelas {c.className}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#243B64]">{c.orders}x</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatRupiah(c.totalAmount)}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatRupiah(c.paidAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ======================== SETTINGS VIEW ========================

export function SettingsView({
  settings,
  statuses,
  onUpdated,
  onNotify,
}: {
  settings: SchoolSettingsRecord | null;
  statuses: LaundryStatusConfig[];
  onUpdated: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [form, setForm] = useState<SchoolSettingsRecord | null>(settings);
  const [localStatuses, setLocalStatuses] = useState<LaundryStatusConfig[]>(statuses);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  useEffect(() => {
    setLocalStatuses(statuses);
  }, [statuses]);

  if (!form) return null;

  async function saveGeneral(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    try {
      await apiRequest('/settings', {
        method: 'PUT',
        body: {
          schoolName: form.schoolName,
          unitName: form.unitName,
          address: form.address,
          contactPhone: form.contactPhone,
          contactEmail: form.contactEmail,
          operatingHours: form.operatingHours,
          dropOffSchedule: form.dropOffSchedule,
          deliverySchedule: form.deliverySchedule,
          orderNumberPrefix: form.orderNumberPrefix,
          minOrderAmount: form.minOrderAmount,
          inventoryEnabled: form.inventoryEnabled,
          emailNotifyEnabled: form.emailNotifyEnabled,
        },
      });
      onNotify('success', 'Pengaturan sekolah & operasional berhasil disimpan.');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setBusy(false);
    }
  }

  async function saveStatuses() {
    setBusy(true);
    try {
      await apiRequest('/settings/statuses', {
        method: 'PUT',
        body: {
          statuses: localStatuses.map((s) => ({
            id: s.id,
            label: s.label,
            isActive: s.isActive,
          })),
        },
      });
      onNotify('success', 'Konfigurasi tahapan alur kerja laundry diperbarui.');
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
      <form
        onSubmit={saveGeneral}
        className="lg:col-span-7 bg-white rounded-xl border border-[#EAE2D3] p-6 space-y-4"
      >
        <div>
          <h3 className="font-heading text-sm font-semibold text-[#243B64]">Identitas Sekolah & Operasional Laundry</h3>
          <p className="text-[#6C7380] mt-0.5">Perubahan langsung diterapkan pada nota, label, dan formulir pemesanan</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nama Sekolah</label>
            <input type="text" value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nama Unit Layanan</label>
            <input type="text" value={form.unitName} onChange={(e) => setForm({ ...form, unitName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-[#243B64] mb-1">Alamat Layanan</label>
            <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nomor Kontak</label>
            <input type="text" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Email Resmi</label>
            <input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Jam Operasional</label>
            <input type="text" value={form.operatingHours} onChange={(e) => setForm({ ...form, operatingHours: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Jadwal Penerimaan</label>
            <input type="text" value={form.dropOffSchedule} onChange={(e) => setForm({ ...form, dropOffSchedule: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-[#243B64] mb-1">Jadwal Pengantaran</label>
            <input type="text" value={form.deliverySchedule} onChange={(e) => setForm({ ...form, deliverySchedule: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Prefix Nomor Pesanan</label>
            <input type="text" value={form.orderNumberPrefix} onChange={(e) => setForm({ ...form, orderNumberPrefix: e.target.value.toUpperCase() })} className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]" />
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Minimum Transaksi (Rp)</label>
            <input type="number" min="0" step="500" value={form.minOrderAmount} onChange={(e) => setForm({ ...form, minOrderAmount: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]" />
          </div>
        </div>

        <div className="pt-2 space-y-2.5 border-t border-[#F2F3F5]">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.inventoryEnabled}
              onChange={(e) => setForm({ ...form, inventoryEnabled: e.target.checked })}
            />
            <span>Aktifkan Modul Inventaris Perlengkapan Laundry</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.emailNotifyEnabled}
              onChange={(e) => setForm({ ...form, emailNotifyEnabled: e.target.checked })}
            />
            <span>Aktifkan Notifikasi Internal & Email Otomatis</span>
          </label>
        </div>

        <div className="p-3.5 rounded-lg bg-[#FAF8F3] border border-[#EAE2D3] space-y-1 text-[11px] text-[#4B515C]">
          <div>
            <strong>Integrasi WhatsApp:</strong>{' '}
            {form.whatsappConfigured
              ? 'Aktif (WHATSAPP_API_URL & WHATSAPP_API_TOKEN terkonfigurasi).'
              : 'Mode Opsional Nonaktif — Notifikasi internal dashboard berjalan normal tanpa gangguan.'}
          </div>
          <div>
            <strong>Penyimpanan Database:</strong> {form.storageEngine}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
          >
            <Save className="w-4 h-4" />
            Simpan Pengaturan
          </button>
        </div>
      </form>

      {/* Workflow Status Configuration */}
      <div className="lg:col-span-5 bg-white rounded-xl border border-[#EAE2D3] p-6 space-y-4">
        <div>
          <h3 className="font-heading text-sm font-semibold text-[#243B64]">Konfigurasi 14 Tahap Proses Laundry</h3>
          <p className="text-[#6C7380] mt-0.5">Sesuaikan label atau aktifkan/nonaktifkan tahapan menengah sesuai SOP sekolah</p>
        </div>

        <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
          {localStatuses.map((st) => {
            const locked = st.isTerminal || st.code === 'CUCIAN_DITERIMA' || st.code === 'SIAP_DIAMBIL';
            return (
              <div key={st.id} className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#FAF8F3] border border-[#EFEAE0]">
                <span className="font-mono text-[11px] text-[#8D703B] w-6">{st.sequence}.</span>
                <input
                  type="text"
                  value={st.label}
                  onChange={(e) =>
                    setLocalStatuses((prev) =>
                      prev.map((item) => (item.id === st.id ? { ...item, label: e.target.value } : item))
                    )
                  }
                  className="flex-1 px-2 py-1 text-xs rounded border border-[#DCD5C7] bg-white"
                />
                <label className="flex items-center gap-1 text-[11px] text-[#6C7380]">
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={st.isActive}
                    onChange={(e) =>
                      setLocalStatuses((prev) =>
                        prev.map((item) => (item.id === st.id ? { ...item, isActive: e.target.checked } : item))
                      )
                    }
                  />
                  Aktif
                </label>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={saveStatuses}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#243B64] text-[#243B64] font-medium hover:bg-[#F3F6FA]"
          >
            <Save className="w-4 h-4" />
            Simpan Alur Status
          </button>
        </div>
      </div>
    </div>
  );
}
