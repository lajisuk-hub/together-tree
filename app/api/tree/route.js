import { getTree, validTree, getConfig, publicConfig, isHost } from '../../../lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const t = sp.get('t') || 'main';
  if (!validTree(t)) return Response.json({ error: '트리 주소가 올바르지 않아요.' }, { status: 400 });
  try {
    const cfg = await getConfig(t);
    if (!cfg) return Response.json({ error: '이 주소의 트리를 찾지 못했어요. 링크를 다시 확인해 주세요.' }, { status: 404 });
    const host = sp.get('k') ? await isHost(t, sp.get('k')) : false;
    return Response.json(
      { items: await getTree(t), config: publicConfig(cfg), host },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error(err);
    return Response.json({ error: '트리를 불러오지 못했어요: ' + err.message }, { status: 500 });
  }
}
