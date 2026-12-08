import api, { route } from '@forge/api';

const para = (text, marks) => ({ type: 'paragraph', content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] });

function adf({ change, clause, match }) {
  const content = [
    para(`Regulatory change: ${change.title}`, [{ type: 'strong' }]),
    { type: 'blockquote', content: [para(`${clause.ref}: ${clause.text}`)] },
  ];
  if (match) {
    content.push(para(`Affected procedure: ${match.title}`, [{ type: 'strong' }]));
    if (match.passage) content.push(para(`Passage to review: "${match.passage}"`));
    if (match.url) content.push({ type: 'paragraph', content: [{ type: 'text', text: 'Open procedure in Confluence', marks: [{ type: 'link', attrs: { href: match.url } }] }] });
  } else {
    content.push(para('Coverage gap: no existing procedure covers this obligation. Draft a new procedure or extend an existing one.', [{ type: 'strong' }]));
  }
  if (clause.deadlines && clause.deadlines.length) content.push(para(`Timing in the rule: ${clause.deadlines.join('; ')}`));
  content.push(para('Created by RuleMap. Close this task when the procedure has been updated and approved.', [{ type: 'em' }]));
  return { type: 'doc', version: 1, content };
}

export async function createRemediationIssue({ settings, change, clause, match }) {
  const summary = match
    ? `[${change.short || 'Reg'} ${clause.ref}] Update "${match.title}"`
    : `[${change.short || 'Reg'} ${clause.ref}] Coverage gap: new procedure needed`;
  const fields = {
    project: { key: settings.projectKey },
    issuetype: { name: settings.issueType || 'Task' },
    summary: summary.slice(0, 250),
    description: adf({ change, clause, match }),
    labels: ['rulemap', `rulemap-${change.id}`],
  };
  if (change.effectiveDate) fields.duedate = change.effectiveDate;
  let res = await api.asApp().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (res.status === 400 && fields.duedate) {
    // Some projects hide the due date field on the create screen: retry without it.
    delete fields.duedate;
    res = await api.asApp().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ fields }),
    });
  }
  if (!res.ok) throw new Error(`Jira ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const issue = await res.json();
  await api.asApp().requestJira(route`/rest/api/3/issue/${issue.key}/properties/rulemap`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ changeId: change.id, clauseId: clause.id, pageId: match ? match.pageId : null }),
  });
  if (match && match.url) {
    await api.asApp().requestJira(route`/rest/api/3/issue/${issue.key}/remotelink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ object: { url: match.url, title: `Procedure: ${match.title}` } }),
    });
  }
  return issue.key;
}

export async function getIssueLink(issueKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/rulemap`);
  if (!res.ok) return null;
  const j = await res.json();
  return j.value || null;
}

export async function getIssueStatuses(keys) {
  if (!keys.length) return {};
  const jql = `key in (${keys.join(',')})`;
  const res = await api.asApp().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=status&maxResults=100`);
  if (!res.ok) return {};
  const j = await res.json();
  const out = {};
  for (const i of j.issues || []) out[i.key] = { name: i.fields.status.name, category: i.fields.status.statusCategory && i.fields.status.statusCategory.key };
  return out;
}
