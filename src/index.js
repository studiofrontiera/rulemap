import Resolver from '@forge/resolver';
import * as rm from './services/rulemap';
import * as store from './services/store';
import { getIssueLink } from './services/jira';
import { findPageByTitle } from './services/confluence';

// ---------- UI resolver (Jira global page, issue panel, Confluence byline) ----------
const resolver = new Resolver();

resolver.define('getSettings', () => store.getSettings());
resolver.define('saveSettings', ({ payload }) => store.saveSettings(payload));
resolver.define('listChanges', async () => {
  const st = await rm.changeStatus();
  return st;
});
resolver.define('getChange', ({ payload }) => store.getChange(payload.id));
resolver.define('analyze', ({ payload }) => rm.analyzeChange(payload));
resolver.define('setDecision', ({ payload }) => rm.setDecision(payload));
resolver.define('createTasks', ({ payload }) => rm.createTasks(payload));
resolver.define('deleteChange', ({ payload }) => store.deleteChange(payload.id));

resolver.define('issueContext', async ({ context }) => {
  const key = context.extension && context.extension.issue && context.extension.issue.key;
  if (!key) return null;
  const link = await getIssueLink(key);
  if (!link) return null;
  const change = await store.getChange(link.changeId);
  if (!change) return null;
  const clause = change.clauses.find((c) => c.id === link.clauseId);
  const match = clause && link.pageId ? clause.matches.find((m) => m.pageId === link.pageId) : null;
  const siblings = rm.summarize(change);
  return { change: { id: change.id, title: change.title, effectiveDate: change.effectiveDate }, clause, match, summary: siblings };
});

resolver.define('pageContext', async ({ context }) => {
  const id = context.extension && context.extension.content && context.extension.content.id;
  if (!id) return [];
  return rm.pageObligations(String(id));
});

export const handler = resolver.getDefinitions();

// Byline title changes with the number of open obligations on the page.
export async function bylineProps(payload) {
  try {
    const id = payload && payload.extension && payload.extension.content && payload.extension.content.id;
    const open = id ? (await rm.pageObligations(String(id))).filter((o) => !o.done).length : 0;
    return open
      ? { title: `${open} open regulatory change${open > 1 ? 's' : ''}`, tooltip: 'RuleMap: obligations that require this procedure to change' }
      : { title: 'RuleMap: up to date', tooltip: 'No open regulatory changes affect this procedure' };
  } catch (e) {
    return { title: 'RuleMap' };
  }
}

// ---------- Rovo actions and MCP tools (same functions) ----------
const csv = (s) => (s ? String(s).split(/[\s,;]+/).filter(Boolean) : []);
const ok = (data) => JSON.stringify(data);

export async function findAffectedProcedures(payload) {
  try {
    const change = await rm.analyzeChange({ title: payload.title, text: payload.regulationText, effectiveDate: payload.effectiveDate });
    return ok({
      changeId: change.id,
      title: change.title,
      effectiveDate: change.effectiveDate,
      proceduresScanned: change.procedureCount,
      clauses: change.clauses.map((c) => ({
        clauseId: c.id,
        ref: c.ref,
        text: c.text,
        deadlines: c.deadlines,
        proposed: change.decisions[c.id].status === 'gap' ? 'COVERAGE GAP' : (c.matches[0] || {}).title,
        candidates: c.matches.map((m) => ({ procedure: m.title, confidence: m.confidence, passage: m.passage })),
      })),
      next: 'Show this impact map to the user, explain each proposed procedure and gap, and ask which clauses should become Jira tasks before calling create-remediation-tasks.',
    });
  } catch (e) {
    return ok({ error: e.message });
  }
}

export async function createRemediationTasks(payload) {
  try {
    const { created } = await rm.createTasks({ changeId: payload.changeId, clauseIds: csv(payload.clauseIds), projectKey: payload.projectKey });
    return ok({ created, note: created.length ? 'Tasks are linked to the procedures; the procedure pages now show the open obligation in their byline.' : 'Nothing new to create.' });
  } catch (e) {
    return ok({ error: e.message });
  }
}

export async function getReadiness(payload) {
  try {
    return ok(await rm.changeStatus(payload && payload.changeId));
  } catch (e) {
    return ok({ error: e.message });
  }
}

export async function getProcedureObligations(payload) {
  try {
    let pageId = payload && payload.pageId;
    const ctxId = payload && payload.context && payload.context.confluence && payload.context.confluence.contentId;
    if (!pageId && ctxId) pageId = ctxId;
    if (!pageId && payload && payload.procedureTitle) {
      const settings = await store.getSettings();
      const p = await findPageByTitle(settings.spaceKey, payload.procedureTitle);
      if (!p) return ok({ error: `No procedure titled "${payload.procedureTitle}"` });
      pageId = p.id;
    }
    if (!pageId) return ok({ error: 'Provide pageId or procedureTitle' });
    return ok({ pageId, obligations: await rm.pageObligations(String(pageId)) });
  } catch (e) {
    return ok({ error: e.message });
  }
}
