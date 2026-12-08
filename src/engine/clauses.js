// Split a regulation / rule change into obligation clauses and extract deadlines.
const { keyTerms } = require('./text');

const MODAL = /\b(shall|must|is required to|are required to|required to|is prohibited|are prohibited|may not|shall not|must not|no later than|at least|within \d+|obliged to|have to|has to)\b/i;
const DEADLINE = /\b((?:within|for at least|at least|for)\s+(?:\d+|one|two|three|four|five|six|seven|ten|twelve)\s+(?:hours?|days?|business days?|working days?|weeks?|months?|years?)|no later than[^.;]{0,60}|by\s+\d{1,2}\s+[A-Z][a-z]+\s+\d{4}|from\s+\d{1,2}\s+[A-Za-z]+\s+\d{4}|\d+\s+(?:hours?|days?|months?|years?)\s+(?:after|before|of)[^.;]{0,40}|(?:at least )?once a (?:year|month|quarter)|every (?:year|month|quarter|\d+ (?:months|years))|annually|quarterly|monthly)\b/gi;

function splitClauses(text) {
  const raw = (text || '').replace(/\r/g, '');
  // Prefer numbered structure: "1.", "(a)", "Art. 3" at line starts.
  let parts = raw.split(/\n(?=\s*(?:\d+(?:\.\d+)*[.)]|\([a-z0-9]+\)|Article\s+\d+|Art\.\s*\d+|[-*•]\s))/i);
  if (parts.length < 2) parts = raw.split(/(?<=[.;])\s+(?=[A-Z(])/);
  const out = [];
  for (const p of parts) {
    const t = p.replace(/\s+/g, ' ').trim();
    if (t.length < 25) continue;
    // Long paragraphs: split again into sentences so each obligation stands alone.
    const sentences = t.length > 420 ? t.split(/(?<=[.;])\s+(?=[A-Z(])/) : [t];
    for (const s of sentences) if (s.trim().length >= 25) out.push(s.trim());
  }
  return out;
}

function analyzeRule(text) {
  const clauses = splitClauses(text).map((t, i) => {
    const ref = (t.match(/^\s*(\d+(?:\.\d+)*[.)]|\([a-z0-9]+\)|Article\s+\d+|Art\.\s*\d+)/i) || [])[1] || `§${i + 1}`;
    const deadlines = [...new Set((t.match(DEADLINE) || []).map((d) => d.trim()))];
    return {
      id: `c${i + 1}`,
      ref: ref.replace(/[.)]$/, ''),
      text: t,
      obligation: MODAL.test(t),
      deadlines,
      terms: keyTerms(t, 6),
    };
  });
  const obligations = clauses.filter((c) => c.obligation);
  return {
    clauses: obligations.length ? obligations : clauses,
    terms: keyTerms(text, 12),
    stats: { total: clauses.length, obligations: obligations.length },
  };
}

module.exports = { splitClauses, analyzeRule };
