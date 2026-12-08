const fs = require('fs');
const path = require('path');
const { analyzeRule } = require('../src/engine/clauses');
const { matchClauses } = require('../src/engine/match');
const { stripHtml } = require('../src/engine/text');
const reg = fs.readFileSync(path.join(__dirname, '../demo/regulation_eudr_excerpt.txt'), 'utf8');
const sops = JSON.parse(fs.readFileSync(path.join(__dirname, '../demo/sops.json'), 'utf8'))
  .map((s, i) => ({ id: String(i + 1), title: s.title, text: stripHtml(s.body) }));
const a = analyzeRule(reg);
console.log('stats', a.stats);
const m = matchClauses(a.clauses, sops);
for (const c of a.clauses) {
  const mm = m.find((x) => x.clauseId === c.id);
  console.log(`\n[${c.ref}] ${c.text.slice(0, 90)}... deadlines=${JSON.stringify(c.deadlines)}`);
  for (const x of mm.matches) console.log(`   -> ${x.title} ${x.score} ${x.confidence} [${x.matchedTerms.join(',')}]\n      "${x.passage.slice(0,100)}"`);
}
