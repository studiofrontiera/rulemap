// Core use cases shared by the UI resolver, Rovo actions and the MCP tools.
import { analyzeRule } from '../engine/clauses';
import { matchClauses } from '../engine/match';
import { loadProcedures } from './confluence';
import { createRemediationIssue, getIssueStatuses } from './jira';
import * as store from './store';

const newId = () => `rc${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const shortName = (title) => (title || 'Reg').split(/\s+/).filter((w) => /^[A-Z0-9]/.test(w)).map((w) => w.replace(/[^A-Za-z0-9]/g, '')).join('').slice(0, 8) || 'Reg';

export async function analyzeChange({ title, text, effectiveDate }) {
  if (!text || text.trim().length < 40) throw new Error('Paste the text of the rule change (at least a few sentences).');
  const settings = await store.getSettings();
  const docs = await loadProcedures(settings.spaceKey);
  const analysis = analyzeRule(text);
  const matches = matchClauses(analysis.clauses, docs);
  const clauses = analysis.clauses.map((c) => ({ ...c, matches: (matches.find((m) => m.clauseId === c.id) || {}).matches || [] }));
  const decisions = {};
  for (const c of clauses) {
    const best = c.matches[0];
    // Pre-select confident matches; everything else waits for a human decision.
    decisions[c.id] = best && best.confidence !== 'low'
      ? { clauseId: c.id, pageId: best.pageId, status: 'proposed' }
      : { clauseId: c.id, pageId: null, status: 'gap' };
  }
  const change = {
    id: newId(),
    title: title || 'Untitled rule change',
    short: shortName(title),
    text,
    effectiveDate: effectiveDate || inferEffectiveDate(clauses),
    createdAt: new Date().toISOString(),
    spaceKey: settings.spaceKey,
    procedureCount: docs.length,
    clauses,
    decisions,
  };
  await store.saveChange(change);
  return change;
}

const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
function inferEffectiveDate(clauses) {
  for (const c of clauses) for (const d of c.deadlines || []) {
    const m = d.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
    if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

export async function setDecision({ changeId, clauseId, pageId, status }) {
  const change = await store.getChange(changeId);
  if (!change) throw new Error('Rule change not found');
  const prev = change.decisions[clauseId] || { clauseId };
  if (prev.issueKey) throw new Error('A task already exists for this clause');
  change.decisions[clauseId] = { ...prev, pageId: pageId === undefined ? prev.pageId : pageId, status: status || (pageId ? 'proposed' : 'gap') };
  await store.saveChange(change);
  return change;
}

export async function createTasks({ changeId, clauseIds, projectKey }) {
  const change = await store.getChange(changeId);
  if (!change) throw new Error(`Rule change ${changeId} not found`);
  const settings = await store.getSettings();
  if (projectKey) settings.projectKey = projectKey;
  const wanted = clauseIds && clauseIds.length ? new Set(clauseIds) : null;
  const created = [];
  for (const clause of change.clauses) {
    if (wanted && !wanted.has(clause.id)) continue;
    const d = change.decisions[clause.id] || {};
    if (d.issueKey || d.status === 'dismissed') continue;
    const match = d.pageId ? clause.matches.find((m) => m.pageId === d.pageId) || { pageId: d.pageId, title: d.pageTitle || 'procedure' } : null;
    const issueKey = await createRemediationIssue({ settings, change, clause, match });
    change.decisions[clause.id] = { ...d, clauseId: clause.id, issueKey, status: 'task' };
    if (match) await store.linkPage(match.pageId, { changeId: change.id, changeTitle: change.title, clauseId: clause.id, ref: clause.ref, text: clause.text, issueKey, effectiveDate: change.effectiveDate });
    created.push({ clause: clause.ref, issueKey, procedure: match ? match.title : 'coverage gap' });
  }
  await store.saveChange(change);
  return { change, created };
}

export async function changeStatus(changeId) {
  const changes = changeId ? [await store.getChange(changeId)].filter(Boolean) : await store.listChanges();
  const keys = changes.flatMap((c) => Object.values(c.decisions).map((d) => d.issueKey).filter(Boolean));
  const statuses = await getIssueStatuses(keys);
  return changes.map((c) => summarize(c, statuses));
}

export function summarize(c, statuses = {}) {
  const ds = Object.values(c.decisions);
  const total = c.clauses.length;
  const tasks = ds.filter((d) => d.issueKey);
  const done = tasks.filter((d) => statuses[d.issueKey] && statuses[d.issueKey].category === 'done').length;
  const gaps = ds.filter((d) => d.status === 'gap' && !d.issueKey).length;
  const dismissed = ds.filter((d) => d.status === 'dismissed').length;
  const daysLeft = c.effectiveDate ? Math.ceil((new Date(c.effectiveDate) - new Date()) / 86400000) : null;
  return {
    id: c.id,
    title: c.title,
    effectiveDate: c.effectiveDate,
    daysLeft,
    clauses: total,
    tasks: tasks.length,
    done,
    gaps,
    dismissed,
    readiness: total ? Math.round(((done + dismissed) / total) * 100) : 0,
    issues: tasks.map((d) => ({ key: d.issueKey, status: statuses[d.issueKey] ? statuses[d.issueKey].name : 'Open' })),
  };
}

export async function pageObligations(pageId) {
  const links = await store.getPageLinks(pageId);
  const statuses = await getIssueStatuses(links.map((l) => l.issueKey).filter(Boolean));
  return links.map((l) => ({ ...l, status: statuses[l.issueKey] ? statuses[l.issueKey].name : 'Open', done: statuses[l.issueKey] ? statuses[l.issueKey].category === 'done' : false }));
}
