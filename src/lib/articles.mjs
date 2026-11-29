import { getCollection } from 'astro:content';

export async function articles() {
  const entries = await getCollection('articles', ({ data }) => !data.draft);
  return entries.map((entry) => {
    const [section, lang, ...parts] = entry.id.split('/');
    if (!['blog', 'projects'].includes(section) || !['de', 'en'].includes(lang) || parts.length !== 1 || !parts[0]) {
      throw new Error(`Invalid article path: ${entry.id}. Use <blog|projects>/<de|en>/<slug>.md(x).`);
    }
    return { ...entry, section, lang, slug: parts[0] };
  });
}

export function selectArticles(entries, section, lang) {
  const selected = new Map();
  for (const entry of entries.filter((item) => item.section === section)) {
    const existing = selected.get(entry.slug);
    if (!existing || entry.lang === lang) selected.set(entry.slug, entry);
  }
  return [...selected.values()].sort((a, b) => b.data.date - a.data.date || a.slug.localeCompare(b.slug));
}
