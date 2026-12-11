'use client';
// 첫 화면: 누구나 주최자가 되어 우리만의 트리를 만들고 링크를 받는다.
import { useEffect, useState } from 'react';

const EXAMPLE_GREETING = '메리 크리스마스! 🎄\n오너먼트를 하나씩 꾸며서\n우리 트리를 함께 완성해요.';

export default function Start() {
  const [title, setTitle] = useState('');
  const [greeting, setGreeting] = useState(EXAMPLE_GREETING);
  const [host, setHost] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null); // { code, key, title }
  const [mineList, setMineList] = useState([]);
  const [copied, setCopied] = useState('');
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    // 예전 주소(?t=이름) 로 들어오면 새 주소로 보내 준다
    const sp = new URLSearchParams(location.search);
    const t = sp.get('t');
    if (t) {
      const rest = new URLSearchParams(sp); rest.delete('t');
      const q = rest.toString();
      location.replace(`/t/${encodeURIComponent(t.toLowerCase())}${q ? '?' + q : ''}`);
      return;
    }
    setOrigin(location.origin);
    try { setMineList(JSON.parse(localStorage.getItem('tt-hosted') || '[]')); } catch {}
  }, []);

  async function create(e) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      const r = await fetch('/api/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, greeting, host }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || '만들지 못했어요.');
      const item = { code: j.code, key: j.key, title: title.trim(), at: Date.now() };
      localStorage.setItem('tt-key-' + j.code, j.key);
      const list = [item, ...mineList];
      localStorage.setItem('tt-hosted', JSON.stringify(list));
      setMineList(list);
      setMade(item);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  function copy(text, what) {
    const done = () => { setCopied(what); setTimeout(() => setCopied(''), 2500); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => window.prompt('복사하세요', text));
    else window.prompt('복사하세요', text);
  }

  async function share(url, t) {
    if (navigator.share) {
      try { await navigator.share({ title: `${t} 🎄`, text: '크리스마스 카드가 도착했어요 💌 같이 트리를 꾸며요!', url }); } catch {}
    } else copy(url, 'join');
  }

  const joinUrl = made ? `${origin}/t/${made.code}` : '';
  const hostUrl = made ? `${origin}/t/${made.code}?k=${made.key}` : '';

  return (
    <main className="start">
      <div className="snow" aria-hidden>
        {Array.from({ length: 30 }).map((_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.71) % 9}s`, animationDuration: `${8 + (i % 6)}s`, fontSize: `${8 + (i % 4) * 4}px` }}>❄</i>
        ))}
      </div>

      <section className="start-hero">
        <img src="/tree.jpg" alt="" />
        <div>
          <h1>우리 모두의 크리스마스 트리 🎄</h1>
          <p>트리를 만들고 링크를 보내 주세요.<br />받은 사람은 크리스마스 카드를 열고, 오너먼트를 색칠해서 트리에 함께 걸어요.</p>
        </div>
      </section>

      {made && (
        <section className="start-card done">
          <h2>🎉 「{made.title}」 트리가 만들어졌어요!</h2>

          <div className="link-box">
            <b>① 참여 링크 — 함께할 분들께 보내세요</b>
            <code>{joinUrl}</code>
            <div className="row-btns">
              <button className="primary" onClick={() => share(joinUrl, made.title)}>💬 카톡 등으로 보내기</button>
              <button className="ghost" onClick={() => copy(joinUrl, 'join')}>{copied === 'join' ? '✅ 복사됨' : '링크 복사'}</button>
            </div>
          </div>

          <div className="link-box host">
            <b>② 주최자 링크 — 나만 간직하세요 🔑</b>
            <p>이 링크로 열면 아무 오너먼트나 뗄 수 있어요. 남에게 보내지 마세요.</p>
            <code>{hostUrl}</code>
            <div className="row-btns">
              <button className="ghost" onClick={() => copy(hostUrl, 'host')}>{copied === 'host' ? '✅ 복사됨' : '주최자 링크 복사'}</button>
              <a className="primary" href={hostUrl}>🎄 내 트리 열어 보기</a>
            </div>
          </div>
        </section>
      )}

      <section className="start-card">
        <h2>{made ? '트리 하나 더 만들기' : '내 트리 만들기'}</h2>
        <form onSubmit={create}>
          <label>트리 이름 <small>(카드 제목이 돼요)</small>
            <input value={title} maxLength={30} onChange={(e) => setTitle(e.target.value)} placeholder="예: 해님반 친구들의 크리스마스 트리" required />
          </label>
          <label>카드 인사말
            <textarea value={greeting} maxLength={120} rows={4} onChange={(e) => setGreeting(e.target.value)} />
          </label>
          <label>보내는 사람 <small>(선택)</small>
            <input value={host} maxLength={20} onChange={(e) => setHost(e.target.value)} placeholder="예: 해님반 담임 김선생님" />
          </label>
          <button className="primary big" disabled={busy || !title.trim()}>{busy ? '만드는 중…' : '🎄 트리 만들고 링크 받기'}</button>
        </form>
      </section>

      {mineList.length > 0 && (
        <section className="start-card">
          <h2>내가 만든 트리</h2>
          <p className="sub">이 휴대폰(컴퓨터)에서 만든 트리예요. 누르면 주최자로 열려요.</p>
          <ul className="mine-list">
            {mineList.map((m) => (
              <li key={m.code}>
                <a href={`/t/${m.code}?k=${m.key}`}>🎄 {m.title}</a>
                <button className="ghost" onClick={() => copy(`${origin}/t/${m.code}`, m.code)}>
                  {copied === m.code ? '✅ 복사됨' : '참여 링크 복사'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
