import { createTree } from '../../../lib/store';

export const runtime = 'nodejs';

export async function POST(req) {
  try {
    const b = await req.json();
    const title = String(b.title || '').trim().slice(0, 30);
    const greeting = String(b.greeting || '').trim().slice(0, 120);
    const host = String(b.host || '').trim().slice(0, 20);
    if (!title) return Response.json({ error: '트리 이름을 적어 주세요.' }, { status: 400 });
    const r = await createTree({ title, greeting, host });
    return Response.json(r);
  } catch (err) {
    console.error(err);
    return Response.json({ error: '트리를 만들지 못했어요: ' + err.message }, { status: 500 });
  }
}
