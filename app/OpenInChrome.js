'use client';
// 안드로이드에서 카톡·네이버·삼성 인터넷 등으로 열면 크롬으로 바로 넘겨 준다.
// 자동 전환은 한 번만 시도하고, 휴대폰이 막으면 「크롬으로 열기」 띠가 남아 눌러서 열 수 있다.
import { useEffect, useState } from 'react';

function needsChrome() {
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return 'kakao'; // 카톡은 아이폰에서도 바깥 브라우저로 내보낸다
  if (!/Android/i.test(ua)) return '';       // 아이폰·컴퓨터는 그대로
  if (/SamsungBrowser|NAVER|Whale|Instagram|FBAN|FBAV|Line\/|DaumApps|EdgA|OPR\/|; wv\)/i.test(ua)) return 'android';
  return '';
}

function go(kind) {
  const url = new URL(location.href);
  url.searchParams.set('stay', '1'); // 크롬이 없어 되돌아와도 또 넘기지 않게
  if (kind === 'kakao' && !/Android/i.test(navigator.userAgent)) {
    location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url.href);
    return;
  }
  location.href = 'intent://' + url.href.replace(/^https?:\/\//, '')
    + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(url.href) + ';end';
}

export default function OpenInChrome({ tree }) {
  const [kind, setKind] = useState('');

  useEffect(() => {
    const k = needsChrome();
    if (!k) return;
    // 이 브라우저에서 이미 건 오너먼트가 있으면 그대로 둔다(옮기기·떼기는 건 브라우저에서만 되므로)
    try { if (JSON.parse(localStorage.getItem('tt-mine-' + tree) || '[]').length) return; } catch {}
    setKind(k);
    if (new URLSearchParams(location.search).has('stay')) return;
    try {
      if (sessionStorage.getItem('tt-chrome')) return;
      sessionStorage.setItem('tt-chrome', '1');
    } catch { return; }
    go(k);
  }, [tree]);

  if (!kind) return null;
  return (
    <div className="to-chrome" onPointerDown={(e) => e.stopPropagation()}>
      <button className="to-chrome-go" onClick={() => go(kind)}>🌐 {kind === 'kakao' ? '바깥 브라우저로 열기' : '크롬으로 열기'}</button>
      <button className="to-chrome-x" onClick={() => setKind('')} aria-label="그냥 여기서 하기">✕</button>
    </div>
  );
}
