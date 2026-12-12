// 트리에 걸린 오너먼트를 보관함(Vercel Blob)에 저장하고 읽는다.
// 보관함이 연결되지 않은 내 컴퓨터 시험용으로는 메모리에 잠깐 담아 둔다.
import { put, list, del, head } from '@vercel/blob';

// 내 컴퓨터 시험(npm run dev)에서는 진짜 보관함을 쓰지 않는다 → 실제 트리에 시험 오너먼트가 섞이지 않게
// (일부러 쓰려면 USE_REAL_BLOB=1)
const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN)
  && (process.env.NODE_ENV === 'production' || process.env.USE_REAL_BLOB === '1');

// 메모리 보관(시험용) + 보관함 읽기 결과 기억
const g = globalThis;
g.__treeMem = g.__treeMem || {};          // 시험용: { tree: [item...] }
g.__metaCache = g.__metaCache || {};      // 보관함 메타 파일(한 번 쓰면 안 바뀜): pathname -> item
g.__listCache = g.__listCache || {};      // tree -> { at, items }

const LIST_TTL = 3000; // 3초 동안은 다시 묻지 않는다 (보관함 사용량 아끼기)

export function validTree(t) {
  return typeof t === 'string' && /^[a-z0-9-]{1,24}$/.test(t);
}

function publicItem(it) {
  const { tokenHash, pathname, imgPath, paths, ...rest } = it;
  return rest;
}

export async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Buffer.from(buf).toString('hex');
}

async function listAll(t) {
  if (!hasBlob()) return g.__treeMem[t] || [];
  const c = g.__listCache[t];
  if (c && Date.now() - c.at < LIST_TTL) return c.items;
  const blobs = [];
  let cursor;
  do {
    const r = await list({ prefix: `trees/${t}/m/`, cursor, limit: 1000 });
    blobs.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const items = await Promise.all(
    blobs.map(async (b) => {
      if (g.__metaCache[b.pathname]) return g.__metaCache[b.pathname];
      try {
        const res = await fetch(b.url, { cache: 'no-store' });
        if (!res.ok) return null;
        const it = await res.json();
        it.pathname = b.pathname;
        g.__metaCache[b.pathname] = it;
        return it;
      } catch {
        return null;
      }
    }),
  );
  // 옮긴 오너먼트는 새 파일로 저장되므로, 같은 id 중 가장 나중 것(v)만 쓴다
  const byId = new Map();
  for (const it of items.filter(Boolean)) {
    const old = byId.get(it.id);
    const paths = [...(old?.paths || []), it.pathname];
    byId.set(it.id, { ...(old && (old.v || 0) > (it.v || 0) ? old : it), paths });
  }
  const clean = [...byId.values()].sort((a, b) => a.ts - b.ts);
  g.__listCache[t] = { at: Date.now(), items: clean };
  return clean;
}

export async function getTree(t) {
  return (await listAll(t)).map(publicItem);
}

export async function addOrnament(t, data) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ts = Date.now();
  const tokenHash = await sha(data.token);
  const base = {
    id, ts, type: data.type, x: data.x, y: data.y, s: data.s, r: data.r,
    name: data.name, msg: data.msg, tokenHash,
  };
  if (!hasBlob()) {
    const item = { ...base, img: data.img };
    (g.__treeMem[t] = g.__treeMem[t] || []).push(item);
    return publicItem(item);
  }
  const b64 = data.img.split(',')[1];
  const mime = data.img.slice(5, data.img.indexOf(';'));
  const ext = mime.includes('png') ? 'png' : 'webp';
  const imgPath = `trees/${t}/i/${id}.${ext}`;
  const img = await put(imgPath, Buffer.from(b64, 'base64'), {
    access: 'public', addRandomSuffix: false, contentType: mime,
    cacheControlMaxAge: 31536000,
  });
  const pathname = `trees/${t}/m/${ts}-${id}.json`;
  const item = { ...base, img: img.url, imgPath };
  await put(pathname, JSON.stringify(item), {
    access: 'public', addRandomSuffix: false, contentType: 'application/json',
    cacheControlMaxAge: 31536000,
  });
  item.pathname = pathname;
  g.__metaCache[pathname] = item;
  const c = g.__listCache[t];
  if (c) c.items = [...c.items, item];
  return publicItem(item);
}

// 이미 건 오너먼트 옮기기: 새 위치를 새 파일로 쓰고 예전 파일을 지운다
export async function moveOrnament(t, id, pos, { token, admin }) {
  const items = await listAll(t);
  const it = items.find((x) => x.id === id);
  if (!it) return { ok: false, status: 404, error: '이미 없는 오너먼트예요.' };
  if (!admin && (!token || (await sha(token)) !== it.tokenHash)) {
    return { ok: false, status: 403, error: '내가 건 오너먼트만 옮길 수 있어요.' };
  }
  const { pathname: oldPath, paths: oldPaths, ...rest } = it;
  const item = { ...rest, ...pos, v: Math.max(Date.now(), (it.v || 0) + 1) };
  if (!hasBlob()) {
    g.__treeMem[t] = items.map((x) => (x.id === id ? item : x));
    return { ok: true, item: publicItem(item) };
  }
  const pathname = `trees/${t}/m/${it.ts}-${id}-${item.v}.json`;
  await put(pathname, JSON.stringify(item), {
    access: 'public', addRandomSuffix: false, contentType: 'application/json',
    cacheControlMaxAge: 31536000,
  });
  item.pathname = pathname;
  g.__metaCache[pathname] = item;
  const c = g.__listCache[t];
  if (c) c.items = c.items.map((x) => (x.id === id ? { ...item, paths: [pathname] } : x));
  // 예전 파일이 남아도 v가 큰 쪽을 쓰므로 지우기 실패는 넘어간다
  try { await del(oldPaths || [oldPath]); } catch (e) { console.error(e); }
  return { ok: true, item: publicItem(item) };
}

export async function removeOrnament(t, id, { token, admin }) {
  const items = hasBlob() ? await listAll(t) : g.__treeMem[t] || [];
  const it = items.find((x) => x.id === id);
  if (!it) return { ok: false, status: 404, error: '이미 없는 오너먼트예요.' };
  if (!admin) {
    if (!token || (await sha(token)) !== it.tokenHash) {
      return { ok: false, status: 403, error: '내가 건 오너먼트만 뗄 수 있어요.' };
    }
  }
  if (!hasBlob()) {
    g.__treeMem[t] = items.filter((x) => x.id !== id);
  } else {
    await del([...(it.paths || [it.pathname]), it.imgPath].filter(Boolean));
    delete g.__metaCache[it.pathname];
    const c = g.__listCache[t];
    if (c) c.items = c.items.filter((x) => x.id !== id);
  }
  return { ok: true };
}

// ── 트리 설정(이름·인사말·주최자) ─────────────────────────
// trees/<code>/config.json 한 개. list() 대신 head()로 찾고, 보관함 주소를 기억해 두었다가 곧장 읽는다.
g.__cfgCache = g.__cfgCache || {};
g.__cfgMem = g.__cfgMem || {};
let blobOrigin = '';

const DEFAULT_CFG = {
  title: '함께 꾸미는 크리스마스 트리',
  greeting: '오너먼트를 하나씩 꾸며서 우리 트리를 함께 완성해요.',
  host: '',
};

export async function getConfig(t) {
  if (g.__cfgCache[t]) return g.__cfgCache[t];
  let cfg = null;
  if (!hasBlob()) cfg = g.__cfgMem[t] || null;
  else {
    const path = `trees/${t}/config.json`;
    if (blobOrigin) {
      try {
        const r = await fetch(`${blobOrigin}/${path}`, { cache: 'no-store' });
        if (r.ok) cfg = await r.json();
      } catch {}
    }
    if (!cfg) {
      try {
        const info = await head(path);
        blobOrigin = new URL(info.url).origin;
        const r = await fetch(info.url, { cache: 'no-store' });
        if (r.ok) cfg = await r.json();
      } catch {}
    }
  }
  if (!cfg && (t === 'main' || t.startsWith('zz-'))) cfg = { ...DEFAULT_CFG };
  if (cfg) g.__cfgCache[t] = cfg;
  return cfg;
}

export function publicConfig(cfg) {
  if (!cfg) return null;
  const { keyHash, ...rest } = cfg;
  return rest;
}

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
function makeCode(len) {
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => ALPHABET[n % ALPHABET.length]).join('');
}

export async function createTree({ title, greeting, host }) {
  let code = '';
  for (let i = 0; i < 6 && !code; i++) {
    const c = makeCode(6);
    if (!(await getConfig(c))) code = c;
  }
  if (!code) code = makeCode(8);
  const key = makeCode(10);
  const cfg = { title, greeting, host, keyHash: await sha(key), created: Date.now() };
  if (!hasBlob()) g.__cfgMem[code] = cfg;
  else {
    await put(`trees/${code}/config.json`, JSON.stringify(cfg), {
      access: 'public', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60,
    });
  }
  g.__cfgCache[code] = cfg;
  return { code, key };
}

export async function isHost(t, key) {
  if (!key) return false;
  const cfg = await getConfig(t);
  return Boolean(cfg && cfg.keyHash && (await sha(key)) === cfg.keyHash);
}
