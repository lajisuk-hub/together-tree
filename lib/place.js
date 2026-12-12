// 오너먼트가 서로 겹치지 않게 자리 잡기 (화면과 서버가 같은 규칙을 쓴다)
import ORNS from '../app/ornaments.json';

const K = 1402 / 1122;  // 세로 1%가 가로 1%보다 긴 만큼
const TIGHT = 0.8;      // 그림 둘레의 빈 모서리만큼은 맞닿아도 겹친 것으로 보지 않는다
const MIN = 5;          // 빈틈에 넣으려고 줄일 때 가장 작은 크기
const SHAPE = Object.fromEntries(ORNS.map((o) => [o.id, o.h / o.w]));
const tall = (o) => o.s * (SHAPE[o.type] || 1);

export function overlaps(a, items, skipId, tight = TIGHT) {
  return items.some((b) => b.id !== skipId
    && Math.abs(a.x - b.x) < ((a.s + b.s) / 2) * tight
    && Math.abs(a.y - b.y) * K < ((tall(a) + tall(b)) / 2) * tight);
}

const inTree = (x, y) => y >= 10 && y <= 88 && Math.abs(x - 50) <= (y - 4) * 0.46 - 3;

function* grid(step = 1.5) {
  for (let y = 6; y <= 94; y += step) for (let x = 5; x <= 95; x += step) yield { x, y };
}

// 놓으려는 자리에서 가장 가까운 빈자리. 조금 작게 하면 가까이 들어갈 수 있으면 줄인다. 없으면 null
// scatter: 여러 명이 한꺼번에 비킬 때 같은 빈자리로 몰리지 않게 순서를 조금 흩뜨린다
export function nearestFree(d, items, skipId, scatter = 0) {
  if (!overlaps(d, items, skipId)) return { x: d.x, y: d.y, s: d.s };
  let best = null, bestCost = Infinity;
  for (let s = d.s; s >= Math.min(d.s, MIN); s -= 1) {
    const shrink = (d.s - s) * 1.5;
    if (shrink >= bestCost) break;
    for (const p of grid()) {
      const cost = Math.hypot(p.x - d.x, (p.y - d.y) * K) + shrink + Math.random() * scatter;
      if (cost >= bestCost || overlaps({ ...p, s, type: d.type }, items, skipId)) continue;
      best = { ...p, s }; bestCost = cost;
    }
  }
  return best;
}

// 새 오너먼트의 첫 자리: 나무 위 빈자리(차면 조금씩 작게) → 나무가 꽉 차면 나무 옆
export function firstSpot(items, type, size = 13) {
  for (let s = size; s >= MIN; s -= 1) {
    const free = [...grid(2)].filter((p) => inTree(p.x, p.y) && !overlaps({ ...p, s, type }, items));
    if (free.length) {
      // 여러 명이 동시에 걸어도 같은 자리가 안 되게 아무 빈자리나
      return { ...free[Math.floor(Math.random() * free.length)], s };
    }
  }
  const out = [...grid(2)].filter((p) => !overlaps({ ...p, s: size, type }, items))
    .sort((a, b) => Math.abs(a.x - 50) - (a.y - 4) * 0.46 - (Math.abs(b.x - 50) - (b.y - 4) * 0.46));
  if (out.length) return { ...out[Math.floor(Math.random() * Math.min(12, out.length))], s: size };
  return nearestFree({ x: 50, y: 50, s: size, type }, items) || { x: 50, y: 50, s: MIN };
}
