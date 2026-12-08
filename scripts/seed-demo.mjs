// Seeds the demo site: Confluence space "SOP" with Altura Coffee procedures, plus a Jira project "COMP".
// Usage: ATL_SITE=xxx.atlassian.net ATL_EMAIL=you@x ATL_TOKEN=... node scripts/seed-demo.mjs
import fs from 'node:fs';
const { ATL_SITE, ATL_EMAIL, ATL_TOKEN } = process.env;
if (!ATL_SITE || !ATL_EMAIL || !ATL_TOKEN) throw new Error('Set ATL_SITE, ATL_EMAIL, ATL_TOKEN');
const auth = 'Basic ' + Buffer.from(`${ATL_EMAIL}:${ATL_TOKEN}`).toString('base64');
const api = async (path, opts = {}) => {
  const r = await fetch(`https://${ATL_SITE}${path}`, { ...opts, headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${opts.method || 'GET'} ${path} -> ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : {};
};

const sops = JSON.parse(fs.readFileSync(new URL('../demo/sops.json', import.meta.url)));

let space = (await api('/wiki/api/v2/spaces?keys=SOP')).results[0];
if (!space) {
  await api('/wiki/rest/api/space', { method: 'POST', body: JSON.stringify({ key: 'SOP', name: 'Altura Coffee · Procedures', description: { plain: { value: 'Standard operating procedures of Altura Coffee Importers (demo).', representation: 'plain' } } }) });
  space = (await api('/wiki/api/v2/spaces?keys=SOP')).results[0];
  console.log('space created', space.id);
}
const existing = new Set(((await api(`/wiki/api/v2/spaces/${space.id}/pages?limit=100`)).results || []).map((p) => p.title));
for (const s of sops) {
  if (existing.has(s.title)) { console.log('skip', s.title); continue; }
  await api('/wiki/api/v2/pages', { method: 'POST', body: JSON.stringify({ spaceId: space.id, status: 'current', title: s.title, body: { representation: 'storage', value: s.body } }) });
  console.log('page', s.title);
}

const me = await api('/rest/api/3/myself');
try {
  await api('/rest/api/3/project/COMP');
  console.log('project COMP exists');
} catch {
  await api('/rest/api/3/project', { method: 'POST', body: JSON.stringify({ key: 'COMP', name: 'Compliance', projectTypeKey: 'business', projectTemplateKey: 'com.atlassian.jira-core-project-templates:jira-core-simplified-task-tracking', leadAccountId: me.accountId, assigneeType: 'PROJECT_LEAD' }) });
  console.log('project COMP created');
}
