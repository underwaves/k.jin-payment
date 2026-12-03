/**
 * ============================================================================
 * sweetiecherry 🍒 - Cloudflare Worker Backend API + KV Storage
 * ============================================================================
 * จัดการ API สำหรับหน้าเว็บหลักและระบบหลังบ้าน (/admin):
 * - GET  /api/config         -> อ่านข้อมูลร้านล่าสุดจาก KV (หรือ fallback ไปยัง payments.json)
 * - GET  /api/media/:key     -> แสดงรูปภาพที่อัปโหลดจากหลังบ้าน (qr / banner)
 * - POST /api/admin/login    -> เข้าสู่ระบบหลังบ้าน (เทียบผ่าน SHA-256 + timingSafeEqual)
 * - POST /api/admin/logout   -> ออกจากระบบ
 * - GET  /api/admin/me       -> ตรวจสอบสถานะการเข้าสู่ระบบ
 * - PUT  /api/admin/config   -> บันทึกข้อมูลร้านลง Cloudflare KV
 * - POST /api/admin/upload   -> อัปโหลดรูป QR หรือแบนเนอร์ลง Cloudflare KV
 * - POST /api/admin/reset    -> รีเซ็ตกลับไปใช้ค่าเริ่มต้นจาก payments.json
 *
 * รหัสผ่านหลังบ้านตั้งผ่าน Wrangler Secret (ไม่ฝังในโค้ด):
 *   npx wrangler secret put ADMIN_PASSWORD
 *   npx wrangler secret put SESSION_SECRET
 * ============================================================================
 */

const COOKIE_NAME = 'sc_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 วัน
const MAX_CONFIG_BYTES = 300 * 1024; // 300 KB
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const SAFE_MEDIA_KEY_RE = /^[a-z0-9_-]{1,48}$/i;

const textEncoder = new TextEncoder();

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        console.error(JSON.stringify({ event: 'api_error', path: pathname, error: String(err) }));
        return jsonResponse({ ok: false, error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' }, 500);
      }
    }

    // เสิร์ฟไฟล์หน้าเว็บและหน้าแอดมิน (/admin) จาก Cloudflare Assets
    return env.ASSETS.fetch(request);
  }
};

async function handleApi(request, env, url) {
  const { pathname } = url;
  const method = request.method.toUpperCase();

  // 1. Public: อ่านข้อมูลร้านล่าสุด
  if (pathname === '/api/config' && method === 'GET') {
    return handleGetConfig(request, env, url);
  }

  // 2. Public: อ่านรูปภาพที่อัปโหลดผ่านหลังบ้าน (qr / banner)
  if (pathname.startsWith('/api/media/') && method === 'GET') {
    const mediaKey = pathname.slice('/api/media/'.length).replace(/[^a-z0-9_-]/gi, '');
    return handleGetMedia(env, mediaKey);
  }

  // 3. Admin Auth: ตรวจสอบสถานะล็อกอิน (ถ้าเซสชันไม่ถูกต้อง/รหัสถูกเปลี่ยน จะล้างคุกกี้เก่าทันที)
  if (pathname === '/api/admin/me' && method === 'GET') {
    const authed = await isAuthenticated(request, env);
    const configured = Boolean(env.ADMIN_PASSWORD);
    const extraHeaders = !authed && request.headers.get('cookie')?.includes(COOKIE_NAME)
      ? { 'Set-Cookie': buildCookie('', 0, url.protocol === 'https:') }
      : {};
    return jsonResponse({ ok: true, authenticated: authed, configured }, 200, extraHeaders);
  }

  // 4. Admin Auth: ล็อกอิน
  if (pathname === '/api/admin/login' && method === 'POST') {
    return handleLogin(request, env, url);
  }

  // 5. Admin Auth: ล็อกเอาต์
  if (pathname === '/api/admin/logout' && method === 'POST') {
    return jsonResponse(
      { ok: true },
      200,
      { 'Set-Cookie': buildCookie('', 0, url.protocol === 'https:') }
    );
  }

  // --- Routes ด้านล่างต้องล็อกอินก่อนทั้งหมด ---
  if (pathname.startsWith('/api/admin/')) {
    const authed = await isAuthenticated(request, env);
    if (!authed) {
      return jsonResponse({ ok: false, error: 'กรุณาเข้าสู่ระบบหลังบ้านก่อนดำเนินการค่ะ' }, 401);
    }

    if (pathname === '/api/admin/config' && method === 'PUT') {
      return handleSaveConfig(request, env);
    }

    if (pathname === '/api/admin/upload' && method === 'POST') {
      return handleUploadMedia(request, env);
    }

    if (pathname === '/api/admin/reset' && method === 'POST') {
      return handleResetConfig(request, env, url);
    }
  }

  return jsonResponse({ ok: false, error: 'Not Found' }, 404);
}

/**
 * อ่าน config จาก KV หากยังไม่มีจะใช้ค่าเริ่มต้นจาก public/payments.json
 */
async function handleGetConfig(request, env, url) {
  const stored = await env.PAYMENT_CONFIG.get('config');
  if (stored) {
    return new Response(stored, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  }

  // Fallback ไปอ่านไฟล์ payments.json เริ่มต้นจาก Static Assets
  const assetUrl = new URL('/payments.json', url.origin);
  const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString()));
  if (!assetRes.ok) {
    return jsonResponse({ ok: false, error: 'ไม่พบไฟล์ตั้งค่าเริ่มต้น' }, 500);
  }

  return new Response(assetRes.body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

/**
 * เสิร์ฟรูปภาพที่อัปโหลดเก็บไว้ใน KV (qr หรือ banner)
 */
async function handleGetMedia(env, mediaKey) {
  if (!SAFE_MEDIA_KEY_RE.test(mediaKey)) {
    return jsonResponse({ ok: false, error: 'ไม่พบรูปภาพที่ร้องขอ' }, 404);
  }

  const result = await env.PAYMENT_CONFIG.getWithMetadata(`upload:${mediaKey}`, {
    type: 'arrayBuffer'
  });

  if (!result || !result.value) {
    return jsonResponse({ ok: false, error: 'ยังไม่มีรูปที่อัปโหลด' }, 404);
  }

  const contentType = result.metadata?.contentType || 'image/png';
  return new Response(result.value, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

/**
 * ตรวจสอบรหัสผ่านหลังบ้านด้วย SHA-256 + timingSafeEqual
 */
async function handleLogin(request, env, url) {
  if (!env.ADMIN_PASSWORD) {
    return jsonResponse(
      { ok: false, error: 'ยังไม่ได้ตั้งค่ารหัสผ่าน ADMIN_PASSWORD บน Cloudflare Workers' },
      503
    );
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 4096) {
    return jsonResponse({ ok: false, error: 'ข้อมูลคำขอมีขนาดใหญ่เกินไป' }, 413);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400);
  }

  const inputPassword = typeof body?.password === 'string' ? body.password : '';
  const isValid = await timingSafeCompareStrings(inputPassword, env.ADMIN_PASSWORD);

  if (!isValid) {
    return jsonResponse({ ok: false, error: 'รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้งค่ะ' }, 401);
  }

  const token = await createSessionToken(env);
  return jsonResponse(
    { ok: true, message: 'เข้าสู่ระบบสำเร็จ 🍒' },
    200,
    { 'Set-Cookie': buildCookie(token, SESSION_TTL_SECONDS, url.protocol === 'https:') }
  );
}

/**
 * บันทึกข้อมูลร้านลง KV
 */
async function handleSaveConfig(request, env) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_CONFIG_BYTES) {
    return jsonResponse({ ok: false, error: 'ไฟล์ข้อมูลมีขนาดใหญ่เกินกำหนด' }, 413);
  }

  const rawText = await request.text();
  if (textEncoder.encode(rawText).byteLength > MAX_CONFIG_BYTES) {
    return jsonResponse({ ok: false, error: 'ไฟล์ข้อมูลมีขนาดใหญ่เกินกำหนด' }, 413);
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return jsonResponse({ ok: false, error: 'ข้อมูล JSON ไม่ถูกต้อง' }, 400);
  }

  if (!parsed || typeof parsed !== 'object' || !parsed.shop || !Array.isArray(parsed.channels)) {
    return jsonResponse({ ok: false, error: 'โครงสร้างข้อมูลร้านไม่ครบถ้วน' }, 400);
  }

  const updatedAt = new Date().toISOString();
  parsed._updatedAt = updatedAt;

  await env.PAYMENT_CONFIG.put('config', JSON.stringify(parsed));
  return jsonResponse({ ok: true, updatedAt, message: 'บันทึกข้อมูลเรียบร้อยแล้ว 🍒' });
}

/**
 * อัปโหลดรูปภาพ (QR Code หรือ แบนเนอร์) เก็บลง KV
 */
async function handleUploadMedia(request, env) {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('multipart/form-data')) {
    return jsonResponse({ ok: false, error: 'กรุณาส่งไฟล์แบบ multipart/form-data' }, 400);
  }

  const formData = await request.formData();
  const type = String(formData.get('type') || '').trim();
  const file = formData.get('file');

  if (!SAFE_MEDIA_KEY_RE.test(type)) {
    return jsonResponse({ ok: false, error: 'ชื่อช่องเก็บรูปไม่ถูกต้อง' }, 400);
  }

  if (!file || typeof file === 'string') {
    return jsonResponse({ ok: false, error: 'ไม่พบไฟล์รูปภาพที่อัปโหลด' }, 400);
  }

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return jsonResponse({ ok: false, error: 'รองรับเฉพาะไฟล์ภาพ PNG, JPG หรือ WebP เท่านั้นค่ะ' }, 400);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return jsonResponse({ ok: false, error: 'ขนาดไฟล์ต้องไม่เกิน 4 MB ค่ะ' }, 413);
  }

  const buffer = await file.arrayBuffer();
  await env.PAYMENT_CONFIG.put(`upload:${type}`, buffer, {
    metadata: {
      contentType: file.type,
      uploadedAt: new Date().toISOString()
    }
  });

  const version = Date.now();
  return jsonResponse({
    ok: true,
    type,
    url: `/api/media/${type}?v=${version}`,
    message: 'อัปโหลดรูปภาพเรียบร้อยแล้ว 🍒'
  });
}

/**
 * คืนค่าข้อมูลกลับเป็นค่าเริ่มต้นจาก payments.json (และล้างรูปที่อัปโหลดทั้งหมดใน KV)
 */
async function handleResetConfig(request, env, url) {
  await env.PAYMENT_CONFIG.delete('config');
  const uploaded = await env.PAYMENT_CONFIG.list({ prefix: 'upload:' });
  if (uploaded && Array.isArray(uploaded.keys)) {
    await Promise.all(uploaded.keys.map((k) => env.PAYMENT_CONFIG.delete(k.name)));
  }

  const assetUrl = new URL('/payments.json', url.origin);
  const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString()));
  const defaultConfig = assetRes.ok ? await assetRes.json() : null;

  return jsonResponse({
    ok: true,
    config: defaultConfig,
    message: 'คืนค่าข้อมูลเริ่มต้นเรียบร้อยแล้วค่ะ'
  });
}

/* ============================================================================
 * Web Crypto Auth Helpers (HMAC-SHA256 Session + Timing-Safe Password Check)
 * ============================================================================ */

async function timingSafeCompareStrings(a, b) {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(a)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(b))
  ]);
  return crypto.subtle.timingSafeEqual(hashA, hashB);
}

/**
 * สร้างกุญแจเซ็น Session โดยผูกทั้ง SESSION_SECRET และ ADMIN_PASSWORD เข้าด้วยกัน
 * ทำให้ทุกครั้งที่มีการเปลี่ยน ADMIN_PASSWORD เซสชันเดิมทั้งหมดจะหมดอายุทันทีและต้องล็อกอินใหม่ทุกเครื่อง
 */
async function getSigningKey(env) {
  const secretPart = env.SESSION_SECRET || env.ADMIN_PASSWORD || '';
  const combined = `${secretPart}:${env.ADMIN_PASSWORD || ''}:session-v2`;
  const keyMaterial = await crypto.subtle.digest('SHA-256', textEncoder.encode(combined));
  return crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function createSessionToken(env) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const nonce = crypto.randomUUID();
  const payload = `${exp}.${nonce}`;
  const key = await getSigningKey(env);
  const sigBuf = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payload));
  const sigB64 = bufferToBase64Url(sigBuf);
  return `${payload}.${sigB64}`;
}

async function verifySessionToken(token, env) {
  if (!token || !env.ADMIN_PASSWORD) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  const [expStr, nonce, sigB64] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const payload = `${expStr}.${nonce}`;
  const key = await getSigningKey(env);
  const sigBytes = base64UrlToUint8Array(sigB64);
  if (!sigBytes) return false;

  return crypto.subtle.verify('HMAC', key, sigBytes, textEncoder.encode(payload));
}

async function isAuthenticated(request, env) {
  const cookieHeader = request.headers.get('cookie') || '';
  const cookies = parseCookies(cookieHeader);
  const token = cookies[COOKIE_NAME];
  if (!token) return false;
  return verifySessionToken(token, env);
}

function parseCookies(header) {
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function buildCookie(value, maxAge, isHttps) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function bufferToBase64Url(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(str) {
  try {
    const pad = '='.repeat((4 - (str.length % 4)) % 4);
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}
