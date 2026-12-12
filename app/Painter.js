'use client';
// 색칠 안 된 오너먼트를 칠하는 도화지.
// 원래 그림의 밝고 어두운 결(입체감)은 그대로 두고 그 위에 색을 곱해서 칠한다.
import { useEffect, useRef, useState } from 'react';

const PALETTE = [
  '#d62828', '#9b1b1b', '#f77f00', '#fcbf49', '#d4a017', '#8ac926',
  '#2a9d3f', '#14532d', '#4cc9f0', '#1d4ed8', '#1e3a8a', '#7b2cbf',
  '#ff8fab', '#f72585', '#8b5a2b', '#f5c9a0', '#b8c0c8', '#222222', '#ffffff',
];

const TOOLS = [
  { k: 'fill', label: '🪣 채우기', tip: '누른 곳 한 부분을 칠해요' },
  { k: 'brush', label: '🖌️ 붓', tip: '문질러서 칠해요' },
  { k: 'glitter', label: '✨ 반짝이', tip: '반짝이 가루를 뿌려요' },
  { k: 'erase', label: '🧽 지우개', tip: '칠한 것을 지워요' },
];

function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// 칠하던 그림을 잠깐 기억해 둔다: 실수로 닫아도 같은 오너먼트를 다시 고르면 이어서 칠한다
const keep = {};
export function forgetPaint(id) { delete keep[id]; }

export default function Painter({ orn, onDone, onBack }) {
  const canvasRef = useRef(null);
  const st = useRef(null); // { w,h, base, L, A, paint(flag), col(rgb) }
  const [tool, setTool] = useState('fill');
  const [color, setColor] = useState('#d62828');
  const [size, setSize] = useState(10);
  const [ready, setReady] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const undo = useRef([]);
  const drawing = useRef(null);

  useEffect(() => {
    setReady(false);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const cv = canvasRef.current;
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0);
      const base = ctx.getImageData(0, 0, w, h);
      const L = new Float32Array(w * h), A = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const r = base.data[i * 4], g = base.data[i * 4 + 1], b = base.data[i * 4 + 2];
        L[i] = 0.299 * r + 0.587 * g + 0.114 * b;
        A[i] = base.data[i * 4 + 3];
      }
      // 경계선 찾기: 밝기가 갑자기 바뀌는 곳(홈·윤곽)은 채우기가 넘어가지 못하게
      const G = new Float32Array(w * h);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          const gx = L[i - w + 1] + 2 * L[i + 1] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - 1] - L[i + w - 1];
          const gy = L[i + w - 1] + 2 * L[i + w] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - w] - L[i - w + 1];
          G[i] = Math.hypot(gx, gy) / 4;
        }
      }
      const k = keep[orn.id];
      st.current = k || { w, h, base, L, A, G, flag: new Uint8Array(w * h), col: new Uint8Array(w * h * 3) };
      if (k) render();
      undo.current = []; setCanUndo(false);
      setReady(true);
    };
    img.src = `/orn/${String(orn.id).padStart(2, '0')}.png`;
  }, [orn]);

  function render() {
    const s = st.current; if (!s) return;
    const ctx = canvasRef.current.getContext('2d');
    const out = ctx.createImageData(s.w, s.h);
    const d = out.data, bd = s.base.data;
    for (let i = 0; i < s.w * s.h; i++) {
      const f = s.flag[i];
      const o = i * 4;
      if (f === 1) {
        // 곱하기: 흰 부분은 고른 색 그대로, 그늘진 부분은 어둡게 → 입체감 유지
        const k = Math.min(1.12, s.L[i] / 222);
        d[o] = Math.min(255, s.col[i * 3] * k);
        d[o + 1] = Math.min(255, s.col[i * 3 + 1] * k);
        d[o + 2] = Math.min(255, s.col[i * 3 + 2] * k);
      } else if (f === 2) {
        d[o] = s.col[i * 3]; d[o + 1] = s.col[i * 3 + 1]; d[o + 2] = s.col[i * 3 + 2];
      } else {
        d[o] = bd[o]; d[o + 1] = bd[o + 1]; d[o + 2] = bd[o + 2];
      }
      d[o + 3] = bd[o + 3];
    }
    ctx.putImageData(out, 0, 0);
  }

  function snapshot() {
    const s = st.current;
    for (const id of Object.keys(keep)) if (id !== String(orn.id)) delete keep[id]; // 가장 최근 것만
    keep[orn.id] = s;
    undo.current.push({ flag: s.flag.slice(), col: s.col.slice() });
    if (undo.current.length > 25) undo.current.shift();
    setCanUndo(true);
  }

  function doUndo() {
    const u = undo.current.pop(); if (!u) return;
    st.current.flag = u.flag; st.current.col = u.col;
    setCanUndo(undo.current.length > 0);
    render();
  }

  function setPx(i, rgb, f) {
    const s = st.current;
    s.flag[i] = f;
    s.col[i * 3] = rgb[0]; s.col[i * 3 + 1] = rgb[1]; s.col[i * 3 + 2] = rgb[2];
  }

  function fillAt(x, y) {
    const s = st.current; const { w, h, L, A, G } = s;
    let seed = y * w + x;
    if (A[seed] < 90) return false;
    const GT = 13;
    // 경계선 위를 눌렀으면 가까운 안쪽 점에서 시작
    if (G[seed] >= GT) {
      let best = -1;
      for (let r = 1; r <= 6 && best < 0; r++)
        for (let dy = -r; dy <= r && best < 0; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = yy * w + xx;
            if (A[j] >= 90 && G[j] < GT) { best = j; break; }
          }
      if (best < 0) return false;
      seed = best;
    }
    const rgb = hexToRgb(color);
    const inR = new Uint8Array(w * h);
    const stack = [seed]; inR[seed] = 1;
    const Ls = L[seed];
    let count = 0;
    while (stack.length) {
      const p = stack.pop(); count++;
      const px = p % w, py = (p / w) | 0;
      const nb = [];
      if (px > 0) nb.push(p - 1);
      if (px < w - 1) nb.push(p + 1);
      if (py > 0) nb.push(p - w);
      if (py < h - 1) nb.push(p + w);
      for (const n of nb) {
        if (inR[n] || A[n] < 90 || G[n] >= GT || Math.abs(L[n] - Ls) > 85) continue;
        inR[n] = 1; stack.push(n);
      }
    }
    // 경계선 자리도 2~3칸 칠해서 흰 틈이 남지 않게
    let edge = [];
    for (let i = 0; i < w * h; i++) if (inR[i]) edge.push(i);
    for (let it = 0; it < 3; it++) {
      const next = [];
      for (const p of edge) {
        const px = p % w;
        for (const n of [p - 1, p + 1, p - w, p + w]) {
          if (n < 0 || n >= w * h || inR[n] || A[n] === 0) continue;
          if ((n === p - 1 && px === 0) || (n === p + 1 && px === w - 1)) continue;
          if (G[n] < GT) continue;
          inR[n] = 2; next.push(n);
        }
      }
      edge = next;
    }
    for (let i = 0; i < w * h; i++) if (inR[i]) setPx(i, rgb, 1);
    return count > 0;
  }

  function fillAll() {
    const s = st.current; if (!s) return;
    snapshot();
    const rgb = hexToRgb(color);
    for (let i = 0; i < s.w * s.h; i++) if (s.A[i] > 0) setPx(i, rgb, 1);
    render();
  }

  function clearAll() {
    const s = st.current; if (!s) return;
    snapshot();
    s.flag.fill(0);
    render();
  }

  function dab(cx, cy) {
    const s = st.current; const { w, h, A } = s;
    const r = size;
    const rgb = hexToRgb(color);
    if (tool === 'glitter') {
      const n = Math.round(r * 1.2);
      for (let k = 0; k < n; k++) {
        const ang = Math.random() * Math.PI * 2, dist = Math.random() * r;
        const x = Math.round(cx + Math.cos(ang) * dist), y = Math.round(cy + Math.sin(ang) * dist);
        if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
        const i = y * w + x; if (A[i] < 90) continue;
        const pick = Math.random();
        const c = pick < 0.45 ? [255, 255, 255] : pick < 0.75 ? [255, 223, 120]
          : rgb.map((v) => Math.min(255, v + 90));
        const big = Math.random() < 0.3;
        for (const j of big ? [i, i - 1, i + 1, i - w, i + w] : [i]) if (A[j] > 90) setPx(j, c, 2);
      }
      return;
    }
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        const i = y * w + x;
        if (A[i] === 0) continue;
        if (tool === 'erase') st.current.flag[i] = 0;
        else setPx(i, rgb, 1);
      }
    }
  }

  function toCanvas(e) {
    const cv = canvasRef.current; const rect = cv.getBoundingClientRect();
    return [
      Math.round(((e.clientX - rect.left) / rect.width) * cv.width),
      Math.round(((e.clientY - rect.top) / rect.height) * cv.height),
    ];
  }

  function onDown(e) {
    if (!ready) return;
    e.preventDefault();
    const [x, y] = toCanvas(e);
    const s = st.current;
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
    if (tool === 'fill') {
      snapshot();
      if (!fillAt(x, y)) undo.current.pop();
      setCanUndo(undo.current.length > 0);
      render();
      return;
    }
    canvasRef.current.setPointerCapture?.(e.pointerId);
    snapshot();
    drawing.current = [x, y];
    dab(x, y); render();
  }

  function onMove(e) {
    if (!drawing.current) return;
    e.preventDefault();
    const [x, y] = toCanvas(e);
    const [px, py] = drawing.current;
    const dist = Math.hypot(x - px, y - py);
    const step = Math.max(1, size / 3);
    for (let t = step; t <= dist; t += step) dab(px + ((x - px) * t) / dist, py + ((y - py) * t) / dist);
    dab(x, y);
    drawing.current = [x, y];
    render();
  }

  function onUp() { drawing.current = null; }

  function finish() {
    const cv = canvasRef.current;
    let url = cv.toDataURL('image/webp', 0.9);
    if (!url.startsWith('data:image/webp')) url = cv.toDataURL('image/png');
    onDone({ img: url, w: cv.width, h: cv.height });
  }

  return (
    <div className="painter">
      <div className="painter-head">
        <button className="ghost" onClick={onBack}>← 다른 오너먼트</button>
        <b>{orn.name}</b>
      </div>
      <div className="paper">
        <canvas
          ref={canvasRef}
          className={`cv tool-${tool}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={onUp}
        />
        {!ready && <div className="loading">그림 준비 중…</div>}
      </div>

      <div className="tools">
        {TOOLS.map((t) => (
          <button key={t.k} className={tool === t.k ? 'tool on' : 'tool'} onClick={() => setTool(t.k)} title={t.tip}>
            {t.label}
          </button>
        ))}
      </div>
      {tool !== 'fill' && (
        <label className="size">
          굵기
          <input type="range" min="3" max="30" value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
      )}
      <div className="palette">
        {PALETTE.map((c) => (
          <button
            key={c}
            className={color === c ? 'sw on' : 'sw'}
            style={{ background: c }}
            onClick={() => { setColor(c); if (tool === 'erase') setTool('fill'); }}
            aria-label={c}
          />
        ))}
        <label className="sw custom" title="다른 색 고르기">
          🎨
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
      </div>
      <div className="row-btns">
        <button className="ghost" onClick={doUndo} disabled={!canUndo}>↶ 되돌리기</button>
        <button className="ghost" onClick={fillAll}>전체 칠하기</button>
        <button className="ghost" onClick={clearAll}>처음처럼</button>
      </div>
      <p className="hint">🪣 채우기로 한 부분씩 누르고, 🖌️ 붓으로 남은 곳을 칠해 보세요.</p>
      <button className="primary big" onClick={finish} disabled={!ready}>다 꾸몄어요 → 트리에 걸기 🎄</button>
    </div>
  );
}
