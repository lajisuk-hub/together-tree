'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ORNS from './ornaments.json';
import LIGHTS from './lights.json';
import Painter, { forgetPaint } from './Painter';
import OpenInChrome from './OpenInChrome';
import IntroCard from './IntroCard';
import { firstSpot, nearestFree, overlaps } from '../lib/place';
import { startMusic, stopMusic, chime, nextTrack, setTrackListener, TRACKS } from './music';

const TREE_W = 1122, TREE_H = 1402;

function getToken() {
  let t = localStorage.getItem('tt-token');
  if (!t) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('tt-token', t);
  }
  return t;
}

export default function TreeApp({ code }) {
  const tree = code;
  const [config, setConfig] = useState(null);
  const [hostKey, setHostKey] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [intro, setIntro] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [step, setStep] = useState(null); // null | 'pick' | 'paint' | 'place'
  const [orn, setOrn] = useState(null);
  const [draft, setDraft] = useState(null); // { img, w, h, x, y, s, r }
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [burst, setBurst] = useState(false);
  const [justId, setJustId] = useState(null); // 방금 건 오너먼트(반짝임)
  const [newIds, setNewIds] = useState([]); // 다른 사람이 막 건 오너먼트(떨어지듯 반짝)
  const [big, setBig] = useState(false); // 큰 화면 보기
  const [howto, setHowto] = useState(false); // 꾸미는 방법 영상
  const [qr, setQr] = useState('');
  const knownRef = useRef(null);
  const enterBigRef = useRef(null);
  const wrapRef = useRef(null);
  const [bump, setBump] = useState(null); // 튕기는 중: { hit: 부딪힌 오너먼트 id들 }
  const [settleTick, setSettleTick] = useState(0); // 손을 뗄 때마다 +1 → 겹치면 빈자리로
  const localRef = useRef(new Map()); // 방금 내가 걸기·옮기기·떼기 한 것: id -> { item(떼면 null), until }
  const [sel, setSel] = useState(null);
  const [mine, setMine] = useState([]);
  const [adminPw, setAdminPw] = useState('');
  const [err, setErr] = useState('');
  const [music, setMusic] = useState(false);
  const [track, setTrack] = useState(null);
  const [showCredit, setShowCredit] = useState(false);
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const bumpTimer = useRef(null);

  // 처음 열 때: 트리 주소·내 기록 읽기
  useEffect(() => {
    const t = tree;
    const sp = new URLSearchParams(location.search);
    const k = sp.get('k') || localStorage.getItem('tt-key-' + t) || '';
    if (sp.get('k')) localStorage.setItem('tt-key-' + t, sp.get('k'));
    setHostKey(k);
    if (sp.get('view') === 'big') setTimeout(() => enterBigRef.current?.(), 0);
    try { setMine(JSON.parse(localStorage.getItem('tt-mine-' + t) || '[]')); } catch {}
    setName(localStorage.getItem('tt-name') || '');
    if (new URLSearchParams(location.search).get('admin') != null) {
      const saved = sessionStorage.getItem('tt-admin') || '';
      const pw = saved || window.prompt('관리자 비밀번호를 넣어 주세요') || '';
      if (pw) { sessionStorage.setItem('tt-admin', pw); setAdminPw(pw); }
    }
  }, []);

  // 음악: 브라우저 규칙상 화면을 한 번 눌러야 소리가 난다 → 첫 터치 때 자동으로 켠다
  useEffect(() => {
    setTrackListener(setTrack);
    if (localStorage.getItem('tt-music') === 'off') return;
    const first = () => { if (localStorage.getItem('tt-music') === 'off') return; startMusic(); setMusic(true); };
    window.addEventListener('pointerdown', first, { once: true });
    return () => window.removeEventListener('pointerdown', first);
  }, []);

  function toggleMusic(e) {
    e.stopPropagation();
    if (music) { stopMusic(); setMusic(false); localStorage.setItem('tt-music', 'off'); }
    else { startMusic(); setMusic(true); localStorage.setItem('tt-music', 'on'); }
  }

  const load = useCallback(async () => {
    try {
      const k = localStorage.getItem('tt-key-' + tree) || '';
      const r = await fetch(`/api/tree?t=${tree}${k ? `&k=${encodeURIComponent(k)}` : ''}`, { cache: 'no-store' });
      const j = await r.json();
      if (r.ok) {
        // 서버 목록이 몇 초 늦을 수 있어, 방금 내가 한 일은 20초 동안 내 화면 것을 쓴다
        let list = j.items || [];
        for (const [id, l] of localRef.current) {
          if (Date.now() > l.until) { localRef.current.delete(id); continue; }
          const cur = list.find((x) => x.id === id);
          if (!l.item) list = list.filter((x) => x.id !== id);
          else if (!cur) list = [...list, l.item];
          else if ((cur.v || 0) < (l.item.v || 0)) list = list.map((x) => (x.id === id ? l.item : x));
        }
        // 새로 걸린 오너먼트 찾기 → 떨어지듯 반짝 + 알림
        if (knownRef.current) {
          const fresh = list.filter((x) => !knownRef.current.has(x.id));
          if (fresh.length) {
            const ids = fresh.map((x) => x.id);
            setNewIds((p) => [...p, ...ids]);
            setTimeout(() => setNewIds((p) => p.filter((x) => !ids.includes(x))), 7000);
            const who = fresh[fresh.length - 1].name || '누군가';
            showToast(fresh.length > 1 ? `✨ 새 오너먼트 ${fresh.length}개가 걸렸어요!` : `✨ ${who}님이 오너먼트를 걸었어요!`, 4500);
            setBurst(true);
            clearTimeout(load._b);
            load._b = setTimeout(() => setBurst(false), 3500);
          }
        }
        knownRef.current = new Set(list.map((x) => x.id));
        setItems(list); setConfig(j.config); setIsHost(Boolean(j.host)); setErr('');
      }
      else { setErr(j.error || '트리를 불러오지 못했어요.'); if (r.status === 404) setNotFound(true); }
    } catch {
      setErr('인터넷 연결을 확인해 주세요.');
    } finally {
      setLoaded(true);
    }
  }, [tree]);

  useEffect(() => {
    load();
    // 다른 사람이 건 오너먼트도 4초마다 보여 준다 (다른 탭을 보고 있을 땐 쉼)
    const id = setInterval(() => { if (!document.hidden) load(); }, 4000);
    return () => clearInterval(id);
  }, [load]);

  function showToast(t, ms = 3500) {
    setToast(t);
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => setToast(''), ms);
  }

  // ── 걸 자리 정하기 (끌어서 옮기기) ──
  function stagePoint(e) {
    const r = stageRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  }
  // 손을 떼었거나 그 사이 남이 먼저 걸었을 때: 겹치면 가장 가까운 빈자리로 비켜 준다
  useEffect(() => {
    if (step !== 'place' || !draft || dragRef.current) return;
    if (draft.moveId && !settleTick) return; // 옮기기를 막 시작했을 땐 그대로 둔다
    if (!overlaps(draft, items, draft.moveId)) return;
    const p = nearestFree(draft, items, draft.moveId);
    if (!p) { showToast('빈자리가 없어요. 크기를 줄여 보세요'); return; }
    // 통! 하고 튕겨 빈자리로, 부딪힌 오너먼트도 흔들
    setBump({ hit: items.filter((x) => x.id !== draft.moveId && overlaps(draft, [x])).map((x) => x.id) });
    clearTimeout(bumpTimer.current);
    bumpTimer.current = setTimeout(() => setBump(null), 800);
    setDraft((d) => (d ? { ...d, ...p } : d));
    showToast(p.s < draft.s ? '통! 이미 걸린 자리라 옆으로 비켜 조금 작게 놓았어요' : '통! 이미 걸린 자리라 옆 빈자리로 비켜 갔어요');
  }, [settleTick, items, step]);
  const settle = () => setSettleTick((n) => n + 1);

  // 휴대폰 뒤로가기: 사이트를 나가지 않고 한 단계 앞으로만 간다
  const depth = (step === 'pick' ? 1 : step === 'paint' ? 2 : step === 'place' ? (draft?.moveId ? 1 : 3) : 0) + (howto ? 1 : 0);
  const pushedRef = useRef(0);   // 방문 기록에 넣어 둔 단계 수
  const ignoreRef = useRef(false);
  const backRef = useRef(null);
  backRef.current = () => {
    if (howto) setHowto(false);
    else if (step === 'place' && draft?.moveId) cancelMove();
    else if (step === 'place') setStep('paint');
    else if (step === 'paint') setStep('pick');
    else if (step === 'pick') setStep(null);
  };
  useEffect(() => {
    while (pushedRef.current < depth) { window.history.pushState({ tt: 1 }, ''); pushedRef.current++; }
    if (pushedRef.current > depth) {
      const n = pushedRef.current - depth;
      pushedRef.current = depth; ignoreRef.current = true;
      window.history.go(-n);
    }
  }, [depth]);
  useEffect(() => {
    const onPop = () => {
      if (ignoreRef.current) { ignoreRef.current = false; return; }
      if (pushedRef.current > 0) { pushedRef.current--; backRef.current(); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function onDraftDown(e) {
    e.preventDefault(); e.stopPropagation();
    const [x, y] = stagePoint(e);
    setBump(null);
    dragRef.current = { dx: draft.x - x, dy: draft.y - y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onDraftMove(e) {
    const drag = dragRef.current;
    if (!drag) return;
    e.preventDefault();
    const [px, py] = stagePoint(e);
    // 자리는 여기서 미리 계산한다. setDraft 안에서 dragRef를 읽으면 손을 뗀 뒤(null)에 실행되어 화면이 멈춘다
    const x = Math.min(98, Math.max(2, px + drag.dx));
    const y = Math.min(98, Math.max(2, py + drag.dy));
    setDraft((d) => (d ? { ...d, x, y } : d));
  }
  function onDraftUp() { if (dragRef.current) { dragRef.current = null; settle(); } }
  function onStageTap(e) {
    if (step === 'place' && draft) {
      const [x, y] = stagePoint(e);
      setDraft((d) => (d ? { ...d, x, y } : d));
      setTimeout(settle, 120); // 누른 자리에 잠깐 닿았다가 튕기게
    } else {
      setSel(null);
    }
  }

  function keepLocal(id, item) { localRef.current.set(id, { item, until: Date.now() + 20000 }); }

  // ── 이미 건 오너먼트 옮기기 ──
  function startMove(it) {
    setSel(null); setOrn(null); setSettleTick(0);
    setDraft({ img: it.img, x: it.x, y: it.y, s: it.s, r: it.r || 0, type: it.type, moveId: it.id });
    setStep('place');
  }
  function cancelMove() { setDraft(null); setStep(null); }
  async function saveMove() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      const r = await fetch('/api/orn', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          t: tree, id: draft.moveId, x: draft.x, y: draft.y, s: draft.s, r: draft.r,
          token: getToken(), adminPw: adminPw || undefined, hostKey: isHost ? hostKey : undefined,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || '옮기지 못했어요.');
      keepLocal(j.item.id, j.item);
      setItems((list) => list.map((x) => (x.id === j.item.id ? j.item : x)));
      setDraft(null); setStep(null);
      showToast('새 자리로 옮겼어요 ✨');
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function post() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      localStorage.setItem('tt-name', name.trim());
      const r = await fetch('/api/orn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          t: tree, img: draft.img, type: orn?.id, x: draft.x, y: draft.y, s: draft.s, r: draft.r,
          name: name.trim(), msg: msg.trim(), token: getToken(),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || '게시하지 못했어요.');
      knownRef.current?.add(j.item.id);
      keepLocal(j.item.id, j.item);
      setItems((list) => [...list.filter((x) => x.id !== j.item.id), j.item]);
      const nm = [...mine, j.item.id];
      setMine(nm);
      localStorage.setItem('tt-mine-' + tree, JSON.stringify(nm));
      forgetPaint(orn?.id);
      setDraft(null); setStep(null); setMsg(''); setOrn(null);
      setBurst(true);
      setJustId(j.item.id);
      setTimeout(() => setJustId(null), 9000);
      chime();
      setTimeout(() => setBurst(false), 7000);
      showToast('게시 완료! ✨ 트리에 불이 반짝반짝 켜졌어요', 5000);
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function enterBig() {
    setBig(true); setSel(null);
    try { await document.documentElement.requestFullscreen?.(); } catch {}
    try {
      const QR = (await import('qrcode')).default;
      setQr(await QR.toDataURL(`${location.origin}/t/${tree}`, { margin: 1, width: 360, color: { dark: '#3b2412', light: '#fffaf0' } }));
    } catch {}
  }
  enterBigRef.current = enterBig;
  // 큰 화면(세로 휴대폰)에서는 트리가 화면보다 조금 넓으니 가운데부터 보이게
  useEffect(() => {
    const w = wrapRef.current; if (!w) return;
    const center = () => { w.scrollLeft = (w.scrollWidth - w.clientWidth) / 2; };
    const id = setTimeout(center, 300);
    window.addEventListener('resize', center);
    return () => { clearTimeout(id); window.removeEventListener('resize', center); };
  }, [big]);
  function exitBig() {
    setBig(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }

  function copyJoin() {
    const url = `${location.origin}/t/${tree}`;
    navigator.clipboard?.writeText(url).then(() => showToast('참여 링크를 복사했어요. 카톡에 붙여 넣으세요!'), () => window.prompt('이 링크를 복사하세요', url));
  }

  async function remove(it) {
    if (!confirm('이 오너먼트를 트리에서 뗄까요?')) return;
    const r = await fetch('/api/orn', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ t: tree, id: it.id, token: getToken(), adminPw: adminPw || undefined, hostKey: isHost ? hostKey : undefined }),
    });
    const j = await r.json();
    if (!r.ok) { alert(j.error || '떼지 못했어요.'); return; }
    keepLocal(it.id, null);
    setItems((list) => list.filter((x) => x.id !== it.id));
    setSel(null);
    showToast('오너먼트를 뗐어요');
  }

  const lights = useMemo(
    () => LIGHTS.map((p, i) => ({ x: p[0], y: p[1], d: (i * 0.137) % 3, s: 0.6 + ((i * 7) % 10) / 10 })),
    [],
  );

  const placing = step === 'place' && draft;

  return (
    <main className={`page ${step === 'pick' || step === 'paint' || howto ? 'calm' : ''} ${burst ? 'burst' : ''} ${big ? 'big' : ''}`}>
      {!big && (
        <button className="big-btn" onClick={enterBig}>📺 큰 화면으로 보기</button>
      )}
      {big && (
        <>
          <button className="big-exit" onClick={exitBig}>✕ 큰 화면 끄기</button>
          <div className="qr-box">
            {qr && <img src={qr} alt="참여 QR" />}
            <p>📱 휴대폰 카메라로 찍으면<br />함께 꾸밀 수 있어요</p>
          </div>
        </>
      )}
      <header className="top">
        <h1>{config?.title || '함께 꾸미는 크리스마스 트리'} 🎄</h1>
        <p>{loaded ? `지금까지 ${items.length}개의 오너먼트가 걸렸어요` : '트리를 불러오는 중…'}</p>
      </header>

      <div className="snow" aria-hidden>
        {Array.from({ length: 36 }).map((_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.71) % 9}s`, animationDuration: `${8 + (i % 6)}s`, fontSize: `${8 + (i % 4) * 4}px` }}>❄</i>
        ))}
      </div>

      <div className="stage-wrap" ref={wrapRef}>
        <div
          className="stage"
          ref={stageRef}
          style={{ aspectRatio: `${TREE_W} / ${TREE_H}` }}
          onPointerDown={onStageTap}
        >
          <img src="/tree.jpg" alt="크리스마스 트리" className="tree-img" draggable={false} />

          <div className="lights" aria-hidden>
            {lights.map((l, i) => (
              <span
                key={i}
                style={{ left: `${l.x}%`, top: `${l.y}%`, animationDelay: `${l.d}s`, '--s': l.s, '--yd': `${(l.y / 100) * 1.6}s` }}
              />
            ))}
          </div>
          <div className="star-glow" aria-hidden />

          {items.filter((it) => !(placing && draft.moveId === it.id)).map((it) => (
            <button
              key={it.id}
              className={`orn ${sel?.id === it.id ? 'sel' : ''} ${mine.includes(it.id) ? 'mine' : ''} ${justId === it.id || newIds.includes(it.id) ? 'just' : ''} ${newIds.includes(it.id) ? 'drop' : ''} ${bump?.hit.includes(it.id) ? 'hit' : ''}`}
              style={{ left: `${it.x}%`, top: `${it.y}%`, width: `${it.s}%`, '--r': `${it.r}deg` }}
              onPointerDown={(e) => { e.stopPropagation(); if (!placing) setSel(it); }}
              aria-label={`${it.name || '익명'}의 오너먼트`}
            >
              <img src={it.img} alt="" draggable={false} />
              {(justId === it.id || newIds.includes(it.id)) && (
                <span className="sparkles" aria-hidden>
                  {['✦', '✧', '✦', '✧', '✦', '✧'].map((c, k) => <i key={k} style={{ '--k': k }}>{c}</i>)}
                </span>
              )}
            </button>
          ))}

          {placing && (
            <div
              className={`orn draft ${overlaps(draft, items, draft.moveId) ? 'taken' : ''} ${bump ? 'bump' : ''}`}
              style={{ left: `${draft.x}%`, top: `${draft.y}%`, width: `${draft.s}%`, '--r': `${draft.r}deg` }}
              onPointerDown={onDraftDown}
              onPointerMove={onDraftMove}
              onPointerUp={onDraftUp}
              onPointerCancel={onDraftUp}
            >
              <img src={draft.img} alt="" draggable={false} />
            </div>
          )}

          {sel && !placing && (
            <div
              className={`bubble ${sel.y < 32 ? 'below' : ''}`}
              style={{ left: `${Math.min(80, Math.max(20, sel.x))}%`, top: `${sel.y < 32 ? sel.y + sel.s * 0.45 : sel.y}%` }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <b>{sel.name || '익명'}</b>
              {sel.msg && <p>{sel.msg}</p>}
              {(mine.includes(sel.id) || adminPw || isHost) && (
                <div className="mini-row">
                  <button className="mini move" onClick={() => startMove(sel)}>✋ 옮기기</button>
                  <button className="mini" onClick={() => remove(sel)}>트리에서 떼기</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {err && <div className="err">{err}</div>}

      {!step && !big && (
        <button className="fab" onClick={() => {
          setSel(null);
          let seen = false; try { seen = localStorage.getItem('tt-howto') === '1'; } catch {}
          if (seen) setStep('pick'); else setHowto(true);
        }}>
          🎨 오너먼트 꾸미기
        </button>
      )}

      {/* 걸 자리 정하는 아래 칸 */}
      {placing && (
        <div className="place-panel">
          <p className="place-tip">👆 오너먼트를 끌어서 빈자리로 옮겨요 (빨간 테두리는 이미 걸린 자리예요)</p>
          <div className="sliders">
            <label>크기
              <input type="range" min="4" max="24" step="0.5" value={draft.s} onPointerUp={settle} onKeyUp={settle} onTouchEnd={settle} onChange={(e) => setDraft((d) => ({ ...d, s: Number(e.target.value) }))} />
            </label>
            <label>기울기
              <input type="range" min="-40" max="40" value={draft.r} onChange={(e) => setDraft((d) => ({ ...d, r: Number(e.target.value) }))} />
            </label>
          </div>
          {!draft.moveId && <div className="inputs">
            <input placeholder="이름 (예: 해님반 지우)" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} />
            <input placeholder="한마디 (선택, 예: 메리 크리스마스!)" maxLength={50} value={msg} onChange={(e) => setMsg(e.target.value)} />
          </div>}
          {draft.moveId ? (
            <div className="row-btns">
              <button className="ghost" onClick={cancelMove}>취소</button>
              <button className="primary" onClick={saveMove} disabled={busy}>{busy ? '옮기는 중…' : '✅ 여기에 두기'}</button>
            </div>
          ) : (
            <div className="row-btns">
              <button className="ghost" onClick={() => setStep('paint')}>← 다시 칠하기</button>
              <button className="primary" onClick={post} disabled={busy}>{busy ? '거는 중…' : '✨ 게시'}</button>
            </div>
          )}
        </div>
      )}

      {/* 꾸미는 방법 영상 */}
      {howto && (
        <div className="modal howto-modal" onPointerDown={(e) => e.stopPropagation()}>
          <div className="howto">
            <h2>🎬 오너먼트 꾸미는 방법</h2>
            <p className="sub">1분짜리 영상을 보고 그대로 따라 해 보세요</p>
            <video src="/howto.mp4" poster="/howto.jpg" controls autoPlay muted playsInline preload="auto" />
            <button
              className="primary big"
              onClick={() => {
                try { localStorage.setItem('tt-howto', '1'); } catch {}
                setHowto(false); setStep('pick');
              }}
            >
              🎨 이제 꾸미러 가기
            </button>
            <button className="ghost" onClick={() => { try { localStorage.setItem('tt-howto', '1'); } catch {} setHowto(false); }}>
              나중에 할게요
            </button>
          </div>
        </div>
      )}

      {/* 고르기·칠하기 창 */}
      {(step === 'pick' || step === 'paint' || step === 'place') && (
        <div className={step === 'place' ? 'modal hidden' : 'modal'} onPointerDown={(e) => e.target === e.currentTarget && step === 'pick' && setStep(null)}>
          <div className="sheet">
            <button className="close" onClick={() => { setStep(null); setDraft(null); }} aria-label="닫기">✕</button>
            {step === 'pick' && (
              <>
                <h2>어떤 오너먼트를 꾸밀까요?</h2>
                <p className="sub">하나를 골라 마음대로 색칠해요</p>
                <button className="howto-link" onClick={() => setHowto(true)}>▶ 꾸미는 방법 영상 다시 보기</button>
                <div className="grid">
                  {ORNS.map((o) => (
                    <button key={o.id} className="pick" onClick={() => { setOrn(o); setStep('paint'); }}>
                      <img src={`/orn/${String(o.id).padStart(2, '0')}.png`} alt="" loading="lazy" />
                      <span>{o.name}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {step !== 'pick' && orn && (
              <Painter
                orn={orn}
                onBack={() => setStep('pick')}
                onDone={(p) => {
                  const spot = firstSpot(items, orn.id);
                  setDraft((d) => ({ x: d?.x ?? spot.x, y: d?.y ?? spot.y, s: d?.s ?? spot.s, r: d?.r ?? 0, ...p, type: orn.id }));
                  setStep('place');
                }}
              />
            )}
          </div>
        </div>
      )}

      <div className="music-box" onPointerDown={(e) => e.stopPropagation()}>
        <button className={music ? 'music-btn on' : 'music-btn'} onClick={toggleMusic} aria-label="음악 켜기/끄기">
          {music ? '🎵 음악 끄기' : '🔇 음악 켜기'}
        </button>
        {music && track && (
          <div className="now">
            <span>♪ {track.title}</span>
            <button onClick={() => nextTrack()} aria-label="다음 곡">⏭</button>
          </div>
        )}
      </div>

      <footer className="credit">
        <button onClick={() => setShowCredit((v) => !v)}>🎼 음악 출처</button>
        {showCredit && (
          <ul>
            {TRACKS.map((t) => (
              <li key={t.src}>
                {t.title} — <a href={t.link} target="_blank" rel="noreferrer">{t.credit}</a>
              </li>
            ))}
          </ul>
        )}
      </footer>

      {toast && <div className="toast">{toast}</div>}
      {(adminPw || isHost) && (
        <div className="admin-badge">
          👑 주최자 모드 · 오너먼트를 누르면 옮기거나 뗄 수 있어요
          <button onClick={copyJoin}>참여 링크 복사</button>
        </div>
      )}

      {!step && !howto && !big && <OpenInChrome tree={tree} />}
      {intro && config && (
        <IntroCard config={config} count={items.length} onOpen={() => setIntro(false)} />
      )}
      {notFound && (
        <div className="modal">
          <div className="sheet notfound">
            <h2>트리를 찾지 못했어요</h2>
            <p className="sub">링크가 잘못되었거나 지워진 트리예요.</p>
            <a className="primary big" href="/">🎄 내 트리 새로 만들기</a>
          </div>
        </div>
      )}
    </main>
  );
}
