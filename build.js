// Build the bench test runner: one self-contained HTML file with every protocol in protocols/ embedded.
// Writes dist/me2110-bench.html and index.html (GitHub Pages serves the repo root).
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'protocols');
const protos = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
  .sort((a, b) => String(a.date).localeCompare(String(b.date)));
if (!protos.length) throw new Error('no protocols in protocols/');
const data = JSON.stringify(protos).replace(/<\//g, '<\\/');
const auto = ['src/link.js', 'src/sim.js', 'src/auto.js'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/<\/script/gi, '<\\/script')).join('\n');
const html = fs.readFileSync(path.join(__dirname, 'src/template.html'), 'utf8').replace('/*__PROTOCOLS__*/[]', () => data).replace('/*__AUTO__*/', () => auto).replace('/*__BOARD__*/', () => fs.readFileSync(path.join(__dirname, 'src/board.js'), 'utf8'));
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/me2110-bench.html'), html);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('built', (html.length / 1024).toFixed(0), 'KB with', protos.map(p => p.title).join(', '));
