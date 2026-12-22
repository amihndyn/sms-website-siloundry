import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ClipboardList,
  Clock,
  CreditCard,
  PackageCheck,
  Plus,
  RefreshCw,
  Shirt,
  Wallet,
} from 'lucide-react';
import type { DashboardPayload, RoleCode } from '../../types/simlaundry';
import { formatDateTime, formatRupiah } from '../../lib/api';
import { OrderStatusBadge, PaymentStatusBadge, SkeletonTable } from '../ui/Common';

// Institutional chart palette (ZERO green!)
const CHART_COLORS = ['#243B64', '#C6A66B', '#3E5F96', '#8D703B', '#5A6B8C', '#935B1A', '#992B2B'];

export function DashboardView({
  data,
  loading,
  role,
  onRefresh,
  onOpenNewOrder,
  onSelectOrder,
}: {
  data: DashboardPayload | null;
  loading: boolean;
  role: RoleCode;
  onRefresh: () => void;
  onOpenNewOrder: () => void;
  onSelectOrder: (orderId: string) => void;
}) {
  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-xl bg-white border border-[#E5DEC9] animate-pulse" />
          ))}
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  const kpis = [
    { label: 'Total Pesanan Hari Ini', value: String(data.kpis.ordersToday), sub: 'Transaksi masuk hari ini', icon: ClipboardList },
    { label: 'Pesanan Baru', value: String(data.kpis.newOrders), sub: 'Menunggu penerimaan', icon: Clock },
    { label: 'Sedang Diproses', value: String(data.kpis.inProgressOrders), sub: 'Cuci, kering, setrika, kemas', icon: Shirt },
    { label: 'Siap Diambil', value: String(data.kpis.readyForPickup), sub: 'Menunggu serah terima', icon: PackageCheck },
    { label: 'Pesanan Selesai', value: String(data.kpis.completedOrders), sub: 'Telah diterima pelanggan', icon: PackageCheck },
    { label: 'Belum Dibayar', value: String(data.kpis.unpaidOrders), sub: `Piutang ${formatRupiah(data.kpis.totalReceivables)}`, icon: CreditCard, highlight: data.kpis.unpaidOrders > 0 },
    { label: 'Pendapatan Hari Ini', value: formatRupiah(data.kpis.revenueToday), sub: 'Pembayaran terverifikasi', icon: Wallet },
  ];

  return (
    <div className="space-y-6">
      {/* Header action strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-xl font-semibold text-[#243B64]">Ringkasan Operasional Laundry</h2>
          <p className="text-xs text-[#6C7380] mt-0.5">
            Data aktual pesanan, proses pengerjaan, dan keuangan Unit Laundry SD Islam Al Ikhlas.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#DCD5C7] bg-white hover:bg-[#FAF8F3] text-xs font-medium text-[#30343B] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Muat Ulang
          </button>
          {(role === 'ADMIN' || role === 'PETUGAS' || role === 'KASIR') && (
            <button
              type="button"
              onClick={onOpenNewOrder}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#243B64] hover:bg-[#1D3052] text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Buat Pesanan Baru
            </button>
          )}
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((card, idx) => {
          const Icon = card.icon;
          const isWide = idx === 6;
          return (
            <div
              key={card.label}
              className={`bg-white rounded-xl border p-5 flex items-start justify-between gap-3 ${
                card.highlight ? 'border-[#DFC99B]' : 'border-[#EAE2D3]'
              } ${isWide ? 'sm:col-span-2 lg:col-span-2' : ''}`}
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#6C7380]">{card.label}</div>
                <div className="mt-2 font-heading text-2xl font-semibold text-[#243B64] tabular-nums">
                  {card.value}
                </div>
                <div className="mt-1 text-[11px] text-[#6C7380] truncate">{card.sub}</div>
              </div>
              <div className="w-10 h-10 rounded-lg bg-[#FAF8F3] border border-[#EFEAE0] flex items-center justify-center shrink-0 text-[#8D703B]">
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1: Daily Orders & Monthly Revenue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-5">
          <div className="mb-4">
            <h3 className="font-heading text-sm font-semibold text-[#243B64]">Pesanan & Omzet Harian (7 Hari Terakhir)</h3>
            <p className="text-xs text-[#6C7380]">Volume transaksi laundry masuk harian</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.dailyOrders}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6C7380' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6C7380' }} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) =>
                    name === 'revenue' ? formatRupiah(Number(value)) : `${value} pesanan`
                  }
                />
                <Bar dataKey="orders" name="Jumlah Pesanan" fill="#243B64" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#EAE2D3] p-5">
          <div className="mb-4">
            <h3 className="font-heading text-sm font-semibold text-[#243B64]">Pendapatan & Tren Pelanggan Bulanan</h3>
            <p className="text-xs text-[#6C7380]">Omzet transaksi dan jumlah siswa aktif per bulan</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.charts.monthlyOrders}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#6C7380' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6C7380' }} />
                <Tooltip formatter={(val: unknown) => formatRupiah(Number(val))} />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  name="Omzet Bulanan"
                  stroke="#C6A66B"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#243B64' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Status Distribution, Top Services, Transactions per Class */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-[#EAE2D3] p-5">
          <h3 className="font-heading text-sm font-semibold text-[#243B64] mb-1">Pesanan Berdasarkan Status</h3>
          <p className="text-xs text-[#6C7380] mb-4">Sebaran tahap pengerjaan saat ini</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.ordersByStatus}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {data.charts.ordersByStatus.map((entry, idx) => (
                    <Cell key={entry.status} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1.5">
            {data.charts.ordersByStatus.slice(0, 5).map((item, idx) => (
              <div key={item.status} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-[#4B515C] truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate">{item.status}</span>
                </span>
                <span className="font-mono font-semibold text-[#243B64] tabular-nums">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#EAE2D3] p-5">
          <h3 className="font-heading text-sm font-semibold text-[#243B64] mb-1">Layanan Paling Banyak Digunakan</h3>
          <p className="text-xs text-[#6C7380] mb-4">Frekuensi & kontribusi omzet layanan</p>
          <div className="space-y-3">
            {data.charts.topServices.map((svc) => {
              const maxCount = data.charts.topServices[0]?.count || 1;
              const pct = Math.round((svc.count / maxCount) * 100);
              return (
                <div key={svc.name}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#30343B] truncate pr-2">{svc.name}</span>
                    <span className="font-mono text-[#6C7380] tabular-nums shrink-0">
                      {svc.count}x · {formatRupiah(svc.revenue)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F2F3F5] overflow-hidden">
                    <div className="h-full rounded-full bg-[#243B64]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#EAE2D3] p-5">
          <h3 className="font-heading text-sm font-semibold text-[#243B64] mb-1">Transaksi per Kelas</h3>
          <p className="text-xs text-[#6C7380] mb-4">Aktivitas laundry berdasarkan kelas siswa</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.transactionsByClass} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#6C7380' }} />
                <YAxis type="category" dataKey="className" width={62} tick={{ fontSize: 11, fill: '#30343B' }} />
                <Tooltip />
                <Bar dataKey="orders" name="Jumlah Transaksi" fill="#C6A66B" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="bg-white rounded-xl border border-[#EAE2D3] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEAE0] flex items-center justify-between">
          <div>
            <h3 className="font-heading text-sm font-semibold text-[#243B64]">Aktivitas Pesanan Terbaru</h3>
            <p className="text-xs text-[#6C7380]">Klik baris transaksi untuk melihat detail pesanan, QR label, dan histori proses</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#FAF8F3] border-b border-[#EFEAE0] text-[#6C7380]">
                <th className="py-3 px-4 text-left font-medium">No. Pesanan</th>
                <th className="py-3 px-4 text-left font-medium">Siswa & Kelas</th>
                <th className="py-3 px-4 text-left font-medium">Jenis Layanan</th>
                <th className="py-3 px-4 text-right font-medium">Berat / Item</th>
                <th className="py-3 px-4 text-right font-medium">Total Biaya</th>
                <th className="py-3 px-4 text-left font-medium">Status Proses</th>
                <th className="py-3 px-4 text-left font-medium">Pembayaran</th>
                <th className="py-3 px-4 text-right font-medium">Waktu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F3F5]">
              {data.recentActivity.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onSelectOrder(row.id)}
                  className="hover:bg-[#FAF8F3] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 font-mono font-semibold text-[#243B64] whitespace-nowrap">
                    {row.orderNumber}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#30343B]">{row.studentName}</div>
                    <div className="text-[11px] text-[#6C7380]">Kelas {row.className}</div>
                  </td>
                  <td className="py-3 px-4 text-[#4B515C] max-w-[220px] truncate">{row.serviceSummary}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#30343B] whitespace-nowrap">
                    {row.weightKg > 0 ? `${row.weightKg} kg · ` : ''}
                    {row.itemCount} pcs
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#243B64] whitespace-nowrap">
                    {formatRupiah(row.totalAmount)}
                  </td>
                  <td className="py-3 px-4">
                    <OrderStatusBadge code={row.statusCode} label={row.statusLabel} />
                  </td>
                  <td className="py-3 px-4">
                    <PaymentStatusBadge status={row.paymentStatus} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[11px] text-[#6C7380] whitespace-nowrap">
                    {formatDateTime(row.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
