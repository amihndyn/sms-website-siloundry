import React, { useState } from 'react';
import { ArrowRight, Lock, Mail, ShieldCheck, Shirt, Users, Wallet } from 'lucide-react';
import type { AuthUser, RoleCode } from '../../types/simlaundry';
import { apiRequest, SCHOOL_EMBLEM_SRC, setSessionToken, STUDIO_EDITORIAL_SRC } from '../../lib/api';

const QUICK_ROLES: Array<{
  role: RoleCode;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    role: 'ADMIN',
    title: 'Administrator',
    subtitle: 'Akses penuh manajemen & analitik',
    icon: ShieldCheck,
  },
  {
    role: 'PETUGAS',
    title: 'Petugas Laundry',
    subtitle: 'Proses cucian, QR label & serah terima',
    icon: Shirt,
  },
  {
    role: 'KASIR',
    title: 'Administrasi / Kasir',
    subtitle: 'Pembayaran, verifikasi & laporan keuangan',
    icon: Wallet,
  },
  {
    role: 'ORANG_TUA',
    title: 'Orang Tua / Siswa',
    subtitle: 'Ibu Siti Aminah (2 Anak Terhubung)',
    icon: Users,
  },
];

export function LoginView({ onAuthenticated }: { onAuthenticated: (user: AuthUser) => void }) {
  const [email, setEmail] = useState('admin@sdislamalikhlas.sch.id');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [quickLoading, setQuickLoading] = useState<RoleCode | null>(null);
  const [error, setError] = useState('');
  const [heroError, setHeroError] = useState(false);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setSessionToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickRole(role: RoleCode) {
    setError('');
    setQuickLoading(role);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/quick-role', {
        method: 'POST',
        body: { role },
      });
      setSessionToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan peran tersebut.');
    } finally {
      setQuickLoading(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-5xl bg-white rounded-2xl border border-[#E5DEC9] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Editorial Institutional Panel */}
        <div className="lg:col-span-5 bg-[#243B64] text-white flex flex-col justify-between relative overflow-hidden">
          <div className="p-8 pb-6 relative z-10">
            <div className="flex items-center gap-3.5">
              <img
                src={SCHOOL_EMBLEM_SRC}
                alt="Emblem SD Islam Al Ikhlas"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-xl object-cover border border-[#C6A66B]/40 bg-white"
              />
              <div>
                <h1 className="font-heading text-lg font-semibold tracking-tight text-white">
                  SIM-LAUNDRY
                </h1>
                <p className="text-xs text-[#DFC99B]">SD Islam Al Ikhlas</p>
              </div>
            </div>

            <div className="mt-8">
              <h2 className="font-heading text-2xl font-semibold leading-snug text-white [text-wrap:balance]">
                Sistem Informasi Manajemen Laundry Siswa & Santri
              </h2>
              <p className="mt-3 text-sm text-[#D6E0F0] leading-relaxed">
                Pencatatan penerimaan pakaian, pelabelan QR Code anti-tertukar, pemantauan tahapan cucian secara real-time, serta transparansi tagihan bagi orang tua.
              </p>
            </div>
          </div>

          <div className="relative h-56 lg:h-64 w-full mt-4 overflow-hidden">
            {!heroError ? (
              <>
                <img
                  src={STUDIO_EDITORIAL_SRC}
                  alt="Ruang Laundry Terorganisir SD Islam Al Ikhlas"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroError(true)}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#162540]/90 via-[#243B64]/35 to-transparent" />
              </>
            ) : (
              <div className="w-full h-full bg-[#1D3052]" />
            )}
            <div className="absolute bottom-5 left-8 right-8 text-xs text-[#EAE0CA] flex items-center justify-between">
              <span>Unit Operasional Laundry Sekolah</span>
              <span className="font-mono text-[#C6A66B]">Tahun Ajaran 2026/2027</span>
            </div>
          </div>
        </div>

        {/* Right Sign-In & Role Selection Panel */}
        <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-center">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-[#243B64]">Masuk ke Sistem</h2>
            <p className="text-sm text-[#6C7380] mt-1">
              Gunakan akun sekolah Anda atau pilih peran di bawah untuk pengujian end-to-end.
            </p>
          </div>

          {error && (
            <div className="mt-5 px-4 py-3 rounded-lg bg-[#FBECEC] border border-[#ECC4C4] text-xs text-[#992B2B]">
              {error}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1.5">Email Akun</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6C7380] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@sdislamalikhlas.sch.id"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] text-[#30343B] focus:outline-none focus:border-[#243B64] focus:bg-white transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1.5">Kata Sandi</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6C7380] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi akun"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#DCD5C7] bg-[#FAF8F3] text-[#30343B] focus:outline-none focus:border-[#243B64] focus:bg-white transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#243B64] hover:bg-[#1D3052] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <span>{loading ? 'Memverifikasi...' : 'Masuk dengan Email'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-[#EFEAE0]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-[#243B64]">Akses Cepat Peran (RBAC)</span>
              <span className="text-[11px] text-[#6C7380]">Sesi terverifikasi server</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_ROLES.map((item) => {
                const Icon = item.icon;
                const isBusy = quickLoading === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    disabled={quickLoading !== null}
                    onClick={() => handleQuickRole(item.role)}
                    className="flex items-start gap-3 p-3 rounded-xl border border-[#E5DEC9] bg-[#FAF8F3] hover:bg-[#F3F6FA] hover:border-[#243B64] text-left transition-colors disabled:opacity-60"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white border border-[#E5DEC9] flex items-center justify-center shrink-0 text-[#243B64]">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#243B64] truncate">
                        {isBusy ? 'Membuka...' : item.title}
                      </div>
                      <div className="text-[11px] text-[#6C7380] leading-snug mt-0.5">{item.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
