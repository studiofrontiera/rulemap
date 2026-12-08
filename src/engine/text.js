// Lightweight text utilities. No external calls: everything runs inside Forge.

const STOP = new Set(`a an the and or nor but if then else of to in on at by for from with without within into onto over under
is are was were be been being am do does did done has have had having this that these those it its it's their there here
as such any all each every some no not only own same so than too very can will just should would could may might must shall
we our us you your they them he she his her which who whom whose what when where why how also per via upon about after before
between during through including include includes included other others more most less least new within following
article section paragraph clause regulation regulations requirement requirements rule rules entity entities firm firms
financial institution institutions provider providers company companies shall must required ensure ensures make made`.split(/\s+/));

// Very small suffix stripper. Good enough to merge report/reports/reporting/reported.
function stem(w) {
  if (w.length <= 4) return w;
  for (const suf of ['ational', 'ization', 'ations', 'ation', 'ments', 'ment', 'ings', 'ing', 'ness', 'ities', 'ity', 'ies', 'ied', 'ed', 'es', 's', 'ly']) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) {
      let base = w.slice(0, -suf.length);
      if (suf === 'ies' || suf === 'ied' || suf === 'ities') base += 'y';
      return base;
    }
  }
  return w;
}

function words(text) {
  return (text || '')
    .toLowerCase()
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/g, ' ')
    .match(/[a-z][a-z0-9-]{1,}/g) || [];
}

function tokens(text) {
  return words(text).filter((w) => !STOP.has(w) && w.length > 2).map(stem);
}

// Key terms: unigrams + bigrams of content words, ranked by frequency, bigrams weighted up.
function keyTerms(text, limit = 8) {
  const ws = words(text);
  const counts = new Map();
  const surface = new Map();
  for (let i = 0; i < ws.length; i++) {
    const a = ws[i];
    if (STOP.has(a) || a.length < 3) continue;
    const sa = stem(a);
    counts.set(sa, (counts.get(sa) || 0) + 1);
    if (!surface.has(sa)) surface.set(sa, a);
    const b = ws[i + 1];
    if (b && !STOP.has(b) && b.length >= 3) {
      const k = `${sa} ${stem(b)}`;
      counts.set(k, (counts.get(k) || 0) + 2.5);
      if (!surface.has(k)) surface.set(k, `${a} ${b}`);
    }
  }
  return [...counts.entries()]
    .sort((x, y) => y[1] - x[1])
    .slice(0, limit)
    .map(([k]) => surface.get(k));
}

function stripHtml(html) {
  return (html || '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|li|h[1-6]|tr|div)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

module.exports = { STOP, stem, words, tokens, keyTerms, stripHtml };
