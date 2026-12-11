'use client';
// 링크를 처음 열면 나오는 크리스마스 카드: 봉투를 누르면 열리고 → 「우리 같이 트리를 꾸며볼까요?」
import { useState } from 'react';

export default function IntroCard({ config, count, onOpen }) {
  const [opened, setOpened] = useState(false);
  const [leaving, setLeaving] = useState(false);

  function go() {
    setLeaving(true);
    setTimeout(onOpen, 650);
  }

  return (
    <div className={`intro ${opened ? 'opened' : ''} ${leaving ? 'leaving' : ''}`}>
      <div className="intro-snow" aria-hidden>
        {Array.from({ length: 28 }).map((_, i) => (
          <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i * 0.53) % 7}s`, animationDuration: `${7 + (i % 5)}s` }}>❄</i>
        ))}
      </div>

      {!opened && <p className="intro-hint">💌 크리스마스 카드가 도착했어요</p>}

      <div className="envelope" onClick={() => !opened && setOpened(true)} role="button" aria-label="카드 열기">
        <div className="env-back" />
        <div className="card">
          <div className="card-deco">🎄</div>
          <h2>{config.title}</h2>
          {config.greeting && <p className="card-msg">{config.greeting}</p>}
          {config.host && <p className="card-from">— {config.host} 드림</p>}
          <p className="card-count">
            {count > 0 ? `벌써 ${count}개의 오너먼트가 걸려 있어요 ✨` : '첫 번째 오너먼트의 주인공이 되어 주세요 ✨'}
          </p>
          <button className="primary big card-go" onClick={(e) => { e.stopPropagation(); go(); }}>
            🎄 우리 같이 트리를<br />꾸며볼까요?
          </button>
        </div>
        <div className="env-front">
          <div className="env-address">
            <span>To.</span> {config.title}
            {config.host && <em>From. {config.host}</em>}
          </div>
          <div className="stamp"><span>🎄</span><small>2026</small></div>
        </div>
        <div className="env-flap"><div className="flap-trim" /></div>
        <div className="seal"><span>🎄</span></div>
      </div>

      {!opened && <p className="intro-tap">봉투를 눌러 열어 보세요</p>}
    </div>
  );
}
