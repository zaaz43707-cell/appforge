import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SCRIPT_MODULES = [
  'src/engine/modals-bridge.js',
  'src/engine/storage.js',
  'src/engine/visual-editor.js',
  'src/engine/multifile.js',
  'src/engine/validator.js',
  'src/api/ai-router.js',
  'src/engine/debug-heal.js',
  'src/api/settings-supabase.js',
  'src/templates/offline-templates.js',
  'src/templates/golden-templates.js',
  'src/templates/local-templates.js',
  'src/engine/ecosystem.js',
  'src/engine/pipeline.js',
  'src/engine/multi-agent.js',
  'src/engine/component-engine.js',
  'src/api/github-deploy.js',
  'src/templates/multilang-export.js',
  'src/engine/pyodide-runner.js',
  'src/engine/self-edit.js',
  'src/engine/perf-monitor.js',
  'src/engine/init.js',
];

function toCrlf(text) {
  return String(text || '').replace(/\r?\n/g, '\r\n');
}

function readRel(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function buildBundle() {
  const template = toCrlf(readRel('src/index.template.html'));
  const styles = toCrlf(readRel('src/ui/styles.css'));
  const layout = toCrlf(readRel('src/ui/layout.html'));

  const scriptParts = [];
  for (const rel of SCRIPT_MODULES) {
    const content = toCrlf(readRel(rel));
    if (/<\/script\s*>/i.test(content)) {
      throw new Error(`Unsafe literal </script> found inside ${rel}. Escape it as <\\/script>.`);
    }
    scriptParts.push(content);
  }
  const scripts = scriptParts.join('\r\n');

  const out = template
    .replace('{{STYLES}}', () => styles)
    .replace('{{LAYOUT}}', () => layout)
    .replace('{{SCRIPTS}}', () => scripts);

  return { out, scripts, moduleCount: SCRIPT_MODULES.length };
}

const isCheck = process.argv.includes('--check');
const outPath = path.join(ROOT, 'index.html');
const { out, scripts, moduleCount } = buildBundle();

// Syntax-check combined script immediately before writing/comparing
try {
  new Function(scripts);
} catch (err) {
  console.error('Build failed: JavaScript syntax error in combined bundle:', err.message);
  process.exit(1);
}

if (isCheck) {
  const current = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '';
  if (current !== out) {
    console.error('SYNC ERROR: index.html does not match compiled src/ output. Run `npm run build` (`node scripts/build.mjs`).');
    process.exit(1);
  }
  console.log(`OK: index.html matches src/ (${moduleCount} JS modules, ${Buffer.byteLength(out, 'utf8')} bytes, syntax valid).`);
} else {
  fs.writeFileSync(outPath, out, 'utf8');
  console.log(`Built index.html from src/ (${moduleCount} JS modules, ${Buffer.byteLength(out, 'utf8')} bytes).`);
}
