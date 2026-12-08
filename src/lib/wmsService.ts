import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  Category,
  Product,
  StockInRecord,
  StockOutRecord,
  StockStatus,
  Supplier,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types/wms';

export function sanitizeId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').replace(/-+/g, '-');
  return cleaned.slice(0, 60) || `ID-${Date.now()}`;
}

export function computeStockStatus(qty: number, minStock: number): StockStatus {
  if (qty <= 0) return 'out';
  if (qty <= minStock) return 'low';
  return 'normal';
}

export function formatThaiDateTime(value: unknown): string {
  if (!value) return '-';
  try {
    let date: Date | null = null;
    if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      date = (value as { toDate: () => Date }).toDate();
    } else if (value instanceof Date) {
      date = value;
    } else if (typeof value === 'string' || typeof value === 'number') {
      date = new Date(value);
    }
    if (!date || Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('th-TH', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '-';
  }
}

export function toDateObject(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export async function ensureUserProfile(firebaseUser: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const email = (firebaseUser.email || '').trim().toLowerCase();
    const isOwner = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    let assignedRole: UserRole = isOwner ? 'admin' : 'staff';
    let department = isOwner ? 'ผู้บริหารระบบคลังสินค้า' : 'ฝ่ายปฏิบัติการคลังสินค้า';
    let inviteId: string | undefined;

    if (!isOwner && email) {
      const inviteQuery = query(
        collection(db, 'invites'),
        where('email', '==', email),
        where('status', '==', 'pending'),
        limit(1)
      );
      const inviteSnap = await getDocs(inviteQuery);
      if (!inviteSnap.empty) {
        const inv = inviteSnap.docs[0];
        const invData = inv.data();
        assignedRole = (invData.role as UserRole) || 'staff';
        department = (invData.department as string) || department;
        inviteId = inv.id;
      }
    }

    const profilePayload: Record<string, unknown> = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName: (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'ผู้ใช้งาน').slice(0, 80),
      role: assignedRole,
      status: 'active',
      department,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (inviteId) {
      profilePayload.inviteId = inviteId;
    }

    await setDoc(userRef, profilePayload);

    if (inviteId) {
      await updateDoc(doc(db, 'invites', inviteId), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
    }

    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export async function seedDemoData(user: UserProfile): Promise<boolean> {
  const metaRef = doc(db, 'system_meta', 'demo_seed');
  try {
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists()) {
      return false;
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();

    const demoCategories: Array<Omit<Category, 'createdAt' | 'updatedAt'>> = [
      { id: 'CAT-BEV', name: 'เครื่องดื่ม', code: 'BEV', description: 'น้ำดื่ม นมกล่อง กาแฟ และน้ำผลไม้', color: '#1D63DC', createdBy: user.uid },
      { id: 'CAT-SNK', name: 'อาหารและขนม', code: 'SNK', description: 'ขนมขบเคี้ยว บะหมี่กึ่งสำเร็จรูป และของว่าง', color: '#0EA5E9', createdBy: user.uid },
      { id: 'CAT-HPC', name: 'ของใช้ส่วนตัว', code: 'HPC', description: 'สบู่ แชมพู และผลิตภัณฑ์ดูแลร่างกาย', color: '#0F2942', createdBy: user.uid },
      { id: 'CAT-HOM', name: 'ของใช้ในบ้าน', code: 'HOM', description: 'ผงซักฟอก กระดาษชำระ และน้ำยาทำความสะอาด', color: '#475569', createdBy: user.uid },
    ];

    for (const cat of demoCategories) {
      batch.set(doc(db, 'categories', cat.id), { ...cat, createdAt: now, updatedAt: now });
    }

    const demoSuppliers: Array<Omit<Supplier, 'createdAt' | 'updatedAt'>> = [
      { id: 'SUP-01', name: 'บจก. ไทยเบฟเวอเรจ ซัพพลาย', contactName: 'คุณสมชาย ใจดี', phone: '02-411-8890', email: 'supply@thaibev-demo.th', address: 'กรุงเทพมหานคร', createdBy: user.uid },
      { id: 'SUP-02', name: 'บจก. สยามฟู้ดส์ ดิสทริบิวชั่น', contactName: 'คุณวิภาดา มั่นคง', phone: '02-529-1122', email: 'order@siamfoods-demo.th', address: 'ปทุมธานี', createdBy: user.uid },
      { id: 'SUP-03', name: 'บจก. คลีนแคร์ เทรดดิ้ง', contactName: 'คุณณัฐพล รุ่งเรือง', phone: '02-730-4500', email: 'sales@cleancare-demo.th', address: 'สมุทรปราการ', createdBy: user.uid },
    ];

    for (const sup of demoSuppliers) {
      batch.set(doc(db, 'suppliers', sup.id), { ...sup, createdAt: now, updatedAt: now });
    }

    const demoProducts: Array<Omit<Product, 'status' | 'createdAt' | 'updatedAt'>> = [
      {
        id: 'PRD-001',
        sku: 'PRD-001',
        name: 'น้ำดื่มแร่ธรรมชาติ 600 มล. (แพ็ค 12)',
        imageUrl: '/src/assets/images/product_drinking_water_1796694592635.jpg',
        categoryId: 'CAT-BEV',
        categoryName: 'เครื่องดื่ม',
        supplierId: 'SUP-01',
        supplierName: 'บจก. ไทยเบฟเวอเรจ ซัพพลาย',
        unit: 'แพ็ค',
        unitPrice: 65,
        stockQty: 140,
        minStock: 30,
        location: 'A1-R01',
        barcode: '8850123400018',
        qrCode: 'WMS:PRD-001:8850123400018',
        createdBy: user.uid,
      },
      {
        id: 'PRD-002',
        sku: 'PRD-002',
        name: 'ขนมขบเคี้ยว มันฝรั่งทอดกรอบ รสออริจินัล 150 ก.',
        imageUrl: '/src/assets/images/product_snack_chips_1796694593546.jpg',
        categoryId: 'CAT-SNK',
        categoryName: 'อาหารและขนม',
        supplierId: 'SUP-02',
        supplierName: 'บจก. สยามฟู้ดส์ ดิสทริบิวชั่น',
        unit: 'ถุง',
        unitPrice: 32,
        stockQty: 86,
        minStock: 25,
        location: 'B1-R03',
        barcode: '8850123400025',
        qrCode: 'WMS:PRD-002:8850123400025',
        createdBy: user.uid,
      },
      {
        id: 'PRD-003',
        sku: 'PRD-003',
        name: 'นมกล่อง UHT รสจืด 1 ลิตร',
        imageUrl: '/src/assets/images/product_uht_milk_1796694592529.jpg',
        categoryId: 'CAT-BEV',
        categoryName: 'เครื่องดื่ม',
        supplierId: 'SUP-01',
        supplierName: 'บจก. ไทยเบฟเวอเรจ ซัพพลาย',
        unit: 'กล่อง',
        unitPrice: 48,
        stockQty: 18,
        minStock: 24,
        location: 'A2-R02',
        barcode: '8850123400032',
        qrCode: 'WMS:PRD-003:8850123400032',
        createdBy: user.uid,
      },
      {
        id: 'PRD-004',
        sku: 'PRD-004',
        name: 'น้ำผลไม้ส้มแท้ 100% กล่อง 1000 มล.',
        imageUrl: '',
        categoryId: 'CAT-BEV',
        categoryName: 'เครื่องดื่ม',
        supplierId: 'SUP-01',
        supplierName: 'บจก. ไทยเบฟเวอเรจ ซัพพลาย',
        unit: 'กล่อง',
        unitPrice: 68,
        stockQty: 52,
        minStock: 20,
        location: 'A2-R04',
        barcode: '8850123400049',
        qrCode: 'WMS:PRD-004:8850123400049',
        createdBy: user.uid,
      },
      {
        id: 'PRD-005',
        sku: 'PRD-005',
        name: 'สบู่ก้อนสมุนไพร สูตรอ่อนโยน 110 ก. (แพ็ค 4)',
        imageUrl: '',
        categoryId: 'CAT-HPC',
        categoryName: 'ของใช้ส่วนตัว',
        supplierId: 'SUP-03',
        supplierName: 'บจก. คลีนแคร์ เทรดดิ้ง',
        unit: 'แพ็ค',
        unitPrice: 89,
        stockQty: 44,
        minStock: 15,
        location: 'C1-R01',
        barcode: '8850123400056',
        qrCode: 'WMS:PRD-005:8850123400056',
        createdBy: user.uid,
      },
      {
        id: 'PRD-006',
        sku: 'PRD-006',
        name: 'แชมพูสูตรบำรุงผม 300 มล.',
        imageUrl: '/src/assets/images/product_home_care_1796694593551.jpg',
        categoryId: 'CAT-HPC',
        categoryName: 'ของใช้ส่วนตัว',
        supplierId: 'SUP-03',
        supplierName: 'บจก. คลีนแคร์ เทรดดิ้ง',
        unit: 'ขวด',
        unitPrice: 129,
        stockQty: 9,
        minStock: 15,
        location: 'C1-R05',
        barcode: '8850123400063',
        qrCode: 'WMS:PRD-006:8850123400063',
        createdBy: user.uid,
      },
      {
        id: 'PRD-007',
        sku: 'PRD-007',
        name: 'ผงซักฟอกสูตรเข้มข้น 2500 ก.',
        imageUrl: '',
        categoryId: 'CAT-HOM',
        categoryName: 'ของใช้ในบ้าน',
        supplierId: 'SUP-03',
        supplierName: 'บจก. คลีนแคร์ เทรดดิ้ง',
        unit: 'ถุง',
        unitPrice: 155,
        stockQty: 38,
        minStock: 12,
        location: 'D1-R01',
        barcode: '8850123400070',
        qrCode: 'WMS:PRD-007:8850123400070',
        createdBy: user.uid,
      },
      {
        id: 'PRD-008',
        sku: 'PRD-008',
        name: 'กระดาษชำระม้วนหนา 2 ชั้น (แพ็ค 12 ม้วน)',
        imageUrl: '',
        categoryId: 'CAT-HOM',
        categoryName: 'ของใช้ในบ้าน',
        supplierId: 'SUP-03',
        supplierName: 'บจก. คลีนแคร์ เทรดดิ้ง',
        unit: 'แพ็ค',
        unitPrice: 115,
        stockQty: 0,
        minStock: 20,
        location: 'D2-R02',
        barcode: '8850123400087',
        qrCode: 'WMS:PRD-008:8850123400087',
        createdBy: user.uid,
      },
      {
        id: 'PRD-009',
        sku: 'PRD-009',
        name: 'บะหมี่กึ่งสำเร็จรูป รสต้มยำกุ้ง (ลัง 30 ซอง)',
        imageUrl: '',
        categoryId: 'CAT-SNK',
        categoryName: 'อาหารและขนม',
        supplierId: 'SUP-02',
        supplierName: 'บจก. สยามฟู้ดส์ ดิสทริบิวชั่น',
        unit: 'ลัง',
        unitPrice: 195,
        stockQty: 64,
        minStock: 18,
        location: 'B2-R01',
        barcode: '8850123400094',
        qrCode: 'WMS:PRD-009:8850123400094',
        createdBy: user.uid,
      },
      {
        id: 'PRD-010',
        sku: 'PRD-010',
        name: 'กาแฟดริปคั่วกลางพรีเมียม (กล่อง 10 ซอง)',
        imageUrl: '/src/assets/images/product_roasted_coffee_1796694593196.jpg',
        categoryId: 'CAT-BEV',
        categoryName: 'เครื่องดื่ม',
        supplierId: 'SUP-02',
        supplierName: 'บจก. สยามฟู้ดส์ ดิสทริบิวชั่น',
        unit: 'กล่อง',
        unitPrice: 185,
        stockQty: 27,
        minStock: 12,
        location: 'A3-R01',
        barcode: '8850123400100',
        qrCode: 'WMS:PRD-010:8850123400100',
        createdBy: user.uid,
      },
      {
        id: 'PRD-011',
        sku: 'PRD-011',
        name: 'น้ำอัดลมซ่าไม่มีน้ำตาล 325 มล. (แพ็ค 6)',
        imageUrl: '',
        categoryId: 'CAT-BEV',
        categoryName: 'เครื่องดื่ม',
        supplierId: 'SUP-01',
        supplierName: 'บจก. ไทยเบฟเวอเรจ ซัพพลาย',
        unit: 'แพ็ค',
        unitPrice: 92,
        stockQty: 11,
        minStock: 20,
        location: 'A1-R04',
        barcode: '8850123400117',
        qrCode: 'WMS:PRD-011:8850123400117',
        createdBy: user.uid,
      },
      {
        id: 'PRD-012',
        sku: 'PRD-012',
        name: 'น้ำมันพืชถั่วเหลือง 1 ลิตร',
        imageUrl: '',
        categoryId: 'CAT-SNK',
        categoryName: 'อาหารและขนม',
        supplierId: 'SUP-02',
        supplierName: 'บจก. สยามฟู้ดส์ ดิสทริบิวชั่น',
        unit: 'ขวด',
        unitPrice: 64,
        stockQty: 75,
        minStock: 24,
        location: 'B3-R02',
        barcode: '8850123400124',
        qrCode: 'WMS:PRD-012:8850123400124',
        createdBy: user.uid,
      },
    ];

    const todayStr = new Date().toISOString().slice(0, 10);

    for (const p of demoProducts) {
      const status = computeStockStatus(p.stockQty, p.minStock);
      batch.set(doc(db, 'products', p.id), {
        ...p,
        status,
        createdAt: now,
        updatedAt: now,
      });

      if (p.stockQty > 0) {
        const docNumber = `IN-INIT-${p.sku}`;
        batch.set(doc(db, 'stock_in', docNumber), {
          docNumber,
          productId: p.id,
          productSku: p.sku,
          productName: p.name,
          quantity: p.stockQty,
          previousQty: 0,
          newQty: p.stockQty,
          receivedDate: todayStr,
          receiverName: user.displayName,
          supplierName: p.supplierName || '',
          note: 'ยอดยกมาเริ่มต้นระบบคลังสินค้า',
          performedByUid: user.uid,
          performedByName: user.displayName,
          createdAt: now,
        });

        batch.set(doc(db, 'stock_history', `HIS-INIT-${p.sku}`), {
          type: 'in',
          refDocId: docNumber,
          docNumber,
          productId: p.id,
          productSku: p.sku,
          productName: p.name,
          quantity: p.stockQty,
          balanceBefore: 0,
          balanceAfter: p.stockQty,
          reasonOrNote: 'ยอดยกมาเริ่มต้นระบบคลังสินค้า',
          performedByUid: user.uid,
          performedByName: user.displayName,
          createdAt: now,
        });
      }

      if (status === 'low' || status === 'out') {
        batch.set(doc(db, 'notifications', `ALERT-${p.id}`), {
          type: status === 'out' ? 'out_of_stock' : 'low_stock',
          severity: status === 'out' ? 'critical' : 'warning',
          productId: p.id,
          productSku: p.sku,
          productName: p.name,
          currentQty: p.stockQty,
          minStock: p.minStock,
          message:
            status === 'out'
              ? `สินค้าหมดสต็อก: ${p.name} คงเหลือ 0 ${p.unit} (ขั้นต่ำ ${p.minStock})`
              : `สินค้าใกล้หมด: ${p.name} คงเหลือ ${p.stockQty} ${p.unit} (ขั้นต่ำ ${p.minStock})`,
          isRead: false,
          createdByUid: user.uid,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    batch.set(metaRef, {
      seeded: true,
      seededBy: user.uid,
      seededAt: now,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system_meta/demo_seed');
  }
}

export async function createProduct(
  input: {
    sku: string;
    name: string;
    imageUrl?: string;
    categoryId: string;
    categoryName: string;
    supplierId?: string;
    supplierName?: string;
    unit: string;
    unitPrice: number;
    stockQty: number;
    minStock: number;
    location: string;
    barcode: string;
    qrCode: string;
  },
  user: UserProfile
): Promise<string> {
  const productId = sanitizeId(input.sku);
  const productRef = doc(db, 'products', productId);

  try {
    const existingSnap = await getDoc(productRef);
    if (existingSnap.exists()) {
      throw new Error(`รหัสสินค้า ${productId} มีอยู่ในระบบแล้ว`);
    }

    const qty = Math.max(0, Math.floor(input.stockQty));
    const min = Math.max(0, Math.floor(input.minStock));
    const status = computeStockStatus(qty, min);
    const now = serverTimestamp();

    const batch = writeBatch(db);
    batch.set(productRef, {
      id: productId,
      sku: input.sku.trim(),
      name: input.name.trim(),
      imageUrl: (input.imageUrl || '').trim(),
      categoryId: input.categoryId,
      categoryName: input.categoryName,
      supplierId: input.supplierId || '',
      supplierName: input.supplierName || '',
      unit: input.unit.trim(),
      unitPrice: Number(input.unitPrice) || 0,
      stockQty: qty,
      minStock: min,
      location: input.location.trim(),
      barcode: input.barcode.trim(),
      qrCode: input.qrCode.trim() || `WMS:${productId}:${input.barcode.trim()}`,
      status,
      createdBy: user.uid,
      createdAt: now,
      updatedAt: now,
    });

    if (qty > 0) {
      const docNumber = `IN-NEW-${productId}-${Date.now().toString().slice(-4)}`;
      batch.set(doc(db, 'stock_in', docNumber), {
        docNumber,
        productId,
        productSku: input.sku.trim(),
        productName: input.name.trim(),
        quantity: qty,
        previousQty: 0,
        newQty: qty,
        receivedDate: new Date().toISOString().slice(0, 10),
        receiverName: user.displayName,
        supplierName: input.supplierName || '',
        note: 'ยอดตั้งต้นจากการเพิ่มสินค้าใหม่',
        performedByUid: user.uid,
        performedByName: user.displayName,
        createdAt: now,
      });

      batch.set(doc(db, 'stock_history', `HIS-${Date.now()}-${productId}`), {
        type: 'in',
        refDocId: docNumber,
        docNumber,
        productId,
        productSku: input.sku.trim(),
        productName: input.name.trim(),
        quantity: qty,
        balanceBefore: 0,
        balanceAfter: qty,
        reasonOrNote: 'เพิ่มสินค้าใหม่เข้าคลัง',
        performedByUid: user.uid,
        performedByName: user.displayName,
        createdAt: now,
      });
    }

    if (status === 'low' || status === 'out') {
      batch.set(doc(db, 'notifications', `ALERT-${productId}`), {
        type: status === 'out' ? 'out_of_stock' : 'low_stock',
        severity: status === 'out' ? 'critical' : 'warning',
        productId,
        productSku: input.sku.trim(),
        productName: input.name.trim(),
        currentQty: qty,
        minStock: min,
        message:
          status === 'out'
            ? `สินค้าหมดสต็อก: ${input.name.trim()} คงเหลือ 0 ${input.unit}`
            : `สินค้าใกล้หมด: ${input.name.trim()} คงเหลือ ${qty} ${input.unit} (ขั้นต่ำ ${min})`,
        isRead: false,
        createdByUid: user.uid,
        createdAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();
    return productId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('มีอยู่ในระบบแล้ว')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `products/${productId}`);
  }
}

export async function updateProduct(
  productId: string,
  input: {
    sku: string;
    name: string;
    imageUrl?: string;
    categoryId: string;
    categoryName: string;
    supplierId?: string;
    supplierName?: string;
    unit: string;
    unitPrice: number;
    stockQty: number;
    minStock: number;
    location: string;
    barcode: string;
    qrCode: string;
  },
  user: UserProfile
): Promise<void> {
  const productRef = doc(db, 'products', productId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error('ไม่พบข้อมูลสินค้า');
      const prev = snap.data() as Product;
      const newQty = Math.max(0, Math.floor(input.stockQty));
      const newMin = Math.max(0, Math.floor(input.minStock));
      const newStatus = computeStockStatus(newQty, newMin);
      const now = serverTimestamp();

      tx.update(productRef, {
        sku: input.sku.trim(),
        name: input.name.trim(),
        imageUrl: (input.imageUrl || '').trim(),
        categoryId: input.categoryId,
        categoryName: input.categoryName,
        supplierId: input.supplierId || '',
        supplierName: input.supplierName || '',
        unit: input.unit.trim(),
        unitPrice: Number(input.unitPrice) || 0,
        stockQty: newQty,
        minStock: newMin,
        location: input.location.trim(),
        barcode: input.barcode.trim(),
        qrCode: input.qrCode.trim(),
        status: newStatus,
        updatedAt: now,
      });

      if (newQty !== prev.stockQty) {
        const diff = Math.abs(newQty - prev.stockQty);
        const histId = `HIS-ADJ-${Date.now()}-${productId}`;
        tx.set(doc(db, 'stock_history', histId), {
          type: 'adjust',
          refDocId: productId,
          docNumber: `ADJ-${Date.now().toString().slice(-6)}`,
          productId,
          productSku: input.sku.trim(),
          productName: input.name.trim(),
          quantity: diff,
          balanceBefore: prev.stockQty,
          balanceAfter: newQty,
          reasonOrNote: 'ปรับปรุงจำนวนคงเหลือจากหน้าแก้ไขสินค้า',
          performedByUid: user.uid,
          performedByName: user.displayName,
          createdAt: now,
        });
      }
    });

    await syncAlertForProduct(productId, user);
  } catch (error) {
    if (error instanceof Error && error.message.includes('ไม่พบข้อมูลสินค้า')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function createCategory(
  input: { name: string; code: string; description?: string; color: string },
  user: UserProfile
): Promise<string> {
  const catId = sanitizeId(`CAT-${input.code.toUpperCase()}`);
  try {
    const ref = doc(db, 'categories', catId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      throw new Error(`รหัสหมวดหมู่ ${input.code} มีอยู่แล้ว`);
    }
    await setDoc(ref, {
      id: catId,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      description: (input.description || '').trim(),
      color: input.color,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return catId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('มีอยู่แล้ว')) throw error;
    handleFirestoreError(error, OperationType.CREATE, `categories/${catId}`);
  }
}

export async function createSupplier(
  input: { name: string; contactName?: string; phone?: string; email?: string; address?: string },
  user: UserProfile
): Promise<string> {
  const supId = sanitizeId(`SUP-${Date.now().toString().slice(-6)}`);
  try {
    await setDoc(doc(db, 'suppliers', supId), {
      id: supId,
      name: input.name.trim(),
      contactName: (input.contactName || '').trim(),
      phone: (input.phone || '').trim(),
      email: (input.email || '').trim(),
      address: (input.address || '').trim(),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return supId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `suppliers/${supId}`);
  }
}

async function syncAlertForProduct(productId: string, user: UserProfile): Promise<void> {
  const prodSnap = await getDoc(doc(db, 'products', productId));
  if (!prodSnap.exists()) return;
  const prod = prodSnap.data() as Product;
  const alertRef = doc(db, 'notifications', `ALERT-${productId}`);
  const alertSnap = await getDoc(alertRef);
  const now = serverTimestamp();

  if (prod.status === 'low' || prod.status === 'out') {
    const msg =
      prod.status === 'out'
        ? `สินค้าหมดสต็อก: ${prod.name} คงเหลือ 0 ${prod.unit} (ขั้นต่ำ ${prod.minStock})`
        : `สินค้าใกล้หมด: ${prod.name} คงเหลือ ${prod.stockQty} ${prod.unit} (ขั้นต่ำ ${prod.minStock})`;

    if (alertSnap.exists()) {
      await updateDoc(alertRef, {
        type: prod.status === 'out' ? 'out_of_stock' : 'low_stock',
        severity: prod.status === 'out' ? 'critical' : 'warning',
        currentQty: prod.stockQty,
        minStock: prod.minStock,
        message: msg,
        isRead: false,
        updatedAt: now,
      });
    } else {
      await setDoc(alertRef, {
        type: prod.status === 'out' ? 'out_of_stock' : 'low_stock',
        severity: prod.status === 'out' ? 'critical' : 'warning',
        productId: prod.id,
        productSku: prod.sku,
        productName: prod.name,
        currentQty: prod.stockQty,
        minStock: prod.minStock,
        message: msg,
        isRead: false,
        createdByUid: user.uid,
        createdAt: now,
        updatedAt: now,
      });
    }
  } else if (alertSnap.exists()) {
    await updateDoc(alertRef, {
      type: 'system',
      severity: 'info',
      currentQty: prod.stockQty,
      minStock: prod.minStock,
      message: `เติมสต็อกแล้ว: ${prod.name} คงเหลือ ${prod.stockQty} ${prod.unit} (ปกติ)`,
      isRead: true,
      updatedAt: now,
    });
  }
}

export async function performStockIn(
  input: {
    productId: string;
    quantity: number;
    receivedDate: string;
    receiverName: string;
    docNumber: string;
    supplierName?: string;
    note?: string;
  },
  user: UserProfile
): Promise<StockInRecord> {
  const qty = Math.floor(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('จำนวนรับเข้าต้องมากกว่า 0');
  }
  const cleanDocNum = input.docNumber.trim();
  if (!cleanDocNum) {
    throw new Error('กรุณาระบุเลขที่เอกสาร');
  }

  const docId = sanitizeId(`IN-${cleanDocNum}`);
  const stockInRef = doc(db, 'stock_in', docId);
  const productRef = doc(db, 'products', input.productId);
  const historyRef = doc(db, 'stock_history', sanitizeId(`HIS-${docId}-${Date.now()}`));

  try {
    let createdRecord: StockInRecord | null = null;
    await runTransaction(db, async (tx) => {
      const dupSnap = await tx.get(stockInRef);
      if (dupSnap.exists()) {
        throw new Error(`เลขที่เอกสาร ${cleanDocNum} ถูกบันทึกไปแล้ว (ป้องกันข้อมูลซ้ำ)`);
      }

      const prodSnap = await tx.get(productRef);
      if (!prodSnap.exists()) {
        throw new Error('ไม่พบสินค้าที่เลือกในฐานข้อมูล');
      }

      const prod = prodSnap.data() as Product;
      const previousQty = prod.stockQty;
      const newQty = previousQty + qty;
      const newStatus = computeStockStatus(newQty, prod.minStock);
      const now = serverTimestamp();

      tx.update(productRef, {
        stockQty: newQty,
        status: newStatus,
        updatedAt: now,
      });

      const recordPayload = {
        docNumber: cleanDocNum,
        productId: prod.id,
        productSku: prod.sku,
        productName: prod.name,
        quantity: qty,
        previousQty,
        newQty,
        receivedDate: input.receivedDate,
        receiverName: input.receiverName.trim(),
        supplierName: (input.supplierName || prod.supplierName || '').trim(),
        note: (input.note || '').trim(),
        performedByUid: user.uid,
        performedByName: user.displayName,
        createdAt: now,
      };

      tx.set(stockInRef, recordPayload);

      tx.set(historyRef, {
        type: 'in',
        refDocId: docId,
        docNumber: cleanDocNum,
        productId: prod.id,
        productSku: prod.sku,
        productName: prod.name,
        quantity: qty,
        balanceBefore: previousQty,
        balanceAfter: newQty,
        reasonOrNote: (input.note || `รับสินค้าเข้าโดย ${input.receiverName.trim()}`).trim(),
        performedByUid: user.uid,
        performedByName: user.displayName,
        createdAt: now,
      });

      createdRecord = { id: docId, ...recordPayload };
    });

    await syncAlertForProduct(input.productId, user);
    return createdRecord!;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ป้องกันข้อมูลซ้ำ') ||
        error.message.includes('ไม่พบสินค้า') ||
        error.message.includes('จำนวนรับเข้า'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `stock_in/${docId}`);
  }
}

export async function performStockOut(
  input: {
    productId: string;
    quantity: number;
    issuedDate: string;
    requesterName: string;
    reason: string;
    docNumber: string;
    note?: string;
    mode: 'immediate' | 'request_approval';
  },
  user: UserProfile
): Promise<StockOutRecord> {
  const qty = Math.floor(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('จำนวนเบิกออกต้องมากกว่า 0');
  }
  const cleanDocNum = input.docNumber.trim();
  if (!cleanDocNum) {
    throw new Error('กรุณาระบุเลขที่เอกสาร');
  }

  const docId = sanitizeId(`OUT-${cleanDocNum}`);
  const stockOutRef = doc(db, 'stock_out', docId);
  const productRef = doc(db, 'products', input.productId);
  const historyRef = doc(db, 'stock_history', sanitizeId(`HIS-${docId}-${Date.now()}`));

  try {
    let createdRecord: StockOutRecord | null = null;
    await runTransaction(db, async (tx) => {
      const dupSnap = await tx.get(stockOutRef);
      if (dupSnap.exists()) {
        throw new Error(`เลขที่เอกสาร ${cleanDocNum} ถูกบันทึกไปแล้ว (ป้องกันข้อมูลซ้ำ)`);
      }

      const prodSnap = await tx.get(productRef);
      if (!prodSnap.exists()) {
        throw new Error('ไม่พบสินค้าที่เลือกในฐานข้อมูล');
      }

      const prod = prodSnap.data() as Product;
      const previousQty = prod.stockQty;
      if (previousQty < qty) {
        throw new Error(
          `สต็อกไม่เพียงพอ: คงเหลือ ${previousQty} ${prod.unit} ไม่สามารถเบิก ${qty} ${prod.unit} ได้ (ป้องกันสต็อกติดลบ)`
        );
      }

      const isImmediate = input.mode === 'immediate';
      const newQty = isImmediate ? previousQty - qty : previousQty;
      const newStatus = computeStockStatus(newQty, prod.minStock);
      const now = serverTimestamp();

      if (isImmediate) {
        tx.update(productRef, {
          stockQty: newQty,
          status: newStatus,
          updatedAt: now,
        });
      }

      const recordPayload = {
        docNumber: cleanDocNum,
        productId: prod.id,
        productSku: prod.sku,
        productName: prod.name,
        quantity: qty,
        previousQty,
        newQty,
        issuedDate: input.issuedDate,
        requesterName: input.requesterName.trim(),
        reason: input.reason.trim(),
        status: isImmediate ? ('approved' as const) : ('pending' as const),
        approvedByUid: isImmediate ? user.uid : '',
        note: (input.note || '').trim(),
        performedByUid: user.uid,
        performedByName: user.displayName,
        createdAt: now,
      };

      tx.set(stockOutRef, recordPayload);

      if (isImmediate) {
        tx.set(historyRef, {
          type: 'out',
          refDocId: docId,
          docNumber: cleanDocNum,
          productId: prod.id,
          productSku: prod.sku,
          productName: prod.name,
          quantity: qty,
          balanceBefore: previousQty,
          balanceAfter: newQty,
          reasonOrNote: `${input.reason.trim()}${input.note ? ` (${input.note.trim()})` : ''}`,
          performedByUid: user.uid,
          performedByName: user.displayName,
          createdAt: now,
        });
      }

      createdRecord = { id: docId, ...recordPayload };
    });

    if (input.mode === 'immediate') {
      await syncAlertForProduct(input.productId, user);
    }
    return createdRecord!;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('สต็อกไม่เพียงพอ') ||
        error.message.includes('ป้องกันข้อมูลซ้ำ') ||
        error.message.includes('ไม่พบสินค้า') ||
        error.message.includes('จำนวนเบิกออก'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `stock_out/${docId}`);
  }
}

export async function approvePendingStockOut(
  record: StockOutRecord,
  user: UserProfile
): Promise<void> {
  const stockOutRef = doc(db, 'stock_out', record.id);
  const productRef = doc(db, 'products', record.productId);
  const historyRef = doc(db, 'stock_history', sanitizeId(`HIS-APP-${record.id}-${Date.now()}`));

  try {
    await runTransaction(db, async (tx) => {
      const outSnap = await tx.get(stockOutRef);
      const prodSnap = await tx.get(productRef);
      if (!outSnap.exists() || !prodSnap.exists()) {
        throw new Error('ไม่พบรายการเบิกจ่ายหรือสินค้า');
      }
      const outData = outSnap.data() as StockOutRecord;
      if (outData.status !== 'pending') {
        throw new Error('รายการนี้ถูกดำเนินการไปแล้ว');
      }
      const prod = prodSnap.data() as Product;
      if (prod.stockQty < outData.quantity) {
        throw new Error(`สต็อกคงเหลือ (${prod.stockQty}) ไม่พอสำหรับการอนุมัติ (${outData.quantity})`);
      }

      const newQty = prod.stockQty - outData.quantity;
      const newStatus = computeStockStatus(newQty, prod.minStock);
      const now = serverTimestamp();

      tx.update(productRef, {
        stockQty: newQty,
        status: newStatus,
        updatedAt: now,
      });

      tx.update(stockOutRef, {
        status: 'approved',
        approvedByUid: user.uid,
        newQty,
        note: outData.note ? `${outData.note} · อนุมัติโดย ${user.displayName}` : `อนุมัติโดย ${user.displayName}`,
      });

      tx.set(historyRef, {
        type: 'out',
        refDocId: record.id,
        docNumber: outData.docNumber,
        productId: prod.id,
        productSku: prod.sku,
        productName: prod.name,
        quantity: outData.quantity,
        balanceBefore: prod.stockQty,
        balanceAfter: newQty,
        reasonOrNote: `${outData.reason} (อนุมัติโดย ${user.displayName})`,
        performedByUid: user.uid,
        performedByName: user.displayName,
        createdAt: now,
      });
    });

    await syncAlertForProduct(record.productId, user);
  } catch (error) {
    if (error instanceof Error && (error.message.includes('สต็อกคงเหลือ') || error.message.includes('ถูกดำเนินการไปแล้ว'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `stock_out/${record.id}`);
  }
}

export async function rejectPendingStockOut(
  record: StockOutRecord,
  user: UserProfile
): Promise<void> {
  const stockOutRef = doc(db, 'stock_out', record.id);
  try {
    await updateDoc(stockOutRef, {
      status: 'rejected',
      approvedByUid: user.uid,
      newQty: record.previousQty,
      note: record.note ? `${record.note} · ไม่อนุมัติโดย ${user.displayName}` : `ไม่อนุมัติโดย ${user.displayName}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stock_out/${record.id}`);
  }
}

export async function markNotificationRead(notifId: string, isRead = true): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      isRead,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function updateUserRoleAndStatus(
  targetUser: UserProfile,
  role: UserRole,
  status: UserStatus,
  department: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role,
      status,
      department: department.trim() || targetUser.department,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function createTeamInvite(
  input: { email: string; displayName: string; role: UserRole; department: string },
  adminUser: UserProfile
): Promise<void> {
  const cleanEmail = input.email.trim().toLowerCase();
  const inviteId = sanitizeId(`INV-${cleanEmail.replace(/[@.]/g, '-')}`);
  try {
    await setDoc(doc(db, 'invites', inviteId), {
      id: inviteId,
      email: cleanEmail,
      displayName: input.displayName.trim(),
      role: input.role,
      department: input.department.trim() || 'ฝ่ายคลังสินค้า',
      status: 'pending',
      createdBy: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `invites/${inviteId}`);
  }
}

export async function deleteTeamInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invites/${inviteId}`);
  }
}
