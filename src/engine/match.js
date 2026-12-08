// Rank procedures (Confluence pages) against obligation clauses with BM25.
const { tokens, stem, words } = require('./text');
const LEX = require('./lexicon');

// Expand a clause with lexicon concepts so regulatory wording finds plain SOP wording.
function expandQuery(text) {
  const base = tokens(text);
  const extra = [];
  for (const w of words(text)) {
    const syn = LEX[w] || LEX[stem(w)];
    if (syn) for (const s of syn) extra.push(stem(s.toLowerCase()));
  }
  return { base, extra };
}

function buildIndex(docs) {
  // docs: [{ id, title, text }]
  const N = docs.length || 1;
  const df = new Map();
  const tfs = docs.map((d) => {
    const toks = tokens(`${d.title} ${d.title} ${d.text}`);
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    return { doc: d, tf, len: toks.length };
  });
  const avg = tfs.reduce((s, x) => s + x.len, 0) / N || 1;
  return { N, df, tfs, avg };
}

function bm25(index, queryToks, entry, k1 = 1.4, b = 0.75, weight = 1) {
  let score = 0;
  const hits = [];
  for (const q of new Set(queryToks)) {
    const f = entry.tf.get(q);
    if (!f) continue;
    const n = index.df.get(q) || 0;
    const idf = Math.log(1 + (index.N - n + 0.5) / (n + 0.5));
    score += weight * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * entry.len) / index.avg)));
    hits.push(q);
  }
  return { score, hits };
}

// Find sentence in a page that best supports the match, so reviewers see *where* to edit.
function bestPassage(text, queryToks) {
  const qs = new Set(queryToks);
  let best = { s: '', n: 0 };
  const parts = (text || '').split(/(?<=[.;:])\s+|\n+/).filter((p) => p.trim().length > 15);
  if (parts.length) best.s = parts[0];
  for (const s of parts) {
    const n = tokens(s).filter((t) => qs.has(t)).length;
    if (n > best.n) best = { s: s.trim(), n };
  }
  return best.s.slice(0, 280);
}

function matchClauses(clauses, docs, { perClause = 3, minScore = 2.2 } = {}) {
  const index = buildIndex(docs);
  return clauses.map((c) => {
    const { base, extra } = expandQuery(c.text);
    const q = [...base, ...extra];
    const ranked = index.tfs
      .map((e) => {
        const a = bm25(index, base, e);
        const x = bm25(index, extra.filter((t) => !base.includes(t)), e, 1.4, 0.75, 0.6);
        return { e, score: a.score + x.score, hits: [...a.hits, ...x.hits] };
      })
      .filter((r) => r.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, perClause);
    const top = ranked[0] ? ranked[0].score : 1;
    return {
      clauseId: c.id,
      matches: ranked.map((r) => ({
        pageId: r.e.doc.id,
        title: r.e.doc.title,
        url: r.e.doc.url,
        score: Math.round(r.score * 10) / 10,
        confidence: r.score / top > 0.85 && r.score > 5 ? 'high' : r.score > 3.5 ? 'medium' : 'low',
        matchedTerms: r.hits.slice(0, 6),
        passage: bestPassage(r.e.doc.text, q),
      })),
    };
  });
}

module.exports = { buildIndex, bm25, matchClauses, bestPassage, expandQuery };
