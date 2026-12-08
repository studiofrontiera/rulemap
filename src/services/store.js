// Persistence on Forge-hosted storage (KVS): no data leaves Atlassian.
import { kvs } from '@forge/kvs';

const DEFAULT_SETTINGS = { spaceKey: 'SOP', projectKey: 'COMP', issueType: 'Task' };

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...((await kvs.get('settings')) || {}) };
}
export async function saveSettings(s) {
  const next = { ...(await getSettings()), ...s };
  await kvs.set('settings', next);
  return next;
}

export async function listChanges() {
  const ids = (await kvs.get('changes:index')) || [];
  const out = [];
  for (const id of ids) {
    const c = await kvs.get(`change:${id}`);
    if (c) out.push(c);
  }
  return out.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}
export async function getChange(id) {
  return kvs.get(`change:${id}`);
}
export async function saveChange(change) {
  await kvs.set(`change:${change.id}`, change);
  const ids = (await kvs.get('changes:index')) || [];
  if (!ids.includes(change.id)) {
    ids.push(change.id);
    await kvs.set('changes:index', ids);
  }
  return change;
}
export async function deleteChange(id) {
  const c = await getChange(id);
  if (c) for (const d of Object.values(c.decisions || {})) if (d.pageId) await unlinkPage(d.pageId, id, d.clauseId);
  await kvs.delete(`change:${id}`);
  const ids = ((await kvs.get('changes:index')) || []).filter((x) => x !== id);
  await kvs.set('changes:index', ids);
}

// Reverse index: which open obligations touch a given procedure page.
export async function getPageLinks(pageId) {
  return (await kvs.get(`page:${pageId}`)) || [];
}
export async function linkPage(pageId, link) {
  const links = (await getPageLinks(pageId)).filter((l) => !(l.changeId === link.changeId && l.clauseId === link.clauseId));
  links.push(link);
  await kvs.set(`page:${pageId}`, links);
}
export async function unlinkPage(pageId, changeId, clauseId) {
  const links = (await getPageLinks(pageId)).filter((l) => !(l.changeId === changeId && (!clauseId || l.clauseId === clauseId)));
  await kvs.set(`page:${pageId}`, links);
}
