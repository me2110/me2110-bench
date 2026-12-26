// Checks every protocol file: structure, unique ids, limits, sessions and house style.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'protocols');
let fails = 0;
const bad = (f, m) => { fails++; console.log('FAIL', f + ':', m); };
const ids = new Set();
const template = fs.readFileSync(path.join(__dirname, '..', 'src/template.html'), 'utf8');
const boardSrc = fs.readFileSync(path.join(__dirname, '..', 'src/board.js'), 'utf8');
const autoSrc = fs.readFileSync(path.join(__dirname, '..', 'src/auto.js'), 'utf8');
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
  let p;
  try { p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { bad(f, 'not valid JSON'); continue; }
  for (const k of ['id', 'title', 'library', 'date']) if (typeof p[k] !== 'string' || !p[k]) bad(f, 'missing ' + k);
  if (p.id + '.json' !== f) bad(f, 'file name must be <id>.json');
  if (ids.has(p.id)) bad(f, 'duplicate protocol id'); ids.add(p.id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) bad(f, 'date must be YYYY-MM-DD');
  if (!Array.isArray(p.parts) || !p.parts.length) { bad(f, 'no parts'); continue; }
  const partIds = new Set(), testIds = new Set();
  for (const pt of p.parts) {
    if (!pt.id || !pt.title) bad(f, 'part missing id or title');
    if (partIds.has(pt.id)) bad(f, 'duplicate part ' + pt.id); partIds.add(pt.id);
    if (!Array.isArray(pt.tests) || !pt.tests.length) bad(f, 'part ' + pt.id + ' has no tests');
    for (const t of pt.tests || []) {
      if (!t.id || !t.title) { bad(f, 'test missing id or title in ' + pt.id); continue; }
      if (testIds.has(t.id)) bad(f, 'duplicate test ' + t.id); testIds.add(t.id);
      if (!Array.isArray(t.steps) || !t.steps.length) bad(f, t.id + ' has no steps');
      if (t.min !== undefined && !(t.min > 0)) bad(f, t.id + ' min must be a positive number');
      const keys = new Set();
      for (const r of t.rec || []) {
        if (!r.k || !r.l) bad(f, t.id + ' record field missing k or l');
        if (keys.has(r.k)) bad(f, t.id + ' duplicate record key ' + r.k); keys.add(r.k);
        for (const lim of ['min', 'max', 'eq']) if (r[lim] !== undefined && typeof r[lim] !== 'number') bad(f, t.id + ' ' + r.k + ' ' + lim + ' must be a number');
        if (r.min !== undefined && r.max !== undefined && r.min > r.max) bad(f, t.id + ' ' + r.k + ' min above max');
      }
      for (const m of t.timers || []) if (!m.l || !(m.s > 0)) bad(f, t.id + ' timer needs l and s');
      if (t.auto) {
        if (!t.auto.r || !new RegExp('\\n  ' + t.auto.r + ': \\{ needs').test(autoSrc)) bad(f, t.id + ' names unknown routine ' + (t.auto && t.auto.r));
        const recKeys = new Set((t.rec || []).map(r => r.k)), np = (t.pass || []).length;
        const refs = JSON.stringify(t.auto).match(/"(k|k0|k2|raw|rt|lr|ps|ps0|low|recover|a)":"[^"]+"/g) || [];
        for (const r of refs) { const k = r.split(':')[1].replace(/"/g, ''); if (!recKeys.has(k)) bad(f, t.id + ' automation records into missing field ' + k); }
        const passes = JSON.stringify(t.auto).match(/"(pass|pass2|follow|same|recoverPass)":\d+/g) || [];
        for (const x of passes) if (+x.split(':')[1] >= np) bad(f, t.id + ' automation ticks missing pass line ' + x);
      }
      if (t.sdfile) for (const sf of t.sdfile.files || []) {
        for (const k of Object.values(sf.map || {})) if (!(t.rec || []).some(r => r.k === k)) bad(f, t.id + ' RUN file reader records into missing field ' + k);
        for (const c of sf.pass || []) if (c.i >= (t.pass || []).length) bad(f, t.id + ' RUN file reader ticks missing pass line ' + c.i);
      }
    }
  }
  const gids = new Set();
  for (const g of p.guides || []) {
    if (!g.id || !g.title) bad(f, 'guide missing id or title');
    if (gids.has(g.id)) bad(f, 'duplicate guide ' + g.id); gids.add(g.id);
    if (g.diagram && !new RegExp('\\n\\s*' + g.diagram + ': ').test(template + '\n' + boardSrc)) bad(f, 'guide ' + g.id + ' names unknown diagram ' + g.diagram);
  }
  for (const pt of p.parts) for (const t of pt.tests || []) for (const g of t.guides || []) if (!gids.has(g)) bad(f, t.id + ' names missing guide ' + g);
  const fileNames = new Set();
  for (const fl of p.files || []) {
    if (!Array.isArray(fl) || fl.length < 2) { bad(f, 'files entry must be [name, purpose, source]'); continue; }
    fileNames.add(fl[0]);
    const src = fl[2];
    if (src && src.embed && !fs.existsSync(path.join(__dirname, '..', src.embed))) bad(f, 'embedded file missing: ' + src.embed);
    if (src && src.url && !/^https:\/\//.test(src.url)) bad(f, fl[0] + ' url must be https');
  }
  for (const pt of p.parts) for (const t of pt.tests || []) for (const n of t.files || []) if (!fileNames.has(n)) bad(f, t.id + ' names missing file ' + n);
  for (const s of p.sessions || []) for (const id of s.parts || []) if (!partIds.has(id)) bad(f, 'session ' + s.name + ' names missing part ' + id);
  const listed = new Set((p.sessions || []).flatMap(s => s.parts));
  if ((p.sessions || []).length) for (const id of partIds) if (!listed.has(id)) bad(f, 'part ' + id + ' is in no session');
  const text = JSON.stringify(p);
  if (/[–—]/.test(text)) bad(f, 'contains an en or em dash');
  console.log(fails ? '' : 'ok', f, testIds.size, 'tests');
}
// every build placeholder must be filled
for (const ph of ['__PROTOCOLS__', '__AUTO__', '__BOARD__', '__EMBEDS__']) if (!fs.readFileSync(path.join(__dirname, '..', 'src/template.html'), 'utf8').includes('/*' + ph + '*/')) bad('src/template.html', 'placeholder /*' + ph + '*/ missing');
// the built page must parse (run node build.js first)
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*)<\/script>\s*<\/body>/);
try { new Function(js[1]); } catch (e) { bad('src/template.html', 'script does not parse: ' + e.message); }
if (fails) { console.log(fails, 'failure(s)'); process.exit(1); } else console.log('all protocol checks passed');
