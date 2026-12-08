export type UserRole = 'admin' | 'manager' | 'staff';
export type UserStatus = 'active' | 'disabled';
export type StockStatus = 'normal' | 'low' | 'out';
export type StockOutStatus = 'approved' | 'pending' | 'rejected';
export type HistoryType = 'in' | 'out' | 'adjust';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  department: string;
  inviteId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InviteRecord {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
  status: 'pending' | 'accepted';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  code: string;
  description?: string;
  color: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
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
  status: StockStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockInRecord {
  id: string;
  docNumber: string;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  previousQty: number;
  newQty: number;
  receivedDate: string;
  receiverName: string;
  supplierName?: string;
  note?: string;
  performedByUid: string;
  performedByName: string;
  createdAt?: unknown;
}

export interface StockOutRecord {
  id: string;
  docNumber: string;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  previousQty: number;
  newQty: number;
  issuedDate: string;
  requesterName: string;
  reason: string;
  status: StockOutStatus;
  approvedByUid?: string;
  note?: string;
  performedByUid: string;
  performedByName: string;
  createdAt?: unknown;
}

export interface StockHistoryRecord {
  id: string;
  type: HistoryType;
  refDocId: string;
  docNumber: string;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  balanceBefore: number;
  balanceAfter: number;
  reasonOrNote?: string;
  performedByUid: string;
  performedByName: string;
  createdAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  type: 'low_stock' | 'out_of_stock' | 'system';
  severity: 'warning' | 'critical' | 'info';
  productId: string;
  productSku: string;
  productName: string;
  currentQty: number;
  minStock: number;
  message: string;
  isRead: boolean;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NavSection =
  | 'dashboard'
  | 'products'
  | 'stock-in'
  | 'stock-out'
  | 'scanner'
  | 'alerts'
  | 'history'
  | 'reports'
  | 'users'
  | 'github';

export interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}
