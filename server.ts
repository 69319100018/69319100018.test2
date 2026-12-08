import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;

interface PendingState {
  redirectUri: string;
  createdAt: number;
}

interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

interface GitHubSession {
  accessToken: string;
  user: GitHubUser;
  createdAt: number;
}

interface HandshakePayload {
  sessionToken: string;
  user: GitHubUser;
  createdAt: number;
}

const pendingStates = new Map<string, PendingState>();
const handshakes = new Map<string, HandshakePayload>();
const sessions = new Map<string, GitHubSession>();

const STATE_TTL_MS = 10 * 60 * 1000;
const HANDSHAKE_TTL_MS = 2 * 60 * 1000;

function cleanupExpired() {
  const now = Date.now();
  for (const [k, v] of pendingStates) {
    if (now - v.createdAt > STATE_TTL_MS) pendingStates.delete(k);
  }
  for (const [k, v] of handshakes) {
    if (now - v.createdAt > HANDSHAKE_TTL_MS) handshakes.delete(k);
  }
}

function isAllowedOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname.endsWith('.run.app')
    );
  } catch {
    return false;
  }
}

function resolveBaseUrl(req: Request): string {
  const clientOrigin = typeof req.query.origin === 'string' ? req.query.origin : '';
  if (clientOrigin && isAllowedOrigin(clientOrigin)) {
    return clientOrigin;
  }
  const envAppUrl = process.env.APP_URL;
  if (envAppUrl && envAppUrl !== 'MY_APP_URL' && isAllowedOrigin(envAppUrl)) {
    return envAppUrl.replace(/\/+$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}`;
}

function isValidRepoSegment(val: string): boolean {
  return /^[a-zA-Z0-9._\-]{1,100}$/.test(val);
}

function isValidFilePath(val: string): boolean {
  return (
    val.length >= 1 &&
    val.length <= 200 &&
    !val.startsWith('/') &&
    !val.includes('..') &&
    /^[a-zA-Z0-9._\-/]+$/.test(val)
  );
}

interface AuthedRequest extends Request {
  ghSession?: GitHubSession;
  ghToken?: string;
}

function requireGitHubSession(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'กรุณาเชื่อมต่อบัญชี GitHub ก่อนทำรายการ' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = sessions.get(token);
  if (!session) {
    res.status(401).json({ error: 'เซสชัน GitHub หมดอายุ กรุณาเชื่อมต่อใหม่' });
    return;
  }
  req.ghSession = session;
  req.ghToken = token;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/github/status', (_req, res) => {
    const configured = Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
    );
    const appUrl =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL.replace(/\/+$/, '')
        : '';
    res.json({ configured, appUrl });
  });

  app.get('/api/github/auth-url', (req, res) => {
    cleanupExpired();
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      res.status(400).json({
        error: 'ยังไม่ได้ตั้งค่า GITHUB_CLIENT_ID และ GITHUB_CLIENT_SECRET ใน Secrets',
      });
      return;
    }

    const baseUrl = resolveBaseUrl(req);
    const redirectUri = `${baseUrl}/auth/callback`;
    const state = crypto.randomBytes(24).toString('hex');
    pendingStates.set(state, { redirectUri, createdAt: Date.now() });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'repo read:user',
      state,
    });

    res.json({
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
      redirectUri,
    });
  });

  const handleOAuthCallback = async (req: Request, res: Response) => {
    cleanupExpired();
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

    if (oauthError) {
      res.status(400).send(`
        <html><body style="font-family: sans-serif; padding: 24px;">
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'GITHUB_OAUTH_ERROR', error: ${JSON.stringify(oauthError)} }, '*');
              window.close();
            }
          </script>
          <p>การเชื่อมต่อ GitHub ถูกยกเลิก (${oauthError})</p>
        </body></html>
      `);
      return;
    }

    const savedState = pendingStates.get(state);
    if (!code || !state || !savedState) {
      res.status(400).send('<p>Invalid or expired OAuth state. Please close and try again.</p>');
      return;
    }
    pendingStates.delete(state);

    const clientId = process.env.GITHUB_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() || '';

    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: savedState.redirectUri,
        }),
      });

      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error_description || 'Token exchange failed');
      }

      const userRes = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': '69319100018-Test-WMS',
        },
      });

      if (!userRes.ok) {
        throw new Error('Failed to fetch GitHub profile');
      }

      const ghProfile = (await userRes.json()) as {
        login: string;
        name?: string;
        avatar_url?: string;
        html_url?: string;
      };

      const user: GitHubUser = {
        login: ghProfile.login,
        name: ghProfile.name || ghProfile.login,
        avatarUrl: ghProfile.avatar_url || '',
        htmlUrl: ghProfile.html_url || `https://github.com/${ghProfile.login}`,
      };

      const sessionToken = crypto.randomBytes(32).toString('hex');
      sessions.set(sessionToken, {
        accessToken: tokenJson.access_token,
        user,
        createdAt: Date.now(),
      });

      const handshakeCode = crypto.randomBytes(24).toString('hex');
      handshakes.set(handshakeCode, {
        sessionToken,
        user,
        createdAt: Date.now(),
      });

      res.send(`
        <html>
          <body style="font-family: sans-serif; padding: 24px; text-align: center;">
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'GITHUB_OAUTH_SUCCESS', handshakeCode: ${JSON.stringify(handshakeCode)} }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>เชื่อมต่อ GitHub สำเร็จ หน้าต่างนี้จะปิดโดยอัตโนมัติ...</p>
          </body>
        </html>
      `);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OAuth callback error';
      console.error('GitHub OAuth error:', msg);
      res.status(500).send(`
        <html><body style="font-family: sans-serif; padding: 24px;">
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'GITHUB_OAUTH_ERROR', error: ${JSON.stringify(msg)} }, '*');
              window.close();
            }
          </script>
          <p>เกิดข้อผิดพลาดในการเชื่อมต่อ GitHub: ${msg}</p>
        </body></html>
      `);
    }
  };

  app.get(['/auth/callback', '/auth/callback/'], handleOAuthCallback);

  app.post('/api/github/session', (req, res) => {
    cleanupExpired();
    const handshakeCode =
      typeof req.body?.handshakeCode === 'string' ? req.body.handshakeCode : '';
    const payload = handshakes.get(handshakeCode);
    if (!payload) {
      res.status(400).json({ error: 'รหัสยืนยันหมดอายุหรือไม่ถูกต้อง' });
      return;
    }
    handshakes.delete(handshakeCode);
    res.json({ token: payload.sessionToken, user: payload.user });
  });

  app.get('/api/github/repos', requireGitHubSession, async (req: AuthedRequest, res) => {
    try {
      const ghRes = await fetch(
        'https://api.github.com/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator',
        {
          headers: {
            Authorization: `Bearer ${req.ghSession!.accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': '69319100018-Test-WMS',
          },
        }
      );
      if (!ghRes.ok) {
        res.status(ghRes.status).json({ error: 'ไม่สามารถดึงรายการ Repository จาก GitHub ได้' });
        return;
      }
      const repos = (await ghRes.json()) as Array<{
        id: number;
        name: string;
        full_name: string;
        private: boolean;
        default_branch: string;
        html_url: string;
        owner: { login: string };
      }>;

      res.json({
        repos: repos.map((r) => ({
          id: r.id,
          name: r.name,
          fullName: r.full_name,
          owner: r.owner.login,
          isPrivate: r.private,
          defaultBranch: r.default_branch || 'main',
          htmlUrl: r.html_url,
        })),
      });
    } catch (err) {
      console.error('GitHub repos fetch error:', err);
      res.status(500).json({ error: 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อ GitHub API' });
    }
  });

  app.post('/api/github/backup', requireGitHubSession, async (req: AuthedRequest, res) => {
    const owner = typeof req.body?.owner === 'string' ? req.body.owner.trim() : '';
    const repo = typeof req.body?.repo === 'string' ? req.body.repo.trim() : '';
    const branch = typeof req.body?.branch === 'string' ? req.body.branch.trim() : 'main';
    const filePath = typeof req.body?.filePath === 'string' ? req.body.filePath.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content : '';
    const commitMessage =
      typeof req.body?.commitMessage === 'string' && req.body.commitMessage.trim()
        ? req.body.commitMessage.trim().slice(0, 140)
        : 'Backup WMS inventory snapshot';

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo) || !isValidRepoSegment(branch)) {
      res.status(400).json({ error: 'ชื่อ Repository หรือ Branch ไม่ถูกต้อง' });
      return;
    }
    if (!isValidFilePath(filePath) || !content) {
      res.status(400).json({ error: 'พาธไฟล์หรือข้อมูลสำรองไม่ถูกต้อง' });
      return;
    }

    const encodedPath = filePath
      .split('/')
      .map((seg: string) => encodeURIComponent(seg))
      .join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
    const headers = {
      Authorization: `Bearer ${req.ghSession!.accessToken}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': '69319100018-Test-WMS',
    };

    try {
      // Check if file already exists to retrieve sha
      let existingSha: string | undefined;
      const checkRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
      if (checkRes.ok) {
        const existingJson = (await checkRes.json()) as { sha?: string };
        existingSha = existingJson.sha;
      }

      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: commitMessage,
          content: Buffer.from(content, 'utf-8').toString('base64'),
          branch,
          ...(existingSha ? { sha: existingSha } : {}),
        }),
      });

      const putJson = (await putRes.json()) as {
        content?: { html_url?: string };
        commit?: { sha?: string; html_url?: string };
        message?: string;
      };

      if (!putRes.ok) {
        res.status(putRes.status).json({
          error: putJson.message || 'ไม่สามารถบันทึกไฟล์ไปยัง GitHub Repository ได้',
        });
        return;
      }

      res.json({
        success: true,
        fileUrl: putJson.content?.html_url || '',
        commitUrl: putJson.commit?.html_url || '',
        commitSha: putJson.commit?.sha || '',
      });
    } catch (err) {
      console.error('GitHub backup error:', err);
      res.status(500).json({ error: 'เกิดข้อผิดพลาดระหว่างอัปโหลดข้อมูลไปยัง GitHub' });
    }
  });

  app.post('/api/github/logout', requireGitHubSession, (req: AuthedRequest, res) => {
    if (req.ghToken) {
      sessions.delete(req.ghToken);
    }
    res.json({ ok: true });
  });

  // Mount Vite middleware in dev or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`69319100018.Test server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
