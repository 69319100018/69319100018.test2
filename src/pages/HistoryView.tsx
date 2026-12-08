import { useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, History, Search, SlidersHorizontal } from 'lucide-react';
import type { HistoryType, StockHistoryRecord } from '../types/wms';
import { formatThaiDateTime, toDateObject } from '../lib/wmsService';

interface HistoryViewProps {
  history: StockHistoryRecord[];
}

export function HistoryView({ history }: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | HistoryType>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q) {
        const hit =
          item.productName.toLowerCase().includes(q) ||
          item.productSku.toLowerCase().includes(q) ||
          item.docNumber.toLowerCase().includes(q) ||
          item.performedByName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (startDate || endDate) {
        const dt = toDateObject(item.createdAt);
        if (dt) {
          const iso = dt.toISOString().slice(0, 10);
          if (startDate && iso < startDate) return false;
          if (endDate && iso > endDate) return false;
        }
      }
      return true;
    });
  }, [history, search, typeFilter, startDate, endDate]);

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อสินค้า, รหัสสินค้า, เลขที่เอกสาร หรือผู้ดำเนินการ..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'all', label: 'ทั้งหมด' },
              { id: 'in', label: 'รับเข้า' },
              { id: 'out', label: 'เบิกออก' },
              { id: 'adjust', label: 'ปรับยอด' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">ช่วงวันที่:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-700"
          />
          <span className="text-slate-400">ถึง</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-700"
          />
          {(startDate || endDate || search || typeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTypeFilter('all');
                setStartDate('');
                setEndDate('');
              }}
              className="px-2.5 py-1.5 text-xs text-[#1D63DC] hover:underline cursor-pointer"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      {/* History Audit Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2 font-semibold text-slate-800 text-sm">
            <History className="w-4 h-4 text-[#1D63DC]" />
            ประวัติการเคลื่อนไหวสินค้า
          </div>
          <span>แสดง {filtered.length.toLocaleString('th-TH')} รายการ</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            ไม่พบประวัติการเคลื่อนไหวตามเงื่อนไขที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">วันที่และเวลา</th>
                  <th className="text-left px-4 py-3 font-semibold">รหัส / เลขที่เอกสาร</th>
                  <th className="text-left px-4 py-3 font-semibold">ชื่อสินค้า</th>
                  <th className="text-left px-4 py-3 font-semibold">กิจกรรม</th>
                  <th className="text-right px-4 py-3 font-semibold">จำนวน</th>
                  <th className="text-right px-4 py-3 font-semibold">คงเหลือหลังทำรายการ</th>
                  <th className="text-left px-4 py-3 font-semibold">ผู้ดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatThaiDateTime(h.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {h.productSku}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">{h.docNumber}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{h.productName}</div>
                      {h.reasonOrNote && (
                        <div className="text-xs text-slate-500">{h.reasonOrNote}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {h.type === 'in' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          รับเข้า
                        </span>
                      )}
                      {h.type === 'out' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                          <ArrowUpFromLine className="w-3.5 h-3.5" />
                          เบิกออก
                        </span>
                      )}
                      {h.type === 'adjust' && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          ปรับยอด
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                      {h.type === 'in' ? (
                        <span className="text-emerald-700">+{h.quantity}</span>
                      ) : h.type === 'out' ? (
                        <span className="text-[#0F2942]">-{h.quantity}</span>
                      ) : (
                        <span className="text-slate-700">
                          {h.balanceAfter >= h.balanceBefore ? `+${h.quantity}` : `-${h.quantity}`}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 font-semibold">
                      {h.balanceAfter.toLocaleString('th-TH')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {h.performedByName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
