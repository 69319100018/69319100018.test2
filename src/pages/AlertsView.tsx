import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Bell,
  Check,
  CheckCircle2,
  PackageX,
} from 'lucide-react';
import type { NavSection, NotificationRecord, Product, StockStatus } from '../types/wms';
import { formatThaiDateTime, markNotificationRead } from '../lib/wmsService';
import { ProductVisual } from '../components/ProductVisual';

interface AlertsViewProps {
  products: Product[];
  notifications: NotificationRecord[];
  onNavigate: (section: NavSection, preselectProductId?: string) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export function AlertsView({
  products,
  notifications,
  onNavigate,
  onToast,
}: AlertsViewProps) {
  const [filter, setFilter] = useState<'attention' | StockStatus | 'all'>('attention');

  const counts = useMemo(() => {
    const normal = products.filter((p) => p.status === 'normal').length;
    const low = products.filter((p) => p.status === 'low').length;
    const out = products.filter((p) => p.status === 'out').length;
    return { normal, low, out };
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (filter === 'attention') {
      return products
        .filter((p) => p.status === 'out' || p.status === 'low')
        .sort((a, b) => a.stockQty - b.stockQty);
    }
    if (filter === 'all') return products;
    return products.filter((p) => p.status === filter);
  }, [products, filter]);

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id, true);
      onToast('info', 'อ่านแจ้งเตือนแล้ว');
    } catch (err) {
      onToast('error', 'อัปเดตสถานะไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Color Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setFilter('normal')}
          className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="w-5 h-5" />
              สีเขียว · สินค้าปกติ
            </span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
            {counts.normal}
          </div>
          <p className="text-xs text-slate-500 mt-1">คงเหลือมากกว่าเกณฑ์ขั้นต่ำ</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('low')}
          className="text-left bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-amber-600">
              <AlertTriangle className="w-5 h-5" />
              สีส้ม · สินค้าใกล้หมด
            </span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-amber-600">
            {counts.low}
          </div>
          <p className="text-xs text-slate-500 mt-1">ต่ำกว่าหรือเท่ากับจำนวนขั้นต่ำ ต้องเติมสต็อก</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('out')}
          className="text-left bg-white border border-slate-200 hover:border-red-300 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-red-600">
              <PackageX className="w-5 h-5" />
              สีแดง · สินค้าหมดสต็อก
            </span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-red-600">
            {counts.out}
          </div>
          <p className="text-xs text-slate-500 mt-1">คงเหลือ 0 หน่วย ต้องสั่งซื้อเร่งด่วน</p>
        </button>
      </div>

      {/* Products Status Monitor */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              รายการตรวจสอบระดับสต็อกสินค้า
            </h2>
            <p className="text-xs text-slate-500">
              แจ้งเตือนอัตโนมัติทันทีเมื่อมีการเบิกจ่ายหรือรับเข้า
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {([
              { id: 'attention', label: 'ต้องเติมสต็อก' },
              { id: 'out', label: 'หมดสต็อก' },
              { id: 'low', label: 'ใกล้หมด' },
              { id: 'normal', label: 'ปกติ' },
              { id: 'all', label: 'ทั้งหมด' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="p-10 text-center text-sm text-emerald-700">
            ไม่มีสินค้าในสถานะที่เลือก ทุกอย่างเรียบร้อยดี
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredProducts.map((prod) => {
              const suggestedRestock = Math.max(prod.minStock * 2 - prod.stockQty, prod.minStock);
              return (
                <div
                  key={prod.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductVisual
                      name={prod.name}
                      sku={prod.sku}
                      imageUrl={prod.imageUrl}
                      className="w-12 h-12"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold mb-0.5">
                        {prod.status === 'out' && (
                          <span className="inline-flex items-center gap-1 text-red-600">
                            <PackageX className="w-3.5 h-3.5" />
                            หมดสต็อก
                          </span>
                        )}
                        {prod.status === 'low' && (
                          <span className="inline-flex items-center gap-1 text-amber-600">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            ใกล้หมด
                          </span>
                        )}
                        {prod.status === 'normal' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            ปกติ
                          </span>
                        )}
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500">{prod.sku}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500">จุดเก็บ {prod.location}</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {prod.name}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        คงเหลือ{' '}
                        <span className="font-semibold text-slate-800">
                          {prod.stockQty} {prod.unit}
                        </span>{' '}
                        · ขั้นต่ำ {prod.minStock} {prod.unit}
                        {prod.status !== 'normal' &&
                          ` · แนะนำสั่งเติม ${suggestedRestock} ${prod.unit}`}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('stock-in', prod.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] text-white text-xs font-medium whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    <ArrowDownToLine className="w-4 h-4" />
                    รับเข้าเติมสต็อก
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* System Notifications Feed */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#1D63DC]" />
          <h3 className="font-display text-base font-semibold text-slate-900">
            บันทึกการแจ้งเตือนอัตโนมัติ
          </h3>
        </div>
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">ไม่มีรายการแจ้งเตือน</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.slice(0, 20).map((n) => (
              <div
                key={n.id}
                className={`px-5 py-3.5 flex items-center justify-between gap-4 ${
                  n.isRead ? 'opacity-65' : 'bg-blue-50/20'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm text-slate-900 font-medium">{n.message}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {n.productSku} · อัปเดตเมื่อ {formatThaiDateTime(n.updatedAt)}
                  </div>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    รับทราบแล้ว
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
