// 트리 안에서 가장 비어 있는 자리 찾기 (모두 한가운데에 겹쳐 걸리지 않게)
const RATIO = 1402 / 1122; // 세로 1%가 가로 1%보다 긴 만큼

export function treeSpots(step = 2) {
  const out = [];
  for (let y = 12; y <= 88; y += step) {
    const half = (y - 4) * 0.46 - 3; // 트리 세모 모양 안쪽
    for (let x = 50 - half; x <= 50 + half; x += step) out.push({ x, y });
  }
  return out;
}

export function freeSpot(items) {
  const scored = treeSpots().map((p) => {
    let d = 30;
    for (const it of items) d = Math.min(d, Math.hypot(p.x - it.x, (p.y - it.y) * RATIO));
    return { ...p, d };
  }).sort((a, b) => b.d - a.d);
  // 여러 명이 동시에 걸어도 같은 자리가 안 되게 비슷하게 빈 곳 가운데 아무 데나
  const near = scored.filter((p) => p.d >= scored[0].d * 0.8);
  const p = near[Math.floor(Math.random() * near.length)];
  return { x: p.x, y: p.y };
}
