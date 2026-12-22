import React, { useCallback, useEffect, useState } from 'react';
import { QrCode, Search } from 'lucide-react';
import type {
  AuditLogRecord,
  AuthUser,
  ClassRoom,
  ComplaintRecord,
  DashboardPayload,
  InventoryItemRecord,
  LaundryOrderRecord,
  LaundryServiceRecord,
  LaundryStatusConfig,
  NotificationRecord,
  PaymentRecord,
  SchoolSettingsRecord,
  StaffRecord,
  StudentRecord,
} from './types/simlaundry';
import { apiRequest, setSessionToken } from './lib/api';
import { LoginView } from './components/auth/LoginView';
import { AppShell, type NavSection } from './components/layout/AppShell';
import { DashboardView } from './components/views/DashboardView';
import { OrderDetailModal, OrdersView } from './components/views/OrdersView';
import { WorkflowView } from './components/views/WorkflowView';
import { FinanceView } from './components/views/FinanceView';
import { CustomersView } from './components/views/CustomersView';
import { ServicesView } from './components/views/ServicesView';
import {
  ComplaintsView,
  InventoryView,
  ReportsView,
  SettingsView,
  StaffView,
} from './components/views/OperationsExtrasView';
import { ParentPortalView } from './components/views/ParentPortalView';
import {
  Modal,
  PrintableLabelModal,
  PrintableReceiptModal,
  ToastContainer,
  type ToastItem,
} from './components/ui/Common';

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');

  // Shared domain data loaded from Express REST API
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [orders, setOrders] = useState<LaundryOrderRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [services, setServices] = useState<LaundryServiceRecord[]>([]);
  const [statuses, setStatuses] = useState<LaundryStatusConfig[]>([]);
  const [settings, setSettings] = useState<SchoolSettingsRecord | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [inventory, setInventory] = useState<InventoryItemRecord[]>([]);
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Global overlays
  const [detailOrder, setDetailOrder] = useState<LaundryOrderRecord | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<LaundryOrderRecord | null>(null);
  const [labelOrder, setLabelOrder] = useState<LaundryOrderRecord | null>(null);
  const [openCreateOrder, setOpenCreateOrder] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanInput, setScanInput] = useState('');
  const [scanError, setScanError] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadWorkspaceData = useCallback(async (currentUser: AuthUser) => {
    setLoading(true);
    try {
      const [settingsRes, servicesRes, ordersRes, studentsRes, classesRes, notifRes, complaintsRes] =
        await Promise.all([
          apiRequest<{ settings: SchoolSettingsRecord; statuses: LaundryStatusConfig[] }>('/settings'),
          apiRequest<LaundryServiceRecord[]>('/services'),
          apiRequest<LaundryOrderRecord[]>('/orders'),
          apiRequest<StudentRecord[]>('/students?includeInactive=true'),
          apiRequest<ClassRoom[]>('/classes'),
          apiRequest<NotificationRecord[]>('/notifications'),
          apiRequest<ComplaintRecord[]>('/complaints'),
        ]);

      setSettings(settingsRes.settings);
      setStatuses(settingsRes.statuses);
      setServices(servicesRes);
      setOrders(ordersRes);
      setStudents(studentsRes);
      setClasses(classesRes);
      setNotifications(notifRes);
      setComplaints(complaintsRes);

      if (currentUser.role !== 'ORANG_TUA') {
        const dash = await apiRequest<DashboardPayload>('/dashboard');
        setDashboard(dash);
      }
      if (currentUser.role === 'ADMIN' || currentUser.role === 'KASIR') {
        const pay = await apiRequest<PaymentRecord[]>('/payments');
        setPayments(pay);
      }
      if (currentUser.role === 'ADMIN' || currentUser.role === 'PETUGAS') {
        const inv = await apiRequest<InventoryItemRecord[]>('/inventory');
        setInventory(inv);
      }
      if (currentUser.role === 'ADMIN') {
        const [stf, logs] = await Promise.all([
          apiRequest<StaffRecord[]>('/staff'),
          apiRequest<AuditLogRecord[]>('/audit-logs'),
        ]);
        setStaff(stf);
        setAuditLogs(logs);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat data operasional.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (user) {
      void loadWorkspaceData(user);
    }
  }, [user, loadWorkspaceData]);

  function handleAuthenticated(authedUser: AuthUser) {
    setUser(authedUser);
    setActiveSection(authedUser.role === 'ORANG_TUA' ? 'portal' : 'dashboard');
    notify('success', `Selamat datang, ${authedUser.fullName} (${authedUser.roleName}).`);
  }

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setSessionToken(null);
    setUser(null);
    setDashboard(null);
    setOrders([]);
  }

  async function handleMarkNotifRead(id: string) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      // Ignore
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiRequest('/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // Ignore
    }
  }

  async function handleMarkLabelPrinted(orderId: string, labelId: string) {
    try {
      await apiRequest(`/orders/${orderId}/labels/${labelId}/print`, { method: 'POST' });
      if (user) void loadWorkspaceData(user);
    } catch {
      // Ignore
    }
  }

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!scanInput.trim()) return;
    setScanError('');
    try {
      const found = await apiRequest<LaundryOrderRecord>(`/orders/scan/${encodeURIComponent(scanInput.trim())}`);
      setScannerOpen(false);
      setScanInput('');
      setDetailOrder(found);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Kode QR tidak ditemukan.');
    }
  }

  if (!user) {
    return (
      <>
        <LoginView onAuthenticated={handleAuthenticated} />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  const refreshAll = () => {
    void loadWorkspaceData(user);
  };

  return (
    <>
      <AppShell
        user={user}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        inventoryEnabled={settings?.inventoryEnabled ?? true}
        notifications={notifications}
        onMarkRead={handleMarkNotifRead}
        onMarkAllRead={handleMarkAllRead}
        onOpenScanner={() => {
          setScanInput('');
          setScanError('');
          setScannerOpen(true);
        }}
        onLogout={handleLogout}
      >
        {activeSection === 'portal' && user.role === 'ORANG_TUA' && (
          <ParentPortalView
            user={user}
            childrenList={students}
            orders={orders}
            complaints={complaints}
            services={services}
            statuses={statuses}
            settings={settings}
            onUpdated={refreshAll}
            onOpenReceipt={setReceiptOrder}
            onNotify={notify}
          />
        )}

        {activeSection === 'dashboard' && user.role !== 'ORANG_TUA' && (
          <DashboardView
            data={dashboard}
            loading={loading && !dashboard}
            role={user.role}
            onRefresh={refreshAll}
            onOpenNewOrder={() => {
              setActiveSection('orders');
              setOpenCreateOrder(true);
            }}
            onSelectOrder={(id) => {
              const found = orders.find((o) => o.id === id);
              if (found) setDetailOrder(found);
            }}
          />
        )}

        {activeSection === 'orders' && user.role !== 'ORANG_TUA' && (
          <OrdersView
            user={user}
            orders={orders}
            students={students.filter((s) => s.isActive)}
            classes={classes}
            services={services}
            statuses={statuses}
            settings={settings}
            loading={loading && orders.length === 0}
            openCreateExternal={openCreateOrder}
            onClearOpenCreate={() => setOpenCreateOrder(false)}
            onOrderCreated={refreshAll}
            onSelectOrder={setDetailOrder}
            onOpenReceipt={setReceiptOrder}
            onOpenLabel={setLabelOrder}
            onNotify={notify}
          />
        )}

        {activeSection === 'workflow' && (user.role === 'ADMIN' || user.role === 'PETUGAS') && (
          <WorkflowView
            user={user}
            orders={orders}
            statuses={statuses}
            onUpdated={refreshAll}
            onOpenLabel={setLabelOrder}
            onNotify={notify}
          />
        )}

        {activeSection === 'finance' && (user.role === 'ADMIN' || user.role === 'KASIR') && (
          <FinanceView
            orders={orders}
            payments={payments}
            settings={settings}
            onUpdated={refreshAll}
            onOpenReceipt={setReceiptOrder}
            onNotify={notify}
          />
        )}

        {activeSection === 'customers' && (user.role === 'ADMIN' || user.role === 'KASIR') && (
          <CustomersView
            role={user.role}
            students={students}
            classes={classes}
            onUpdated={refreshAll}
            onNotify={notify}
          />
        )}

        {activeSection === 'services' && user.role === 'ADMIN' && (
          <ServicesView services={services} onUpdated={refreshAll} onNotify={notify} />
        )}

        {activeSection === 'complaints' && (user.role === 'ADMIN' || user.role === 'PETUGAS') && (
          <ComplaintsView complaints={complaints} onUpdated={refreshAll} onNotify={notify} />
        )}

        {activeSection === 'inventory' &&
          (user.role === 'ADMIN' || user.role === 'PETUGAS') &&
          (settings?.inventoryEnabled ?? true) && (
            <InventoryView role={user.role} items={inventory} onUpdated={refreshAll} onNotify={notify} />
          )}

        {activeSection === 'staff' && user.role === 'ADMIN' && (
          <StaffView staff={staff} auditLogs={auditLogs} onUpdated={refreshAll} onNotify={notify} />
        )}

        {activeSection === 'reports' && (user.role === 'ADMIN' || user.role === 'KASIR') && (
          <ReportsView classes={classes} services={services} statuses={statuses} onNotify={notify} />
        )}

        {activeSection === 'settings' && user.role === 'ADMIN' && (
          <SettingsView settings={settings} statuses={statuses} onUpdated={refreshAll} onNotify={notify} />
        )}
      </AppShell>

      {/* Global Order Detail, Receipt, Label & QR Scanner Modals */}
      <OrderDetailModal
        order={detailOrder}
        onClose={() => setDetailOrder(null)}
        onOpenReceipt={(o) => {
          setDetailOrder(null);
          setReceiptOrder(o);
        }}
        onOpenLabel={(o) => {
          setDetailOrder(null);
          setLabelOrder(o);
        }}
      />

      <PrintableReceiptModal
        order={receiptOrder}
        settings={settings}
        onClose={() => setReceiptOrder(null)}
      />

      <PrintableLabelModal
        order={labelOrder}
        onClose={() => setLabelOrder(null)}
        onMarkPrinted={handleMarkLabelPrinted}
      />

      <Modal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Pindai QR Code / Cari Kode Label"
        subtitle="Arahkan pemindai barcode/QR atau masukkan Nomor Pesanan / Kode Label Kantong"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleScanSubmit} className="space-y-4 text-xs">
          <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#EAE2D3] flex items-center gap-3 text-[#4B515C]">
            <QrCode className="w-8 h-8 text-[#243B64] shrink-0" />
            <span>
              Mendukung kode pesanan (<span className="font-mono">LD-2026-00001</span>) maupun kode label kantong/item (
              <span className="font-mono">LBL-LD-2026-00001-BAG</span>).
            </span>
          </div>

          {scanError && (
            <div className="p-3 rounded-lg bg-[#FBECEC] border border-[#ECC4C4] text-[#992B2B]">{scanError}</div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-[#6C7380] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              required
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="LD-2026-00001 atau LBL-LD-2026-00001-BAG"
              className="w-full pl-9 pr-3 py-2.5 font-mono rounded-lg border border-[#DCD5C7] focus:border-[#243B64] focus:outline-none"
            />
          </div>

          {orders.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#6C7380]">Contoh cepat untuk uji pindai:</div>
              <div className="flex flex-wrap gap-1.5">
                {orders.slice(0, 3).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setScanInput(o.labels[0]?.labelCode || o.orderNumber)}
                    className="px-2.5 py-1 rounded bg-[#F3F6FA] border border-[#D3DFEE] font-mono text-[11px] text-[#243B64] hover:bg-[#E8EEF6]"
                  >
                    {o.labels[0]?.labelCode || o.orderNumber}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setScannerOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#DCD5C7]"
            >
              Tutup
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#243B64] text-white font-medium hover:bg-[#1D3052]"
            >
              Temukan Pesanan
            </button>
          </div>
        </form>
      </Modal>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}

export default App;
