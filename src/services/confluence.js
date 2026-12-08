import api, { route } from '@forge/api';
import { stripHtml } from '../engine/text';

async function getJson(res) {
  if (!res.ok) throw new Error(`Confluence ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// Load every current page of the procedures space (SOP library), with plain text bodies.
export async function loadProcedures(spaceKey) {
  const spaces = await getJson(await api.asApp().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`));
  const space = spaces.results && spaces.results[0];
  if (!space) throw new Error(`Confluence space "${spaceKey}" not found. Set the procedures space in RuleMap settings.`);
  const docs = [];
  let cursor = null;
  let base = '';
  for (let i = 0; i < 10; i++) {
    const r = cursor
      ? await api.asApp().requestConfluence(route`/wiki/api/v2/spaces/${space.id}/pages?body-format=storage&limit=100&cursor=${cursor}`)
      : await api.asApp().requestConfluence(route`/wiki/api/v2/spaces/${space.id}/pages?body-format=storage&limit=100`);
    const page = await getJson(r);
    base = base || (page._links && page._links.base) || '';
    for (const p of page.results || []) {
      docs.push({
        id: p.id,
        title: p.title,
        text: stripHtml(p.body && p.body.storage && p.body.storage.value),
        url: p._links && p._links.webui ? `${base}${p._links.webui}` : undefined,
      });
    }
    const next = page._links && page._links.next;
    if (!next) break;
    const m = next.match(/cursor=([^&]+)/);
    if (!m) break;
    cursor = decodeURIComponent(m[1]);
  }
  return docs;
}

export async function getPage(pageId) {
  const p = await getJson(await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}`));
  return { id: p.id, title: p.title };
}

export async function findPageByTitle(spaceKey, title) {
  const docs = await loadProcedures(spaceKey);
  const t = title.toLowerCase();
  return docs.find((d) => d.title.toLowerCase() === t) || docs.find((d) => d.title.toLowerCase().includes(t));
}
