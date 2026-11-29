import { articles, selectArticles } from '../../lib/articles.mjs';
import { messages, pathFor } from '../../lib/i18n.mjs';
import imprint from '../../content/legal/imprint.md?raw';

export function getStaticPaths() {
  return ['de', 'en'].map((lang) => ({ params: { lang } }));
}
export async function GET({ params }) {
  const lang = params.lang;
  const t = messages[lang];
  const entries = await articles();
  const index = [
    ...['blog', 'projects', 'live', 'about'].map((id) => ({ title: t[id], description: t[`${id}Description`], text: id === 'about' ? t.aboutText : id === 'live' ? t.liveText : '', url: pathFor(lang, `${id}/`) })),
    { title: t.imprint, description: t.imprintDescription, text: imprint, url: pathFor(lang, 'about/imprint/') },
    ...['blog', 'projects'].flatMap((section) => selectArticles(entries, section, lang).map((entry) => ({ title: entry.data.title, description: entry.data.description, text: `${entry.body || ''} ${entry.data.tags.join(' ')}`, url: pathFor(lang, `${section}/${entry.slug}/`) }))),
  ];
  return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
