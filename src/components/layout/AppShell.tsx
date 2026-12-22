import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  PackageCheck,
  QrCode,
  Settings,
  Shirt,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser, NotificationRecord, RoleCode } from '../../types/simlaundry';
import { formatDateTime, SCHOOL_EMBLEM_SRC } from '../../lib/api';

export type NavSection =
  | 'dashboard'
  | 'orders'
  | 'workflow'
  | 'finance'
  | 'customers'
  | 'services'
  | 'complaints'
  | 'inventory'
  | 'staff'
  | 'reports'
  | 'settings'
  | 'portal';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: RoleCode[];
  requiresInventory?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'portal', label: 'Portal Orang Tua', icon: LayoutDashboard, roles: ['ORANG_TUA'] },
  { id: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard, roles: ['ADMIN', 'PETUGAS', 'KASIR'] },
  { id: 'orders', label: 'Pesanan & Label QR', icon: ClipboardList, roles: ['ADMIN', 'PETUGAS', 'KASIR'] },
  { id: 'workflow', label: 'Proses & Penyerahan', icon: PackageCheck, roles: ['ADMIN', 'PETUGAS'] },
  { id: 'finance', label: 'Pembayaran & Nota', icon: CreditCard, roles: ['ADMIN', 'KASIR'] },
  { id: 'customers', label: 'Data Siswa & Wali', icon: Users, roles: ['ADMIN', 'KASIR'] },
  { id: 'services', label: 'Layanan & Tarif', icon: Shirt, roles: ['ADMIN'] },
  { id: 'complaints', label: 'Pengaduan Pelanggan', icon: MessageSquareWarning, roles: ['ADMIN', 'PETUGAS'] },
  { id: 'inventory', label: 'Inventaris Laundry', icon: Boxes, roles: ['ADMIN', 'PETUGAS'], requiresInventory: true },
  { id: 'staff', label: 'Petugas & Audit Log', icon: UserCog, roles: ['ADMIN'] },
  { id: 'reports', label: 'Laporan & Analitik', icon: BarChart3, roles: ['ADMIN', 'KASIR'] },
  { id: 'settings', label: 'Pengaturan Sistem', icon: Settings, roles: ['ADMIN'] },
];

export function AppShell({
  user,
  activeSection,
  onSelectSection,
  inventoryEnabled,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onOpenScanner,
  onLogout,
  children,
}: {
  user: AuthUser;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  inventoryEnabled: boolean;
  notifications: NotificationRecord[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenScanner: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter(
    (item) => item.roles.includes(user.role) && (!item.requiresInventory || inventoryEnabled)
  );
  const activeItem = visibleNav.find((n) => n.id === activeSection) || visibleNav[0];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#243B64] text-white select-none">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#334E7E]">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={SCHOOL_EMBLEM_SRC}
            alt="Logo SD Islam Al Ikhlas"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover shrink-0 bg-white border border-[#C6A66B]/40"
          />
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-heading text-sm font-semibold tracking-tight text-white truncate">
                SIM-LAUNDRY
              </div>
              <div className="text-[11px] text-[#DFC99B] truncate">SD Islam Al Ikhlas</div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-[#C9D5E8] hover:bg-[#1D3052] hover:text-white transition-colors"
          aria-label={collapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeSection;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileOpen(false);
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#C6A66B] text-[#162540]'
                  : 'text-[#DCE4F2] hover:bg-[#1D3052] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#334E7E]">
        {!collapsed && (
          <div className="px-2.5 py-2 mb-2 rounded-lg bg-[#1D3052]">
            <div className="text-xs font-medium text-white truncate">{user.fullName}</div>
            <div className="text-[11px] text-[#DFC99B] truncate">{user.roleName}</div>
          </div>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center lg:justify-start gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#DCE4F2] hover:bg-[#1D3052] hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Keluar Akun</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#30343B] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-64 h-full shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-[#162540]/50"
            aria-label="Tutup menu"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E5DEC9] px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#243B64] hover:bg-[#F2F3F5]"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] text-[#6C7380] truncate">
                SIM-LAUNDRY <span aria-hidden="true">/</span> {activeItem?.label}
              </div>
              <h1 className="font-heading text-base lg:text-lg font-semibold text-[#243B64] truncate">
                {activeItem?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user.role !== 'ORANG_TUA' && (
              <button
                type="button"
                onClick={onOpenScanner}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#243B64] text-[#243B64] hover:bg-[#F3F6FA] text-xs font-medium transition-colors whitespace-nowrap"
              >
                <QrCode className="w-4 h-4" />
                <span className="hidden sm:inline">Pindai QR</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg border border-[#E5DEC9] text-[#243B64] hover:bg-[#FAF8F3] transition-colors"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C6A66B] text-[#162540] font-mono text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl border border-[#E5DEC9] shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#EFEAE0] flex items-center justify-between">
                    <span className="font-heading text-xs font-semibold text-[#243B64]">
                      Notifikasi ({unreadCount} belum dibaca)
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="text-[11px] font-medium text-[#8D703B] hover:underline"
                        >
                          Tandai semua
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[#6C7380] hover:text-[#30343B]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F2F3F5]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#6C7380]">
                        Belum ada notifikasi aktivitas.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#FAF8F3] transition-colors ${
                            n.isRead ? 'bg-white' : 'bg-[#F3F6FA]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#243B64] truncate">{n.title}</span>
                            {!n.isRead && (
                              <span className="text-[10px] font-medium text-[#8D703B] shrink-0">Baru</span>
                            )}
                          </div>
                          <p className="text-xs text-[#4B515C] mt-1 leading-relaxed">{n.message}</p>
                          <div className="text-[10px] text-[#6C7380] mt-1.5 font-mono">
                            {formatDateTime(n.createdAt)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-[#E5DEC9]">
              <div className="w-8 h-8 rounded-full bg-[#243B64] text-[#DFC99B] text-xs font-heading font-semibold flex items-center justify-center">
                {user.fullName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase()}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-medium text-[#30343B] max-w-[140px] truncate">{user.fullName}</div>
                <div className="text-[11px] text-[#6C7380]">{user.roleName}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
