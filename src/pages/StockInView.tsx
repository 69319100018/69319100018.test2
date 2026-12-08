import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, CheckCircle2, QrCode, Search } from 'lucide-react';
import type { NavSection, Product, StockInRecord, UserProfile } from '../types/wms';
import { performStockIn } from '../lib/wmsService';
import { ProductVisual } from '../components/ProductVisual';

interface StockInViewProps {
  user: UserProfile;
  products: Product[];
  stockIns: StockInRecord[];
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

export function StockInView({
  user,
  products,
  stockIns,
  preselectedProductId,
  onNavigate,
  onToast,
}: StockInViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [productId, setProductId] = useState(preselectedProductId || products[0]?.id || '');
  const [quantity, setQuantity] = useState('10');
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiverName, setReceiverName] = useState(user.displayName);
  const [docNumber, setDocNumber] = useState(() => generateDocNumber('RCV'));
  const [note, setNote] = useState('');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) {
      onToast('error', 'กรุณาเลือกสินค้า');
      return;
    }
    if (parsedQty <= 0) {
      onToast('error', 'จำนวนรับเข้าต้องมากกว่า 0');
      return;
    }

    setSubmitting(true);
    try {
      await performStockIn(
        {
          productId: selectedProduct.id,
          quantity: parsedQty,
          receivedDate,
          receiverName,
          docNumber,
          supplierName: selectedProduct.supplierName,
          note,
        },
        user
      );
      onToast(
        'success',
        'บันทึกการรับสินค้าเข้าสำเร็จ',
        `${selectedProduct.name} +${parsedQty} ${selectedProduct.unit} (คงเหลือใหม่ ${
          selectedProduct.stockQty + parsedQty
        })`
      );
      setDocNumber(generateDocNumber('RCV'));
      setNote('');
      setQuantity('10');
    } catch (err) {
      onToast(
        'error',
        'บันทึกรับสินค้าไม่สำเร็จ',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Form */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              บันทึกรับสินค้าเข้าคลัง
            </h2>
            <p className="text-xs text-slate-500">เพิ่มยอดคงเหลืออัตโนมัติด้วย Transaction</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('scanner')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#1D63DC]" />
            สแกนรับเข้า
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
                placeholder="พิมพ์เพื่อกรองสินค้า..."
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
                  คงเหลือปัจจุบัน: {selectedProduct.stockQty} {selectedProduct.unit} · จุดเก็บ{' '}
                  {selectedProduct.location}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[11px] text-slate-500">ยอดหลังรับเข้า</div>
                <div className="text-base font-bold font-mono tabular-nums text-emerald-700">
                  {(selectedProduct.stockQty + parsedQty).toLocaleString('th-TH')}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                จำนวนที่รับเข้า *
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
                วันที่รับสินค้า *
              </label>
              <input
                type="date"
                required
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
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
                ชื่อผู้รับสินค้า *
              </label>
              <input
                type="text"
                required
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">หมายเหตุ</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น รับจากรถส่งของรอบเช้า / ใบกำกับภาษีเลขที่..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedProduct}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <ArrowDownToLine className="w-4 h-4" />
            {submitting ? 'กำลังบันทึกข้อมูล...' : 'บันทึกรับสินค้าเข้าคลัง'}
          </button>
        </form>
      </div>

      {/* Right Recent Receipts Table */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              ประวัติการรับสินค้าเข้าล่าสุด
            </h3>
            <p className="text-xs text-slate-500">ทั้งหมด {stockIns.length} รายการ</p>
          </div>
        </div>

        {stockIns.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            ยังไม่มีรายการรับสินค้าเข้า
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">เลขที่เอกสาร</th>
                  <th className="text-left px-4 py-2.5 font-semibold">สินค้า</th>
                  <th className="text-right px-4 py-2.5 font-semibold">รับเข้า</th>
                  <th className="text-right px-4 py-2.5 font-semibold">ยอดใหม่</th>
                  <th className="text-left px-4 py-2.5 font-semibold">ผู้รับ / วันที่</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockIns.slice(0, 20).map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-800 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {rec.docNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{rec.productName}</div>
                      <div className="text-xs text-slate-500">{rec.note || rec.productSku}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      +{rec.quantity.toLocaleString('th-TH')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {rec.newQty.toLocaleString('th-TH')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{rec.receiverName}</div>
                      <div className="text-slate-400 font-mono">{rec.receivedDate}</div>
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
