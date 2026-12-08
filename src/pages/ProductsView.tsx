import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FolderPlus,
  PackageX,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Category, Product, StockStatus, Supplier, UserProfile } from '../types/wms';
import { createCategory, createProduct, createSupplier, deleteProduct, updateProduct } from '../lib/wmsService';
import { ProductVisual } from '../components/ProductVisual';
import { BarcodeSvg, QrDisplay } from '../components/BarcodeDisplay';

interface ProductsViewProps {
  user: UserProfile;
  products: Product[];
  categories: Category[];
  suppliers: Supplier[];
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

interface ProductFormState {
  sku: string;
  name: string;
  imageUrl: string;
  categoryId: string;
  supplierId: string;
  unit: string;
  unitPrice: string;
  stockQty: string;
  minStock: string;
  location: string;
  barcode: string;
  qrCode: string;
}

const emptyForm = (categories: Category[], suppliers: Supplier[]): ProductFormState => {
  const num = Math.floor(100 + Math.random() * 899);
  const sku = `PRD-${num}`;
  const barcode = `8850123${Math.floor(100000 + Math.random() * 899999)}`;
  return {
    sku,
    name: '',
    imageUrl: '',
    categoryId: categories[0]?.id || '',
    supplierId: suppliers[0]?.id || '',
    unit: 'ชิ้น',
    unitPrice: '0',
    stockQty: '0',
    minStock: '10',
    location: 'A1-R01',
    barcode,
    qrCode: `WMS:${sku}:${barcode}`,
  };
};

export function ProductsView({
  user,
  products,
  categories,
  suppliers,
  onToast,
}: ProductsViewProps) {
  const canEdit = user.role === 'admin' || user.role === 'manager';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StockStatus>('all');

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => emptyForm(categories, suppliers));
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [codePreview, setCodePreview] = useState<Product | null>(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catCode, setCatCode] = useState('');

  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter, statusFilter]);

  const openCreateModal = () => {
    if (categories.length === 0) {
      onToast('info', 'กรุณาสร้างหมวดหมู่สินค้าก่อน', 'เพิ่มหมวดหมู่สินค้าอย่างน้อย 1 รายการ');
      setCatModalOpen(true);
      return;
    }
    setEditingProduct(null);
    setForm(emptyForm(categories, suppliers));
    setModalMode('create');
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setForm({
      sku: prod.sku,
      name: prod.name,
      imageUrl: prod.imageUrl || '',
      categoryId: prod.categoryId,
      supplierId: prod.supplierId || '',
      unit: prod.unit,
      unitPrice: String(prod.unitPrice),
      stockQty: String(prod.stockQty),
      minStock: String(prod.minStock),
      location: prod.location,
      barcode: prod.barcode,
      qrCode: prod.qrCode,
    });
    setModalMode('edit');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sku.trim() || !form.name.trim() || !form.categoryId) {
      onToast('error', 'กรอกข้อมูลไม่ครบถ้วน', 'กรุณาระบุรหัสสินค้า ชื่อสินค้า และหมวดหมู่');
      return;
    }
    const category = categories.find((c) => c.id === form.categoryId);
    const supplier = suppliers.find((s) => s.id === form.supplierId);

    setSubmitting(true);
    try {
      const payload = {
        sku: form.sku,
        name: form.name,
        imageUrl: form.imageUrl,
        categoryId: form.categoryId,
        categoryName: category?.name || 'ทั่วไป',
        supplierId: form.supplierId,
        supplierName: supplier?.name || '',
        unit: form.unit || 'ชิ้น',
        unitPrice: Math.max(0, Number(form.unitPrice) || 0),
        stockQty: Math.max(0, Math.floor(Number(form.stockQty) || 0)),
        minStock: Math.max(0, Math.floor(Number(form.minStock) || 0)),
        location: form.location || 'A1-R01',
        barcode: form.barcode || form.sku,
        qrCode: form.qrCode || `WMS:${form.sku}:${form.barcode}`,
      };

      if (modalMode === 'create') {
        await createProduct(payload, user);
        onToast('success', 'เพิ่มสินค้าใหม่สำเร็จ', `${payload.sku} · ${payload.name}`);
      } else if (modalMode === 'edit' && editingProduct) {
        await updateProduct(editingProduct.id, payload, user);
        onToast('success', 'อัปเดตข้อมูลสินค้าสำเร็จ', `${payload.sku} · ${payload.name}`);
      }
      setModalMode(null);
    } catch (err) {
      onToast('error', 'บันทึกสินค้าไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await deleteProduct(deleteTarget.id);
      onToast('success', 'ลบสินค้าเรียบร้อย', deleteTarget.name);
      setDeleteTarget(null);
    } catch (err) {
      onToast('error', 'ลบสินค้าไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || !catCode.trim()) return;
    setSubmitting(true);
    try {
      const newId = await createCategory(
        { name: catName, code: catCode, color: '#1D63DC' },
        user
      );
      onToast('success', 'เพิ่มหมวดหมู่สำเร็จ', catName);
      setCatName('');
      setCatCode('');
      setCatModalOpen(false);
      if (modalMode) {
        setForm((prev) => ({ ...prev, categoryId: newId }));
      }
    } catch (err) {
      onToast('error', 'สร้างหมวดหมู่ไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    setSubmitting(true);
    try {
      const newId = await createSupplier({ name: supName, phone: supPhone }, user);
      onToast('success', 'เพิ่มซัพพลายเออร์สำเร็จ', supName);
      setSupName('');
      setSupPhone('');
      setSupModalOpen(false);
      if (modalMode) {
        setForm((prev) => ({ ...prev, supplierId: newId }));
      }
    } catch (err) {
      onToast('error', 'เพิ่มซัพพลายเออร์ไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อสินค้า, รหัส SKU, Barcode หรือตำแหน่งจัดเก็บ..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63DC]/30 focus:border-[#1D63DC]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-[#1D63DC]"
          >
            <option value="all">ทุกหมวดหมู่ ({categories.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'all', label: 'ทั้งหมด' },
              { id: 'normal', label: 'ปกติ' },
              { id: 'low', label: 'ใกล้หมด' },
              { id: 'out', label: 'หมด' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              เพิ่มหมวดหมู่
            </button>
            <button
              type="button"
              onClick={() => setSupModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              เพิ่มผู้จำหน่าย
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#1D63DC] hover:bg-[#174EB0] text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              เพิ่มสินค้าใหม่
            </button>
          </div>
        )}
      </div>

      {/* Product Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            แสดง {filteredProducts.length.toLocaleString('th-TH')} จาก{' '}
            {products.length.toLocaleString('th-TH')} รายการ
          </span>
          {!canEdit && (
            <span>สิทธิ์ Staff: สามารถดูข้อมูลและรหัส Barcode/QR เพื่อรับเข้า-เบิกจ่าย</span>
          )}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-500 mb-3">ไม่พบรายการสินค้าที่ตรงกับเงื่อนไขการค้นหา</p>
            {canEdit && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#1D63DC] text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มสินค้าใหม่
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">สินค้า</th>
                  <th className="text-left px-4 py-3 font-semibold">หมวดหมู่ / ตำแหน่ง</th>
                  <th className="text-left px-4 py-3 font-semibold">Barcode</th>
                  <th className="text-right px-4 py-3 font-semibold">ราคา/หน่วย</th>
                  <th className="text-right px-4 py-3 font-semibold">คงเหลือ (ขั้นต่ำ)</th>
                  <th className="text-left px-4 py-3 font-semibold">สถานะ</th>
                  <th className="text-right px-4 py-3 font-semibold">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((prod) => (
                  <tr key={prod.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ProductVisual
                          name={prod.name}
                          sku={prod.sku}
                          imageUrl={prod.imageUrl}
                          className="w-12 h-12"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">{prod.name}</div>
                          <div className="text-xs text-slate-500 font-mono">{prod.sku}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{prod.categoryName}</div>
                      <div className="text-xs text-slate-500 font-mono">จุดเก็บ: {prod.location}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{prod.barcode}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      ฿{prod.unitPrice.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="font-semibold text-slate-900 font-mono">
                        {prod.stockQty.toLocaleString('th-TH')}
                      </span>{' '}
                      <span className="text-xs text-slate-500">
                        {prod.unit} (ขั้นต่ำ {prod.minStock})
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {prod.status === 'normal' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          ปกติ
                        </span>
                      )}
                      {prod.status === 'low' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600">
                          <AlertTriangle className="w-4 h-4" />
                          ใกล้หมด
                        </span>
                      )}
                      {prod.status === 'out' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                          <PackageX className="w-4 h-4" />
                          หมดสต็อก
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCodePreview(prod)}
                          title="ดู Barcode และ QR Code"
                          className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(prod)}
                              title="แก้ไขสินค้า"
                              className="p-2 rounded-lg border border-slate-200 text-blue-700 hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(prod)}
                              title="ลบสินค้า"
                              className="p-2 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {modalMode === 'create' ? 'เพิ่มสินค้าใหม่' : `แก้ไขสินค้า (${editingProduct?.sku})`}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    รหัสสินค้า (Product ID / SKU) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={modalMode === 'edit'}
                    value={form.sku}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        sku: e.target.value,
                        qrCode: `WMS:${e.target.value}:${prev.barcode}`,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อสินค้า *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="เช่น น้ำดื่มแร่ 600 มล."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หมวดหมู่สินค้า *
                  </label>
                  <select
                    required
                    value={form.categoryId}
                    onChange={(e) => setForm((prev) => ({ ...prev, categoryId: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ผู้จำหน่าย (Supplier)
                  </label>
                  <select
                    value={form.supplierId}
                    onChange={(e) => setForm((prev) => ({ ...prev, supplierId: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- ไม่ระบุ --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ราคาต่อหน่วย (฿) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.unitPrice}
                    onChange={(e) => setForm((prev) => ({ ...prev, unitPrice: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    จำนวนคงเหลือ *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.stockQty}
                    onChange={(e) => setForm((prev) => ({ ...prev, stockQty: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    จำนวนขั้นต่ำ *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.minStock}
                    onChange={(e) => setForm((prev) => ({ ...prev, minStock: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หน่วยนับ *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.unit}
                    onChange={(e) => setForm((prev) => ({ ...prev, unit: e.target.value }))}
                    placeholder="ชิ้น / กล่อง / แพ็ค"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ตำแหน่งจัดเก็บ *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.location}
                    onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                    placeholder="เช่น A1-R02"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Barcode *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.barcode}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        barcode: e.target.value,
                        qrCode: `WMS:${prev.sku}:${e.target.value}`,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    QR Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.qrCode}
                    onChange={(e) => setForm((prev) => ({ ...prev, qrCode: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL รูปภาพสินค้า (ถ้าไม่ระบุระบบจะแสดงภาพไอคอนสินค้าให้)
                </label>
                <input
                  type="text"
                  value={form.imageUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                  placeholder="https://... หรือเว้นว่างไว้"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium bg-[#1D63DC] hover:bg-[#174EB0] disabled:opacity-60 text-white rounded-lg cursor-pointer"
                >
                  {submitting ? 'กำลังบันทึก...' : modalMode === 'create' ? 'บันทึกสินค้า' : 'บันทึกการแก้ไข'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900 mb-2">
              ยืนยันการลบสินค้า
            </h3>
            <p className="text-sm text-slate-600 mb-5">
              ต้องการลบสินค้า <span className="font-semibold text-slate-900">{deleteTarget.name}</span> ({deleteTarget.sku}) ออกจากระบบใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
              >
                {submitting ? 'กำลังลบ...' : 'ยืนยันลบสินค้า'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barcode & QR Preview Modal */}
      {codePreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  ฉลาก Barcode & QR Code
                </h3>
                <p className="text-xs text-slate-500">{codePreview.sku} · {codePreview.location}</p>
              </div>
              <button
                type="button"
                onClick={() => setCodePreview(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 text-center space-y-4 bg-white">
              <div className="font-medium text-sm text-slate-900">{codePreview.name}</div>
              <div className="flex justify-center">
                <BarcodeSvg value={codePreview.barcode} height={48} />
              </div>
              <div className="pt-3 border-t border-slate-100 flex flex-col items-center gap-2">
                <QrDisplay value={codePreview.qrCode} size={110} />
                <div className="text-xs font-mono text-slate-500">{codePreview.qrCode}</div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#0F2942] text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                พิมพ์ฉลาก
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
              เพิ่มหมวดหมู่สินค้าใหม่
            </h3>
            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อหมวดหมู่ *</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="เช่น เครื่องเขียน"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสหมวดหมู่ (อังกฤษ) *</label>
                <input
                  type="text"
                  required
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value)}
                  placeholder="เช่น STA"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm bg-[#1D63DC] text-white rounded-lg cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Supplier Modal */}
      {supModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
              เพิ่มผู้จำหน่าย (Supplier)
            </h3>
            <form onSubmit={handleCreateSupplier} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อบริษัท/ร้านค้า *</label>
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="เช่น บจก. เอ็นเตอร์ไพรส์"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">เบอร์โทรศัพท์</label>
                <input
                  type="text"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="02-000-0000"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSupModalOpen(false)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm bg-[#1D63DC] text-white rounded-lg cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
