'use client';
// 크리스마스 클래식 연주 녹음을 차례로 틀어 준다.
// 모두 위키미디어 공용(Wikimedia Commons)의 퍼블릭 도메인 / CC BY · CC BY-SA 녹음 — 화면 아래에 출처 표기.

export const TRACKS = [
  {
    src: '/music/m1.mp3',
    title: '차이콥스키 「호두까기 인형」 중 사탕요정의 춤',
    credit: 'Kevin MacLeod (incompetech.com), CC BY 3.0',
    link: 'https://commons.wikimedia.org/wiki/File:Dance_of_the_Sugar_Plum_Fairies_(ISRC_USUAN1100270).mp3',
  },
  {
    src: '/music/m2.mp3',
    title: '차이콥스키 「호두까기 인형」 중 꽃의 왈츠',
    credit: 'The U.S. Army Band, 퍼블릭 도메인 (앞부분 3분 30초)',
    link: "https://commons.wikimedia.org/wiki/File:P.I._Tchaikovsky's_Waltz_of_the_Flowers_Performed_by_The_U.S._Army_Band,_c._2019.mp3",
  },
  {
    src: '/music/m3.mp3',
    title: '바흐 「예수, 인간 소망의 기쁨」',
    credit: 'Kevin MacLeod (incompetech.com), CC BY 3.0',
    link: "https://commons.wikimedia.org/wiki/File:Jesu,_Joy_of_Man's_Desiring_(ISRC_USUAN1100189).mp3",
  },
  {
    src: '/music/m4.mp3',
    title: '비발디 「사계」 중 겨울 2악장',
    credit: 'John Harrison (바이올린), CC BY-SA 4.0',
    link: 'https://commons.wikimedia.org/wiki/File:11_-_Vivaldi_Winter_mvt_2_Largo_-_John_Harrison_violin.ogg',
  },
];

let audio = null;
let idx = Math.floor(Math.random() * TRACKS.length);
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
