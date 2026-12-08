import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Database,
  PackageCheck,
  PackageX,
  TrendingUp,
} from 'lucide-react';
import type {
  Category,
  NavSection,
  NotificationRecord,
  Product,
  StockHistoryRecord,
  StockInRecord,
  StockOutRecord,
  UserProfile,
} from '../types/wms';
import { formatThaiDateTime, toDateObject } from '../lib/wmsService';

interface DashboardViewProps {
  user: UserProfile;
  products: Product[];
  categories: Category[];
  stockIns: StockInRecord[];
  stockOuts: StockOutRecord[];
  history: StockHistoryRecord[];
  notifications: NotificationRecord[];
  isSeeding: boolean;
  onSeedDemo: () => void;
  onNavigate: (section: NavSection, preselectProductId?: string) => void;
}

const CHART_COLORS = ['#1D63DC', '#0EA5E9', '#0F2942', '#16A34A', '#D97706', '#64748B'];

export function DashboardView({
  user,
  products,
  categories,
  stockIns,
  stockOuts,
  history,
  notifications,
  isSeeding,
  onSeedDemo,
  onNavigate,
}: DashboardViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const totalProducts = products.length;
    const totalUnits = products.reduce((sum, p) => sum + p.stockQty, 0);
    const totalValue = products.reduce((sum, p) => sum + p.stockQty * p.unitPrice, 0);
    const lowStockCount = products.filter((p) => p.status === 'low').length;
    const outOfStockCount = products.filter((p) => p.status === 'out').length;

    const todayInRecords = stockIns.filter((s) => s.receivedDate === todayStr);
    const todayInUnits = todayInRecords.reduce((sum, s) => sum + s.quantity, 0);

    const todayOutRecords = stockOuts.filter(
      (s) => s.issuedDate === todayStr && s.status === 'approved'
    );
    const todayOutUnits = todayOutRecords.reduce((sum, s) => sum + s.quantity, 0);

    return {
      totalProducts,
      totalUnits,
      totalValue,
      lowStockCount,
      outOfStockCount,
      todayInCount: todayInRecords.length,
      todayInUnits,
      todayOutCount: todayOutRecords.length,
      todayOutUnits,
    };
  }, [products, stockIns, stockOuts, todayStr]);

  // 7-day movement bar chart data
  const movementChartData = useMemo(() => {
    const days: Array<{ key: string; label: string; stockIn: number; stockOut: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' }).format(d);
      days.push({ key, label, stockIn: 0, stockOut: 0 });
    }

    const dayMap = new Map(days.map((d) => [d.key, d]));
    for (const s of stockIns) {
      const slot = dayMap.get(s.receivedDate);
      if (slot) slot.stockIn += s.quantity;
    }
    for (const s of stockOuts) {
      if (s.status !== 'approved') continue;
      const slot = dayMap.get(s.issuedDate);
      if (slot) slot.stockOut += s.quantity;
    }
    return days;
  }, [stockIns, stockOuts]);

  // Category distribution chart data
  const categoryChartData = useMemo(() => {
    const map = new Map<string, { name: string; count: number; units: number }>();
    for (const cat of categories) {
      map.set(cat.id, { name: cat.name, count: 0, units: 0 });
    }
    for (const p of products) {
      const existing = map.get(p.categoryId) || {
        name: p.categoryName || 'อื่นๆ',
        count: 0,
        units: 0,
      };
      existing.count += 1;
      existing.units += p.stockQty;
      map.set(p.categoryId, existing);
    }
    return Array.from(map.values()).filter((item) => item.count > 0 || item.units > 0);
  }, [products, categories]);

  // Stock balance trend chart (last 12 movements chronologically)
  const stockTrendData = useMemo(() => {
    const sorted = [...history]
      .sort((a, b) => {
        const da = toDateObject(a.createdAt)?.getTime() ?? 0;
        const db = toDateObject(b.createdAt)?.getTime() ?? 0;
        return da - db;
      })
      .slice(-12);

    if (sorted.length === 0) {
      return [{ label: 'ปัจจุบัน', total: metrics.totalUnits }];
    }

    // Reconstruct running net impact relative to current total
    let runningTotal = metrics.totalUnits;
    const reversed = [...sorted].reverse().map((h) => {
      const point = {
        label: h.docNumber.slice(-8),
        product: h.productSku,
        total: runningTotal,
      };
      if (h.type === 'in') runningTotal = Math.max(0, runningTotal - h.quantity);
      else if (h.type === 'out') runningTotal += h.quantity;
      else runningTotal = Math.max(0, runningTotal - (h.balanceAfter - h.balanceBefore));
      return point;
    });
    return reversed.reverse();
  }, [history, metrics.totalUnits]);

  const activeAlerts = useMemo(
    () => products.filter((p) => p.status === 'low' || p.status === 'out').slice(0, 6),
    [products]
  );

  const recentHistory = useMemo(() => history.slice(0, 7), [history]);
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  return (
    <div className="space-y-6">
      {/* Empty / First-run Demo Seed Callout */}
      {products.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#1D63DC] flex items-center justify-center shrink-0">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                ยังไม่มีข้อมูลสินค้าในคลัง
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                {user.role === 'admin'
                  ? 'ติดตั้งชุดข้อมูลตัวอย่าง 12 รายการ (น้ำดื่ม, ขนม, นมกล่อง, กาแฟ, ของใช้ ฯลฯ) พร้อมรหัส Barcode และ QR Code เพื่อทดสอบระบบได้ทันที'
                  : 'กรุณาติดต่อ Admin เพื่อติดตั้งข้อมูลตัวอย่าง หรือเริ่มเพิ่มรายการสินค้าใหม่'}
              </p>
            </div>
          </div>
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={onSeedDemo}
              disabled={isSeeding}
              className="px-4 py-2.5 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] disabled:opacity-60 text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isSeeding ? 'กำลังติดตั้งข้อมูล...' : 'ติดตั้งข้อมูลตัวอย่าง 12 รายการ'}
            </button>
          )}
        </div>
      )}

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>สินค้าทั้งหมด</span>
            <Boxes className="w-4 h-4 text-[#1D63DC]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.totalProducts.toLocaleString('th-TH')}
          </div>
          <div className="text-xs text-slate-500 mt-1">รายการ SKU ในระบบ</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>สินค้าคงเหลือรวม</span>
            <PackageCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.totalUnits.toLocaleString('th-TH')}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            มูลค่า ฿{metrics.totalValue.toLocaleString('th-TH', { maximumFractionDigits: 0 })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="text-left bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>สินค้าใกล้หมด</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-600 tabular-nums">
            {metrics.lowStockCount.toLocaleString('th-TH')}
          </div>
          <div className="text-xs text-amber-700 mt-1">ต้องสั่งเติมสต็อก</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="text-left bg-white border border-slate-200 hover:border-red-300 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>สินค้าหมดสต็อก</span>
            <PackageX className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold text-red-600 tabular-nums">
            {metrics.outOfStockCount.toLocaleString('th-TH')}
          </div>
          <div className="text-xs text-red-700 mt-1">คงเหลือ 0 ชิ้น</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('stock-in')}
          className="text-left bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>รับเข้าวันนี้</span>
            <ArrowDownToLine className="w-4 h-4 text-[#1D63DC]" />
          </div>
          <div className="text-2xl font-bold text-[#1D63DC] tabular-nums">
            {metrics.todayInCount.toLocaleString('th-TH')}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            +{metrics.todayInUnits.toLocaleString('th-TH')} หน่วยวันนี้
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('stock-out')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>เบิกจ่ายวันนี้</span>
            <ArrowUpFromLine className="w-4 h-4 text-[#0F2942]" />
          </div>
          <div className="text-2xl font-bold text-[#0F2942] tabular-nums">
            {metrics.todayOutCount.toLocaleString('th-TH')}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            -{metrics.todayOutUnits.toLocaleString('th-TH')} หน่วยวันนี้
          </div>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Stock In vs Out Bar Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                รับเข้าและเบิกจ่าย (7 วันล่าสุด)
              </h3>
              <p className="text-xs text-slate-500">เปรียบเทียบปริมาณเคลื่อนไหวรายวัน</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={movementChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="stockIn" name="รับเข้า" fill="#1D63DC" radius={[4, 4, 0, 0]} />
                <Bar dataKey="stockOut" name="เบิกออก" fill="#0F2942" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown Pie Chart */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              สัดส่วนประเภทสินค้า
            </h3>
            <p className="text-xs text-slate-500">จำนวนคงเหลือแยกตามหมวดหมู่</p>
          </div>
          <div className="h-64 w-full">
            {categoryChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                ยังไม่มีข้อมูลหมวดหมู่
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    dataKey="units"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={44}
                    outerRadius={74}
                    paddingAngle={2}
                  >
                    {categoryChartData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Inventory Balance Trend Chart */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                แนวโน้มสินค้าคงเหลือ
              </h3>
              <p className="text-xs text-slate-500">ยอดรวมสต็อกตามลำดับรายการเคลื่อนไหว</p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#1D63DC]" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stockTrendData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="stockTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D63DC" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#1D63DC" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="ยอดรวมคงเหลือ"
                  stroke="#1D63DC"
                  strokeWidth={2}
                  fill="url(#stockTrendFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Activities */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                กิจกรรมล่าสุดในคลังสินค้า
              </h3>
              <p className="text-xs text-slate-500">ซิงก์ข้อมูลความเคลื่อนไหวแบบ Real-time</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#1D63DC] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              ดูประวัติทั้งหมด
            </button>
          </div>

          {recentHistory.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              ยังไม่มีประวัติการเคลื่อนไหวสินค้า
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">ประเภท</th>
                    <th className="text-left px-4 py-2.5 font-semibold">สินค้า</th>
                    <th className="text-right px-4 py-2.5 font-semibold">จำนวน</th>
                    <th className="text-right px-4 py-2.5 font-semibold">คงเหลือ</th>
                    <th className="text-left px-4 py-2.5 font-semibold">ผู้ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {item.type === 'in' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                            รับเข้า
                          </span>
                        )}
                        {item.type === 'out' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                            <ArrowUpFromLine className="w-3.5 h-3.5" />
                            เบิกออก
                          </span>
                        )}
                        {item.type === 'adjust' && (
                          <span className="text-xs font-medium text-slate-700">ปรับยอด</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900 line-clamp-1">
                          {item.productName}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">{item.docNumber}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                        {item.type === 'in' ? '+' : item.type === 'out' ? '-' : ''}
                        {item.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {item.balanceAfter}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        <div>{item.performedByName}</div>
                        <div className="text-slate-400">{formatThaiDateTime(item.createdAt)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Low Stock Alert Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                แจ้งเตือนสต็อกต่ำ / หมด
              </h3>
              <p className="text-xs text-slate-500">
                รายการที่ต้องเติมสต็อก ({unreadNotifCount} รายการยังไม่อ่าน)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-[#1D63DC] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              จัดการแจ้งเตือน
            </button>
          </div>

          {activeAlerts.length === 0 ? (
            <div className="p-8 text-center text-sm text-emerald-700">
              สินค้าทุกรายการอยู่ในเกณฑ์ปกติ
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeAlerts.map((prod) => (
                <div key={prod.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-medium mb-0.5">
                      {prod.status === 'out' ? (
                        <span className="inline-flex items-center gap-1 text-red-600">
                          <PackageX className="w-3.5 h-3.5" />
                          หมดสต็อก
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          ใกล้หมด
                        </span>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500">{prod.sku}</span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate">{prod.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      คงเหลือ {prod.stockQty} {prod.unit} · ขั้นต่ำ {prod.minStock} {prod.unit}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('stock-in', prod.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    รับเข้า
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
