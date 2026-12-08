import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpFromLine,
  Check,
  Clock,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import type { NavSection, Product, StockOutRecord, UserProfile } from '../types/wms';
import {
  approvePendingStockOut,
  performStockOut,
  rejectPendingStockOut,
} from '../lib/wmsService';
import { ProductVisual } from '../components/ProductVisual';

interface StockOutViewProps {
  user: UserProfile;
  products: Product[];
  stockOuts: StockOutRecord[];
  preselectedProductId?: string;
  onNavigate: (section: NavSection) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

function generateDocNumber(prefix: string): string {
  const d = new Date();
  const datePart = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const randPart = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${datePart}-${randPart}`;
}

export function StockOutView({
  user,
  products,
  stockOuts,
  preselectedProductId,
  onNavigate,
  onToast,
}: StockOutViewProps) {
  const canApprove = user.role === 'admin' || user.role === 'manager';

  const [searchQuery, setSearchQuery] = useState('');
  const [productId, setProductId] = useState(preselectedProductId || products[0]?.id || '');
  const [quantity, setQuantity] = useState('1');
  const [issuedDate, setIssuedDate] = useState(new Date().toISOString().slice(0, 10));
  const [requesterName, setRequesterName] = useState(user.displayName);
  const [reason, setReason] = useState('เบิกเติมหน้าร้านค้าปลีก');
  const [docNumber, setDocNumber] = useState(() => generateDocNumber('ISS'));
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'immediate' | 'request_approval'>('immediate');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (preselectedProductId) {
      setProductId(preselectedProductId);
    } else if (!productId && products.length > 0) {
      setProductId(products[0].id);
    }
  }, [preselectedProductId, products, productId]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) || null,
    [products, productId]
  );

  const parsedQty = Math.max(0, Math.floor(Number(quantity) || 0));
  const exceedsStock = selectedProduct ? parsedQty > selectedProduct.stockQty : false;

  const pendingApprovals = useMemo(
    () => stockOuts.filter((s) => s.status === 'pending'),
    [stockOuts]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) {
      onToast('error', 'กรุณาเลือกสินค้า');
      return;
    }
    if (parsedQty <= 0) {
      onToast('error', 'จำนวนเบิกต้องมากกว่า 0');
      return;
    }
    if (exceedsStock) {
      onToast(
        'error',
        'ไม่อนุญาตให้เบิกเกินสต็อกที่มีอยู่',
        `คงเหลือ ${selectedProduct.stockQty} ${selectedProduct.unit}`
      );
      return;
    }

    setSubmitting(true);
    try {
      await performStockOut(
        {
          productId: selectedProduct.id,
          quantity: parsedQty,
          issuedDate,
          requesterName,
          reason,
          docNumber,
          note,
          mode,
        },
        user
      );
      onToast(
        'success',
        mode === 'immediate' ? 'เบิกจ่ายสินค้าสำเร็จ' : 'ส่งคำขอเบิกสินค้าสำเร็จ',
        `${selectedProduct.name} · จำนวน ${parsedQty} ${selectedProduct.unit}`
      );
      setDocNumber(generateDocNumber('ISS'));
      setNote('');
      setQuantity('1');
    } catch (err) {
      onToast(
        'error',
        'ทำรายการเบิกสินค้าไม่สำเร็จ',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (rec: StockOutRecord) => {
    try {
      await approvePendingStockOut(rec, user);
      onToast('success', 'อนุมัติและตัดสต็อกเรียบร้อย', rec.docNumber);
    } catch (err) {
      onToast('error', 'อนุมัติไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    }
  };

  const handleReject = async (rec: StockOutRecord) => {
    try {
      await rejectPendingStockOut(rec, user);
      onToast('info', 'ปฏิเสธคำขอเบิกสินค้าแล้ว', rec.docNumber);
    } catch (err) {
      onToast('error', 'ดำเนินการไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pending Manager Approvals */}
      {pendingApprovals.length > 0 && (
        <div className="bg-white border border-amber-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-amber-50/70 border-b border-amber-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
              <Clock className="w-4 h-4" />
              รายการคำขอเบิกสินค้ารออนุมัติ ({pendingApprovals.length} รายการ)
            </div>
            <span className="text-xs text-amber-700">
              {canApprove ? 'คุณมีสิทธิ์อนุมัติรายการ' : 'รอ Manager / Admin อนุมัติ'}
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingApprovals.map((rec) => (
              <div key={rec.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-sm text-slate-900">
                    {rec.productName}{' '}
                    <span className="font-mono text-xs text-slate-500">({rec.docNumber})</span>
                  </div>
                  <div className="text-xs text-slate-600">
                    ขอเบิก <span className="font-semibold font-mono">{rec.quantity}</span> หน่วย · ผู้เบิก{' '}
                    {rec.requesterName} · เหตุผล: {rec.reason}
                  </div>
                </div>
                {canApprove && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApprove(rec)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      อนุมัติ
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReject(rec)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      ไม่อนุมัติ
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                เบิกจ่ายสินค้าออกจากคลัง
              </h2>
              <p className="text-xs text-slate-500">
                ตรวจสอบยอดคงเหลือก่อนอนุมัติ ป้องกันสต็อกติดลบ
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#1D63DC]" />
              สแกนเบิกออก
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ค้นหาสินค้า (ชื่อ / SKU / Barcode)
              </label>
              <div className="relative mb-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="พิมพ์เพื่อค้นหาสินค้า..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เลือกสินค้า *
              </label>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">-- เลือกสินค้า --</option>
                {filteredProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.sku}] {p.name} (คงเหลือ {p.stockQty} {p.unit})
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
                <ProductVisual
                  name={selectedProduct.name}
                  sku={selectedProduct.sku}
                  imageUrl={selectedProduct.imageUrl}
                  className="w-12 h-12"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {selectedProduct.name}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    คงเหลือ: {selectedProduct.stockQty} {selectedProduct.unit} · จุดเก็บ{' '}
                    {selectedProduct.location}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-slate-500">ยอดหลังเบิก</div>
                  <div
                    className={`text-base font-bold font-mono tabular-nums ${
                      exceedsStock ? 'text-red-600' : 'text-slate-900'
                    }`}
                  >
                    {exceedsStock
                      ? 'เกินสต็อก'
                      : (selectedProduct.stockQty - parsedQty).toLocaleString('th-TH')}
                  </div>
                </div>
              </div>
            )}

            {exceedsStock && selectedProduct && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  จำนวนเบิก ({parsedQty}) มากกว่าสินค้าคงเหลือ ({selectedProduct.stockQty}{' '}
                  {selectedProduct.unit}) ระบบไม่อนุญาตให้เบิกเกินจำนวนที่มีอยู่
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  จำนวนที่ต้องการเบิก *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  วันที่เบิกสินค้า *
                </label>
                <input
                  type="date"
                  required
                  value={issuedDate}
                  onChange={(e) => setIssuedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เลขที่เอกสาร *
                </label>
                <input
                  type="text"
                  required
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อผู้เบิก *
                </label>
                <input
                  type="text"
                  required
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เหตุผลในการเบิก *
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="เช่น เบิกเติมชั้นวางหน้าร้าน / จำหน่ายลูกค้า"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                รูปแบบการดำเนินการ
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('immediate')}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                    mode === 'immediate'
                      ? 'bg-[#0F2942] text-white border-[#0F2942]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  เบิกจ่ายทันที
                </button>
                <button
                  type="button"
                  onClick={() => setMode('request_approval')}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                    mode === 'request_approval'
                      ? 'bg-[#0F2942] text-white border-[#0F2942]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  ส่งขออนุมัติ Manager
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">หมายเหตุ</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedProduct || exceedsStock || selectedProduct.stockQty === 0}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <ArrowUpFromLine className="w-4 h-4" />
              {submitting
                ? 'กำลังบันทึก...'
                : mode === 'immediate'
                ? 'ยืนยันเบิกจ่ายสินค้า'
                : 'ส่งคำขอเบิกสินค้า'}
            </button>
          </form>
        </div>

        {/* Right Stock Out Table */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">
              รายการเบิกจ่ายสินค้าล่าสุด
            </h3>
            <p className="text-xs text-slate-500">ทั้งหมด {stockOuts.length} รายการ</p>
          </div>

          {stockOuts.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              ยังไม่มีรายการเบิกจ่ายสินค้า
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">เอกสาร / สถานะ</th>
                    <th className="text-left px-4 py-2.5 font-semibold">สินค้า / เหตุผล</th>
                    <th className="text-right px-4 py-2.5 font-semibold">เบิกออก</th>
                    <th className="text-right px-4 py-2.5 font-semibold">คงเหลือ</th>
                    <th className="text-left px-4 py-2.5 font-semibold">ผู้เบิก / วันที่</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockOuts.slice(0, 20).map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-800">{rec.docNumber}</div>
                        <div className="text-[11px] font-medium mt-0.5">
                          {rec.status === 'approved' && (
                            <span className="text-emerald-700">อนุมัติแล้ว</span>
                          )}
                          {rec.status === 'pending' && (
                            <span className="text-amber-600">รออนุมัติ</span>
                          )}
                          {rec.status === 'rejected' && (
                            <span className="text-red-600">ไม่อนุมัติ</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{rec.productName}</div>
                        <div className="text-xs text-slate-500">{rec.reason}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0F2942]">
                        -{rec.quantity.toLocaleString('th-TH')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {rec.newQty.toLocaleString('th-TH')}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{rec.requesterName}</div>
                        <div className="text-slate-400 font-mono">{rec.issuedDate}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
