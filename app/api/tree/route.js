import { getTree, validTree } from '../../../lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  const t = new URL(req.url).searchParams.get('t') || 'main';
  if (!validTree(t)) return Response.json({ error: '트리 주소가 올바르지 않아요.' }, { status: 400 });
  try {
    return Response.json({ items: await getTree(t) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error(err);
    return Response.json({ error: '트리를 불러오지 못했어요: ' + err.message }, { status: 500 });
  }
}
