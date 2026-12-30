// === منظومة التطبيقات المترابطة (App-to-Ecosystem Shared Supabase — Phase 8A) ===
const DEFAULT_ECO_PREFIX = 'eco_';

function hasEcosystemStore() {
  return !!(db && db.objectStoreNames && db.objectStoreNames.contains('ecosystem'));
}

function normalizeEcoPrefix(raw) {
  let p = String(raw || '').toLowerCase().trim()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+/, '');
  if (!p) return DEFAULT_ECO_PREFIX;
  if (/^[0-9]/.test(p)) p = 'eco_' + p;
  if (!p.endsWith('_')) p += '_';
  return p.slice(0, 24);
}

function getSelectedEcoPrefix() {
  const inp = document.getElementById('ecoPrefix');
  return normalizeEcoPrefix(inp ? inp.value : DEFAULT_ECO_PREFIX);
}

function parseSqlTablesAndColumns(sqlText) {
  const src = String(sqlText || '');
  const tables = [];
  const re = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:public\.)?([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([\s\S]*?)\)\s*;/gi;
  let m;
  while ((m = re.exec(src)) !== null) {
    const tableName = m[1];
    const body = m[2] || '';
    const columns = [];
    body.split(/\r?\n|,/).forEach(rawLine => {
      const line = rawLine.replace(/--.*$/, '').trim();
      if (!line) return;
      if (/^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)\b/i.test(line)) return;
      const cm = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s+([A-Z][A-Z0-9_()]*(?:\s+[A-Z]+)?)/i);
      if (cm) {
        const colName = cm[1];
        const colType = cm[2].toUpperCase();
        if (!columns.some(c => c.name === colName)) {
          columns.push({ name: colName, type: colType });
        }
      }
    });
    if (!tables.some(t => t.name === tableName)) {
      tables.push({ name: tableName, columns });
    }
  }
  return tables;
}

function ensureEcosystemPrefixInSql(sqlText, prefix) {
  const pfx = normalizeEcoPrefix(prefix);
  const src = String(sqlText || '');
  const tables = parseSqlTablesAndColumns(src);
  if (!tables.length) return src;
  let out = src;
  tables.forEach(t => {
    const oldName = t.name;
    if (oldName.toLowerCase().startsWith(pfx.toLowerCase())) return;
    if (/^eco_schema_registry$/i.test(oldName)) return;
    const newName = pfx + oldName.replace(/^_+/, '');
    const re = new RegExp('\\b(public\\.)?' + escapeRegex(oldName) + '\\b', 'g');
    out = out.replace(re, (full, pub) => (pub || '') + newName);
  });
  return out;
}

async function listEcosystemEntries() {
  if (!hasEcosystemStore()) return [];
  try {
    const rows = await idbGetAll('ecosystem');
    return rows.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  } catch (_) {
    return [];
  }
}

async function registerProjectInEcosystem(project) {
  if (!project || !project.useEcosystem || !hasEcosystemStore()) return null;
  const prefix = normalizeEcoPrefix(project.ecoPrefix || DEFAULT_ECO_PREFIX);
  const sql = ensureEcosystemPrefixInSql(project.sql || '', prefix);
  project.ecoPrefix = prefix;
  project.sql = sql;
  const tables = parseSqlTablesAndColumns(sql);
  if (!tables.length) return null;

  const entry = {
    id: 'eco_' + String(project.id || Date.now()),
    projectId: String(project.id || ''),
    projectName: String(project.name || 'تطبيق'),
    prefix,
    domain: String(project.domain || 'offline'),
    tables,
    sql,
    updatedAt: new Date().toLocaleString('ar-IQ'),
    updatedAtMs: Date.now()
  };
  await idbPut('ecosystem', entry);
  await renderEcosystemRegistry();
  logDiag('[Ecosystem] Registered ' + tables.length + ' shared table(s) for "' + entry.projectName + '" (prefix=' + prefix + ')');
  return entry;
}

async function buildEcosystemPromptContext(prefix) {
  const pfx = normalizeEcoPrefix(prefix);
  const entries = await listEcosystemEntries();
  const sameScope = entries.filter(e => !pfx || e.prefix === pfx || true);
  if (!sameScope.length) {
    return '\n=== منظومة التطبيقات المترابطة (Shared Ecosystem) ===\n'
      + '- هذا هو أول تطبيق في مساحة العمل (البادئة الموحدة: ' + pfx + ').\n'
      + '- يجب أن تبدأ أسماء جميع الجداول في schema.sql بالبادئة ' + pfx + ' (مثال: ' + pfx + 'items أو ' + pfx + 'orders).\n';
  }
  const lines = sameScope.slice(0, 12).map(e => {
    const tblDesc = (e.tables || []).map(t => {
      const cols = (t.columns || []).map(c => c.name + ':' + c.type).join(', ');
      return t.name + ' (' + (cols || 'id') + ')';
    }).join(' | ');
    return '- تطبيق «' + e.projectName + '» [' + e.prefix + ']: ' + tblDesc;
  }).join('\n');

  return '\n=== منظومة التطبيقات المترابطة (Shared Ecosystem Registry) ===\n'
    + '- البادئة الموحدة للجداول الجديدة: ' + pfx + '\n'
    + '- الجداول المشتركة المتوفرة من تطبيقات سابقة (يمكنك القراءة منها والربط معها عبر window.afDB.table("<table_name>") أو window.afEco.readTable("<table_name>")):\n'
    + lines + '\n'
    + '- أنشئ الجداول الجديدة الخاصة بهذا المشروع بنفس البادئة ' + pfx + ' مع الاحتفاظ بأسماء الجداول القديمة عند القراءة منها فقط (لا تحذفها أو تغير بنيتها).\n';
}

function buildEcosystemRegistrySql(entries, prefix) {
  const pfx = normalizeEcoPrefix(prefix);
  const header = [
    '-- سجل منظومة التطبيقات المشتركة (Shared Schema Registry) لقاعدة Supabase',
    'CREATE TABLE IF NOT EXISTS public.eco_schema_registry (',
    '  id TEXT PRIMARY KEY,',
    '  project_name TEXT NOT NULL,',
    '  prefix TEXT NOT NULL DEFAULT ' + JSON.stringify(pfx).replace(/"/g, "'") + ',',
    '  tables_json JSONB NOT NULL DEFAULT \'[]\'::jsonb,',
    '  updated_at TIMESTAMPTZ DEFAULT NOW()',
    ');',
    'ALTER TABLE public.eco_schema_registry ENABLE ROW LEVEL SECURITY;',
    'DROP POLICY IF EXISTS "eco_reg_read" ON public.eco_schema_registry;',
    'CREATE POLICY "eco_reg_read" ON public.eco_schema_registry FOR SELECT USING (true);',
    'DROP POLICY IF EXISTS "eco_reg_write" ON public.eco_schema_registry;',
    'CREATE POLICY "eco_reg_write" ON public.eco_schema_registry FOR ALL USING (true) WITH CHECK (true);'
  ];
  const inserts = (entries || []).map(e => {
    const idSql = String(e.id || '').replace(/'/g, "''");
    const nameSql = String(e.projectName || '').replace(/'/g, "''");
    const pfxSql = String(e.prefix || pfx).replace(/'/g, "''");
    const jsonSql = JSON.stringify(e.tables || []).replace(/'/g, "''");
    return "INSERT INTO public.eco_schema_registry (id, project_name, prefix, tables_json, updated_at) VALUES ('" + idSql + "', '" + nameSql + "', '" + pfxSql + "', '" + jsonSql + "'::jsonb, NOW()) ON CONFLICT (id) DO UPDATE SET project_name=EXCLUDED.project_name, tables_json=EXCLUDED.tables_json, updated_at=NOW();";
  });
  return header.concat(inserts).join('\n');
}

function buildEcosystemBridgeScript(project, entries) {
  if (!project || !project.useEcosystem) return '';
  const pfx = normalizeEcoPrefix(project.ecoPrefix || DEFAULT_ECO_PREFIX);
  const compact = (entries || []).slice(0, 20).map(e => ({
    app: e.projectName,
    prefix: e.prefix,
    tables: (e.tables || []).map(t => ({ name: t.name, columns: (t.columns || []).map(c => c.name) }))
  }));
  const code = '(function(){'
    + 'var PFX=' + JSON.stringify(pfx) + ',REG=' + JSON.stringify(compact) + ';'
    + 'window.afEco={'
    + '__ready:true,'
    + 'getPrefix:function(){return PFX;},'
    + 'listApps:function(){return REG.slice();},'
    + 'getTables:function(){var out=[];REG.forEach(function(a){(a.tables||[]).forEach(function(t){out.push({app:a.app,name:t.name,columns:t.columns||[]});});});return out;},'
    + 'readTable:async function(name,limit){if(window.afDB&&typeof window.afDB.table==="function"){return await window.afDB.table(name).list(limit||50);}try{var k=Object.keys(localStorage).find(function(x){return x.endsWith("_db_"+name);});return{data:k?JSON.parse(localStorage.getItem(k)||"[]"):[],source:"local-eco",error:null};}catch(e){return{data:[],source:"local-eco",error:e.message};}}'
    + '};})();';
  return '\n<script data-af-eco-bridge="1">' + code + '<\/script>';
}

async function copyEcosystemRegistrySql() {
  const entries = await listEcosystemEntries();
  const sql = buildEcosystemRegistrySql(entries, getSelectedEcoPrefix());
  try {
    await navigator.clipboard.writeText(sql);
    toast('✓ تم نسخ SQL سجل المنظومة المشتركة');
  } catch (_) {
    openAppModal({
      title: '🌐 SQL سجل المنظومة المشتركة',
      desc: sql.slice(0, 1200) + (sql.length > 1200 ? '\n...' : ''),
      confirmText: 'إغلاق',
      onConfirm: () => closeAppModal()
    });
  }
}

function deleteEcosystemEntry(entryId) {
  openAppModal({
    title: '🗑️ إزالة من سجل المنظومة',
    desc: 'سيتم حذف سجل جداول هذا التطبيق من السجل المحلي للمنظومة (لن تُحذف البيانات من Supabase أو المشروع نفسه).',
    confirmText: 'إزالة',
    confirmClass: 'btn-danger',
    onConfirm: async () => {
      closeAppModal();
      try {
        await idbDelete('ecosystem', entryId);
        await renderEcosystemRegistry();
        toast('تمت الإزالة من سجل المنظومة');
      } catch (e) {
        toast('فشل الحذف: ' + e.message);
      }
    }
  });
}

async function renderEcosystemRegistry() {
  const entries = await listEcosystemEntries();
  const totalTables = entries.reduce((sum, e) => sum + ((e.tables && e.tables.length) || 0), 0);
  const badge1 = document.getElementById('ecoCountBadge');
  if (badge1) badge1.textContent = totalTables + ' جدول';
  const badge2 = document.getElementById('ecoBuilderBadge');
  if (badge2) badge2.textContent = entries.length ? (entries.length + ' تطبيق · ' + totalTables + ' جدول') : 'لا توجد تطبيقات مرتبطة بعد';

  const box = document.getElementById('ecoRegistryList');
  if (!box) return;
  if (!entries.length) {
    box.innerHTML = '<div class="hint">لا توجد جداول مشتركة مسجلة بعد — فعّل خيار «ربط بمنظومة التطبيقات» عند إنشاء مشروع جديد.</div>';
    return;
  }
  box.innerHTML = entries.map(e => {
    const tbls = (e.tables || []).map(t => '<code>' + escapeHtml(t.name) + '</code>').join(' ');
    const safeId = escapeHtml(e.id);
    return '<div class="eco-item">'
      + '<div class="eco-meta">'
      + '<strong>🌐 ' + escapeHtml(e.projectName) + ' <span class="tag" style="margin-inline-start:4px;">' + escapeHtml(e.prefix) + '</span></strong>'
      + '<div class="eco-tables">' + (tbls || '—') + '</div>'
      + '<small>' + escapeHtml(e.updatedAt || '') + '</small>'
      + '</div>'
      + '<button type="button" class="btn btn-danger btn-sm" style="width:auto;" onclick="deleteEcosystemEntry(\'' + safeId + '\')">🗑️</button>'
      + '</div>';
  }).join('');
}

async function refreshEcosystemPreviewForActive() {
  if (!activeProject) return;
  const entries = await listEcosystemEntries();
  window.__afEcoCache = entries;
}
