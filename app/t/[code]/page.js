import TreeApp from '../../TreeApp';
import { getConfig, validTree } from '../../../lib/store';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const code = String(params.code || '').toLowerCase();
  let title = '함께 꾸미는 크리스마스 트리';
  try {
    if (validTree(code)) {
      const cfg = await getConfig(code);
      if (cfg?.title) title = cfg.title;
    }
  } catch {}
  return {
    title: `${title} 🎄`,
    description: '크리스마스 카드가 도착했어요 💌 오너먼트를 꾸며 우리 트리에 함께 걸어요',
    openGraph: {
      title: `${title} 🎄`,
      description: '크리스마스 카드가 도착했어요 💌 오너먼트를 꾸며 우리 트리에 함께 걸어요',
      images: ['/tree.jpg'],
    },
  };
}

export default function Page({ params }) {
  const code = String(params.code || '').toLowerCase();
  return <TreeApp code={validTree(code) ? code : 'main'} />;
}
