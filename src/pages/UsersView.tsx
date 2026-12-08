import { useState } from 'react';
import { ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import type { InviteRecord, UserProfile, UserRole, UserStatus } from '../types/wms';
import {
  createTeamInvite,
  deleteTeamInvite,
  updateUserRoleAndStatus,
} from '../lib/wmsService';

interface UsersViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  invites: InviteRecord[];
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin — ผู้ดูแลระบบทั้งหมด',
  manager: 'Manager — ตรวจสอบ/อนุมัติ/รายงาน',
  staff: 'Staff — รับเข้า/เบิกจ่ายสินค้า',
};

export function UsersView({ currentUser, users, invites, onToast }: UsersViewProps) {
  const isAdmin = currentUser.role === 'admin';

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('staff');
  const [inviteDept, setInviteDept] = useState('ฝ่ายคลังสินค้า');
  const [submitting, setSubmitting] = useState(false);

  const handleRoleChange = async (target: UserProfile, newRole: UserRole) => {
    try {
      await updateUserRoleAndStatus(target, newRole, target.status, target.department);
      onToast('success', 'อัปเดตสิทธิ์ผู้ใช้งานแล้ว', `${target.displayName} → ${newRole}`);
    } catch (err) {
      onToast('error', 'อัปเดตสิทธิ์ไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    }
  };

  const handleStatusChange = async (target: UserProfile, newStatus: UserStatus) => {
    try {
      await updateUserRoleAndStatus(target, target.role, newStatus, target.department);
      onToast(
        'info',
        newStatus === 'active' ? 'เปิดใช้งานบัญชีแล้ว' : 'ระงับบัญชีชั่วคราวแล้ว',
        target.displayName
      );
    } catch (err) {
      onToast('error', 'อัปเดตสถานะไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim()) return;
    setSubmitting(true);
    try {
      await createTeamInvite(
        {
          email: inviteEmail,
          displayName: inviteName,
          role: inviteRole,
          department: inviteDept,
        },
        currentUser
      );
      onToast('success', 'เชิญพนักงานเข้าทีมสำเร็จ', `${inviteEmail} (${inviteRole})`);
      setInviteEmail('');
      setInviteName('');
    } catch (err) {
      onToast('error', 'สร้างคำเชิญไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveInvite = async (inviteId: string) => {
    try {
      await deleteTeamInvite(inviteId);
      onToast('info', 'ลบคำเชิญเรียบร้อย');
    } catch (err) {
      onToast('error', 'ลบคำเชิญไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      {/* 3-Tier Role Legend */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-semibold text-[#0F2942] mb-1">1. Admin</div>
          <p className="text-xs text-slate-600 leading-relaxed">
            จัดการระบบและข้อมูลทั้งหมด เพิ่ม/ลบสินค้า จัดการหมวดหมู่ กำหนดสิทธิ์ผู้ใช้งาน และส่งออกรายงาน
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-semibold text-[#1D63DC] mb-1">2. Manager</div>
          <p className="text-xs text-slate-600 leading-relaxed">
            ตรวจสอบสินค้า แก้ไขข้อมูลสินค้า อนุมัติคำขอเบิกจ่ายสินค้า และดู/ส่งออกรายงานทั้งหมด
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-sm font-semibold text-slate-800 mb-1">3. Staff</div>
          <p className="text-xs text-slate-600 leading-relaxed">
            สแกน Barcode / QR Code บันทึกรับสินค้าเข้า และเบิกจ่ายสินค้าออกจากคลัง
          </p>
        </div>
      </div>

      {/* Invite New Team Member (Admin only) */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <UserPlus className="w-5 h-5 text-[#1D63DC]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              กำหนดสิทธิ์ล่วงหน้าให้พนักงานใหม่ (เชิญด้วยอีเมล Google)
            </h2>
          </div>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="อีเมล Google ของพนักงาน"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="ชื่อ-นามสกุล"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              value={inviteDept}
              onChange={(e) => setInviteDept(e.target.value)}
              placeholder="แผนก / ฝ่าย"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserRole)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] text-white text-sm font-medium cursor-pointer"
            >
              เพิ่มสิทธิ์พนักงาน
            </button>
          </form>

          {invites.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-600">รายการคำเชิญที่รอเข้าสู่ระบบ:</div>
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between text-xs py-1.5 px-3 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{inv.displayName}</span> ·{' '}
                    <span className="font-mono text-slate-600">{inv.email}</span> ·{' '}
                    <span className="text-[#1D63DC] font-semibold uppercase">{inv.role}</span> ·{' '}
                    <span>{inv.status === 'pending' ? 'รอเข้าสู่ระบบครั้งแรก' : 'เข้าใช้งานแล้ว'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveInvite(inv.id)}
                    className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    ลบ
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1D63DC]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              ผู้ใช้งานในระบบ
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            สิทธิ์ของคุณ: <strong className="text-slate-900">{ROLE_LABELS[currentUser.role]}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">ชื่อผู้ใช้งาน</th>
                <th className="text-left px-4 py-3 font-semibold">อีเมล</th>
                <th className="text-left px-4 py-3 font-semibold">แผนก</th>
                <th className="text-left px-4 py-3 font-semibold">ระดับสิทธิ์ (Role)</th>
                <th className="text-left px-4 py-3 font-semibold">สถานะบัญชี</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(users.length > 0 ? users : [currentUser]).map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#1D63DC]" />
                      <span>{u.displayName}</span>
                      {u.uid === currentUser.uid && (
                        <span className="text-xs text-slate-400">(คุณ)</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                  <td className="px-4 py-3 text-slate-700 text-xs">{u.department}</td>
                  <td className="px-4 py-3">
                    {isAdmin && u.uid !== currentUser.uid ? (
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white font-medium"
                      >
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        <option value="staff">Staff</option>
                      </select>
                    ) : (
                      <span className="text-xs font-semibold uppercase text-slate-800">{u.role}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin && u.uid !== currentUser.uid ? (
                      <select
                        value={u.status}
                        onChange={(e) => handleStatusChange(u, e.target.value as UserStatus)}
                        className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="active">ใช้งานปกติ</option>
                        <option value="disabled">ระงับชั่วคราว</option>
                      </select>
                    ) : (
                      <span
                        className={`text-xs font-medium ${
                          u.status === 'active' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {u.status === 'active' ? 'ใช้งานปกติ' : 'ระงับชั่วคราว'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
