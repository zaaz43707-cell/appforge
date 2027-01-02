// === وضع التطوير الذاتي الاحترافي متعدد الملفات (Self-Edit Mode Pro — Multi-File & Atomic PR) ===
// يدعم: التحديد التلقائي للملفات (Auto-Discovery)، قراءة/تعديل عدة ملفات معاً كسياق واحد،
// إخراج JSON منظم، حارس عدد الأسطر (>25%)، معاينة الفروقات (Diff Viewer)، رفع ذرّي في Branch + PR واحد،
// مع حظر الدفع المباشر لـ main/master وتنبيه واضح عند استخدام نموذج خفيف (flash-lite).

const SELF_EDIT_MAX_FILES = 6;
const SELF_EDIT_SHRINK_THRESHOLD_PCT = 25;

const SELF_EDIT_DEFAULT_FILES = [
  'src/ui/styles.css',
  'src/ui/layout.html',
  'src/engine/modals-bridge.js',
  'src/engine/storage.js',
  'src/engine/visual-editor.js',
  'src/engine/multifile.js',
  'src/engine/validator.js',
  'src/engine/debug-heal.js',
  'src/engine/ecosystem.js',
  'src/engine/pipeline.js',
  'src/engine/multi-agent.js',
  'src/engine/pyodide-runner.js',
  'src/engine/self-edit.js',
  'src/engine/init.js',
  'src/api/ai-router.js',
  'src/api/settings-supabase.js',
  'src/api/github-deploy.js',
  'src/templates/offline-templates.js',
  'src/templates/local-templates.js',
  'src/templates/multilang-export.js',
  'scripts/build.mjs',
  'scripts/headless-agent.mjs',
  'package.json',
  'README.md'
];

let selfEditDraft = null;
let selfEditBusy = false;
let selfEditRepoTreeCache = null;

function assertSafeSelfEditBranch(branchName) {
  const b = String(branchName || '').trim();
  if (!b) throw new Error('اسم الفرع مطلوب');
  if (/^(main|master|HEAD)$/i.test(b)) {
    throw new Error('حماية أمنية: يُمنع الدفع المباشر إلى main أو master — يجب إنشاء Branch جديد وفتح Pull Request.');
  }
  if (!/^self-edit\/[a-z0-9][a-z0-9._-]{2,60}$/i.test(b)) {
    throw new Error('صيغة فرع التطوير الذاتي غير صالحة (يجب أن يبدأ بـ self-edit/)');
  }
  return b;
}

function buildSelfEditBranchName(requestText) {
  const slug = String(requestText || 'feature')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'update';
  const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(2, 12);
  return 'self-edit/' + slug + '-' + stamp;
}

function userRequestedDeletion(requestText) {
  return /(?:احذف|حذف|امسح|مسح|أزل|إزالة|اختصر|اختصار|قلّص|تقليص|تبسيط|تنظيف\s+الكود|remove|delete|drop|strip|clean\s*up|shorten|simplify|prune)/i.test(String(requestText || ''));
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// === حساب الفروقات (Line Diff & Stats) ===
function computeSimpleLineStats(oldText, newText) {
  const a = String(oldText || '').split(/\r?\n/);
  const b = String(newText || '').split(/\r?\n/);
  const setA = new Set(a);
  const setB = new Set(b);
  let added = 0, removed = 0;
  b.forEach(l => { if (!setA.has(l)) added++; });
  a.forEach(l => { if (!setB.has(l)) removed++; });
  const dropLines = Math.max(0, a.length - b.length);
  const dropPct = a.length > 0 ? Math.round((dropLines / a.length) * 100) : 0;
  return { oldLines: a.length, newLines: b.length, added, removed, dropLines, dropPct };
}

function buildCompactDiffLines(oldText, newText, maxDisplay = 180) {
  const a = String(oldText || '').split(/\r?\n/);
  const b = String(newText || '').split(/\r?\n/);
  const rows = [];

  // Use clean LCS diff for reasonable file sizes; fallback to line-set diff for very large files
  if (a.length * b.length <= 250000) {
    const n = a.length, m = b.length;
    const dp = new Uint16Array((n + 1) * (m + 1));
    const W = m + 1;
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        if (a[i] === b[j]) dp[i * W + j] = dp[(i + 1) * W + (j + 1)] + 1;
        else dp[i * W + j] = dp[(i + 1) * W + j] >= dp[i * W + (j + 1)] ? dp[(i + 1) * W + j] : dp[i * W + (j + 1)];
      }
    }
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) {
        rows.push({ type: 'same', text: a[i], oldNo: i + 1, newNo: j + 1 });
        i++; j++;
      } else if (dp[(i + 1) * W + j] >= dp[i * W + (j + 1)]) {
        rows.push({ type: 'rem', text: a[i], oldNo: i + 1, newNo: 0 });
        i++;
      } else {
        rows.push({ type: 'add', text: b[j], oldNo: 0, newNo: j + 1 });
        j++;
      }
    }
    while (i < n) { rows.push({ type: 'rem', text: a[i], oldNo: i + 1, newNo: 0 }); i++; }
    while (j < m) { rows.push({ type: 'add', text: b[j], oldNo: 0, newNo: j + 1 }); j++; }
  } else {
    const setA = new Set(a);
    const setB = new Set(b);
    a.forEach((line, idx) => { if (!setB.has(line)) rows.push({ type: 'rem', text: line, oldNo: idx + 1, newNo: 0 }); });
    b.forEach((line, idx) => { if (!setA.has(line)) rows.push({ type: 'add', text: line, oldNo: 0, newNo: idx + 1 }); });
  }

  // Keep only changed lines plus 1 line of context around each change
  const keep = new Uint8Array(rows.length);
  for (let k = 0; k < rows.length; k++) {
    if (rows[k].type !== 'same') {
      keep[k] = 1;
      if (k > 0) keep[k - 1] = 1;
      if (k + 1 < rows.length) keep[k + 1] = 1;
    }
  }
  const filtered = [];
  let skipping = false;
  for (let k = 0; k < rows.length; k++) {
    if (keep[k]) {
      filtered.push(rows[k]);
      skipping = false;
    } else if (!skipping) {
      filtered.push({ type: 'sep', text: '···' });
      skipping = true;
    }
  }
  const truncated = filtered.length > maxDisplay;
  return {
    lines: truncated ? filtered.slice(0, maxDisplay) : filtered,
    truncated,
    totalChanges: rows.filter(r => r.type !== 'same').length
  };
}

function evaluateLineCountGuard(stats, requestText) {
  const allowedDelete = userRequestedDeletion(requestText);
  const dropped = !!(stats && stats.oldLines >= 10 && stats.dropPct > SELF_EDIT_SHRINK_THRESHOLD_PCT && !allowedDelete);
  return {
    warning: dropped,
    dropPct: stats ? stats.dropPct : 0,
    allowedDelete,
    reason: dropped
      ? ('انخفض عدد الأسطر بنسبة ' + stats.dropPct + '% (' + stats.oldLines + ' ← ' + stats.newLines + ' سطر) بدون طلب صريح بالحذف — يُشتبه في اختصار أو فقدان دوال!')
      : ''
  };
}

function setSelfEditStatus(msg, tone = '') {
  const el = document.getElementById('selfEditStatus');
  if (!el) return;
  el.textContent = msg || '';
  el.style.display = msg ? 'block' : 'none';
  el.style.borderColor = tone === 'ok' ? 'rgba(16,185,129,.45)' : (tone === 'err' ? 'rgba(239,68,68,.45)' : (tone === 'warn' ? 'rgba(245,158,11,.5)' : 'rgba(6,182,212,.35)'));
  el.style.color = tone === 'ok' ? '#6ee7b7' : (tone === 'err' ? '#fca5a5' : (tone === 'warn' ? '#fcd34d' : '#e2e8f0'));
}

function setSelfEditLiteWarning(show, modelLabel) {
  const el = document.getElementById('selfEditLiteWarn');
  if (!el) return;
  el.classList.toggle('show', !!show);
  const txtEl = el.querySelector('.se-lite-txt');
  if (txtEl) {
    txtEl.textContent = '⚠️ تنبيه جودة النموذج: تم استخدام نموذج خفيف (' + (modelLabel || 'lite') + ') لأن مفتاحك الحالي لم يستجب بنموذج أقوى — قد ينتج عنه اختصار أو حذف غير مقصود. يُنصح بإضافة مفتاح Gemini آخر أو التبديل إلى Groq (gpt-oss-120b / llama-3.3-70b).';
  }
}

function getSelfEditMode() {
  const sel = document.getElementById('selfEditMode');
  return (sel && sel.value === 'manual') ? 'manual' : 'auto';
}

function onSelfEditModeChange() {
  const mode = getSelfEditMode();
  const wrap = document.getElementById('selfEditManualWrap');
  if (wrap) wrap.style.display = mode === 'manual' ? 'block' : 'none';
}

function populateSelfEditFileSelect() {
  const sel = document.getElementById('selfEditFile');
  if (!sel || sel.options.length > 0) return;
  SELF_EDIT_DEFAULT_FILES.forEach(path => {
    const opt = document.createElement('option');
    opt.value = path;
    opt.textContent = path;
    sel.appendChild(opt);
  });
}

// === GitHub API: شجرة الملفات + القراءة + الرفع الذرّي (Atomic Multi-File Commit) ===
function isEditableRepoPath(p) {
  const path = String(p || '').trim();
  if (!path) return false;
  if (/^(node_modules|android|www|apps\/\.|\.git\/)/i.test(path)) return false;
  if (path === 'index.html') return false; // يُعاد تجميعه تلقائياً عبر npm run build
  return /^(src\/|scripts\/|\.github\/workflows\/).+\.(js|mjs|css|html|yml|yaml)$/i.test(path)
    || path === 'README.md'
    || path === 'package.json';
}

async function ghGetRepoTree(repo, token, ref = 'main') {
  try {
    const url = 'https://api.github.com/repos/' + repo + '/git/trees/' + encodeURIComponent(ref) + '?recursive=1';
    const res = await fetchWithTimeout(url, {
      headers: { Authorization: 'token ' + token, Accept: 'application/vnd.github.v3+json' }
    }, 20000);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = (data.tree || [])
      .filter(item => item && item.type === 'blob' && isEditableRepoPath(item.path))
      .map(item => item.path)
      .slice(0, 120);
    if (list.length) {
      selfEditRepoTreeCache = list;
      return list;
    }
  } catch (e) {
    logDiag('[Self-Edit] Tree API fallback to default src/ list: ' + e.message);
  }
  return SELF_EDIT_DEFAULT_FILES.slice();
}

async function ghGetFileContent(repo, token, path, ref = 'main') {
  const safePath = String(path || '').split('/').map(s => encodeURIComponent(s)).join('/');
  const url = 'https://api.github.com/repos/' + repo + '/contents/' + safePath + '?ref=' + encodeURIComponent(ref);
  const res = await fetchWithTimeout(url, {
    headers: { Authorization: 'token ' + token, Accept: 'application/vnd.github.v3+json' }
  }, 20000);
  if (!res.ok) throw new Error('تعذّر قراءة ' + path + ' (HTTP ' + res.status + ')');
  const data = await res.json();
  return {
    path: data.path || path,
    sha: data.sha || '',
    content: base64ToUtf8(data.content || '')
  };
}

async function ghGetBranchHeadSha(repo, token, branch = 'main') {
  const safeRef = String(branch || 'main').split('/').map(encodeURIComponent).join('/');
  const url = 'https://api.github.com/repos/' + repo + '/git/ref/heads/' + safeRef;
  const res = await fetchWithTimeout(url, {
    headers: { Authorization: 'token ' + token, Accept: 'application/vnd.github.v3+json' }
  }, 20000);
  if (!res.ok) throw new Error('تعذّر قراءة رأس الفرع ' + branch + ' (HTTP ' + res.status + ')');
  const data = await res.json();
  return data && data.object ? data.object.sha : '';
}

async function ghCreateBranch(repo, token, newBranch, fromSha) {
  assertSafeSelfEditBranch(newBranch);
  const url = 'https://api.github.com/repos/' + repo + '/git/refs';
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: 'token ' + token,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ ref: 'refs/heads/' + newBranch, sha: fromSha })
  }, 20000);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error('تعذّر إنشاء الفرع ' + newBranch + ' (HTTP ' + res.status + '): ' + txt.slice(0, 120));
  }
  return await res.json();
}

async function ghCommitMultipleFilesAtomic(repo, token, branch, baseSha, filesList, commitMessage) {
  assertSafeSelfEditBranch(branch);
  const headers = {
    Authorization: 'token ' + token,
    Accept: 'application/vnd.github.v3+json',
    'Content-Type': 'application/json'
  };
  // 1. Read base commit tree
  const cRes = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/git/commits/' + baseSha, { headers }, 20000);
  if (!cRes.ok) throw new Error('COMMIT_READ_HTTP_' + cRes.status);
  const cData = await cRes.json();
  const baseTreeSha = cData && cData.tree ? cData.tree.sha : '';
  if (!baseTreeSha) throw new Error('MISSING_BASE_TREE');

  // 2. Create blobs for all modified files
  const treeEntries = [];
  for (const item of filesList) {
    const bRes = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/git/blobs', {
      method: 'POST',
      headers,
      body: JSON.stringify({ content: item.newContent, encoding: 'utf-8' })
    }, 25000);
    if (!bRes.ok) throw new Error('BLOB_HTTP_' + bRes.status + '_' + item.path);
    const bData = await bRes.json();
    treeEntries.push({ path: item.path, mode: '100644', type: 'blob', sha: bData.sha });
  }

  // 3. Create new tree
  const tRes = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/git/trees', {
    method: 'POST',
    headers,
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries })
  }, 25000);
  if (!tRes.ok) throw new Error('TREE_HTTP_' + tRes.status);
  const tData = await tRes.json();

  // 4. Create single atomic commit
  const ncRes = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/git/commits', {
    method: 'POST',
    headers,
    body: JSON.stringify({ message: commitMessage, tree: tData.sha, parents: [baseSha] })
  }, 25000);
  if (!ncRes.ok) throw new Error('COMMIT_CREATE_HTTP_' + ncRes.status);
  const ncData = await ncRes.json();

  // 5. Fast-forward the isolated self-edit/* branch ref
  const safeBranchPath = String(branch || '').split('/').map(encodeURIComponent).join('/');
  const refRes = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/git/refs/heads/' + safeBranchPath, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ sha: ncData.sha, force: false })
  }, 20000);
  if (!refRes.ok) throw new Error('REF_UPDATE_HTTP_' + refRes.status);
  return ncData.sha;
}

async function ghOpenPullRequest(repo, token, { title, body, head, base = 'main' }) {
  assertSafeSelfEditBranch(head);
  const url = 'https://api.github.com/repos/' + repo + '/pulls';
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: 'token ' + token,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ title, body, head, base })
  }, 20000);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error('تعذّر فتح طلب الدمج (HTTP ' + res.status + '): ' + txt.slice(0, 160));
  }
  return await res.json();
}

// === التحقق من صحة المخرجات وJSON ===
function validateSelfEditOutput(path, content) {
  const txt = String(content || '');
  if (!txt.trim()) throw new Error('أعاد الذكاء الاصطناعي ملفاً فارغاً: ' + path);
  if (/\.m?js$/i.test(path)) {
    if (/<\/script\s*>/i.test(txt)) {
      throw new Error('تم رصد وسم <' + '/script> غير مهرب داخل ' + path + ' — يجب كتابته كـ <\\/script>');
    }
    try {
      new Function(txt);
    } catch (e) {
      throw new Error('خطأ في صيغة JavaScript داخل ' + path + ': ' + e.message);
    }
  } else if (/\.json$/i.test(path)) {
    try {
      JSON.parse(txt);
    } catch (e) {
      throw new Error('خطأ في صيغة JSON داخل ' + path + ': ' + e.message);
    }
  }
  return true;
}

function extractJsonObject(rawText) {
  let s = String(rawText || '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/<analysis\b[^>]*>[\s\S]*?<\/analysis>/gi, '')
    .trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1] && fenced[1].includes('{')) {
    s = fenced[1].trim();
  } else {
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  // Balanced string-aware brace scanner: handles trailing text, multiple JSON blocks, and extra braces safely
  let lastErr = null;
  let searchFrom = 0;
  while (searchFrom < s.length) {
    const start = s.indexOf('{', searchFrom);
    if (start === -1) break;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (esc) { esc = false; }
        else if (ch === '\\') { esc = true; }
        else if (ch === '"') { inStr = false; }
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const candidate = s.slice(start, i + 1);
          try {
            return JSON.parse(candidate);
          } catch (e) {
            lastErr = e;
            // Try fixing raw trailing commas right before } or ]
            try {
              return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
            } catch (_) {}
          }
          break;
        }
      }
    }
    searchFrom = start + 1;
  }
  throw new Error(lastErr ? ('تعذّر قراءة رد الذكاء الاصطناعي كـ JSON صالح — أعد المحاولة.') : 'لم يُرجع الذكاء الاصطناعي كائن JSON صالح.');
}

function parseUnifiedDiffHunks(patchText) {
  let raw = String(patchText || '').replace(/\r\n/g, '\n');
  raw = raw.replace(/^```(?:diff|patch|udiff)?\s*\n?/i, '').replace(/\n?\s*```$/i, '').trim();
  const lines = raw.split('\n');
  const hunks = [];
  let cur = null;
  for (const line of lines) {
    const hdr = line.match(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/);
    const bareHdr = !hdr && /^@@[^@\n]*@@/.test(line);
    if (hdr || bareHdr) {
      if (cur) hunks.push(cur);
      cur = {
        oldStart: hdr ? Math.max(1, parseInt(hdr[1], 10) || 1) : 1,
        oldCount: (hdr && hdr[2] !== undefined) ? parseInt(hdr[2], 10) : null,
        newStart: hdr ? Math.max(1, parseInt(hdr[3], 10) || 1) : 1,
        newCount: (hdr && hdr[4] !== undefined) ? parseInt(hdr[4], 10) : null,
        fuzzyStart: bareHdr,
        lines: []
      };
      continue;
    }
    if (!cur) continue;
    if (line.startsWith('\\ No newline')) continue;
    if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('diff --git ')) continue;
    if (line.startsWith('+') || line.startsWith('-') || line.startsWith(' ')) {
      cur.lines.push({ op: line[0], text: line.slice(1) });
    } else if (line === '') {
      cur.lines.push({ op: ' ', text: '' });
    }
  }
  if (cur) hunks.push(cur);
  return hunks;
}

function applyUnifiedDiffPatch(originalContent, patchText) {
  const srcLines = String(originalContent || '').replace(/\r\n/g, '\n').split('\n');
  const hunks = parseUnifiedDiffHunks(patchText);
  if (!hunks.length) {
    throw new Error('لم يتضمن الـ Patch أي مقطع Unified Diff صالح (@@ ... @@).');
  }

  let outLines = srcLines.slice();
  let runningDelta = 0;

  const stripLineNum = (s) => String(s || '').replace(/^\s*\d+:\s?/, '');

  const matchesAt = (arr, startIdx, expected, normFn) => {
    if (startIdx < 0 || startIdx + expected.length > arr.length) return false;
    for (let i = 0; i < expected.length; i++) {
      const a = normFn ? normFn(arr[startIdx + i]) : arr[startIdx + i];
      const b = normFn ? normFn(expected[i]) : expected[i];
      if (a !== b) return false;
    }
    return true;
  };

  const findBestMatch = (arr, targetIdx, expected, normFn) => {
    if (matchesAt(arr, targetIdx, expected, normFn)) return targetIdx;
    // البحث الذكي قرب رقم السطر (±80 سطر) لتجاوز انحراف الترقيم البسيط من النموذج
    for (let dist = 1; dist <= 80; dist++) {
      if (matchesAt(arr, targetIdx - dist, expected, normFn)) return targetIdx - dist;
      if (matchesAt(arr, targetIdx + dist, expected, normFn)) return targetIdx + dist;
    }
    // بحث أخير فريد داخل الملف بأكمله
    const hits = [];
    for (let pos = 0; pos <= arr.length - expected.length; pos++) {
      if (matchesAt(arr, pos, expected, normFn)) {
        hits.push(pos);
        if (hits.length > 1) break;
      }
    }
    return hits.length === 1 ? hits[0] : -1;
  };

  for (let hi = 0; hi < hunks.length; hi++) {
    const h = hunks[hi];
    let expected = h.lines.filter(l => l.op !== '+').map(l => l.text);
    let replacement = h.lines.filter(l => l.op !== '-').map(l => l.text);
    const hasEchoedNums = h.lines.length > 0 && h.lines.every(l => !l.text.trim() || /^\s*\d+:\s?/.test(l.text));
    if (hasEchoedNums) {
      expected = expected.map(stripLineNum);
      replacement = replacement.map(stripLineNum);
    }

    const targetIdx = h.fuzzyStart ? 0 : Math.max(0, (h.oldStart - 1) + runningDelta);
    let matchedIdx = -1;
    let fuzzyMatched = false;

    if (expected.length === 0) {
      matchedIdx = Math.min(outLines.length, targetIdx);
    } else {
      // 1) Exact match
      matchedIdx = findBestMatch(outLines, targetIdx, expected, null);
      // 2) Trailing whitespace tolerant match
      if (matchedIdx === -1) {
        matchedIdx = findBestMatch(outLines, targetIdx, expected, (s) => s.replace(/\s+$/g, ''));
        if (matchedIdx !== -1) fuzzyMatched = true;
      }
      // 3) Indentation & whitespace tolerant match (unique or near targetIdx)
      if (matchedIdx === -1) {
        const trimNorm = (s) => s.trim().replace(/\s+/g, ' ');
        // Guard against matching a lone blank line
        if (expected.some(s => trimNorm(s).length > 0)) {
          matchedIdx = findBestMatch(outLines, targetIdx, expected, trimNorm);
          if (matchedIdx !== -1) fuzzyMatched = true;
        }
      }
      // 4) Strip leading/trailing empty context lines only if non-empty core remains
      if (matchedIdx === -1) {
        let trimStart = 0;
        let trimEnd = h.lines.length;
        while (trimStart < trimEnd && h.lines[trimStart].op === ' ' && !h.lines[trimStart].text.trim()) trimStart++;
        while (trimEnd > trimStart && h.lines[trimEnd - 1].op === ' ' && !h.lines[trimEnd - 1].text.trim()) trimEnd--;
        if (trimStart > 0 || trimEnd < h.lines.length) {
          const coreLines = h.lines.slice(trimStart, trimEnd);
          const coreExp = coreLines.filter(l => l.op !== '+').map(l => hasEchoedNums ? stripLineNum(l.text) : l.text);
          const coreRep = coreLines.filter(l => l.op !== '-').map(l => hasEchoedNums ? stripLineNum(l.text) : l.text);
          if (coreExp.length > 0) {
            const trimNorm = (s) => s.trim().replace(/\s+/g, ' ');
            const idx2 = findBestMatch(outLines, targetIdx, coreExp, null) !== -1
              ? findBestMatch(outLines, targetIdx, coreExp, null)
              : findBestMatch(outLines, targetIdx, coreExp, trimNorm);
            if (idx2 !== -1) {
              matchedIdx = idx2;
              expected = coreExp;
              replacement = coreRep;
              fuzzyMatched = true;
            }
          }
        }
      }
    }

    if (matchedIdx === -1) {
      throw new Error('تعذّر تطبيق المقطع رقم ' + (hi + 1) + ' من Unified Diff — السياق غير مطابق للملف الأصلي.');
    }

    // Preserve original indentation on unchanged context lines when matched fuzzily
    if (fuzzyMatched && h.lines.length) {
      const preserved = [];
      let expCursor = 0;
      for (const l of h.lines) {
        if (l.op === '-') {
          expCursor++;
        } else if (l.op === ' ') {
          if (matchedIdx + expCursor < outLines.length && expCursor < expected.length) {
            preserved.push(outLines[matchedIdx + expCursor]);
          } else {
            preserved.push(hasEchoedNums ? stripLineNum(l.text) : l.text);
          }
          expCursor++;
        } else {
          preserved.push(hasEchoedNums ? stripLineNum(l.text) : l.text);
        }
      }
      if (preserved.length === replacement.length) {
        replacement = preserved;
      }
    }

    outLines.splice(matchedIdx, expected.length, ...replacement);
    runningDelta += (replacement.length - expected.length);
  }

  return outLines.join('\n');
}

function parseSelfEditJsonResponse(rawText) {
  const parsed = extractJsonObject(rawText);
  if (!parsed || !Array.isArray(parsed.files) || !parsed.files.length) {
    throw new Error('كائن JSON لا يحتوي على مصفوفة files صالحة.');
  }
  const files = parsed.files.map(f => ({
    path: String((f && f.path) || '').trim(),
    summary: String((f && f.summary) || 'تعديل').trim(),
    patch: (f && typeof f.patch === 'string') ? f.patch : '',
    content: (f && typeof f.content === 'string') ? f.content : ''
  })).filter(f => f.path && (f.patch || f.content));
  if (!files.length) throw new Error('لم تتضمن الاستجابة أي patch أو ملفات صالحة.');
  return {
    prTitle: String(parsed.prTitle || '').trim(),
    overallSummary: String(parsed.overallSummary || '').trim(),
    files
  };
}

const SELF_EDIT_SYSTEM_PROMPT = 'You are a precise code-editing assistant for AppForge (modular src/ project). Return valid strict JSON only with no markdown or commentary. Never use alert/prompt/confirm or unescaped <' + '/script>.';

// === استدعاء AI يفضّل دائماً أقوى نموذج متاح مع كشف النموذج الخفيف ===
async function callSelfEditStrongAI(gemKey, prompt, opts = {}) {
  let usedModel = '';
  let usedLite = false;
  const res = await callAiWithAutoContinue(gemKey, prompt, Object.assign({
    systemPrompt: SELF_EDIT_SYSTEM_PROMPT
  }, opts, {
    stream: opts.stream !== false,
    onUsedModel: (m, isLite) => {
      usedModel = m || usedModel;
      if (isLite || (typeof isLiteModel === 'function' && isLiteModel(m))) usedLite = true;
      if (opts.onUsedModel) opts.onUsedModel(m, isLite);
    }
  }));
  const finalModel = res.model || usedModel || '';
  const finalLite = !!(res.isLite || usedLite || (typeof isLiteModel === 'function' && isLiteModel(finalModel)));
  return Object.assign({}, res, { model: finalModel, isLite: finalLite });
}

async function discoverRelevantFiles(gemKey, repoTree, requestText, onUsedModel) {
  const prompt = 'أنت مهندس معماري لنظام AppForge (مشروع ويب معياري داخل src/ يُجمَّع إلى index.html).\n'
    + 'وصف المهمة المطلوبة:\n' + requestText + '\n\n'
    + 'قائمة ملفات المشروع القابلة للتعديل:\n' + repoTree.join('\n') + '\n\n'
    + 'اختر فقط الملفات المعنية بهذه المهمة (من 1 إلى ' + SELF_EDIT_MAX_FILES + ' ملفات كحد أقصى). لا تختر index.html المجمّع.\n'
    + 'أعد JSON صرف فقط بهذه الصيغة:\n'
    + '{"files":["src/..."],"reason":"سبب مختصر بالعربي"}';

  const res = await callSelfEditStrongAI(gemKey, prompt, {
    temperature: 0.1,
    maxOutputTokens: 2048,
    maxContinuations: 0,
    onUsedModel
  });
  const parsed = extractJsonObject(res.text);
  const treeSet = new Set(repoTree);
  const picked = Array.from(new Set((parsed.files || [])
    .map(p => String(p || '').trim())
    .filter(p => treeSet.has(p))))
    .slice(0, SELF_EDIT_MAX_FILES);
  if (!picked.length) {
    throw new Error('لم يحدد الذكاء الاصطناعي أي ملف مطابق لشجرة المشروع — جرّب وصف المهمة بدقة أو استخدم التحديد اليدوي.');
  }
  return {
    files: picked,
    reason: String(parsed.reason || '').trim(),
    model: res.model,
    isLite: res.isLite
  };
}

// === واجهة النافذة ومعاينة الفروقات (Diff Viewer) ===
function openSelfEditModal() {
  populateSelfEditFileSelect();
  onSelfEditModeChange();
  const ov = document.getElementById('afSelfEditOverlay');
  if (ov) ov.classList.add('show');
  updateSelfEditPrButtonState();
}

function closeSelfEditModal() {
  const ov = document.getElementById('afSelfEditOverlay');
  if (ov) ov.classList.remove('show');
}

function updateSelfEditPrButtonState() {
  const prBtn = document.getElementById('btnSelfEditCreatePR');
  if (!prBtn) return;
  if (!selfEditDraft || !selfEditDraft.files || !selfEditDraft.files.length) {
    prBtn.disabled = true;
    return;
  }
  const ack = document.getElementById('selfEditOverrideGuard');
  if (selfEditDraft.hasGuardWarning) {
    prBtn.disabled = !(ack && ack.checked);
  } else {
    prBtn.disabled = false;
  }
}

function toggleSelfEditFileDiff(idx) {
  const el = document.getElementById('seDiffBody_' + idx);
  const btn = document.getElementById('seDiffBtn_' + idx);
  if (!el) return;
  const open = el.style.display === 'block';
  el.style.display = open ? 'none' : 'block';
  if (btn) btn.textContent = open ? '👁️ عرض الفروقات' : '🙈 إخفاء الفروقات';
}

function renderSelfEditDiffViewer(draft) {
  const summaryEl = document.getElementById('selfEditPreview');
  const listEl = document.getElementById('selfEditDiffList');
  const guardEl = document.getElementById('selfEditGuardWarn');
  const guardTxt = document.getElementById('selfEditGuardText');
  const ackBox = document.getElementById('selfEditOverrideGuard');

  if (ackBox) ackBox.checked = false;

  if (summaryEl) {
    summaryEl.style.display = 'block';
    summaryEl.textContent = 'الفرع المقترح: ' + draft.branch
      + '\nعدد الملفات: ' + draft.files.length + ' (' + (draft.mode === 'auto' ? 'تحديد تلقائي ذكي' : 'تحديد يدوي') + ')'
      + '\nالنموذج: ' + (draft.model || 'AI') + (draft.usedLite ? ' ⚠️ (خفيف)' : '')
      + '\nعنوان PR: ' + draft.prTitle
      + '\n\nالملخص العام:\n' + draft.overallSummary;
  }

  if (guardEl) {
    if (draft.hasGuardWarning) {
      const warned = draft.files.filter(f => f.guard && f.guard.warning);
      guardEl.classList.add('show');
      if (guardTxt) {
        guardTxt.textContent = '🛡️ حارس الأمان ضد الاختصار أوقف الفتح التلقائي للـ PR:\n'
          + warned.map(f => '• ' + f.path + ': ' + f.guard.reason).join('\n');
      }
    } else {
      guardEl.classList.remove('show');
      if (guardTxt) guardTxt.textContent = '';
    }
  }

  if (listEl) {
    listEl.style.display = 'flex';
    listEl.innerHTML = draft.files.map((f, idx) => {
      const st = f.stats;
      const diff = buildCompactDiffLines(f.oldContent, f.newContent, 160);
      const diffHtml = diff.lines.map(r => {
        const cls = r.type === 'add' ? 'se-d-add' : (r.type === 'rem' ? 'se-d-rem' : (r.type === 'sep' ? 'se-d-sep' : 'se-d-same'));
        const prefix = r.type === 'add' ? '+ ' : (r.type === 'rem' ? '- ' : (r.type === 'sep' ? '' : '  '));
        return '<div class="se-d-line ' + cls + '">' + escapeHtml(prefix + r.text) + '</div>';
      }).join('') + (diff.truncated ? '<div class="se-d-line se-d-sep">··· (تم اختصار بقية الفروقات للمعاينة السريعة)</div>' : '');

      return '<div class="se-file-card' + (f.guard && f.guard.warning ? ' se-file-warn' : '') + '">'
        + '<div class="se-file-head">'
        + '<code class="se-file-path">' + escapeHtml(f.path) + '</code>'
        + '<div class="se-file-badges">'
        + '<span class="se-badge se-b-lines">' + st.oldLines + ' → ' + st.newLines + '</span>'
        + '<span class="se-badge se-b-add">+' + st.added + '</span>'
        + '<span class="se-badge se-b-rem">-' + st.removed + '</span>'
        + (f.guard && f.guard.warning ? ('<span class="se-badge se-b-warn">⚠️ -' + st.dropPct + '%</span>') : '')
        + '</div></div>'
        + '<div class="se-file-sum">' + escapeHtml(f.summary) + '</div>'
        + '<button type="button" id="seDiffBtn_' + idx + '" class="btn btn-ghost btn-sm" style="margin-top:6px;min-height:30px;padding:4px 10px;" onclick="toggleSelfEditFileDiff(' + idx + ')">👁️ عرض الفروقات</button>'
        + '<div id="seDiffBody_' + idx + '" class="se-diff-body" dir="ltr">' + (diffHtml || '<div class="se-d-line se-d-sep">لا توجد تغييرات نصية</div>') + '</div>'
        + '</div>';
    }).join('');
  }
  updateSelfEditPrButtonState();
}

function resetSelfEditPreviewUI() {
  const previewEl = document.getElementById('selfEditPreview');
  const listEl = document.getElementById('selfEditDiffList');
  const guardEl = document.getElementById('selfEditGuardWarn');
  const linkEl = document.getElementById('selfEditPrLink');
  if (previewEl) { previewEl.style.display = 'none'; previewEl.textContent = ''; }
  if (listEl) { listEl.style.display = 'none'; listEl.innerHTML = ''; }
  if (guardEl) guardEl.classList.remove('show');
  if (linkEl) linkEl.innerHTML = '';
  setSelfEditLiteWarning(false, '');
}

async function generateSelfEditProposal() {
  if (selfEditBusy) return toast('يوجد طلب تطوير ذاتي قيد التنفيذ...');
  const repo = document.getElementById('ghRepo')?.value.trim() || '';
  const token = document.getElementById('ghToken')?.value.trim() || '';
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  const mode = getSelfEditMode();
  const manualFile = document.getElementById('selfEditFile')?.value.trim() || '';
  const req = document.getElementById('selfEditPrompt')?.value.trim() || '';

  if (!repo || !token) { go('vSettings'); return toast('اربط GitHub Repo وToken في الإعدادات أولاً'); }
  if (!hasAnyAiKey()) { go('vSettings'); return toast('أضف مفتاح Gemini أو OpenRouter أو Groq أولاً'); }
  if (mode === 'manual' && !manualFile) return toast('اختر الملف المستهدف أو فعّل التحديد التلقائي');
  if (!req) return toast('اكتب وصف التطوير أو الميزة المطلوب إضافتها إلى AppForge');

  selfEditBusy = true;
  selfEditDraft = null;
  const genBtn = document.getElementById('btnSelfEditGenerate');
  const prBtn = document.getElementById('btnSelfEditCreatePR');
  if (genBtn) genBtn.disabled = true;
  if (prBtn) prBtn.disabled = true;
  resetSelfEditPreviewUI();

  let anyLite = false;
  let lastModel = '';
  const trackModel = (m, isLite) => {
    if (m) lastModel = m;
    if (isLite || (typeof isLiteModel === 'function' && isLiteModel(m))) {
      anyLite = true;
      setSelfEditLiteWarning(true, m);
    }
  };

  try {
    let targetPaths = [];
    let discoveryNote = '';

    if (mode === 'auto') {
      setSelfEditStatus('🔎 1/4 جارٍ جلب شجرة ملفات المشروع وتحديد الملفات المعنية تلقائياً...');
      const repoTree = await ghGetRepoTree(repo, token, 'main');
      const disc = await discoverRelevantFiles(gemKey, repoTree, req, trackModel);
      targetPaths = disc.files;
      discoveryNote = disc.reason;
      logDiag('[Self-Edit] Auto-discovered files: ' + targetPaths.join(', '));
    } else {
      targetPaths = [manualFile];
    }

    setSelfEditStatus('📥 2/4 جارٍ قراءة ' + targetPaths.length + ' ملفاً من main كسياق واحد...');
    const originals = await Promise.all(targetPaths.map(p => ghGetFileContent(repo, token, p, 'main')));
    const origMap = new Map();
    const crlfMap = new Map();
    originals.forEach(o => {
      origMap.set(o.path, o);
      crlfMap.set(o.path, /\r\n/.test(o.content));
    });

    const extractRequestKeywords = (text) => Array.from(new Set(
      String(text || '').toLowerCase().match(/[a-z][a-z0-9_-]{2,}|[\u0600-\u06FF]{3,}/g) || []
    )).slice(0, 14);

    const buildCompactFileContextChunk = (origObj, maxChars, requestText) => {
      const lines = origObj.content.replace(/\r\n/g, '\n').split('\n');
      const fullNumbered = lines.map((ln, idx) => (idx + 1) + ': ' + ln).join('\n');
      if (fullNumbered.length <= maxChars) {
        return '=== FILE: ' + origObj.path + ' (' + lines.length + ' lines) ===\n' + fullNumbered;
      }
      const keywords = extractRequestKeywords(requestText);
      const hitIndices = new Set();
      lines.forEach((ln, idx) => {
        const low = ln.toLowerCase();
        if (/^\s*(?:function|async function|const|let|class|CREATE TABLE|@media|#[\w-]+)/.test(ln) || keywords.some(k => low.includes(k))) {
          for (let j = Math.max(0, idx - 3); j <= Math.min(lines.length - 1, idx + 4); j++) {
            hitIndices.add(j);
          }
        }
      });
      const selected = Array.from(hitIndices).sort((a, b) => a - b);
      const out = [];
      let prev = -2;
      let usedLen = 0;
      for (const idx of selected) {
        if (idx > prev + 1) out.push('... (lines ' + (prev + 2) + '..' + idx + ' summarized) ...');
        const row = (idx + 1) + ': ' + lines[idx];
        if (usedLen + row.length > maxChars) {
          out.push('... (remaining lines omitted to fit safe payload cap) ...');
          break;
        }
        out.push(row);
        usedLen += row.length + 1;
        prev = idx;
      }
      if (!out.length) {
        return '=== FILE: ' + origObj.path + ' (' + lines.length + ' lines — head preview) ===\n' + fullNumbered.slice(0, maxChars);
      }
      return '=== FILE: ' + origObj.path + ' (' + lines.length + ' lines — focused context chunk) ===\n' + out.join('\n');
    };

    const splitFilesIntoChunks = (list, maxChunkChars = 5200) => {
      const batches = [];
      let curBatch = [];
      let curLen = 0;
      for (const o of list) {
        const chunkText = buildCompactFileContextChunk(o, 3200, req);
        if (curBatch.length && (curLen + chunkText.length) > maxChunkChars) {
          batches.push(curBatch);
          curBatch = [];
          curLen = 0;
        }
        curBatch.push({ orig: o, chunkText });
        curLen += chunkText.length;
      }
      if (curBatch.length) batches.push(curBatch);
      return batches;
    };

    const batches = splitFilesIntoChunks(originals, 5200);
    const mergedFiles = [];
    let prTitleAcc = '';
    const summaryAcc = [];

    for (let bi = 0; bi < batches.length; bi++) {
      const batch = batches[bi];
      const batchLabel = batches.length > 1 ? (' (دفعة ' + (bi + 1) + '/' + batches.length + ')') : '';
      const contextBundle = batch.map(item => item.chunkText).join('\n\n');

      setSelfEditStatus('🧠 3/4 جارٍ توليد التعديل' + batchLabel + ' (' + batch.length + ' ملف)...');
      const editPrompt = 'المهمة: ' + req + '\n'
        + (discoveryNote ? ('السبب: ' + discoveryNote + '\n') : '')
        + (batches.length > 1 ? ('الدفعة ' + (bi + 1) + '/' + batches.length + '\n') : '')
        + 'أرجع JSON صرف فقط بدون Markdown:\n'
        + '{"prTitle":"عنوان قصير","overallSummary":"ملخص مختصر","files":[{"path":"مسار","summary":"ملخص","patch":"@@ -10,4 +10,5 @@\\n context\\n-old\\n+new\\n context"}]}\n'
        + 'القواعد: أرسل فقط Unified Diff مع 3 أسطر سياق بدون رقم السطر. ممنوع حذف دوال غير متعلقة أو استخدام alert/prompt/confirm أو <' + '/script> خام.\n\n'
        + 'الملفات:\n' + contextBundle;

      const aiRes = await callSelfEditStrongAI(gemKey, editPrompt, {
        temperature: 0.1,
        maxOutputTokens: 4096,
        maxContinuations: 1,
        queueGapMs: 2000,
        maxPromptChars: 6500,
        onStatus: (msg) => setSelfEditStatus(msg, 'warn'),
        onUsedModel: trackModel
      });
      if (aiRes.isLite) setSelfEditLiteWarning(true, aiRes.model);
      const parsedBatch = parseSelfEditJsonResponse(aiRes.text);
      if (!prTitleAcc && parsedBatch.prTitle) prTitleAcc = parsedBatch.prTitle;
      if (parsedBatch.overallSummary) summaryAcc.push(parsedBatch.overallSummary);
      mergedFiles.push(...parsedBatch.files);
    }

    setSelfEditStatus('🧪 4/4 جارٍ تطبيق الـ Patch وفحص الصيغة (Syntax) وحارس عدد الأسطر...');
    const parsed = {
      prTitle: prTitleAcc,
      overallSummary: summaryAcc.join(' · '),
      files: mergedFiles
    };
    const preparedFiles = [];
    let hasGuardWarning = false;

    for (const outFile of parsed.files) {
      const orig = origMap.get(outFile.path);
      if (!orig) {
        // Ignore hallucinated file paths outside the read context
        logDiag('[Self-Edit] Skipped unexpected file outside context: ' + outFile.path);
        continue;
      }
      let newContent = '';
      let patchMode = 'patch';
      if (outFile.patch && /@@\s+-\d+/.test(outFile.patch)) {
        newContent = applyUnifiedDiffPatch(orig.content, outFile.patch);
      } else if (outFile.content) {
        newContent = outFile.content;
        patchMode = 'full';
      } else {
        throw new Error('الملف ' + outFile.path + ' لا يحتوي على Unified Diff صالح أو محتوى بديل.');
      }
      if (crlfMap.get(outFile.path)) {
        newContent = newContent.replace(/\r?\n/g, '\r\n');
      }
      validateSelfEditOutput(outFile.path, newContent);
      const stats = computeSimpleLineStats(orig.content, newContent);
      const guard = evaluateLineCountGuard(stats, req);
      if (guard.warning) hasGuardWarning = true;
      preparedFiles.push({
        path: outFile.path,
        summary: outFile.summary + (patchMode === 'patch' ? ' (Unified Diff)' : ' (Full)'),
        oldContent: orig.content,
        newContent,
        stats,
        guard
      });
    }

    if (!preparedFiles.length) {
      throw new Error('لم تُرجع الاستجابة أي تعديل مطابق للملفات التي تم قراءتها.');
    }

    const branch = buildSelfEditBranchName(req);
    assertSafeSelfEditBranch(branch);

    selfEditDraft = {
      repo,
      mode,
      branch,
      request: req,
      prTitle: parsed.prTitle || ('تطوير ذاتي: ' + req.slice(0, 60)),
      overallSummary: parsed.overallSummary || ('تعديل ' + preparedFiles.length + ' ملفات'),
      files: preparedFiles,
      hasGuardWarning,
      model: lastModel || 'CloudProxy',
      usedLite: !!anyLite
    };

    renderSelfEditDiffViewer(selfEditDraft);
    if (hasGuardWarning) {
      setSelfEditStatus('⚠️ تم تطبيق الـ Patch ولكن حارس الأسطر رصد حذفاً يفوق 25% — راجع الفروقات وفعّل الإقرار قبل فتح PR.', 'warn');
    } else {
      setSelfEditStatus('✓ تم تطبيق الـ Patch وفحص ' + preparedFiles.length + ' ملفات بنجاح — راجع الفروقات ثم اضغط «إنشاء Branch وفتح PR».', 'ok');
    }
    logDiag('[Self-Edit] Patch proposal ready (' + preparedFiles.length + ' files, ' + batches.length + ' chunk(s) -> ' + branch + ', warn=' + hasGuardWarning + ', lite=' + selfEditDraft.usedLite + ')');
  } catch (e) {
    setSelfEditStatus('❌ تعذّر توليد التعديل: ' + e.message, 'err');
    logDiag('[Self-Edit] ERROR: ' + e.message);
    toast('فشل التطوير الذاتي: ' + e.message);
  } finally {
    selfEditBusy = false;
    if (genBtn) genBtn.disabled = false;
    updateSelfEditPrButtonState();
  }
}

async function createSelfEditPullRequest() {
  if (!selfEditDraft || !selfEditDraft.files || !selfEditDraft.files.length) return toast('ولّد اقتراح التعديل أولاً');
  if (selfEditBusy) return toast('جارٍ تنفيذ العملية...');
  if (selfEditDraft.hasGuardWarning) {
    const ack = document.getElementById('selfEditOverrideGuard');
    if (!ack || !ack.checked) {
      return toast('⚠️ حارس الأمان: فعّل مربع التأكيد بعد مراجعة انخفاض عدد الأسطر أولاً.');
    }
  }
  const repo = selfEditDraft.repo || document.getElementById('ghRepo')?.value.trim() || '';
  const token = document.getElementById('ghToken')?.value.trim() || '';
  if (!repo || !token) return toast('تحقق من إعدادات GitHub Token');

  const safeBranch = assertSafeSelfEditBranch(selfEditDraft.branch);
  selfEditBusy = true;
  const prBtn = document.getElementById('btnSelfEditCreatePR');
  const linkEl = document.getElementById('selfEditPrLink');
  if (prBtn) prBtn.disabled = true;

  try {
    setSelfEditStatus('🌿 1/3 جارٍ إنشاء الفرع الآمن ' + safeBranch + ' من main...');
    const baseSha = await ghGetBranchHeadSha(repo, token, 'main');
    if (!baseSha) throw new Error('لم يتم العثور على SHA للفرع main');
    await ghCreateBranch(repo, token, safeBranch, baseSha);

    const commitMsg = 'Self-Edit (' + selfEditDraft.files.length + ' files): ' + selfEditDraft.request.slice(0, 68);
    setSelfEditStatus('📤 2/3 جارٍ رفع ' + selfEditDraft.files.length + ' ملفات في Commit ذرّي واحد إلى ' + safeBranch + '...');
    try {
      await ghCommitMultipleFilesAtomic(repo, token, safeBranch, baseSha, selfEditDraft.files, commitMsg);
    } catch (atomicErr) {
      logDiag('[Self-Edit] Atomic commit fallback to sequential PUT on ' + safeBranch + ': ' + atomicErr.message);
      for (const f of selfEditDraft.files) {
        await ghPutFile(repo, token, f.path, f.newContent, 'Self-Edit: ' + f.path, safeBranch);
      }
    }

    setSelfEditStatus('🔀 3/3 جارٍ فتح Pull Request واحد لجميع الملفات...');
    const tableRows = selfEditDraft.files.map(f =>
      '| `' + f.path + '` | ' + f.stats.oldLines + ' → ' + f.stats.newLines + ' | `+' + f.stats.added + ' / -' + f.stats.removed + '`' + (f.guard && f.guard.warning ? ' ⚠️' : '') + ' | ' + f.summary + ' |'
    ).join('\n');

    const prBody = '## طلب تطوير ذاتي متعدد الملفات (Self-Edit Mode Pro)\n\n'
      + '**الطلب:** ' + selfEditDraft.request + '\n'
      + '**النموذج المستخدم:** `' + (selfEditDraft.model || 'AI') + '`' + (selfEditDraft.usedLite ? ' ⚠️ **(نموذج خفيف — راجع التغييرات بعناية!)**' : '') + '\n'
      + '**الملخص العام:** ' + selfEditDraft.overallSummary + '\n\n'
      + '### الملفات المعدّلة (' + selfEditDraft.files.length + ')\n'
      + '| الملف | الأسطر | التغيير | الملخص |\n'
      + '|---|---|---|---|\n'
      + tableRows + '\n\n'
      + (selfEditDraft.hasGuardWarning ? '> ⚠️ **تحذير حارس الأسطر:** انخفض عدد أسطر ملف واحد أو أكثر بأكثر من 25% وتم التأكيد يدوياً من المستخدم قبل فتح هذا الـ PR.\n\n' : '')
      + '> ✅ تم الرفع ذرّياً إلى فرع معزول (`' + safeBranch + '`) دون المساس بـ `main`. '
      + 'سيقوم مسار `auto-build-index.yml` أو `npm run build` بتحديث `index.html`.';

    const pr = await ghOpenPullRequest(repo, token, {
      title: selfEditDraft.prTitle,
      body: prBody,
      head: safeBranch,
      base: 'main'
    });

    const prUrl = pr.html_url || '';
    setSelfEditStatus('🎉 تم فتح Pull Request واحد لجميع الملفات بنجاح!', 'ok');
    if (linkEl && prUrl) {
      linkEl.innerHTML = '<a class="btn btn-ok btn-sm" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none;margin-top:8px;" href="' + escapeHtml(prUrl) + '" target="_blank" rel="noopener">🔗 فتح PR #' + escapeHtml(pr.number || '') + ' للمراجعة (' + selfEditDraft.files.length + ' ملفات)</a>';
    }
    logDiag('[Self-Edit] Opened multi-file PR #' + (pr.number || '') + ' (' + selfEditDraft.files.length + ' files): ' + prUrl);
    toast('✓ تم فتح PR #' + (pr.number || '') + ' (' + selfEditDraft.files.length + ' ملفات)');
    selfEditDraft = null;
    updateSelfEditPrButtonState();
  } catch (e) {
    setSelfEditStatus('❌ فشل فتح Pull Request: ' + e.message, 'err');
    logDiag('[Self-Edit] PR ERROR: ' + e.message);
    toast('فشل فتح PR: ' + e.message);
    updateSelfEditPrButtonState();
  } finally {
    selfEditBusy = false;
  }
}

// === إعدادات الوكيل الذكي بالخلفية (Telegram + Discord Fallback — Phase 8B) ===
function getTelegramSettingsInfo() {
  const repo = (document.getElementById('ghRepo')?.value.trim() || 'zaaz43707-cell/appforge');
  const chatId = (document.getElementById('tgChatId')?.value.trim() || '<YOUR_CHAT_ID>');
  const secretsUrl = 'https://github.com/' + repo + '/settings/secrets/actions';
  return { repo, chatId, secretsUrl };
}

async function copyTelegramSecretsChecklist() {
  const info = getTelegramSettingsInfo();
  const txt = [
    '# GitHub Secrets المطلوبة للوكيل الذكي الآمن (headless-agent.yml)',
    '# افتح: ' + info.secretsUrl,
    '',
    '# 1) قناة تلغرام (حماية صارمة Fail-Closed ضد أي CHAT_ID غير مصرّح به):',
    'TELEGRAM_BOT_TOKEN=<التوكن_من_BotFather>',
    'TELEGRAM_ALLOWED_CHAT_ID=' + info.chatId,
    '',
    '# 2) بديل Discord في حال حظر تلغرام:',
    'DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/<ID>/<TOKEN>',
    '',
    '# 3) مفاتيح الذكاء الاصطناعي:',
    'GEMINI_API_KEY=<مفتاح_Gemini_الخاص_بك>',
    '# (اختياري) بدائل مجانية عند امتلاء الحصة:',
    'OPENROUTER_API_KEY=<sk-or-...>',
    'GROQ_API_KEY=<gsk_...>'
  ].join('\n');
  try {
    await navigator.clipboard.writeText(txt);
    toast('✓ تم نسخ دليل GitHub Secrets الكامل (Telegram + Discord)');
  } catch (_) {
    openAppModal({ title: '🤖 دليل GitHub Secrets للوكيل الذكي', desc: txt, confirmText: 'إغلاق', onConfirm: () => closeAppModal() });
  }
}

async function copyTelegramDispatchCommand() {
  const info = getTelegramSettingsInfo();
  const cmd = 'curl -X POST \\\n'
    + '  -H "Accept: application/vnd.github+json" \\\n'
    + '  -H "Authorization: Bearer <GITHUB_TOKEN>" \\\n'
    + '  https://api.github.com/repos/' + info.repo + '/dispatches \\\n'
    + '  -d \'{"event_type":"headless-build","client_payload":{"idea":"تطبيق مهام عربي احترافي","chat_id":"' + info.chatId + '"}}\'';
  try {
    await navigator.clipboard.writeText(cmd);
    toast('✓ تم نسخ أمر repository_dispatch (headless-build)');
  } catch (_) {
    openAppModal({ title: '📡 أمر repository_dispatch', desc: cmd, confirmText: 'إغلاق', onConfirm: () => closeAppModal() });
  }
}

function dispatchHeadlessAgentFromApp() {
  const repo = document.getElementById('ghRepo')?.value.trim() || '';
  const token = document.getElementById('ghToken')?.value.trim() || '';
  const chatId = document.getElementById('tgChatId')?.value.trim() || '';
  if (!repo || !token) {
    go('vSettings');
    return toast('اربط GitHub Repo وToken في الإعدادات أولاً');
  }
  openAppModal({
    title: '🚀 إطلاق بناء بالوكيل الذكي (PR فقط)',
    desc: 'أدخل فكرة التطبيق ليقوم مسار headless-agent.yml ببنائه (Gold Standard متعدد الملفات) داخل فرع agent/* وفتح Pull Request للمراجعة مع إرسال إشعار إلى Telegram/Discord.',
    inputValue: '',
    inputPlaceholder: 'مثال: تطبيق إدارة مصاريف شخصية مع رسوم بيانية',
    confirmText: '🚀 إطلاق الآن',
    confirmClass: 'btn-ok',
    onConfirm: async (val) => {
      const idea = String(val || '').trim();
      if (!idea) return toast('اكتب فكرة التطبيق أولاً');
      closeAppModal();
      try {
        const res = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/dispatches', {
          method: 'POST',
          headers: {
            Authorization: 'token ' + token,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            event_type: 'headless-build',
            client_payload: Object.assign({ idea }, chatId ? { chat_id: chatId } : {})
          })
        }, 20000);
        if (!res.ok && res.status !== 204) {
          throw new Error('HTTP ' + res.status);
        }
        logDiag('[Headless Agent] Dispatched headless-build for: ' + idea.slice(0, 60));
        toast('✓ تم إطلاق الوكيل بالخلفية! سيفتح PR ويرسل إشعاراً إلى Telegram/Discord.');
      } catch (e) {
        logDiag('[Headless Agent] Dispatch ERROR: ' + e.message);
        toast('تعذّر إطلاق الوكيل: ' + e.message);
      }
    }
  });
}

function openGitHubSecretsPage() {
  const info = getTelegramSettingsInfo();
  window.open(info.secretsUrl, '_blank', 'noopener');
}
