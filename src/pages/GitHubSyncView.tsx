import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FolderGit2,
  GitBranch,
  LogOut,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import type {
  Category,
  GitHubRepo,
  GitHubUser,
  Product,
  StockHistoryRecord,
} from '../types/wms';

interface GitHubSyncViewProps {
  products: Product[];
  categories: Category[];
  history: StockHistoryRecord[];
  ghToken: string | null;
  ghUser: GitHubUser | null;
  onSetGitHubSession: (token: string | null, user: GitHubUser | null) => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export function GitHubSyncView({
  products,
  categories,
  history,
  ghToken,
  ghUser,
  onSetGitHubSession,
  onToast,
}: GitHubSyncViewProps) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [serverAppUrl, setServerAppUrl] = useState('');
  const [connecting, setConnecting] = useState(false);

  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedRepoFull, setSelectedRepoFull] = useState('');
  const [branch, setBranch] = useState('main');
  const [filePath, setFilePath] = useState(
    () => `backups/wms-snapshot-${new Date().toISOString().slice(0, 10)}.json`
  );
  const [commitMessage, setCommitMessage] = useState(
    () => `Backup 69319100018.Test WMS snapshot (${new Date().toISOString().slice(0, 10)})`
  );
  const [backingUp, setBackingUp] = useState(false);
  const [lastBackupUrl, setLastBackupUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const currentCallbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '';

  useEffect(() => {
    fetch('/api/github/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean; appUrl?: string }) => {
        setConfigured(Boolean(data.configured));
        if (data.appUrl) setServerAppUrl(data.appUrl);
      })
      .catch(() => setConfigured(false));
  }, []);

  const fetchRepos = async (token: string) => {
    setLoadingRepos(true);
    try {
      const res = await fetch('/api/github/repos', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { repos?: GitHubRepo[]; error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          onSetGitHubSession(null, null);
        }
        throw new Error(data.error || 'ไม่สามารถโหลด Repository ได้');
      }
      const list = data.repos || [];
      setRepos(list);
      if (list.length > 0 && !selectedRepoFull) {
        setSelectedRepoFull(list[0].fullName);
        setBranch(list[0].defaultBranch || 'main');
      }
    } catch (err) {
      onToast('error', 'ดึงข้อมูล Repository ไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingRepos(false);
    }
  };

  useEffect(() => {
    if (ghToken) {
      void fetchRepos(ghToken);
    }
  }, [ghToken]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) {
        return;
      }
      if (event.data?.type === 'GITHUB_OAUTH_ERROR') {
        setConnecting(false);
        onToast('error', 'เชื่อมต่อ GitHub ไม่สำเร็จ', String(event.data.error || ''));
        return;
      }
      if (event.data?.type === 'GITHUB_OAUTH_SUCCESS' && event.data?.handshakeCode) {
        try {
          const res = await fetch('/api/github/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ handshakeCode: event.data.handshakeCode }),
          });
          const data = (await res.json()) as {
            token?: string;
            user?: GitHubUser;
            error?: string;
          };
          if (!res.ok || !data.token || !data.user) {
            throw new Error(data.error || 'ไม่สามารถยืนยันเซสชัน GitHub ได้');
          }
          onSetGitHubSession(data.token, data.user);
          onToast('success', 'เชื่อมต่อ GitHub สำเร็จ', `@${data.user.login}`);
        } catch (err) {
          onToast('error', 'เชื่อมต่อ GitHub ไม่สำเร็จ', err instanceof Error ? err.message : undefined);
        } finally {
          setConnecting(false);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSetGitHubSession, onToast]);

  const handleConnectGitHub = async () => {
    setConnecting(true);
    try {
      const originParam = encodeURIComponent(window.location.origin);
      const res = await fetch(`/api/github/auth-url?origin=${originParam}`);
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'ไม่สามารถสร้างลิงก์เชื่อมต่อ GitHub ได้');
      }
      const popup = window.open(data.url, 'github_oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        onToast('error', 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป', 'กรุณาอนุญาตป๊อปอัปสำหรับเว็บไซต์นี้แล้วลองใหม่');
      }
    } catch (err) {
      setConnecting(false);
      onToast('error', 'เริ่มเชื่อมต่อ GitHub ไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDisconnect = async () => {
    if (ghToken) {
      await fetch('/api/github/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ghToken}` },
      }).catch(() => {});
    }
    onSetGitHubSession(null, null);
    setRepos([]);
    setLastBackupUrl('');
    onToast('info', 'ยกเลิกการเชื่อมต่อ GitHub แล้ว');
  };

  const handleBackupToGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ghToken) return;
    const chosen = repos.find((r) => r.fullName === selectedRepoFull);
    if (!chosen) {
      onToast('error', 'กรุณาเลือก Repository');
      return;
    }

    setBackingUp(true);
    setLastBackupUrl('');
    try {
      const snapshotPayload = {
        app: '69319100018.Test',
        exportedAt: new Date().toISOString(),
        summary: {
          totalProducts: products.length,
          totalUnits: products.reduce((s, p) => s + p.stockQty, 0),
          lowStockCount: products.filter((p) => p.status === 'low').length,
          outOfStockCount: products.filter((p) => p.status === 'out').length,
        },
        categories,
        products,
        recentHistory: history.slice(0, 100),
      };

      const res = await fetch('/api/github/backup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ghToken}`,
        },
        body: JSON.stringify({
          owner: chosen.owner,
          repo: chosen.name,
          branch,
          filePath,
          commitMessage,
          content: JSON.stringify(snapshotPayload, null, 2),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        fileUrl?: string;
        commitUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'สำรองข้อมูลไม่สำเร็จ');
      }
      setLastBackupUrl(data.fileUrl || data.commitUrl || chosen.htmlUrl);
      onToast('success', 'สำรองข้อมูลสต็อกไปยัง GitHub สำเร็จ', chosen.fullName);
    } catch (err) {
      onToast('error', 'สำรองข้อมูลไม่สำเร็จ', err instanceof Error ? err.message : undefined);
    } finally {
      setBackingUp(false);
    }
  };

  const copyCallback = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Connection Status Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0B1E33] text-white flex items-center justify-center shrink-0">
              <FolderGit2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                เชื่อมต่อ GitHub (OAuth & Backup Repository)
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                เชื่อมต่อบัญชี GitHub เพื่อสำรองข้อมูลสินค้าและประวัติสต็อกเป็นไฟล์ JSON ลงใน Repository ของคุณโดยตรง
              </p>
            </div>
          </div>

          {!ghUser ? (
            <button
              type="button"
              onClick={handleConnectGitHub}
              disabled={connecting || configured === false}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2942] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderGit2 className="w-4 h-4" />
              {connecting ? 'กำลังรอการยืนยัน...' : 'เชื่อมต่อบัญชี GitHub'}
            </button>
          ) : (
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                {ghUser.avatarUrl && (
                  <img
                    src={ghUser.avatarUrl}
                    alt={ghUser.login}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover"
                  />
                )}
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">{ghUser.name}</div>
                  <div className="font-mono text-slate-500">@{ghUser.login}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                ตัดการเชื่อมต่อ
              </button>
            </div>
          )}
        </div>

        {/* Setup Guide when GITHUB_CLIENT_ID/SECRET not configured */}
        {configured === false && (
          <div className="mt-5 p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3 text-sm text-slate-800">
            <div className="font-semibold text-amber-900">
              ขั้นตอนตั้งค่า GitHub OAuth App (ทำครั้งเดียวก่อนใช้งาน):
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-slate-700">
              <li>
                เปิดหน้า{' '}
                <a
                  href="https://github.com/settings/developers"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#1D63DC] underline font-medium"
                >
                  GitHub Developer Settings
                </a>{' '}
                แล้วสร้าง OAuth App ใหม่
              </li>
              <li>
                ตั้งค่า Authorization callback URL เป็น:
                <div className="mt-1 flex items-center gap-2">
                  <code className="px-2.5 py-1 rounded bg-white border border-amber-200 font-mono text-xs text-slate-900 break-all">
                    {currentCallbackUrl || `${serverAppUrl}/auth/callback`}
                  </code>
                  {currentCallbackUrl && (
                    <button
                      type="button"
                      onClick={() => copyCallback(currentCallbackUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-amber-200 text-xs font-medium hover:bg-amber-100 cursor-pointer shrink-0"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUrl ? 'คัดลอกแล้ว' : 'คัดลอก'}
                    </button>
                  )}
                </div>
              </li>
              <li>
                นำค่า <code className="font-mono font-semibold">GITHUB_CLIENT_ID</code> และ{' '}
                <code className="font-mono font-semibold">GITHUB_CLIENT_SECRET</code> ไปใส่ในเมนู{' '}
                <strong>Secrets</strong> ของ AI Studio แล้วรีเฟรชหน้าเว็บ
              </li>
            </ol>
          </div>
        )}
      </div>

      {/* Connected Repository Backup Form */}
      {ghUser && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                สำรองข้อมูลคลังสินค้าไปยัง GitHub Repository
              </h3>
              <p className="text-xs text-slate-500">
                ข้อมูลที่จะบันทึก: สินค้าทั้งหมด ({products.length} รายการ), หมวดหมู่ ({categories.length}), และประวัติล่าสุด
              </p>
            </div>
            <button
              type="button"
              onClick={() => ghToken && fetchRepos(ghToken)}
              disabled={loadingRepos}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRepos ? 'animate-spin' : ''}`} />
              รีเฟรช Repo
            </button>
          </div>

          <form onSubmit={handleBackupToGitHub} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เลือก Repository *
                </label>
                <select
                  required
                  value={selectedRepoFull}
                  onChange={(e) => {
                    setSelectedRepoFull(e.target.value);
                    const found = repos.find((r) => r.fullName === e.target.value);
                    if (found) setBranch(found.defaultBranch || 'main');
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {repos.length === 0 && <option value="">กำลังโหลด หรือไม่พบ Repository</option>}
                  {repos.map((r) => (
                    <option key={r.id} value={r.fullName}>
                      {r.fullName} {r.isPrivate ? '(Private)' : '(Public)'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Branch *
                </label>
                <div className="relative">
                  <GitBranch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  พาธไฟล์ใน Repository *
                </label>
                <input
                  type="text"
                  required
                  value={filePath}
                  onChange={(e) => setFilePath(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Commit Message *
                </label>
                <input
                  type="text"
                  required
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={backingUp || !selectedRepoFull}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D63DC] hover:bg-[#174EB0] disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                {backingUp ? 'กำลังบันทึกไฟล์ขึ้น GitHub...' : 'สำรองข้อมูลสต็อกไปยัง GitHub'}
              </button>

              {lastBackupUrl && (
                <a
                  href={lastBackupUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D63DC] hover:underline"
                >
                  เปิดดูไฟล์บน GitHub
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
