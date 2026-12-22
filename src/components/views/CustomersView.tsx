import React, { useMemo, useState } from 'react';
import {
  Edit2,
  Eye,
  Plus,
  Search,
  Upload,
  UserX,
} from 'lucide-react';
import type {
  ClassRoom,
  LaundryOrderRecord,
  RoleCode,
  StudentRecord,
} from '../../types/simlaundry';
import { apiRequest, formatDate, formatRupiah } from '../../lib/api';
import {
  ConfirmModal,
  EmptyState,
  Modal,
  OrderStatusBadge,
  PaymentStatusBadge,
} from '../ui/Common';

export function CustomersView({
  role,
  students,
  classes,
  onUpdated,
  onNotify,
}: {
  role: RoleCode;
  students: StudentRecord[];
  classes: ClassRoom[];
  onUpdated: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'nis,fullName,className,parentName,parentWhatsapp,dormitory\n20260430,Salman Al-Farisi,4A,Bapak Hendra,081233445566,Asrama Putra Al-Farabi Lt. 2'
  );
  const [detailData, setDetailData] = useState<{
    student: StudentRecord;
    orders: LaundryOrderRecord[];
  } | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<StudentRecord | null>(null);
  const [busy, setBusy] = useState(false);

  // Form fields
  const [nis, setNis] = useState('');
  const [fullName, setFullName] = useState('');
  const [classId, setClassId] = useState('');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [parentName, setParentName] = useState('');
  const [parentWhatsapp, setParentWhatsapp] = useState('');
  const [dormitory, setDormitory] = useState('Reguler (Pulang Pergi)');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter && s.className !== classFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
      );
    });
  }, [students, search, classFilter]);

  function openAdd() {
    setEditing(null);
    setNis('');
    setFullName('');
    setClassId(classes[0]?.id || '');
    setAcademicYear('2026/2027');
    setParentName('');
    setParentWhatsapp('');
    setDormitory('Reguler (Pulang Pergi)');
    setFormOpen(true);
  }

  function openEdit(s: StudentRecord) {
    setEditing(s);
    setNis(s.nis);
    setFullName(s.fullName);
    setClassId(s.classId);
    setAcademicYear(s.academicYear);
    setParentName(s.parentName);
    setParentWhatsapp(s.parentWhatsapp);
    setDormitory(s.dormitory);
    setFormOpen(true);
  }

  async function openDetail(s: StudentRecord) {
    try {
      const data = await apiRequest<{ student: StudentRecord; orders: LaundryOrderRecord[] }>(
        `/students/${s.id}`
      );
      setDetailData(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat detail siswa.');
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { nis, fullName, classId, academicYear, parentName, parentWhatsapp, dormitory };
      if (editing) {
        await apiRequest(`/students/${editing.id}`, { method: 'PUT', body });
        onNotify('success', `Data siswa ${fullName} diperbarui. Riwayat transaksi kelas lama tetap tersimpan.`);
      } else {
        await apiRequest('/students', { method: 'POST', body });
        onNotify('success', `Siswa ${fullName} berhasil didaftarkan sebagai pelanggan.`);
      }
      setFormOpen(false);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivate() {
    if (!deactivateTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/students/${deactivateTarget.id}`, {
        method: 'PUT',
        body: { isActive: !deactivateTarget.isActive },
      });
      onNotify(
        'success',
        `Status pelanggan ${deactivateTarget.fullName} berhasil diubah.`
      );
      setDeactivateTarget(null);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengubah status pelanggan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ importedCount: number; skipped: string[] }>('/students/import', {
        method: 'POST',
        body: { csvText },
      });
      onNotify(
        'success',
        `Impor CSV selesai: ${res.importedCount} siswa ditambahkan${res.skipped.length ? `, ${res.skipped.length} dilewati` : ''}.`
      );
      setImportOpen(false);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengimpor CSV.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-[#EAE2D3] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#6C7380] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NIS, atau orang tua..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] focus:bg-white focus:border-[#243B64]"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[#DCD5C7] bg-white"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                Kelas {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#243B64] text-[#243B64] text-xs font-medium hover:bg-[#F3F6FA]"
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1D3052]"
          >
            <Plus className="w-4 h-4" />
            Tambah Siswa
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Data siswa tidak ditemukan"
          description="Coba ubah filter pencarian atau tambahkan pelanggan siswa baru."
        />
      ) : (
        <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                  <th className="py-3 px-4 text-left font-medium">Siswa & NIS</th>
                  <th className="py-3 px-4 text-left font-medium">Kelas & Asrama</th>
                  <th className="py-3 px-4 text-left font-medium">Orang Tua / WhatsApp</th>
                  <th className="py-3 px-4 text-right font-medium">Total Pesanan</th>
                  <th className="py-3 px-4 text-right font-medium">Total Dibayar</th>
                  <th className="py-3 px-4 text-left font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAF8F3]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#243B64] text-[#DFC99B] text-[11px] font-heading font-semibold flex items-center justify-center shrink-0">
                          {s.photoInitials}
                        </div>
                        <div>
                          <div className="font-medium text-[#30343B]">{s.fullName}</div>
                          <div className="font-mono text-[11px] text-[#6C7380]">NIS {s.nis}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#243B64]">Kelas {s.className} ({s.academicYear})</div>
                      <div className="text-[11px] text-[#6C7380]">{s.dormitory}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#30343B]">{s.parentName}</div>
                      <div className="font-mono text-[11px] text-[#6C7380]">{s.parentWhatsapp}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#243B64]">
                      {s.totalOrders || 0}x
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <div className="font-medium text-[#30343B]">{formatRupiah(s.totalPaid || 0)}</div>
                      {(s.unpaidBalance || 0) > 0 && (
                        <div className="text-[11px] text-[#992B2B]">
                          Piutang {formatRupiah(s.unpaidBalance || 0)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-medium ${
                          s.isActive
                            ? 'bg-[#E8EEF6] text-[#1D3052] border-[#C2D3EA]'
                            : 'bg-[#F2F3F5] text-[#6C7380] border-[#D2D6DC]'
                        }`}
                      >
                        {s.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(s)}
                          className="p-1.5 rounded-lg border border-[#E5DEC9] text-[#243B64] hover:bg-[#F3F6FA]"
                          title="Detail & Riwayat"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {role === 'ADMIN' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              className="p-1.5 rounded-lg border border-[#E5DEC9] text-[#8D703B] hover:bg-[#FAF8F3]"
                              title="Edit Data Siswa"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeactivateTarget(s)}
                              className="p-1.5 rounded-lg border border-[#ECC4C4] text-[#992B2B] hover:bg-[#FBECEC]"
                              title={s.isActive ? 'Nonaktifkan Pelanggan' : 'Aktifkan Pelanggan'}
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Siswa — ${editing.fullName}` : 'Tambah Pelanggan Siswa Baru'}
        subtitle="Jika siswa berpindah kelas, riwayat transaksi kelas sebelumnya tetap tersimpan utuh"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleFormSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">NIS</label>
              <input
                type="text"
                required
                value={nis}
                onChange={(e) => setNis(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Tahun Ajaran</label>
              <input
                type="text"
                required
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nama Lengkap Siswa</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Kelas</label>
              <select
                required
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Asrama / Lokasi</label>
              <input
                type="text"
                value={dormitory}
                onChange={(e) => setDormitory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Nama Orang Tua / Wali</label>
              <input
                type="text"
                required
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">No. WhatsApp Orang Tua</label>
              <input
                type="text"
                required
                value={parentWhatsapp}
                onChange={(e) => setParentWhatsapp(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
            >
              {busy ? 'Menyimpan...' : 'Simpan Data Siswa'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CSV Bulk Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Data Siswa via CSV"
        subtitle="Format kolom: nis,fullName,className,parentName,parentWhatsapp,dormitory"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleImportCsv} className="space-y-4 text-xs">
          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 font-mono text-xs rounded-lg border border-[#DCD5C7] bg-[#FAF8F3]"
          />
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
            >
              {busy ? 'Mengimpor...' : 'Proses Impor CSV'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Detail & Multi-Class History Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData ? `Profil Pelanggan — ${detailData.student.fullName}` : ''}
        subtitle={
          detailData
            ? `NIS ${detailData.student.nis} · Kelas Saat Ini ${detailData.student.className} · Wali: ${detailData.student.parentName}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {detailData && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#EAE2D3]">
                <div className="text-[#6C7380]">Total Penggunaan</div>
                <div className="font-heading text-lg font-semibold text-[#243B64] mt-1 tabular-nums">
                  {detailData.student.totalOrders} Transaksi
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#EAE2D3]">
                <div className="text-[#6C7380]">Total Pembayaran</div>
                <div className="font-heading text-lg font-semibold text-[#243B64] mt-1 tabular-nums">
                  {formatRupiah(detailData.student.totalPaid || 0)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#EAE2D3]">
                <div className="text-[#6C7380]">Tagihan Belum Lunas</div>
                <div className="font-heading text-lg font-semibold text-[#992B2B] mt-1 tabular-nums">
                  {formatRupiah(detailData.student.unpaidBalance || 0)}
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-heading font-semibold text-[#243B64] mb-2">
                Riwayat Transaksi (Termasuk Histori Kelas Sebelumnya)
              </h4>
              {detailData.orders.length === 0 ? (
                <p className="text-[#6C7380] py-4">Belum ada riwayat transaksi untuk siswa ini.</p>
              ) : (
                <div className="border border-[#EAE2D3] rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                        <th className="py-2.5 px-3 text-left">No. Pesanan</th>
                        <th className="py-2.5 px-3 text-left">Tanggal</th>
                        <th className="py-2.5 px-3 text-left">Kelas Saat Transaksi</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                        <th className="py-2.5 px-3 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F3F5]">
                      {detailData.orders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 px-3 font-mono font-medium text-[#243B64]">{o.orderNumber}</td>
                          <td className="py-2.5 px-3 font-mono text-[#6C7380]">{formatDate(o.createdAt)}</td>
                          <td className="py-2.5 px-3 text-[#30343B]">
                            Kelas {o.classNameSnapshot} ({o.academicYearSnapshot})
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                            {formatRupiah(o.totalAmount)}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <OrderStatusBadge code={o.statusCode} label={o.statusLabel} />
                              <PaymentStatusBadge status={o.paymentStatus} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deactivateTarget)}
        title={deactivateTarget?.isActive ? 'Nonaktifkan Pelanggan?' : 'Aktifkan Kembali Pelanggan?'}
        message={`Anda akan ${deactivateTarget?.isActive ? 'menonaktifkan' : 'mengaktifkan kembali'} pelanggan ${deactivateTarget?.fullName}. Seluruh histori transaksi tetap aman di database.`}
        confirmLabel={deactivateTarget?.isActive ? 'Nonaktifkan' : 'Aktifkan'}
        danger={deactivateTarget?.isActive}
        loading={busy}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
      />
    </div>
  );
}
