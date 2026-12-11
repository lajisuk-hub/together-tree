// 트리에 걸린 오너먼트를 보관함(Vercel Blob)에 저장하고 읽는다.
// 보관함이 연결되지 않은 내 컴퓨터 시험용으로는 메모리에 잠깐 담아 둔다.
import { put, list, del } from '@vercel/blob';

const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

// 메모리 보관(시험용) + 보관함 읽기 결과 기억
const g = globalThis;
g.__treeMem = g.__treeMem || {};          // 시험용: { tree: [item...] }
g.__metaCache = g.__metaCache || {};      // 보관함 메타 파일(한 번 쓰면 안 바뀜): pathname -> item
g.__listCache = g.__listCache || {};      // tree -> { at, items }

const LIST_TTL = 8000; // 8초 동안은 다시 묻지 않는다 (보관함 사용량 아끼기)

export function validTree(t) {
  return typeof t === 'string' && /^[a-z0-9-]{1,24}$/.test(t);
}

function publicItem(it) {
  const { tokenHash, pathname, imgPath, ...rest } = it;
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
  const clean = items.filter(Boolean).sort((a, b) => a.ts - b.ts);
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
    await del([it.pathname, it.imgPath].filter(Boolean));
    delete g.__metaCache[it.pathname];
    const c = g.__listCache[t];
    if (c) c.items = c.items.filter((x) => x.id !== id);
  }
  return { ok: true };
}
