// 트리에 걸린 오너먼트를 보관함(Vercel Blob)에 저장하고 읽는다.
// 보관함이 연결되지 않은 내 컴퓨터 시험용으로는 메모리에 잠깐 담아 둔다.
import { put, list, del, head } from '@vercel/blob';
import { nearestFree, overlaps } from './place';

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

// ── 겹치지 않게 자리 맡기 ──
// 저장이 끝나기 전에도 다른 사람이 같은 자리를 못 쓰도록 잠깐(15초) 맡아 둔다
g.__held = g.__held || {}; // tree -> Map(id -> { id, type, x, y, s, until })
const SAME = 0.77; // 화면과 서버의 작은 계산 차이는 봐준다

function withHeld(t, items) {
  const held = g.__held[t];
  if (!held) return items;
  for (const [id, h] of held) if (Date.now() > h.until) held.delete(id);
  return [...items.filter((x) => !held.has(x.id)), ...held.values()];
}

// 겹치면 가장 가까운 빈자리로 비켜 주고 그 자리를 맡는다. 빈자리가 없으면 null
function holdSpot(t, id, d, items, scatter = 0) {
  const others = withHeld(t, items);
  const spot = overlaps(d, others, id, SAME) ? nearestFree(d, others, id, scatter) : { x: d.x, y: d.y, s: d.s };
  if (spot) {
    g.__held[t] = g.__held[t] || new Map();
    g.__held[t].set(id, { id, type: d.type, ...spot, until: Date.now() + 15000 });
  }
  return spot;
}

// 저장한 뒤 한 번 더 확인: 다른 서버에서 같은 순간에 같은 자리를 저장했으면 나중 사람이 비킨다
async function recheck(t, item) {
  let cur = item;
  const stamp = (x) => x.v || x.ts;
  for (let i = 0, waits = 0; i < 10; i++) {
    const all = await places(t);
    const hit = all.filter((x) => x.id !== cur.id && overlaps(cur, [x], null, SAME));
    if (!hit.length) return cur;
    const first = hit.every((x) => stamp(cur) < stamp(x) || (stamp(cur) === stamp(x) && cur.id < x.id));
    if (first && waits < 3) { // 내가 먼저면 상대가 비킬 시간을 준다
      waits++;
      await new Promise((ok) => setTimeout(ok, 500 + Math.random() * 400));
      continue;
    }
    const spot = holdSpot(t, cur.id, cur, all, 6 + i * 3);
    if (!spot) return cur;
    cur = await writeMoved(t, cur, spot);
  }
  return cur;
}

// 새 위치를 새 파일로 쓰고 예전 파일을 지운다
async function writeMoved(t, it, pos) {
  const { pathname: oldPath, paths: oldPaths, ...rest } = it;
  const item = { ...rest, ...pos, v: Math.max(Date.now(), (it.v || 0) + 1) };
  if (!hasBlob()) {
    g.__treeMem[t] = (g.__treeMem[t] || []).map((x) => (x.id === it.id ? item : x));
    return item;
  }
  const pathname = fileName(t, item);
  await put(pathname, JSON.stringify(item), {
    access: 'public', addRandomSuffix: false, contentType: 'application/json',
    cacheControlMaxAge: 31536000,
  });
  item.pathname = pathname;
  g.__metaCache[pathname] = item;
  const c = g.__listCache[t];
  if (c) c.items = c.items.map((x) => (x.id === it.id ? { ...item, paths: [pathname] } : x));
  // 예전 파일이 남아도 v가 큰 쪽을 쓰므로 지우기 실패는 넘어간다
  try { await del(oldPaths || [oldPath]); } catch (e) { console.error(e); }
  return item;
}

async function listBlobs(t) {
  const blobs = [];
  let cursor;
  do {
    const r = await list({ prefix: `trees/${t}/m/`, cursor, limit: 1000 });
    blobs.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return blobs;
}

// 파일 이름에 자리를 적어 둔다: 막 저장한 파일은 내용이 바로 안 읽힐 수 있지만 이름은 목록에 곧장 나온다
const fileName = (t, it) => `trees/${t}/m/${it.ts}-${it.id}-${it.v || 0}~${[it.type, it.x * 100, it.y * 100, it.s * 100].map(Math.round).join('_')}.json`;

// 지금 걸려 있는 자리들(겹침 확인용)
async function places(t) {
  if (!hasBlob()) return g.__treeMem[t] || [];
  const byId = new Map();
  let old = null; // 이름에 자리가 없는 예전 파일용
  for (const b of await listBlobs(t)) {
    const m = b.pathname.match(/\/m\/(\d+)-([a-z0-9]+)-(\d+)~(\d+)_(\d+)_(\d+)_(\d+)\.json$/);
    let p;
    if (m) p = { id: m[2], ts: +m[1], v: +m[3], type: +m[4], x: m[5] / 100, y: m[6] / 100, s: m[7] / 100 };
    else {
      p = g.__metaCache[b.pathname];
      if (!p) {
        old = old || await listAll(t, true);
        p = g.__metaCache[b.pathname];
      }
    }
    if (p && !((byId.get(p.id)?.v || 0) > (p.v || 0))) byId.set(p.id, p);
  }
  return [...byId.values()];
}

async function listAll(t, fresh = false) {
  if (!hasBlob()) return g.__treeMem[t] || [];
  const c = g.__listCache[t];
  if (!fresh && c && Date.now() - c.at < LIST_TTL) return c.items;
  const blobs = await listBlobs(t);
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
  const spot = holdSpot(t, id, data, await places(t), 3);
  if (!spot) return { ok: false, status: 409, error: '빈자리가 없어요. 크기를 줄여서 다시 해 보세요.' };
  const ts = Date.now();
  const tokenHash = await sha(data.token);
  const base = {
    id, ts, type: data.type, ...spot, r: data.r,
    name: data.name, msg: data.msg, tokenHash,
  };
  if (!hasBlob()) {
    const item = { ...base, img: data.img };
    (g.__treeMem[t] = g.__treeMem[t] || []).push(item);
    return { ok: true, item: publicItem(item) };
  }
  const b64 = data.img.split(',')[1];
  const mime = data.img.slice(5, data.img.indexOf(';'));
  const ext = mime.includes('png') ? 'png' : 'webp';
  const imgPath = `trees/${t}/i/${id}.${ext}`;
  const img = await put(imgPath, Buffer.from(b64, 'base64'), {
    access: 'public', addRandomSuffix: false, contentType: mime,
    cacheControlMaxAge: 31536000,
  });
  const item = { ...base, img: img.url, imgPath };
  const pathname = fileName(t, item);
  await put(pathname, JSON.stringify(item), {
    access: 'public', addRandomSuffix: false, contentType: 'application/json',
    cacheControlMaxAge: 31536000,
  });
  item.pathname = pathname;
  g.__metaCache[pathname] = item;
  const c = g.__listCache[t];
  if (c) c.items = [...c.items, item];
  return { ok: true, item: publicItem(await recheck(t, item)) };
}

// 이미 건 오너먼트 옮기기: 새 위치를 새 파일로 쓰고 예전 파일을 지운다
export async function moveOrnament(t, id, pos, { token, admin }) {
  const items = await listAll(t, true);
  const it = items.find((x) => x.id === id);
  if (!it) return { ok: false, status: 404, error: '이미 없는 오너먼트예요.' };
  if (!admin && (!token || (await sha(token)) !== it.tokenHash)) {
    return { ok: false, status: 403, error: '내가 건 오너먼트만 옮길 수 있어요.' };
  }
  const spot = holdSpot(t, id, { ...pos, type: it.type }, await places(t), 3);
  if (!spot) return { ok: false, status: 409, error: '빈자리가 없어요. 크기를 줄여서 다시 해 보세요.' };
  const moved = await writeMoved(t, it, { ...pos, ...spot });
  return { ok: true, item: publicItem(hasBlob() ? await recheck(t, moved) : moved) };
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
  g.__held[t]?.delete(id);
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
