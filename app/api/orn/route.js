import { addOrnament, moveOrnament, removeOrnament, validTree, getConfig, isHost } from '../../../lib/store';

export const runtime = 'nodejs';
export const maxDuration = 30;

const num = (v, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(hi, Math.max(lo, n));
};

export async function POST(req) {
  try {
    const b = await req.json();
    const t = b.t || 'main';
    if (!validTree(t)) return Response.json({ error: '트리 주소가 올바르지 않아요.' }, { status: 400 });
    if (typeof b.img !== 'string' || !/^data:image\/(webp|png);base64,/.test(b.img)) {
      return Response.json({ error: '오너먼트 그림이 없어요.' }, { status: 400 });
    }
    if (!(await getConfig(t))) return Response.json({ error: '없는 트리예요.' }, { status: 404 });
    if (b.img.length > 600000) return Response.json({ error: '그림이 너무 커요.' }, { status: 400 });
    if (typeof b.token !== 'string' || b.token.length < 10) {
      return Response.json({ error: '다시 시도해 주세요.' }, { status: 400 });
    }
    const data = {
      img: b.img,
      token: b.token,
      type: num(b.type, 1, 50) || 1,
      x: num(b.x, 0, 100), y: num(b.y, 0, 100),
      s: num(b.s, 3, 30), r: num(b.r, -60, 60) || 0,
      name: String(b.name || '').trim().slice(0, 12),
      msg: String(b.msg || '').trim().slice(0, 50),
    };
    if (data.x == null || data.y == null || data.s == null) {
      return Response.json({ error: '걸 자리가 올바르지 않아요.' }, { status: 400 });
    }
    const r = await addOrnament(t, data);
    if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
    return Response.json({ item: r.item });
  } catch (err) {
    console.error(err);
    return Response.json({ error: '게시 중 문제가 생겼어요: ' + err.message }, { status: 500 });
  }
}

// 이미 건 오너먼트 옮기기 (내가 건 것, 주최자는 모두)
export async function PATCH(req) {
  try {
    const b = await req.json();
    const t = b.t || 'main';
    if (!validTree(t)) return Response.json({ error: '트리 주소가 올바르지 않아요.' }, { status: 400 });
    const pos = { x: num(b.x, 0, 100), y: num(b.y, 0, 100), s: num(b.s, 3, 30), r: num(b.r, -60, 60) };
    if (Object.values(pos).some((v) => v == null)) {
      return Response.json({ error: '옮길 자리가 올바르지 않아요.' }, { status: 400 });
    }
    const pw = process.env.ADMIN_PASSWORD || '';
    const admin = (Boolean(pw) && b.adminPw === pw) || (await isHost(t, b.hostKey));
    const r = await moveOrnament(t, String(b.id || ''), pos, { token: b.token, admin });
    if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
    return Response.json({ item: r.item });
  } catch (err) {
    console.error(err);
    return Response.json({ error: '옮기는 중 문제가 생겼어요: ' + err.message }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const b = await req.json();
    const t = b.t || 'main';
    if (!validTree(t)) return Response.json({ error: '트리 주소가 올바르지 않아요.' }, { status: 400 });
    const pw = process.env.ADMIN_PASSWORD || '';
    const admin = (Boolean(pw) && b.adminPw === pw) || (await isHost(t, b.hostKey));
    if ((b.adminPw || b.hostKey) && !admin) return Response.json({ error: '관리자 비밀번호가 달라요.' }, { status: 403 });
    const r = await removeOrnament(t, String(b.id || ''), { token: b.token, admin });
    if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
    return Response.json({ ok: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: '떼는 중 문제가 생겼어요: ' + err.message }, { status: 500 });
  }
}
