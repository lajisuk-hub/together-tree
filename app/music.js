'use client';
// 잔잔한 크리스마스 캐럴 연주 녹음을 차례로 틀어 준다(징글벨부터).
// 모두 위키미디어 공용(Wikimedia Commons)의 퍼블릭 도메인 / CC BY · CC BY-SA 녹음 — 화면 아래에 출처 표기.

export const TRACKS = [
  {
    src: '/music/c1.mp3',
    title: '징글벨 (잔잔한 연주)',
    credit: 'Kevin MacLeod (incompetech.com), CC BY 3.0',
    link: 'https://commons.wikimedia.org/wiki/File:Jingle_Bells_(Calm)_(ISRC_USUAN1100188).mp3',
  },
  {
    src: '/music/c2.mp3',
    title: '고요한 밤 거룩한 밤',
    credit: 'Kevin MacLeod (incompetech.com), CC BY 3.0',
    link: 'https://commons.wikimedia.org/wiki/File:Silent_Night_(ISRC_USUAN1100075).mp3',
  },
  {
    src: '/music/c3.mp3',
    title: '위 위시 유 어 메리 크리스마스',
    credit: 'Kevin MacLeod (incompetech.com), CC BY 3.0',
    link: 'https://commons.wikimedia.org/wiki/File:We_Wish_you_a_Merry_Christmas_(ISRC_USUAN1100369).mp3',
  },
  {
    src: '/music/c4.mp3',
    title: '오 크리스마스 트리',
    credit: 'Kevin MacLeod (incompetech.com), CC BY 3.0',
    link: 'https://commons.wikimedia.org/wiki/File:Oh,_Christmas_Tree_(ISRC_USUAN1100366).mp3',
  },
];

let audio = null;
let idx = 0; // 늘 징글벨부터
let onChange = () => {};

export function setTrackListener(fn) { onChange = fn; }

function playCurrent() {
  audio.src = TRACKS[idx].src;
  audio.play().catch(() => {});
  onChange(TRACKS[idx]);
}

export function startMusic() {
  if (!audio) {
    audio = new Audio();
    audio.volume = 0.55;
    audio.preload = 'auto';
    audio.addEventListener('ended', () => { idx = (idx + 1) % TRACKS.length; playCurrent(); });
    playCurrent();
    return;
  }
  audio.play().catch(() => {});
  onChange(TRACKS[idx]);
}

export function stopMusic() {
  if (audio) audio.pause();
  onChange(null);
}

export function nextTrack() {
  if (!audio) return startMusic();
  idx = (idx + 1) % TRACKS.length;
  playCurrent();
}

// 게시했을 때: 음악을 잠깐 키웠다가 돌려놓기(반짝 축하 느낌)
export function chime() {
  if (!audio || audio.paused) return;
  const v = audio.volume;
  audio.volume = Math.min(1, v + 0.35);
  setTimeout(() => { if (audio) audio.volume = v; }, 4000);
}
