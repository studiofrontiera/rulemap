# RuleMap

**From new regulation to updated procedures, with nothing missed before the deadline.**

RuleMap is an Atlassian Forge app for teams in regulated industries. Paste a new regulation, standard, audit finding or policy change: RuleMap splits it into obligation clauses, scans your procedure library (SOPs) in Confluence, shows which procedures must change and the exact passage to review, flags coverage gaps, and turns each obligation into a Jira task linked to the procedure. Every affected Confluence procedure shows the open obligations in its byline, so the context appears where people work.

## Modules
- `jira:globalPage` RuleMap dashboard: map a change, review the impact map, create tasks, track readiness and days left.
- `jira:issuePanel` clause, procedure and passage on every remediation task.
- `confluence:contentBylineItem` "2 open regulatory changes" on affected procedures.
- `rovo:agent` RuleMap agent with 4 actions.
- `rovo:mcp` the same 4 tools for any MCP client (Claude, Cursor, VS Code) at `https://mcp.atlassian.com/forge/<appId>`.

## Runs on Atlassian
No external egress. Analysis (clause splitting, BM25 ranking with a compliance lexicon) runs in Forge functions; data is kept in Forge KVS.

## Develop
```
npm install
npm test                 # engine test on the demo data
forge register && forge deploy && forge install
ATL_SITE=... ATL_EMAIL=... ATL_TOKEN=... node scripts/seed-demo.mjs   # demo data
```
Demo company Altura Coffee Importers and the EUDR excerpt in `demo/` are fictional or paraphrased for demonstration; not legal advice.
