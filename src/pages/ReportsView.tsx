import { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { Product, StockHistoryRecord, StockInRecord, StockOutRecord } from '../types/wms';
import { formatThaiDateTime, toDateObject } from '../lib/wmsService';
import { exportToExcel, printReportAsPdf } from '../lib/exportUtils';

type ReportTab = 'inventory' | 'stock-in' | 'stock-out' | 'low-stock' | 'movement';

interface ReportsViewProps {
  products: Product[];
  stockIns: StockInRecord[];
  stockOuts: StockOutRecord[];
  history: StockHistoryRecord[];
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const REPORT_TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'inventory', label: 'รายงานสินค้าคงเหลือ' },
  { id: 'stock-in', label: 'รายงานรับเข้าสินค้า' },
  { id: 'stock-out', label: 'รายงานเบิกจ่ายสินค้า' },
  { id: 'low-stock', label: 'รายงานสินค้าใกล้หมด' },
  { id: 'movement', label: 'รายงานการเคลื่อนไหว' },
];

export function ReportsView({
  products,
  stockIns,
  stockOuts,
  history,
  onToast,
}: ReportsViewProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>('inventory');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filteredStockIns = useMemo(() => {
    return stockIns.filter((r) => {
      if (startDate && r.receivedDate < startDate) return false;
      if (endDate && r.receivedDate > endDate) return false;
      return true;
    });
  }, [stockIns, startDate, endDate]);

  const filteredStockOuts = useMemo(() => {
    return stockOuts.filter((r) => {
      if (startDate && r.issuedDate < startDate) return false;
      if (endDate && r.issuedDate > endDate) return false;
      return true;
    });
  }, [stockOuts, startDate, endDate]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.status === 'low' || p.status === 'out'),
    [products]
  );

  const filteredHistory = useMemo(() => {
    return history.filter((h) => {
      if (!startDate && !endDate) return true;
      const dt = toDateObject(h.createdAt);
      if (!dt) return true;
      const iso = dt.toISOString().slice(0, 10);
      if (startDate && iso < startDate) return false;
      if (endDate && iso > endDate) return false;
      return true;
    });
  }, [history, startDate, endDate]);

  const handleExportExcel = () => {
    const dateSuffix = new Date().toISOString().slice(0, 10);
    if (activeTab === 'inventory') {
      exportToExcel(
        products,
        [
          { header: 'รหัสสินค้า', accessor: (r) => r.sku },
          { header: 'ชื่อสินค้า', accessor: (r) => r.name },
          { header: 'หมวดหมู่', accessor: (r) => r.categoryName },
          { header: 'ตำแหน่ง', accessor: (r) => r.location },
          { header: 'คงเหลือ', accessor: (r) => r.stockQty },
          { header: 'ขั้นต่ำ', accessor: (r) => r.minStock },
          { header: 'หน่วย', accessor: (r) => r.unit },
          { header: 'ราคาต่อหน่วย', accessor: (r) => r.unitPrice },
          { header: 'มูลค่ารวม', accessor: (r) => r.stockQty * r.unitPrice },
        ],
        'Inventory',
        `inventory-report-${dateSuffix}`
      );
    } else if (activeTab === 'stock-in') {
      exportToExcel(
        filteredStockIns,
        [
          { header: 'เลขที่เอกสาร', accessor: (r) => r.docNumber },
          { header: 'วันที่รับ', accessor: (r) => r.receivedDate },
          { header: 'รหัสสินค้า', accessor: (r) => r.productSku },
          { header: 'ชื่อสินค้า', accessor: (r) => r.productName },
          { header: 'จำนวนรับเข้า', accessor: (r) => r.quantity },
          { header: 'ยอดหลังรับเข้า', accessor: (r) => r.newQty },
          { header: 'ผู้รับสินค้า', accessor: (r) => r.receiverName },
        ],
        'StockIn',
        `stock-in-report-${dateSuffix}`
      );
    } else if (activeTab === 'stock-out') {
      exportToExcel(
        filteredStockOuts,
        [
          { header: 'เลขที่เอกสาร', accessor: (r) => r.docNumber },
          { header: 'วันที่เบิก', accessor: (r) => r.issuedDate },
          { header: 'รหัสสินค้า', accessor: (r) => r.productSku },
          { header: 'ชื่อสินค้า', accessor: (r) => r.productName },
          { header: 'จำนวนเบิก', accessor: (r) => r.quantity },
          { header: 'สถานะ', accessor: (r) => r.status },
          { header: 'ผู้เบิก', accessor: (r) => r.requesterName },
          { header: 'เหตุผล', accessor: (r) => r.reason },
        ],
        'StockOut',
        `stock-out-report-${dateSuffix}`
      );
    } else if (activeTab === 'low-stock') {
      exportToExcel(
        lowStockProducts,
        [
          { header: 'รหัสสินค้า', accessor: (r) => r.sku },
          { header: 'ชื่อสินค้า', accessor: (r) => r.name },
          { header: 'คงเหลือ', accessor: (r) => r.stockQty },
          { header: 'ขั้นต่ำ', accessor: (r) => r.minStock },
          { header: 'สถานะ', accessor: (r) => (r.status === 'out' ? 'หมดสต็อก' : 'ใกล้หมด') },
          { header: 'จุดเก็บ', accessor: (r) => r.location },
        ],
        'LowStock',
        `low-stock-report-${dateSuffix}`
      );
    } else {
      exportToExcel(
        filteredHistory,
        [
          { header: 'วันที่เวลา', accessor: (r) => formatThaiDateTime(r.createdAt) },
          { header: 'เลขที่เอกสาร', accessor: (r) => r.docNumber },
          { header: 'รหัสสินค้า', accessor: (r) => r.productSku },
          { header: 'ชื่อสินค้า', accessor: (r) => r.productName },
          { header: 'ประเภท', accessor: (r) => r.type },
          { header: 'จำนวน', accessor: (r) => r.quantity },
          { header: 'คงเหลือหลังทำรายการ', accessor: (r) => r.balanceAfter },
          { header: 'ผู้ดำเนินการ', accessor: (r) => r.performedByName },
        ],
        'Movement',
        `movement-report-${dateSuffix}`
      );
    }
    onToast('success', 'ส่งออกไฟล์ Excel สำเร็จ');
  };

  const handlePrintPdf = () => {
    const title = REPORT_TABS.find((t) => t.id === activeTab)?.label || 'รายงานคลังสินค้า';
    const subtitle = `ช่วงวันที่: ${startDate || 'ทั้งหมด'} ถึง ${endDate || 'ปัจจุบัน'} · พิมพ์เมื่อ ${new Date().toLocaleDateString('th-TH')}`;
    const tableEl = document.getElementById('wms-report-table-wrap');
    printReportAsPdf(title, subtitle, tableEl?.innerHTML || '');
  };

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {REPORT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ส่งออก Excel
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              ส่งออก / พิมพ์ PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
          <span className="font-semibold text-slate-600">เลือกช่วงวันที่:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
          <span className="text-slate-400">ถึง</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="text-[#1D63DC] hover:underline cursor-pointer"
            >
              แสดงทุกช่วงเวลา
            </button>
          )}
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div id="wms-report-table-wrap" className="overflow-x-auto">
          {activeTab === 'inventory' && (
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">รหัสสินค้า</th>
                  <th className="text-left px-4 py-3 font-semibold">ชื่อสินค้า</th>
                  <th className="text-left px-4 py-3 font-semibold">หมวดหมู่</th>
                  <th className="text-right px-4 py-3 font-semibold">คงเหลือ</th>
                  <th className="text-right px-4 py-3 font-semibold">ราคา/หน่วย</th>
                  <th className="text-right px-4 py-3 font-semibold">มูลค่ารวม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.sku}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{p.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{p.categoryName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {p.stockQty.toLocaleString('th-TH')} {p.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      ฿{p.unitPrice.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      ฿{(p.stockQty * p.unitPrice).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'stock-in' && (
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">วันที่รับ</th>
                  <th className="text-left px-4 py-3 font-semibold">เลขที่เอกสาร</th>
                  <th className="text-left px-4 py-3 font-semibold">สินค้า</th>
                  <th className="text-right px-4 py-3 font-semibold">จำนวนรับเข้า</th>
                  <th className="text-right px-4 py-3 font-semibold">ยอดใหม่</th>
                  <th className="text-left px-4 py-3 font-semibold">ผู้รับ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStockIns.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.receivedDate}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.docNumber}</td>
                    <td className="px-4 py-2.5">{r.productName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                      +{r.quantity}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.newQty}</td>
                    <td className="px-4 py-2.5 text-xs">{r.receiverName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'stock-out' && (
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">วันที่เบิก</th>
                  <th className="text-left px-4 py-3 font-semibold">เลขที่เอกสาร</th>
                  <th className="text-left px-4 py-3 font-semibold">สินค้า</th>
                  <th className="text-right px-4 py-3 font-semibold">จำนวนเบิก</th>
                  <th className="text-left px-4 py-3 font-semibold">ผู้เบิก</th>
                  <th className="text-left px-4 py-3 font-semibold">เหตุผล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStockOuts.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.issuedDate}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.docNumber}</td>
                    <td className="px-4 py-2.5">{r.productName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      -{r.quantity}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{r.requesterName}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'low-stock' && (
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">รหัสสินค้า</th>
                  <th className="text-left px-4 py-3 font-semibold">ชื่อสินค้า</th>
                  <th className="text-left px-4 py-3 font-semibold">จุดเก็บ</th>
                  <th className="text-right px-4 py-3 font-semibold">คงเหลือ</th>
                  <th className="text-right px-4 py-3 font-semibold">ขั้นต่ำ</th>
                  <th className="text-left px-4 py-3 font-semibold">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockProducts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.sku}</td>
                    <td className="px-4 py-2.5 font-medium">{p.name}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.location}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {p.stockQty} {p.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{p.minStock}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold">
                      {p.status === 'out' ? (
                        <span className="text-red-600">หมดสต็อก</span>
                      ) : (
                        <span className="text-amber-600">ใกล้หมด</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'movement' && (
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">วันที่/เวลา</th>
                  <th className="text-left px-4 py-3 font-semibold">เอกสาร</th>
                  <th className="text-left px-4 py-3 font-semibold">สินค้า</th>
                  <th className="text-left px-4 py-3 font-semibold">ประเภท</th>
                  <th className="text-right px-4 py-3 font-semibold">จำนวน</th>
                  <th className="text-right px-4 py-3 font-semibold">คงเหลือ</th>
                  <th className="text-left px-4 py-3 font-semibold">ผู้ดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 text-xs">{formatThaiDateTime(h.createdAt)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{h.docNumber}</td>
                    <td className="px-4 py-2.5">{h.productName}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {h.type === 'in' ? 'รับเข้า' : h.type === 'out' ? 'เบิกออก' : 'ปรับยอด'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{h.quantity}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{h.balanceAfter}</td>
                    <td className="px-4 py-2.5 text-xs">{h.performedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
