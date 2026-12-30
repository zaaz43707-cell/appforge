// === Phase 5B: قوالب التصدير متعددة اللغات (Python / Flutter / Kotlin) + GitHub Actions ===
function openMultiLangExportModal() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const ov = document.getElementById('afMultiLangOverlay');
  if (ov) ov.classList.add('show');
}

function closeMultiLangModal() {
  const ov = document.getElementById('afMultiLangOverlay');
  if (ov) ov.classList.remove('show');
}

function buildPythonProjectFiles(project) {
  const name = String((project && project.name) || 'AppForge Python App');
  const slug = sanitizeExportSlug(name, (project && project.id) || 'app').replace(/-/g, '_');
  const webFiles = ensureProjectFiles(project);
  const out = {};

  out['main.py'] = [
    'from pathlib import Path',
    'import sqlite3',
    'from typing import Optional',
    'from fastapi import FastAPI, HTTPException',
    'from fastapi.middleware.cors import CORSMiddleware',
    'from fastapi.staticfiles import StaticFiles',
    'from pydantic import BaseModel',
    '',
    'BASE_DIR = Path(__file__).resolve().parent',
    'DB_PATH = BASE_DIR / "data.db"',
    '',
    'app = FastAPI(title=' + JSON.stringify(name) + ', version="1.0.0")',
    'app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])',
    '',
    '',
    'def init_db() -> None:',
    '    with sqlite3.connect(DB_PATH) as conn:',
    '        conn.execute(',
    '            "CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, details TEXT DEFAULT \'\', created_at TEXT DEFAULT CURRENT_TIMESTAMP)"',
    '        )',
    '        conn.commit()',
    '',
    '',
    'class ItemIn(BaseModel):',
    '    title: str',
    '    details: Optional[str] = ""',
    '',
    '',
    'init_db()',
    '',
    '',
    '@app.get("/api/health")',
    'def health():',
    '    return {"status": "ok", "app": ' + JSON.stringify(slug) + '}',
    '',
    '',
    '@app.get("/api/items")',
    'def list_items():',
    '    with sqlite3.connect(DB_PATH) as conn:',
    '        conn.row_factory = sqlite3.Row',
    '        rows = conn.execute("SELECT * FROM items ORDER BY id DESC").fetchall()',
    '    return [dict(r) for r in rows]',
    '',
    '',
    '@app.post("/api/items", status_code=201)',
    'def create_item(item: ItemIn):',
    '    if not item.title.strip():',
    '        raise HTTPException(status_code=400, detail="title is required")',
    '    with sqlite3.connect(DB_PATH) as conn:',
    '        cur = conn.execute("INSERT INTO items (title, details) VALUES (?, ?)", (item.title.strip(), item.details or ""))',
    '        conn.commit()',
    '        new_id = cur.lastrowid',
    '    return {"id": new_id, "title": item.title.strip(), "details": item.details or ""}',
    '',
    '',
    '@app.delete("/api/items/{item_id}")',
    'def delete_item(item_id: int):',
    '    with sqlite3.connect(DB_PATH) as conn:',
    '        cur = conn.execute("DELETE FROM items WHERE id = ?", (item_id,))',
    '        conn.commit()',
    '    if cur.rowcount == 0:',
    '        raise HTTPException(status_code=404, detail="item not found")',
    '    return {"ok": True}',
    '',
    '',
    'static_dir = BASE_DIR / "static"',
    'if static_dir.exists():',
    '    app.mount("/", StaticFiles(directory=str(static_dir), html=True), name="static")',
    ''
  ].join('\n');

  out['requirements.txt'] = [
    'fastapi>=0.115.0',
    'uvicorn[standard]>=0.30.0',
    'pydantic>=2.7.0',
    'pytest>=8.0.0',
    'httpx>=0.27.0',
    ''
  ].join('\n');

  out['test_main.py'] = [
    'from fastapi.testclient import TestClient',
    'from main import app',
    '',
    'client = TestClient(app)',
    '',
    '',
    'def test_health():',
    '    res = client.get("/api/health")',
    '    assert res.status_code == 200',
    '    assert res.json()["status"] == "ok"',
    '',
    '',
    'def test_items_crud():',
    '    created = client.post("/api/items", json={"title": "عنصر اختبار", "details": "تفاصيل"})',
    '    assert created.status_code == 201',
    '    item_id = created.json()["id"]',
    '    listing = client.get("/api/items")',
    '    assert listing.status_code == 200',
    '    assert any(r["id"] == item_id for r in listing.json())',
    '    deleted = client.delete(f"/api/items/{item_id}")',
    '    assert deleted.status_code == 200',
    ''
  ].join('\n');

  Object.keys(webFiles).forEach(fname => {
    out['static/' + fname] = String(webFiles[fname] || '');
  });
  if (project && project.sql) out['schema.sql'] = String(project.sql);

  out['.github/workflows/build.yml'] = [
    'name: Python CI (FastAPI)',
    'on:',
    '  push:',
    '    branches: [ main ]',
    '  pull_request:',
    '  workflow_dispatch:',
    'jobs:',
    '  test:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-python@v5',
    '        with:',
    '          python-version: "3.12"',
    '      - name: Install dependencies',
    '        run: pip install -r requirements.txt',
    '      - name: Syntax check',
    '        run: python -m py_compile main.py test_main.py',
    '      - name: Run pytest',
    '        run: pytest -q',
    ''
  ].join('\n');

  out['README.md'] = [
    '# ' + name + ' (Python / FastAPI)',
    '',
    'تم تصدير هذا المشروع من **AppForge** مع خادم FastAPI وقاعدة بيانات SQLite جاهزة واختبارات `pytest`.',
    '',
    '## التشغيل محلياً',
    '```bash',
    'pip install -r requirements.txt',
    'uvicorn main:app --reload --port 8000',
    '```',
    '',
    'افتح `http://localhost:8000` للواجهة و`http://localhost:8000/docs` لتوثيق الـ API.',
    '',
    '## الاختبار التلقائي عبر GitHub Actions',
    'ارفع هذه الملفات إلى جذر مستودع GitHub ليعمل `.github/workflows/build.yml` تلقائياً.',
    ''
  ].join('\n');

  return out;
}

function buildFlutterProjectFiles(project) {
  const name = String((project && project.name) || 'AppForge Flutter App');
  const pkg = sanitizeExportSlug(name, (project && project.id) || 'app').replace(/-/g, '_');
  const dartPkg = /^[a-z]/.test(pkg) ? pkg : ('app_' + pkg);
  const webFiles = ensureProjectFiles(project);
  const out = {};

  out['pubspec.yaml'] = [
    'name: ' + dartPkg,
    'description: Generated by AppForge',
    'publish_to: "none"',
    'version: 1.0.0+1',
    '',
    'environment:',
    '  sdk: ">=3.3.0 <4.0.0"',
    '',
    'dependencies:',
    '  flutter:',
    '    sdk: flutter',
    '  webview_flutter: ^4.8.0',
    '',
    'dev_dependencies:',
    '  flutter_test:',
    '    sdk: flutter',
    '  flutter_lints: ^4.0.0',
    '',
    'flutter:',
    '  uses-material-design: true',
    '  assets:',
    '    - assets/web/',
    ''
  ].join('\n');

  out['lib/main.dart'] = [
    "import 'package:flutter/material.dart';",
    "import 'package:webview_flutter/webview_flutter.dart';",
    '',
    'void main() {',
    '  WidgetsFlutterBinding.ensureInitialized();',
    '  runApp(const AppForgeShell());',
    '}',
    '',
    'class AppForgeShell extends StatelessWidget {',
    '  const AppForgeShell({super.key});',
    '',
    '  @override',
    '  Widget build(BuildContext context) {',
    '    return MaterialApp(',
    '      debugShowCheckedModeBanner: false,',
    '      title: ' + JSON.stringify(name) + ',',
    '      theme: ThemeData.dark(useMaterial3: true).copyWith(',
    '        scaffoldBackgroundColor: const Color(0xFF070B14),',
    '      ),',
    '      home: const Directionality(',
    '        textDirection: TextDirection.rtl,',
    '        child: WebAppPage(),',
    '      ),',
    '    );',
    '  }',
    '}',
    '',
    'class WebAppPage extends StatefulWidget {',
    '  const WebAppPage({super.key});',
    '',
    '  @override',
    '  State<WebAppPage> createState() => _WebAppPageState();',
    '}',
    '',
    'class _WebAppPageState extends State<WebAppPage> {',
    '  late final WebViewController _controller;',
    '',
    '  @override',
    '  void initState() {',
    '    super.initState();',
    '    _controller = WebViewController()',
    '      ..setJavaScriptMode(JavaScriptMode.unrestricted)',
    '      ..setBackgroundColor(const Color(0xFF070B14))',
    '      ..loadFlutterAsset("assets/web/index.html");',
    '  }',
    '',
    '  @override',
    '  Widget build(BuildContext context) {',
    '    return Scaffold(',
    '      body: SafeArea(child: WebViewWidget(controller: _controller)),',
    '    );',
    '  }',
    '}',
    ''
  ].join('\n');

  Object.keys(webFiles).forEach(fname => {
    out['assets/web/' + fname] = String(webFiles[fname] || '');
  });

  out['.github/workflows/build.yml'] = [
    'name: Flutter Build APK',
    'on:',
    '  push:',
    '    branches: [ main ]',
    '  workflow_dispatch:',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-java@v4',
    '        with:',
    '          distribution: temurin',
    '          java-version: "17"',
    '      - uses: subosito/flutter-action@v2',
    '        with:',
    '          channel: stable',
    '      - name: Generate missing platform folders',
    '        run: flutter create --platforms=android .',
    '      - name: Install dependencies',
    '        run: flutter pub get',
    '      - name: Analyze',
    '        run: flutter analyze',
    '      - name: Build release APK',
    '        run: flutter build apk --release',
    '      - name: Upload APK',
    '        uses: actions/upload-artifact@v4',
    '        with:',
    '          name: flutter-apk',
    '          path: build/app/outputs/flutter-apk/app-release.apk',
    ''
  ].join('\n');

  out['README.md'] = [
    '# ' + name + ' (Flutter)',
    '',
    'تم تصدير هذا المشروع من **AppForge** كمشروع Flutter جاهز مع `.github/workflows/build.yml` لبناء APK تلقائياً عبر GitHub Actions.',
    '',
    '## التشغيل محلياً',
    '```bash',
    'flutter create --platforms=android .',
    'flutter pub get',
    'flutter run',
    '```',
    ''
  ].join('\n');

  return out;
}

function buildKotlinProjectFiles(project) {
  const name = String((project && project.name) || 'AppForge Kotlin App');
  const safeXmlName = escapeHtml(name);
  const webFiles = ensureProjectFiles(project);
  const out = {};

  out['settings.gradle.kts'] = [
    'pluginManagement {',
    '    repositories { google(); mavenCentral(); gradlePluginPortal() }',
    '}',
    'dependencyResolutionManagement {',
    '    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)',
    '    repositories { google(); mavenCentral() }',
    '}',
    'rootProject.name = "AppForgeApp"',
    'include(":app")',
    ''
  ].join('\n');

  out['build.gradle.kts'] = [
    'plugins {',
    '    id("com.android.application") version "8.5.2" apply false',
    '    id("org.jetbrains.kotlin.android") version "1.9.24" apply false',
    '}',
    ''
  ].join('\n');

  out['app/build.gradle.kts'] = [
    'plugins {',
    '    id("com.android.application")',
    '    id("org.jetbrains.kotlin.android")',
    '}',
    '',
    'android {',
    '    namespace = "com.appforge.generated"',
    '    compileSdk = 34',
    '    defaultConfig {',
    '        applicationId = "com.appforge.generated"',
    '        minSdk = 24',
    '        targetSdk = 34',
    '        versionCode = 1',
    '        versionName = "1.0.0"',
    '    }',
    '    compileOptions {',
    '        sourceCompatibility = JavaVersion.VERSION_17',
    '        targetCompatibility = JavaVersion.VERSION_17',
    '    }',
    '    kotlinOptions { jvmTarget = "17" }',
    '}',
    '',
    'dependencies {',
    '    implementation("androidx.core:core-ktx:1.13.1")',
    '    implementation("androidx.appcompat:appcompat:1.7.0")',
    '}',
    ''
  ].join('\n');

  out['app/src/main/AndroidManifest.xml'] = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<manifest xmlns:android="http://schemas.android.com/apk/res/android">',
    '    <uses-permission android:name="android.permission.INTERNET" />',
    '    <application',
    '        android:allowBackup="true"',
    '        android:label="' + safeXmlName + '"',
    '        android:supportsRtl="true"',
    '        android:theme="@style/Theme.AppCompat.DayNight.NoActionBar">',
    '        <activity',
    '            android:name=".MainActivity"',
    '            android:exported="true"',
    '            android:configChanges="orientation|screenSize|keyboardHidden">',
    '            <intent-filter>',
    '                <action android:name="android.intent.action.MAIN" />',
    '                <category android:name="android.intent.category.LAUNCHER" />',
    '            </intent-filter>',
    '        </activity>',
    '    </application>',
    '</manifest>',
    ''
  ].join('\n');

  out['app/src/main/java/com/appforge/generated/MainActivity.kt'] = [
    'package com.appforge.generated',
    '',
    'import android.annotation.SuppressLint',
    'import android.os.Bundle',
    'import android.webkit.WebChromeClient',
    'import android.webkit.WebView',
    'import android.webkit.WebViewClient',
    'import androidx.appcompat.app.AppCompatActivity',
    '',
    'class MainActivity : AppCompatActivity() {',
    '    private lateinit var webView: WebView',
    '',
    '    @SuppressLint("SetJavaScriptEnabled")',
    '    override fun onCreate(savedInstanceState: Bundle?) {',
    '        super.onCreate(savedInstanceState)',
    '        webView = WebView(this)',
    '        webView.settings.apply {',
    '            javaScriptEnabled = true',
    '            domStorageEnabled = true',
    '            allowFileAccess = true',
    '            mediaPlaybackRequiresUserGesture = false',
    '        }',
    '        webView.webViewClient = WebViewClient()',
    '        webView.webChromeClient = WebChromeClient()',
    '        setContentView(webView)',
    '        webView.loadUrl("file:///android_asset/web/index.html")',
    '    }',
    '',
    '    @Deprecated("Deprecated in Java")',
    '    override fun onBackPressed() {',
    '        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()',
    '    }',
    '}',
    ''
  ].join('\n');

  Object.keys(webFiles).forEach(fname => {
    out['app/src/main/assets/web/' + fname] = String(webFiles[fname] || '');
  });

  out['.github/workflows/build.yml'] = [
    'name: Kotlin Android Build',
    'on:',
    '  push:',
    '    branches: [ main ]',
    '  workflow_dispatch:',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-java@v4',
    '        with:',
    '          distribution: temurin',
    '          java-version: "17"',
    '      - uses: gradle/actions/setup-gradle@v4',
    '        with:',
    '          gradle-version: "8.7"',
    '      - name: Build Debug APK',
    '        run: gradle assembleDebug',
    '      - name: Upload APK',
    '        uses: actions/upload-artifact@v4',
    '        with:',
    '          name: kotlin-debug-apk',
    '          path: app/build/outputs/apk/debug/app-debug.apk',
    ''
  ].join('\n');

  out['README.md'] = [
    '# ' + name + ' (Kotlin / Android)',
    '',
    'تم تصدير هذا المشروع من **AppForge** كمشروع Kotlin/Android جاهز مع `.github/workflows/build.yml` لبناء APK تلقائياً عبر GitHub Actions.',
    '',
    '## البناء محلياً',
    '```bash',
    'gradle assembleDebug',
    '```',
    ''
  ].join('\n');

  return out;
}

function buildMultiLangProjectFiles(project, lang) {
  if (lang === 'python') return buildPythonProjectFiles(project);
  if (lang === 'flutter') return buildFlutterProjectFiles(project);
  if (lang === 'kotlin') return buildKotlinProjectFiles(project);
  throw new Error('لغة غير مدعومة: ' + lang);
}

async function exportMultiLangZip(lang) {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  if (typeof JSZip === 'undefined') return toast('تعذّر تحميل JSZip — حاول لاحقاً');
  applyEditorToProject();
  const files = buildMultiLangProjectFiles(activeProject, lang);
  const zip = new JSZip();
  Object.keys(files).forEach(p => zip.file(p, files[p]));
  const slug = sanitizeExportSlug(activeProject.name, activeProject.id || 'app');
  downloadBlob(await zip.generateAsync({ type: 'blob' }), slug + '-' + lang + '.zip');
  logDiag('Multi-lang ZIP exported: ' + slug + '-' + lang + '.zip (' + Object.keys(files).length + ' files)');
  toast('✓ تم تصدير قالب ' + lang.toUpperCase() + ' (' + Object.keys(files).length + ' ملفات) مع GitHub Actions');
}

function pushMultiLangToGitHub(lang) {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const repo = document.getElementById('ghRepo').value.trim();
  const token = document.getElementById('ghToken').value.trim();
  if (!repo || !token) { closeMultiLangModal(); go('vSettings'); return toast('أضف اسم المستودع وGitHub Token أولاً'); }
  applyEditorToProject();
  const cfg = getExportSettings();
  const slug = sanitizeExportSlug(activeProject.name, activeProject.id || 'app');
  const basePath = cfg.ghFolder + '/' + slug + '-' + lang;
  const files = buildMultiLangProjectFiles(activeProject, lang);
  const names = Object.keys(files);

  closeMultiLangModal();
  openAppModal({
    title: '🐙 رفع قالب ' + lang.toUpperCase() + ' إلى GitHub',
    desc: 'سيتم رفع ' + names.length + ' ملفاً (بما فيها .github/workflows/build.yml) إلى ' + repo + ' على الفرع ' + cfg.branch + ' داخل المسار: ' + basePath + '/',
    confirmText: '🚀 رفع الآن',
    onConfirm: async () => {
      closeAppModal();
      let done = 0;
      try {
        for (const fname of names) {
          await ghPutFile(repo, token, basePath + '/' + fname, files[fname], 'AppForge ' + lang + ' export: ' + fname, cfg.branch);
          done++;
          toast('جاري رفع ' + lang + ' (' + done + '/' + names.length + '): ' + fname);
        }
        logDiag('Multi-lang GitHub export OK: ' + basePath + ' (' + done + ' files)');
        toast('✓ اكتمل رفع قالب ' + lang.toUpperCase() + ' (' + done + ' ملفات) إلى GitHub');
      } catch (e) {
        logDiag('Multi-lang GitHub export ERROR: ' + e.message);
        toast('فشل الرفع عند الملف ' + (done + 1) + ': ' + e.message);
      }
    }
  });
}
