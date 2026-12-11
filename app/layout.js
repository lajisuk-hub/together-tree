import './globals.css';

export const metadata = {
  title: '함께 꾸미는 크리스마스 트리',
  description: '오너먼트를 색칠해서 우리 트리에 함께 걸어요',
  openGraph: {
    title: '함께 꾸미는 크리스마스 트리 🎄',
    description: '오너먼트를 색칠해서 우리 트리에 함께 걸어요',
    images: ['/tree.jpg'],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#0b1530',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Jua&family=Gowun+Dodum&family=Nanum+Pen+Script&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
