import React, { useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import type {
  LaundryServiceRecord,
  PricingMethod,
  ServiceCategory,
} from '../../types/simlaundry';
import { apiRequest, formatDate, formatRupiah } from '../../lib/api';
import { Modal } from '../ui/Common';

export function ServicesView({
  services,
  onUpdated,
  onNotify,
}: {
  services: LaundryServiceRecord[];
  onUpdated: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ServiceCategory>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LaundryServiceRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('KILOAN');
  const [pricingMethod, setPricingMethod] = useState<PricingMethod>('PER_KG');
  const [unitPrice, setUnitPrice] = useState(8000);
  const [minWeightKg, setMinWeightKg] = useState(2);
  const [estimatedHours, setEstimatedHours] = useState(48);
  const [surchargeAmount, setSurchargeAmount] = useState(0);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const filtered = services.filter((s) => categoryFilter === 'ALL' || s.category === categoryFilter);

  function openAdd() {
    setEditing(null);
    setCode('');
    setName('');
    setCategory('KILOAN');
    setPricingMethod('PER_KG');
    setUnitPrice(8000);
    setMinWeightKg(2);
    setEstimatedHours(48);
    setSurchargeAmount(0);
    setDescription('');
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(svc: LaundryServiceRecord) {
    setEditing(svc);
    setCode(svc.code);
    setName(svc.name);
    setCategory(svc.category);
    setPricingMethod(svc.pricingMethod);
    setUnitPrice(svc.unitPrice);
    setMinWeightKg(svc.minWeightKg);
    setEstimatedHours(svc.estimatedHours);
    setSurchargeAmount(svc.surchargeAmount);
    setDescription(svc.description);
    setIsActive(svc.isActive);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        code,
        name,
        category,
        pricingMethod,
        unitPrice,
        minWeightKg: pricingMethod === 'PER_KG' ? minWeightKg : 0,
        estimatedHours,
        surchargeAmount,
        description,
        isActive,
      };
      if (editing) {
        await apiRequest(`/services/${editing.id}`, { method: 'PUT', body: payload });
        onNotify('success', `Layanan ${name} diperbarui. Harga transaksi lama tetap terjaga.`);
      } else {
        await apiRequest('/services', { method: 'POST', body: payload });
        onNotify('success', `Layanan baru ${name} berhasil ditambahkan.`);
      }
      setModalOpen(false);
      onUpdated();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan layanan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-[#EAE2D3] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'KILOAN', 'SATUAN', 'KHUSUS'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#243B64] text-white'
                  : 'bg-[#FAF8F3] text-[#4B515C] hover:bg-[#EFEAE0]'
              }`}
            >
              {cat === 'ALL' ? 'Semua Kategori' : cat === 'KILOAN' ? 'Laundry Kiloan' : cat === 'SATUAN' ? 'Laundry Satuan' : 'Layanan Khusus'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#243B64] text-white text-xs font-medium hover:bg-[#1D3052]"
        >
          <Plus className="w-4 h-4" />
          Tambah Layanan
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((svc) => (
          <div
            key={svc.id}
            className={`bg-white rounded-xl border p-5 flex flex-col justify-between gap-4 ${
              svc.isActive ? 'border-[#EAE2D3]' : 'border-[#D8D8D8] opacity-75'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-[#8D703B]">
                    {svc.code} · {svc.category}
                  </div>
                  <h4 className="font-heading text-base font-semibold text-[#243B64] mt-0.5">{svc.name}</h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                    svc.isActive
                      ? 'bg-[#E8EEF6] text-[#1D3052] border-[#C2D3EA]'
                      : 'bg-[#F2F3F5] text-[#6C7380] border-[#D2D6DC]'
                  }`}
                >
                  {svc.isActive ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>

              <p className="text-xs text-[#6C7380] mt-2 leading-relaxed">{svc.description}</p>

              <div className="mt-4 pt-3 border-t border-[#F2F3F5] grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-[11px] text-[#6C7380]">Tarif Utama</div>
                  <div className="font-mono font-semibold text-[#243B64] text-sm tabular-nums">
                    {formatRupiah(svc.unitPrice)} / {svc.pricingMethod === 'PER_KG' ? 'kg' : 'item'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6C7380]">Estimasi Selesai</div>
                  <div className="font-mono font-medium text-[#30343B]">{svc.estimatedHours} jam</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6C7380]">Minimum Berat</div>
                  <div className="font-mono text-[#30343B]">
                    {svc.pricingMethod === 'PER_KG' ? `${svc.minWeightKg} kg` : 'Per satuan'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6C7380]">Biaya Tambahan</div>
                  <div className="font-mono text-[#30343B]">{formatRupiah(svc.surchargeAmount)}</div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[#F2F3F5] text-[11px] text-[#6C7380]">
              <span>
                Berlaku sejak {formatDate(svc.priceHistory[0]?.effectiveFrom)}
              </span>
              <button
                type="button"
                onClick={() => openEdit(svc)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#243B64] text-[#243B64] font-medium hover:bg-[#F3F6FA]"
              >
                <Edit2 className="w-3 h-3" />
                Atur Tarif
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Atur Layanan — ${editing.name}` : 'Tambah Layanan Laundry Baru'}
        subtitle="Perubahan tarif hanya berlaku untuk pesanan baru dan tidak mengubah transaksi historis"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Kode Layanan</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="KL-CKS"
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ServiceCategory)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
              >
                <option value="KILOAN">Laundry Kiloan</option>
                <option value="SATUAN">Laundry Satuan</option>
                <option value="KHUSUS">Layanan Khusus</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Nama Layanan</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Metode Perhitungan</label>
              <select
                value={pricingMethod}
                onChange={(e) => setPricingMethod(e.target.value as PricingMethod)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7] bg-white"
              >
                <option value="PER_KG">Berdasarkan Berat (Kg)</option>
                <option value="PER_ITEM">Berdasarkan Jumlah Item (Satuan)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">
                Harga per {pricingMethod === 'PER_KG' ? 'Kilogram' : 'Item'} (Rp)
              </label>
              <input
                type="number"
                required
                min="500"
                step="500"
                value={unitPrice}
                onChange={(e) => setUnitPrice(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Min. Berat (kg)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                disabled={pricingMethod === 'PER_ITEM'}
                value={pricingMethod === 'PER_KG' ? minWeightKg : 0}
                onChange={(e) => setMinWeightKg(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7] disabled:bg-[#F2F3F5]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Estimasi (Jam)</label>
              <input
                type="number"
                min="1"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#243B64] mb-1">Biaya Tambahan</label>
              <input
                type="number"
                min="0"
                step="500"
                value={surchargeAmount}
                onChange={(e) => setSurchargeAmount(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono rounded-lg border border-[#DCD5C7]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#243B64] mb-1">Deskripsi Layanan</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DCD5C7]"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Layanan aktif dan tersedia untuk pemesanan</span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
            >
              {busy ? 'Menyimpan...' : 'Simpan Konfigurasi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
