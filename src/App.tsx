import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  Boxes,
  FileBarChart2,
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  QrCode,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { ensureUserProfile, seedDemoData } from './lib/wmsService';
import type {
  Category,
  GitHubUser,
  InviteRecord,
  NavSection,
  NotificationRecord,
  Product,
  StockHistoryRecord,
  StockInRecord,
  StockOutRecord,
  Supplier,
  ToastMessage,
  UserProfile,
} from './types/wms';
import { LoginView } from './pages/LoginView';
import { DashboardView } from './pages/DashboardView';
import { ProductsView } from './pages/ProductsView';
import { StockInView } from './pages/StockInView';
import { StockOutView } from './pages/StockOutView';
import { ScannerView } from './pages/ScannerView';
import { AlertsView } from './pages/AlertsView';
import { HistoryView } from './pages/HistoryView';
import { ReportsView } from './pages/ReportsView';
import { UsersView } from './pages/UsersView';
import { GitHubSyncView } from './pages/GitHubSyncView';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: Array<'admin' | 'manager' | 'staff'>;
}> = [
  { id: 'dashboard', label: 'ภาพรวมคลังสินค้า', icon: LayoutDashboard },
  { id: 'products', label: 'จัดการสินค้า', icon: Package },
  { id: 'stock-in', label: 'รับสินค้าเข้า', icon: ArrowDownToLine },
  { id: 'stock-out', label: 'เบิกจ่ายสินค้า', icon: ArrowUpFromLine },
  { id: 'scanner', label: 'สแกน Barcode / QR', icon: QrCode },
  { id: 'alerts', label: 'แจ้งเตือนสต็อก', icon: Bell },
  { id: 'history', label: 'ประวัติสินค้า', icon: History },
  { id: 'reports', label: 'รายงานและส่งออก', icon: FileBarChart2, roles: ['admin', 'manager'] },
  { id: 'users', label: 'จัดการผู้ใช้งาน', icon: Users },
  { id: 'github', label: 'เชื่อมต่อ GitHub', icon: FolderGit2, roles: ['admin', 'manager'] },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState('');

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [preselectedProductId, setPreselectedProductId] = useState<string | undefined>(undefined);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [stockIns, setStockIns] = useState<StockInRecord[]>([]);
  const [stockOuts, setStockOuts] = useState<StockOutRecord[]>([]);
  const [history, setHistory] = useState<StockHistoryRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);

  const [isSeeding, setIsSeeding] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [ghToken, setGhToken] = useState<string | null>(null);
  const [ghUser, setGhUser] = useState<GitHubUser | null>(null);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, detail?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthError('');
      if (!fbUser) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await ensureUserProfile({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
        });
        setUserProfile(profile);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลบัญชีผู้ใช้ได้');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Real-time Firestore subscriptions (strictly gated on authReady + active profile)
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile || userProfile.status !== 'active') {
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), orderBy('sku', 'asc'), limit(300)),
        (snap) => {
          setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'products')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'categories'), orderBy('name', 'asc'), limit(100)),
        (snap) => {
          setCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'categories')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'suppliers'), orderBy('name', 'asc'), limit(100)),
        (snap) => {
          setSuppliers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'suppliers')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'stock_in'), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          setStockIns(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockInRecord, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'stock_in')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'stock_out'), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          setStockOuts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockOutRecord, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'stock_out')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'stock_history'), orderBy('createdAt', 'desc'), limit(300)),
        (snap) => {
          setHistory(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockHistoryRecord, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'stock_history')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), orderBy('updatedAt', 'desc'), limit(100)),
        (snap) => {
          setNotifications(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'notifications')
      )
    );

    if (userProfile.role === 'admin' || userProfile.role === 'manager') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), orderBy('displayName', 'asc'), limit(100)),
          (snap) => {
            setTeamUsers(snap.docs.map((d) => d.data() as UserProfile));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'users')
        )
      );
    }

    if (userProfile.role === 'admin') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(50)),
          (snap) => {
            setInvites(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InviteRecord, 'id'>) })));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'invites')
        )
      );
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, firebaseUser, userProfile]);

  const handleNavigate = (section: NavSection, productId?: string) => {
    setPreselectedProductId(productId);
    setActiveSection(section);
    setMobileNavOpen(false);
  };

  const handleSeedDemo = async () => {
    if (!userProfile) return;
    setIsSeeding(true);
    try {
      const seeded = await seedDemoData(userProfile);
      if (seeded) {
        pushToast('success', 'ติดตั้งข้อมูลตัวอย่าง 12 รายการสำเร็จ', 'พร้อมทดสอบทุกฟังก์ชันแล้ว');
      } else {
        pushToast('info', 'ข้อมูลตัวอย่างถูกติดตั้งไว้แล้ว');
      }
    } catch (err) {
      pushToast('error', 'ติดตั้งข้อมูลตัวอย่างไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const alertBadgeCount = useMemo(
    () => products.filter((p) => p.status === 'low' || p.status === 'out').length,
    [products]
  );

  const visibleNavItems = useMemo(() => {
    if (!userProfile) return NAV_ITEMS;
    return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(userProfile.role));
  }, [userProfile]);

  const currentNavTitle =
    NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'ภาพรวมคลังสินค้า';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#1D63DC] border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-sm font-medium text-slate-600">กำลังตรวจสอบสิทธิ์ผู้ใช้งาน...</div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return <LoginView />;
  }

  if (authError) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-red-600 mx-auto" />
          <div className="text-sm text-slate-700">{authError}</div>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 rounded-lg bg-[#0F2942] text-white text-sm cursor-pointer"
          >
            ออกจากระบบ
          </button>
        </div>
      </div>
    );
  }

  if (userProfile.status === 'disabled') {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            บัญชีผู้ใช้งานถูกระงับชั่วคราว
          </h2>
          <p className="text-sm text-slate-600">
            กรุณาติดต่อผู้ดูแลระบบ (Admin) เพื่อเปิดใช้งานบัญชี {userProfile.email}
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 rounded-lg bg-[#0F2942] text-white text-sm cursor-pointer"
          >
            ออกจากระบบ
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-[#F4F7FB] flex no-print">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#0B1E33] text-white shrink-0 border-r border-slate-800">
          <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
            <div className="w-9 h-9 rounded-lg bg-[#1D63DC] flex items-center justify-center shrink-0">
              <Boxes className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-base font-bold tracking-tight truncate">
              69319100018.Test
            </span>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#1D63DC] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'alerts' && alertBadgeCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded bg-amber-500 text-slate-950">
                      {alertBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 space-y-3">
            <div className="min-w-0">
              <div className="text-sm font-medium text-white truncate">{userProfile.displayName}</div>
              <div className="text-xs text-slate-400 truncate">
                {userProfile.role.toUpperCase()} · {userProfile.department}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออกจากระบบ
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/60"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-[#0B1E33] text-white flex flex-col z-10">
              <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#1D63DC] flex items-center justify-center">
                    <Boxes className="w-4 h-4 text-white" />
                  </div>
                  <span className="font-display text-base font-bold">69319100018.Test</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                        isActive
                          ? 'bg-[#1D63DC] text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'alerts' && alertBadgeCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded bg-amber-500 text-slate-950">
                          {alertBadgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-2 px-3 rounded-lg bg-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ออกจากระบบ
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Header */}
          <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                aria-label="เปิดเมนู"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="font-display text-lg font-semibold text-slate-900 truncate">
                {currentNavTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleNavigate('alerts')}
                title="แจ้งเตือนสต็อก"
                className="relative p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {alertBadgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[18px] h-[18px] rounded-full bg-red-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {alertBadgeCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('scanner')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <QrCode className="w-4 h-4" />
                <span className="hidden sm:inline">สแกนสินค้า</span>
              </button>
            </div>
          </header>

          {/* Viewport Content */}
          <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
            {activeSection === 'dashboard' && (
              <DashboardView
                user={userProfile}
                products={products}
                categories={categories}
                stockIns={stockIns}
                stockOuts={stockOuts}
                history={history}
                notifications={notifications}
                isSeeding={isSeeding}
                onSeedDemo={handleSeedDemo}
                onNavigate={handleNavigate}
              />
            )}

            {activeSection === 'products' && (
              <ProductsView
                user={userProfile}
                products={products}
                categories={categories}
                suppliers={suppliers}
                onToast={pushToast}
              />
            )}

            {activeSection === 'stock-in' && (
              <StockInView
                user={userProfile}
                products={products}
                stockIns={stockIns}
                preselectedProductId={preselectedProductId}
                onNavigate={handleNavigate}
                onToast={pushToast}
              />
            )}

            {activeSection === 'stock-out' && (
              <StockOutView
                user={userProfile}
                products={products}
                stockOuts={stockOuts}
                preselectedProductId={preselectedProductId}
                onNavigate={handleNavigate}
                onToast={pushToast}
              />
            )}

            {activeSection === 'scanner' && (
              <ScannerView
                user={userProfile}
                products={products}
                onNavigate={handleNavigate}
                onToast={pushToast}
              />
            )}

            {activeSection === 'alerts' && (
              <AlertsView
                products={products}
                notifications={notifications}
                onNavigate={handleNavigate}
                onToast={pushToast}
              />
            )}

            {activeSection === 'history' && <HistoryView history={history} />}

            {activeSection === 'reports' &&
              (userProfile.role === 'admin' || userProfile.role === 'manager' ? (
                <ReportsView
                  products={products}
                  stockIns={stockIns}
                  stockOuts={stockOuts}
                  history={history}
                  onToast={pushToast}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
                  หน้ารายงานสงวนสิทธิ์สำหรับ Admin และ Manager เท่านั้น
                </div>
              ))}

            {activeSection === 'users' && (
              <UsersView
                currentUser={userProfile}
                users={teamUsers}
                invites={invites}
                onToast={pushToast}
              />
            )}

            {activeSection === 'github' &&
              (userProfile.role === 'admin' || userProfile.role === 'manager' ? (
                <GitHubSyncView
                  products={products}
                  categories={categories}
                  history={history}
                  ghToken={ghToken}
                  ghUser={ghUser}
                  onSetGitHubSession={(token, ghProfile) => {
                    setGhToken(token);
                    setGhUser(ghProfile);
                  }}
                  onToast={pushToast}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
                  การเชื่อมต่อ GitHub สงวนสิทธิ์สำหรับ Admin และ Manager เท่านั้น
                </div>
              ))}
          </main>
        </div>
      </div>

      {/* Print Area for PDF Reports */}
      <div id="wms-print-root" className="hidden print:block" />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full px-4 sm:px-0 no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`p-3.5 rounded-xl border shadow-lg bg-white text-sm flex items-start justify-between gap-3 ${
                t.type === 'success'
                  ? 'border-emerald-200'
                  : t.type === 'error'
                  ? 'border-red-200'
                  : 'border-blue-200'
              }`}
            >
              <div>
                <div
                  className={`font-semibold ${
                    t.type === 'success'
                      ? 'text-emerald-700'
                      : t.type === 'error'
                      ? 'text-red-700'
                      : 'text-[#1D63DC]'
                  }`}
                >
                  {t.title}
                </div>
                {t.detail && <div className="text-xs text-slate-600 mt-0.5">{t.detail}</div>}
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
