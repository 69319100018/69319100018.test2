import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Camera,
  CameraOff,
  CheckCircle2,
  PackageX,
  QrCode,
  Search,
} from 'lucide-react';
import type { NavSection, Product, UserProfile } from '../types/wms';
import { performStockIn, performStockOut } from '../lib/wmsService';
import { ProductVisual } from '../components/ProductVisual';
import { BarcodeSvg, QrDisplay } from '../components/BarcodeDisplay';

interface ScannerViewProps {
  user: UserProfile;
  products: Product[];
  onNavigate: (section: NavSection, preselectProductId?: string) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export function ScannerView({ user, products, onNavigate, onToast }: ScannerViewProps) {
  const [codeInput, setCodeInput] = useState('');
  const [matchedProduct, setMatchedProduct] = useState<Product | null>(null);
  const [scanError, setScanError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [quickQty, setQuickQty] = useState('1');
  const [busy, setBusy] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerElementId = 'wms-barcode-reader';

  // Keep matchedProduct synced with real-time products updates
  useEffect(() => {
    if (!matchedProduct) return;
    const updated = products.find((p) => p.id === matchedProduct.id);
    if (updated) setMatchedProduct(updated);
  }, [products, matchedProduct]);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const lookupByCode = (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    setCodeInput(clean);
    setScanError('');

    const lower = clean.toLowerCase();
    const found = products.find(
      (p) =>
        p.barcode.toLowerCase() === lower ||
        p.qrCode.toLowerCase() === lower ||
        p.sku.toLowerCase() === lower ||
        p.id.toLowerCase() === lower ||
        (clean.startsWith('WMS:') && p.sku.toLowerCase() === clean.split(':')[1]?.toLowerCase())
    );

    if (found) {
      setMatchedProduct(found);
      onToast('success', 'พบข้อมูลสินค้า', `${found.sku} · ${found.name}`);
    } else {
      setMatchedProduct(null);
      setScanError(`ไม่พบสินค้ารหัส "${clean}" ในคลังสินค้า`);
    }
  };

  const startCamera = async () => {
    setScanError('');
    try {
      await stopCamera();
      const html5QrCode = new Html5Qrcode(readerElementId);
      scannerRef.current = html5QrCode;
      setCameraActive(true);

      await html5QrCode.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 160 } },
        (decodedText) => {
          lookupByCode(decodedText);
          void stopCamera();
        },
        () => {
          // frame decode miss is normal
        }
      );
    } catch (err) {
      setCameraActive(false);
      setScanError(
        'ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตสิทธิ์กล้องบนเบราว์เซอร์ หรือใช้ช่องกรอก/เครื่องยิงบาร์โค้ดด้านล่าง'
      );
      console.error('Camera start failed:', err);
    }
  };

  const handleQuickStockIn = async () => {
    if (!matchedProduct) return;
    const qty = Math.max(1, Math.floor(Number(quickQty) || 1));
    setBusy(true);
    try {
      await performStockIn(
        {
          productId: matchedProduct.id,
          quantity: qty,
          receivedDate: new Date().toISOString().slice(0, 10),
          receiverName: user.displayName,
          docNumber: `SCAN-IN-${Date.now().toString().slice(-6)}`,
          note: 'รับเข้าด่วนจากการสแกน Barcode/QR',
        },
        user
      );
      onToast(
        'success',
        `รับเข้า +${qty} ${matchedProduct.unit} สำเร็จ`,
        matchedProduct.name
      );
    } catch (err) {
      onToast('error', 'รับเข้าไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStockOut = async () => {
    if (!matchedProduct) return;
    const qty = Math.max(1, Math.floor(Number(quickQty) || 1));
    setBusy(true);
    try {
      await performStockOut(
        {
          productId: matchedProduct.id,
          quantity: qty,
          issuedDate: new Date().toISOString().slice(0, 10),
          requesterName: user.displayName,
          reason: 'เบิกออกด่วนจากการสแกน Barcode/QR',
          docNumber: `SCAN-OUT-${Date.now().toString().slice(-6)}`,
          mode: 'immediate',
        },
        user
      );
      onToast(
        'success',
        `เบิกออก -${qty} ${matchedProduct.unit} สำเร็จ`,
        matchedProduct.name
      );
    } catch (err) {
      onToast('error', 'เบิกออกไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Camera & Code Lookup */}
      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              สแกน Barcode & QR Code
            </h2>
            <p className="text-xs text-slate-500">
              รองรับกล้องโทรศัพท์มือถือ เว็บแคม และเครื่องยิงบาร์โค้ด USB
            </p>
          </div>
          {!cameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              เปิดกล้องสแกน
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CameraOff className="w-4 h-4" />
              ปิดกล้อง
            </button>
          )}
        </div>

        {/* Camera Viewport */}
        <div className="rounded-xl border border-slate-200 bg-slate-950 overflow-hidden min-h-[240px] flex flex-col items-center justify-center relative">
          <div id={readerElementId} className="w-full" />
          {!cameraActive && (
            <div className="p-8 text-center text-slate-300 space-y-2">
              <QrCode className="w-10 h-10 mx-auto text-sky-400" />
              <div className="text-sm font-medium">กด &ldquo;เปิดกล้องสแกน&rdquo; เพื่อเริ่มอ่านรหัส</div>
              <div className="text-xs text-slate-400">
                รองรับ QR Code, EAN-13, Code-128 และรหัสสินค้า SKU
              </div>
            </div>
          )}
        </div>

        {/* Manual / Hardware Scanner Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookupByCode(codeInput);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="ยิง Barcode หรือพิมพ์รหัส SKU เช่น 8850123400018..."
              className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-lg bg-[#0F2942] text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            ค้นหารหัส
          </button>
        </form>

        {scanError && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {scanError}
          </div>
        )}

        {/* Quick Test Barcodes from live inventory */}
        {products.length > 0 && (
          <div className="pt-3 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-600 mb-2">
              ทดสอบคลิกเลือกบาร์โค้ดจากคลังสินค้า:
            </div>
            <div className="flex flex-wrap gap-2">
              {products.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => lookupByCode(p.barcode)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-[#1D63DC] text-xs font-mono text-slate-700 hover:text-[#1D63DC] bg-slate-50 cursor-pointer"
                >
                  {p.barcode} ({p.sku})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Matched Product Details & Quick Actions */}
      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
        {!matchedProduct ? (
          <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center p-6">
            <QrCode className="w-12 h-12 text-slate-300 mb-3" />
            <h3 className="font-display text-base font-semibold text-slate-800 mb-1">
              รอผลการสแกนสินค้า
            </h3>
            <p className="text-sm text-slate-500 max-w-sm">
              เมื่อสแกน Barcode หรือ QR Code สำเร็จ ระบบจะแสดงรายละเอียดสินค้า จำนวนคงเหลือ และปุ่มรับเข้า-เบิกจ่ายทันที
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-4">
              <ProductVisual
                name={matchedProduct.name}
                sku={matchedProduct.sku}
                imageUrl={matchedProduct.imageUrl}
                className="w-20 h-20"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono mb-1">
                  <span>{matchedProduct.sku}</span>
                  <span>·</span>
                  <span>{matchedProduct.categoryName}</span>
                  <span>·</span>
                  <span>จุดเก็บ {matchedProduct.location}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {matchedProduct.name}
                </h3>
                <div className="mt-2 flex items-center gap-3">
                  {matchedProduct.status === 'normal' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      สถานะปกติ
                    </span>
                  )}
                  {matchedProduct.status === 'low' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600">
                      <AlertTriangle className="w-4 h-4" />
                      สินค้าใกล้หมด
                    </span>
                  )}
                  {matchedProduct.status === 'out' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600">
                      <PackageX className="w-4 h-4" />
                      สินค้าหมดสต็อก
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-xs text-slate-500">คงเหลือปัจจุบัน</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {matchedProduct.stockQty}{' '}
                  <span className="text-xs font-normal text-slate-500">{matchedProduct.unit}</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">จุดสั่งซื้อขั้นต่ำ</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-700">
                  {matchedProduct.minStock}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">ราคาต่อหน่วย</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1D63DC]">
                  ฿{matchedProduct.unitPrice.toLocaleString('th-TH')}
                </div>
              </div>
            </div>

            {/* Barcode & QR display */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border border-slate-200">
              <BarcodeSvg value={matchedProduct.barcode} height={38} width={1.4} />
              <QrDisplay value={matchedProduct.qrCode} size={76} />
            </div>

            {/* Quick Stock In / Out Controls */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  จำนวนทำรายการด่วน:
                </label>
                <input
                  type="number"
                  min="1"
                  value={quickQty}
                  onChange={(e) => setQuickQty(e.target.value)}
                  className="w-24 px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-lg"
                />
                <span className="text-xs text-slate-500">{matchedProduct.unit}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleQuickStockIn}
                  className="py-2.5 px-4 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  รับเข้าด่วน (+{quickQty})
                </button>
                <button
                  type="button"
                  disabled={busy || matchedProduct.stockQty === 0}
                  onClick={handleQuickStockOut}
                  className="py-2.5 px-4 rounded-lg bg-[#0F2942] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowUpFromLine className="w-4 h-4" />
                  เบิกออกด่วน (-{quickQty})
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('stock-in', matchedProduct.id)}
                  className="text-[#1D63DC] hover:underline cursor-pointer"
                >
                  เปิดฟอร์มรับเข้าแบบละเอียด
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('stock-out', matchedProduct.id)}
                  className="text-[#0F2942] hover:underline cursor-pointer"
                >
                  เปิดฟอร์มเบิกจ่ายแบบละเอียด
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
