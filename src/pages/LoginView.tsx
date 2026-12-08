import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Boxes, CheckCircle2, LogIn, QrCode, ShieldCheck, Truck } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';

export function LoginView() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้';
      setErrorMsg(
        msg.includes('popup-closed-by-user')
          ? 'ยกเลิกการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง'
          : 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบป๊อปอัปเบราว์เซอร์และลองใหม่'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F2942] flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-2xl">
        {/* Left Brand Panel */}
        <div className="lg:col-span-7 bg-[#0B1E33] text-white p-8 sm:p-12 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-xl bg-[#1D63DC] flex items-center justify-center">
                <Boxes className="w-6 h-6 text-white" />
              </div>
              <span className="font-display text-2xl font-bold tracking-tight">
                69319100018.Test
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight mb-4 [text-wrap:balance]">
              ระบบจัดการสต็อกและคลังสินค้าอัจฉริยะสำหรับร้านค้าปลีก
            </h1>
            <p className="text-slate-300 text-base leading-relaxed max-w-xl mb-8">
              ลดความผิดพลาดจากการจดบันทึกและไฟล์ Excel ด้วยระบบคลังสินค้าแบบ Real-time
              รองรับการสแกน Barcode / QR Code ตรวจสอบประวัติย้อนหลังได้ทุกขั้นตอน
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <Truck className="w-5 h-5 text-sky-400 mb-2" />
                <div className="font-medium text-sm text-white mb-1">รับเข้า-เบิกจ่ายแม่นยำ</div>
                <div className="text-xs text-slate-300 leading-relaxed">
                  ตัดยอดด้วย Transaction ป้องกันสต็อกติดลบและข้อมูลซ้ำ
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <QrCode className="w-5 h-5 text-sky-400 mb-2" />
                <div className="font-medium text-sm text-white mb-1">สแกน Barcode & QR Code</div>
                <div className="text-xs text-slate-300 leading-relaxed">
                  ใช้งานผ่านกล้องมือถือและคอมพิวเตอร์ได้ทันที
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <CheckCircle2 className="w-5 h-5 text-sky-400 mb-2" />
                <div className="font-medium text-sm text-white mb-1">ซิงก์ข้อมูล Real-time</div>
                <div className="text-xs text-slate-300 leading-relaxed">
                  พนักงานหลายคนทำงานพร้อมกันและเห็นยอดล่าสุดตรงกัน
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <ShieldCheck className="w-5 h-5 text-sky-400 mb-2" />
                <div className="font-medium text-sm text-white mb-1">แบ่งสิทธิ์ 3 ระดับ</div>
                <div className="text-xs text-slate-300 leading-relaxed">
                  Admin, Manager และ Staff พร้อมบันทึกผู้ดำเนินการทุกรายการ
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/10 text-xs text-slate-400">
            Retail Warehouse Management System · 69319100018.Test
          </div>
        </div>

        {/* Right Login Form Panel */}
        <div className="lg:col-span-5 p-8 sm:p-12 flex flex-col justify-center bg-white">
          <div className="mb-8">
            <h2 className="font-display text-2xl font-bold text-slate-900 mb-2">
              เข้าสู่ระบบคลังสินค้า
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              ยืนยันตัวตนด้วยบัญชี Google เพื่อเข้าถึงคลังสินค้าแบบ Real-time และบันทึกสิทธิ์ผู้ใช้งานอัตโนมัติ
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-3.5 px-5 rounded-xl bg-[#1D63DC] hover:bg-[#174EB0] disabled:opacity-60 text-white font-medium text-base flex items-center justify-center gap-3 transition-colors cursor-pointer"
          >
            <LogIn className="w-5 h-5" />
            <span>{loading ? 'กำลังเชื่อมต่อบัญชี Google...' : 'เข้าสู่ระบบด้วย Google'}</span>
          </button>

          <div className="mt-8 pt-6 border-t border-slate-200 space-y-2.5 text-xs text-slate-600">
            <div className="font-semibold text-slate-800">สิทธิ์การใช้งานในระบบ:</div>
            <div className="flex items-start gap-2">
              <span className="font-semibold text-[#0F2942] w-16 shrink-0">Admin</span>
              <span>จัดการระบบ สินค้า ผู้ใช้งาน และข้อมูลทั้งหมด</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="font-semibold text-[#1D63DC] w-16 shrink-0">Manager</span>
              <span>จัดการสินค้า อนุมัติรายการเบิกจ่าย และดูรายงาน</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="font-semibold text-slate-700 w-16 shrink-0">Staff</span>
              <span>สแกนสินค้า รับสินค้าเข้า และเบิกจ่ายสินค้า</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
