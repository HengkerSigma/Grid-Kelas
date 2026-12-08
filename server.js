'use strict';
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://uboroxjkcvjbywcshdbq.supabase.co';
/* Server memakai kunci service_role untuk SEMUA akses database & Storage. Kunci ini melewati RLS,
 * jadi tabel bisa dikunci total dari kunci publik (anon). Kunci ini hanya boleh ada di environment
 * variable server — jangan di kode, repo, atau folder public/. */
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const UPLOAD_BUCKET = process.env.UPLOAD_BUCKET || 'uploads';
const CERTIFICATE_BUCKET = process.env.CERTIFICATE_BUCKET || 'certificates';
const ATTENDANCE_BUCKET = process.env.ATTENDANCE_BUCKET || 'attendance';
const MEDIA_BUCKET = process.env.MEDIA_BUCKET || 'media';
if (!SERVICE_KEY) console.error('PERINGATAN: SUPABASE_SERVICE_KEY belum di-set. Database dan unggah berkas tidak akan berfungsi.');

const supabase = createClient(SUPABASE_URL, SERVICE_KEY || 'missing-key', { auth: { persistSession: false, autoRefreshToken: false } });
const storage = SERVICE_KEY ? supabase.storage.from(UPLOAD_BUCKET) : null;
const certificateStore = SERVICE_KEY ? supabase.storage.from(CERTIFICATE_BUCKET) : null;
const attendanceStore = SERVICE_KEY ? supabase.storage.from(ATTENDANCE_BUCKET) : null;
const mediaStore = SERVICE_KEY ? supabase.storage.from(MEDIA_BUCKET) : null;
const publicPosterUrlCache = new Map();
function storeFor(bucket) { if (!SERVICE_KEY) return null; return bucket === MEDIA_BUCKET ? mediaStore : bucket === CERTIFICATE_BUCKET ? certificateStore : bucket === ATTENDANCE_BUCKET ? attendanceStore : bucket === UPLOAD_BUCKET ? storage : null; }
function bucketFor(meta) { return meta && [MEDIA_BUCKET,CERTIFICATE_BUCKET,ATTENDANCE_BUCKET,UPLOAD_BUCKET].includes(meta.bucket) ? meta.bucket : UPLOAD_BUCKET; }
const SUPA_ORIGIN = (() => { try { return new URL(SUPABASE_URL).origin; } catch (e) { return ''; } })();

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
/* Global maintenance mode is ON by default. Set MAINTENANCE_MODE=0 in Vercel
 * environment variables and redeploy to restore normal access. */
const MAINTENANCE_MODE = process.env.MAINTENANCE_MODE !== '0';
const ROOT = __dirname;
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DEFAULT_PW = process.env.DEFAULT_PASSWORD || '12345678';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const N = 32;
const PERT = 16;
const MAX_JSON = 300 * 1024;
const MAX_FILE = 20 * 1024 * 1024;
const GREETING_COOLDOWN_MS = 60000;
const MAKRAB_START_AT = Date.UTC(2026, 9, 31, 17, 0, 0, 0);
const MAKRAB_DEADLINE_AT = Date.UTC(2026, 10, 30, 16, 59, 59, 999);
const SESSION_MS = 30 * 24 * 3600 * 1000;
const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
const activityModel = require('./src/features/courses/activity-model.js');
const mentariGradeImport = require('./src/features/mentari/grade-import.js');
const mentariGradeHistory = require('./src/features/mentari/grade-history.js');
const mentariActivityImport = require('./src/features/mentari/activity-import.js');
const adminRolePolicy = require('./src/security/admin-role-policy.js');
const MAIN_ADMIN_NO = adminRolePolicy.MAIN_ADMIN_NO;
const STATIC = {
  '/': ['public/index.html', 'text/html; charset=utf-8'],
  '/index.html': ['public/index.html', 'text/html; charset=utf-8'],
  '/style.css': ['public/style.css', 'text/css; charset=utf-8'],
  '/app.js': ['public/app.js', 'text/javascript; charset=utf-8'],
  '/db.js': ['public/db.js', 'text/javascript; charset=utf-8'],
  '/diagnostic.js': ['public/diagnostic.js', 'text/javascript; charset=utf-8'],
  '/core-utils.js': ['src/core/utils.js', 'text/javascript; charset=utf-8'],
  '/export-utils.js': ['src/core/export-utils.js', 'text/javascript; charset=utf-8'],
  '/file-utils.js': ['src/core/file-utils.js', 'text/javascript; charset=utf-8'],
  '/greeting-utils.js': ['src/core/greeting-utils.js', 'text/javascript; charset=utf-8'],
  '/activity-model.js': ['src/features/courses/activity-model.js', 'text/javascript; charset=utf-8'],
  '/grand-prix-intro.css': ['public/grand-prix-intro.css', 'text/css; charset=utf-8'],
  '/grand-prix-intro.js': ['public/grand-prix-intro.js', 'text/javascript; charset=utf-8'],
  '/grade-recap.js': ['public/grade-recap.js', 'text/javascript; charset=utf-8'],
  '/activity-recap.js': ['public/activity-recap.js', 'text/javascript; charset=utf-8'],
  '/og-image-v2-32.png': ['public/og-image-v2-32.png', 'image/png'],
  '/maintenance.html': ['public/maintenance.html', 'text/html; charset=utf-8'],
  '/adaptive-experience-preview.html': ['public/adaptive-experience-preview.html', 'text/html; charset=utf-8']
};
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: " + SUPA_ORIGIN + "; script-src 'self' https://cdn.jsdelivr.net; connect-src 'self' " + SUPA_ORIGIN + "; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const pad = (n) => String(n).padStart(2, '0');
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v, max) => typeof v === 'string' && v.length <= max;
/* Tugas lewat tenggat: pengumpulan ditutup, tampil sebagai DNF selama DNF_DAYS hari, lalu dihapus otomatis
 * (set AUTO_DELETE_TASKS=0 bila hanya ingin disembunyikan). Tanggal dihitung dalam waktu Jakarta (WIB). */
const DNF_DAYS = Number(process.env.DNF_DAYS) || 3;
const AUTO_DELETE = process.env.AUTO_DELETE_TASKS !== '0';
function dayDiffWib(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return null;
  const t = new Date(Date.now() + 7 * 3600 * 1000);
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())) / 86400000);
}
function taskExpired(d) { if (!d || typeof d !== 'object') return false; const x = dayDiffWib(d.tenggat); return x !== null && x < -DNF_DAYS; }
const DRIVE_HOSTS = ['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com'];
function isDriveUrl(u) { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' && DRIVE_HOSTS.indexOf(x.hostname) >= 0; } catch (e) { return false; } }
function isHttpUrl(u) { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' || x.protocol === 'http:'; } catch (e) { return false; } }
const clone = (v) => JSON.parse(JSON.stringify(v));

/* ---------- penyimpanan data ke Supabase ---------- */
/* Kolom rentang hari di tabel courses (mis. hari_sampai). Aplikasi memakai nama "hariSampai";
 * nama kolom di Supabase dikenali otomatis dari beberapa kemungkinan, atau paksa lewat env COURSE_RANGE_COLUMN. */
const RANGE_COLS = ['hari_sampai', 'hariSampai', 'harisampai', 'hari_akhir', 'hari_selesai', 'sampai_hari', 'hari_end'];
let rangeCol = process.env.COURSE_RANGE_COLUMN || null;
function detectRangeCol(row) {
  if (!rangeCol && row && typeof row === 'object') rangeCol = RANGE_COLS.find((c) => Object.prototype.hasOwnProperty.call(row, c)) || null;
  return rangeCol;
}
function courseFromRow(row) {
  if (!row) return row;
  const col = detectRangeCol(row);
  if (!col) return row;
  const out = Object.assign({}, row);
  delete out[col];
  out.hariSampai = row[col] || '';
  return out;
}
async function rangeColumn() {
  if (rangeCol) return rangeCol;
  const { data } = await supabase.from('courses').select('*').limit(1);
  if (data && data[0]) detectRangeCol(data[0]);
  return rangeCol;
}
async function courseToRow(val) {
  const v = Object.assign({}, val);
  if (!Object.prototype.hasOwnProperty.call(v, 'hariSampai')) return v;
  const r = v.hariSampai;
  delete v.hariSampai;
  const col = await rangeColumn();
  if (col) v[col] = r || null;
  else if (r) throw new Error('Kolom rentang hari tidak ditemukan di tabel courses. Tambahkan: alter table public.courses add column hari_sampai text; (atau isi env COURSE_RANGE_COLUMN).');
  return v;
}
const must = (r) => { if (r && r.error) throw r.error; return r; };

async function getDoc(p) {
  const parts = p.split('/');
  const root = parts[0];
  const id = parts.slice(1).join('/');

  if (root === 'courses') {
    const r = must(await supabase.from('courses').select('*').eq('k', id).maybeSingle());
    return courseFromRow(r.data);
  } else if (root === 'tugas') {
    // Identitas tugas mengikuti primary key baris course_updates.
    let r = must(await supabase.from('course_updates').select('*').eq('id', id).maybeSingle());
    if (!r.data) r = must(await supabase.from('course_updates').select('*').eq('task_id', id).maybeSingle());
    if (r.data) return taskFromCourseUpdate(r.data);
    const legacy = must(await supabase.from('app_data').select('content').eq('key', p).maybeSingle());
    return legacy.data ? legacy.data.content : null;
  } else if (root === 'course_updates') {
    const r = must(await supabase.from('course_updates').select('*').eq('id', id).maybeSingle());
    return r.data || null;
  } else {
    const r = must(await supabase.from('app_data').select('content').eq('key', p).maybeSingle());
    return r.data ? r.data.content : null;
  }
}

async function setDoc(p, val) {
  const parts = p.split('/');
  const root = parts[0];

  if (root === 'courses') {
    must(await supabase.from('courses').upsert(await courseToRow(val)));
  } else if (root === 'tugas') {
    const id = p.slice('tugas/'.length), cols = taskColumns(val);
    let found = must(await supabase.from('course_updates').select('*').eq('id', id).maybeSingle());
    if (!found.data) found = must(await supabase.from('course_updates').select('*').eq('task_id', id).maybeSingle());
    if (found.data) must(await supabase.from('course_updates').update(cols).eq('id', found.data.id));
    else {
      const k = String(val.k || '').trim();
      const rows = must(await supabase.from('course_updates').select('id,meeting_number,task_id').eq('course_code', k));
      const empty = (rows.data || []).find(x => !x.task_id && !x.task_title);
      let meeting = empty ? Number(empty.meeting_number) : 0;
      if (!meeting) {
        const occupied = new Set((rows.data || []).map(x => Number(x.meeting_number)));
        for (let n = 1; n <= PERT; n++) if (!occupied.has(n)) { meeting = n; break; }
      }
      if (!meeting) {
        const legacy = must(await supabase.from('app_data').select('content').eq('key', p).maybeSingle());
        if (legacy.data) { must(await supabase.from('app_data').upsert({ key: p, content: val })); return; }
        throw new Error('Semua 16 pertemuan mata kuliah ini sudah memiliki pembaruan. Tidak bisa menempatkan tugas baru.');
      }
      if (empty) must(await supabase.from('course_updates').update(Object.assign({ task_id: id }, cols)).eq('id', empty.id));
      else must(await supabase.from('course_updates').insert(Object.assign({ id: 'task-' + id, task_id: id,
        course_code: k, meeting_number: meeting, attendance_url: null, submission_url: null }, cols)));
    }
  } else if (root === 'course_updates') {
    must(await supabase.from('course_updates').upsert(Object.assign({}, val, { id: p.slice('course_updates/'.length) })));
  } else {
    must(await supabase.from('app_data').upsert({ key: p, content: val }));
  }
}

async function deleteDoc(p) {
  const parts = p.split('/');
  const root = parts[0];
  const id = parts.slice(1).join('/');

  if (root === 'courses') {
    must(await supabase.from('courses').delete().eq('k', id));
  } else if (root === 'tugas') {
    let found = must(await supabase.from('course_updates').select('id').eq('id', id).maybeSingle());
    if (!found.data) found = must(await supabase.from('course_updates').select('id').eq('task_id', id).maybeSingle());
    if (found.data) must(await supabase.from('course_updates').update({ task_id: null, task_title: null, task_url: null,
      deadline: null, task_mode: 'individual', task_description: '', task_attachments: [], task_submissions: {},
      task_group_submissions: {}, task_created_at: null }).eq('id', found.data.id));
    else must(await supabase.from('app_data').delete().eq('key', p));
  } else if (root === 'course_updates') {
    must(await supabase.from('course_updates').delete().eq('id', id));
  } else {
    must(await supabase.from('app_data').delete().eq('key', p));
  }
}

function taskFromCourseUpdate(row) {
  if (!row || !row.task_title) return null;
  const subs = isObj(row.task_submissions) ? row.task_submissions : {};
  return { k: row.course_code, meeting_number: Number(row.meeting_number) || null,
    judul: row.task_title, tenggat: row.deadline || '',
    deskripsi: row.task_description || '', link: row.task_url || '',
    lampiran: Array.isArray(row.task_attachments) ? row.task_attachments : [],
    mode: row.task_mode === 'group' ? 'group' : 'individual', activityMode: ['online','tatap_muka'].includes(subs.__meta && subs.__meta.activity_mode) ? subs.__meta.activity_mode : '', closed: !!(subs.__meta && subs.__meta.closed),
    subs: subs,
    groupSubs: isObj(row.task_group_submissions) ? row.task_group_submissions : {},
    dibuat: Number(row.task_created_at) || Date.parse(row.created_at || '') || Date.now() };
}
function taskColumns(task) {
  return { task_title: task.judul || null, deadline: task.tenggat || null,
    task_description: task.deskripsi || '', task_url: task.link || '',
    task_attachments: Array.isArray(task.lampiran) ? task.lampiran : [],
    task_mode: task.mode === 'group' ? 'group' : 'individual',
    task_submissions: isObj(task.subs) ? task.subs : {},
    task_group_submissions: isObj(task.groupSubs) ? task.groupSubs : {},
    task_created_at: Number(task.dibuat) || Date.now() };
}

/* Ambil hanya dokumen anak langsung dari satu koleksi (bukan seluruh database). */
async function listCol(cp) {
  const out = [];
  if (cp === 'courses') {
    const r = must(await supabase.from('courses').select('*'));
    (r.data || []).forEach((c) => out.push({ key: 'courses/' + c.k, data: courseFromRow(c) }));
    return out;
  }
  if (cp === 'course_updates') {
    const r = must(await supabase.from('course_updates').select('*').order('meeting_number', { ascending: true }));
    (r.data || []).forEach((u) => out.push({ key: 'course_updates/' + u.id, data: u }));
    return out;
  }
  if (cp === 'tugas') {
    // Koleksi tugas adalah proyeksi langsung dari course_updates; task_id tidak lagi menjadi syarat.
    const [r, legacy] = await Promise.all([
      supabase.from('course_updates').select('*').order('course_code').order('meeting_number'),
      supabase.from('app_data').select('key,content').like('key', 'tugas/%')
    ]);
    must(r);
    must(legacy);
    const seen = new Set();
    (r.data || []).forEach((u) => {
      const task = taskFromCourseUpdate(u);
      if (task) { seen.add(u.id); out.push({ key: 'tugas/' + u.id, data: task }); }
    });
    // Fallback hanya untuk tugas lama yang belum bisa dipindahkan karena seluruh 16 slot pertemuan sudah terisi.
    (legacy.data || []).forEach((row) => {
      if (!row.key.startsWith('tugas/') || row.key.indexOf('/', 6) !== -1) return;
      const id = row.key.slice(6);
      if (!seen.has(id) && isObj(row.content)) out.push({ key: row.key, data: row.content });
    });
    return out;
  }
  const r2 = must(await supabase.from('app_data').select('key,content').like('key', cp + '/%'));
  (r2.data || []).forEach((row) => {
    if (row.key.startsWith(cp + '/') && row.key.indexOf('/', cp.length + 1) === -1) out.push({ key: row.key, data: row.content });
  });
  return out;
}

/* ---------- sesi login ----------
 * Sesi disimpan di dalam cookie bertanda tangan (HMAC), bukan di memori server.
 * Jadi tetap sah setelah server restart / berpindah instance (Vercel, dsb.)
 * dan berlaku selama SESSION_MS. Wajib set env SESSION_SECRET (acak, panjang).
 */
let SECRET = process.env.SESSION_SECRET;
if (!SECRET) {
  console.error('PERINGATAN: SESSION_SECRET belum di-set. Sesi akan hilang tiap server restart / ganti instance.');
  SECRET = crypto.randomBytes(32).toString('hex');
}
const b64u = (b) => Buffer.from(b).toString('base64url');
function accVer(acc) {
  // berubah saat password diganti / direset -> sesi lama otomatis tidak berlaku
  return crypto.createHash('sha256').update(String(acc && acc.hash || '') + '|' + String(acc && acc.salt || '')).digest('hex').slice(0, 12);
}
function signToken(no, acc) {
  const body = b64u(JSON.stringify({ no: no, exp: Date.now() + SESSION_MS, v: accVer(acc) }));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + sig;
}
function dropSessions() { /* tidak perlu: tanda tangan memuat versi password */ }
function cookies(req) {
  const o = {};
  String(req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return o;
}
async function getSession(req) {
  const t = cookies(req).gk_session;
  if (!t || t.indexOf('.') < 0) return null;
  const [body, sig] = t.split('.');
  const want = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (!sig || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  let s;
  try { s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch (e) { return null; }
  if (!s || !Number.isInteger(s.no) || s.exp < Date.now()) return null;
  const acc = await getDoc('akun/' + pad(s.no));
  if (!acc || accVer(acc) !== s.v) return null;
  const role = adminRolePolicy.roleFor(s.no, acc);
  return { token: t, no: s.no, admin: role !== 'student', mainAdmin: role === 'main_admin' };
}
async function isAdminNo(no) {
  const a = await getDoc('akun/' + pad(no));
  return adminRolePolicy.roleFor(no, a) !== 'student';
}
function setCookie(req, res, token, maxAgeSec) {
  const secure = process.env.COOKIE_SECURE === '1' ||
    (TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
  res.setHeader('Set-Cookie', 'gk_session=' + token + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAgeSec + (secure ? '; Secure' : ''));
}

/* ---------- password ---------- */
function pbk(pw, salt) {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(pw, salt, 120000, 32, 'sha256', (e, k) => (e ? reject(e) : resolve(k.toString('hex'))));
  });
}
function safeEq(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
async function checkPw(acc, pw) {
  if (acc.hash && acc.salt) return safeEq(await pbk(pw, acc.salt), acc.hash);
  return safeEq(pw, DEFAULT_PW);
}

/* ---------- pembatas ----------
 * Disimpan di Supabase (app_data, kunci "rl:..."), bukan di memori, karena di Vercel memori
 * dibuang tiap instance berganti sehingga pembatas biasa mudah dilewati.
 */
const HITS = new Map();
function take(key, max, windowMs) { // ringan, hanya di memori: untuk unggahan
  const now = Date.now();
  const a = (HITS.get(key) || []).filter((t) => now - t < windowMs);
  if (a.length >= max) { HITS.set(key, a); return false; }
  a.push(now);
  HITS.set(key, a);
  return true;
}
const RL = (k) => 'rl:' + k;
async function rlWait(keys) { // detik tersisa bila salah satu kunci sedang dikunci, selain itu 0
  const now = Date.now();
  const rows = await Promise.all(keys.map((k) => getDoc(RL(k))));
  let wait = 0;
  rows.forEach((r) => { if (r && r.until > now) wait = Math.max(wait, Math.ceil((r.until - now) / 1000)); });
  return wait;
}
async function rlFail(k, max, windowMs, lockMs) {
  const now = Date.now();
  let r = await getDoc(RL(k));
  if (!r || now - r.t > windowMs) r = { n: 0, t: now, until: 0 };
  r.n++;
  if (r.n >= max) r = { n: 0, t: now, until: now + lockMs };
  await setDoc(RL(k), r);
}
const LIMITS = {
  pair: [6, 15 * 60000, 10 * 60000],   // satu akun dari satu IP: 6 gagal / 15 menit -> kunci 10 menit
  acc: [40, 60 * 60000, 15 * 60000],   // satu akun dari mana saja: 40 gagal / jam -> kunci 15 menit
  ip: [40, 10 * 60000, 10 * 60000]     // satu IP ke akun mana saja: 40 gagal / 10 menit -> kunci 10 menit
};
function clientIp(req) {
  const h = req.headers;
  let f = '';
  if (process.env.VERCEL) f = String(h['x-vercel-forwarded-for'] || h['x-forwarded-for'] || '').split(',')[0].trim();
  else if (TRUST_PROXY) f = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  return f || req.socket.remoteAddress || 'x';
}
const ipKey = (req) => crypto.createHash('sha256').update(clientIp(req)).digest('hex').slice(0, 16); // IP tidak disimpan mentah
function loginKeys(req, no) { const ip = ipKey(req); return { pair: 'pair:' + pad(no) + ':' + ip, acc: 'acc:' + pad(no), ip: 'ip:' + ip }; }
async function recordFail(req, no) {
  const k = loginKeys(req, no);
  await Promise.all([rlFail(k.pair, ...LIMITS.pair), rlFail(k.acc, ...LIMITS.acc), rlFail(k.ip, ...LIMITS.ip)]);
}

/* ---------- tautan folder Google Drive Super License ---------- */
const SUPER_LICENSE_DRIVE_URL = process.env.SUPER_LICENSE_DRIVE_URL || '';
function publicConfig() {
  return { superLicenseDriveUrl: isDriveUrl(SUPER_LICENSE_DRIVE_URL) ? SUPER_LICENSE_DRIVE_URL : '' };
}

/* ---------- utilitas ---------- */
const SEG = /^[A-Za-z0-9_\-.~:@+]{1,200}$/;
function parsePath(raw, kind) {
  let p;
  try { p = raw.split('/').map(decodeURIComponent); } catch (e) { return null; }
  if (!p.length || p.length > 16) return null;
  if (p.some((s) => !SEG.test(s) || s === '.' || s === '..')) return null;
  if (kind === 'doc' && p.length % 2 !== 0) return null;
  if (kind === 'col' && p.length % 2 !== 1) return null;
  return p.join('/');
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function fail(res, code, errCode, message) { json(res, code, { code: errCode, message: message }); }

function zipCrc32(buf) {
  let c=0xffffffff;
  for(let i=0;i<buf.length;i++){c^=buf[i];for(let j=0;j<8;j++)c=(c>>>1)^(0xedb88320&-(c&1));}
  return(c^0xffffffff)>>>0;
}
function zipPack(entries) {
  const local=[],central=[];let offset=0;const now=new Date();
  const dosTime=(now.getHours()<<11)|(now.getMinutes()<<5)|Math.floor(now.getSeconds()/2);
  const dosDate=((Math.max(1980,now.getFullYear())-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  for(const entry of entries){
    const name=Buffer.from(entry.name,'utf8'),raw=Buffer.isBuffer(entry.data)?entry.data:Buffer.from(String(entry.data),'utf8');
    const compressed=require('zlib').deflateRawSync(raw),crc=zipCrc32(raw),lh=Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(0x0800,6);lh.writeUInt16LE(8,8);
    lh.writeUInt16LE(dosTime,10);lh.writeUInt16LE(dosDate,12);lh.writeUInt32LE(crc,14);lh.writeUInt32LE(compressed.length,18);
    lh.writeUInt32LE(raw.length,22);lh.writeUInt16LE(name.length,26);lh.writeUInt16LE(0,28);
    local.push(lh,name,compressed);
    const ch=Buffer.alloc(46);ch.writeUInt32LE(0x02014b50,0);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);
    ch.writeUInt16LE(0x0800,8);ch.writeUInt16LE(8,10);ch.writeUInt16LE(dosTime,12);ch.writeUInt16LE(dosDate,14);
    ch.writeUInt32LE(crc,16);ch.writeUInt32LE(compressed.length,20);ch.writeUInt32LE(raw.length,24);
    ch.writeUInt16LE(name.length,28);ch.writeUInt16LE(0,30);ch.writeUInt16LE(0,32);ch.writeUInt16LE(0,34);
    ch.writeUInt16LE(0,36);ch.writeUInt32LE(0,38);ch.writeUInt32LE(offset,42);central.push(ch,name);
    offset+=lh.length+name.length+compressed.length;
  }
  const cbuf=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);
  end.writeUInt16LE(0,4);end.writeUInt16LE(0,6);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(cbuf.length,12);end.writeUInt32LE(offset,16);end.writeUInt16LE(0,20);
  return Buffer.concat([...local,cbuf,end]);
}
function xmlEscape(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
function makrabXlsx(rows){
  const headers=['No. Absen','Nama Mahasiswa','Tanggal Pengumpulan','Dokumentasi'];
  const cells=(values,n)=>values.map((v,i)=>'<c r="'+String.fromCharCode(65+i)+n+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(v)+'</t></is></c>').join('');
  let sheetRows='<row r="1">'+cells(headers,1)+'</row>',rels=[],hyperlinks=[];
  rows.forEach((row,i)=>{
    const n=i+2;sheetRows+='<row r="'+n+'">'+cells([String(row.no),row.name,row.date,row.filename||'Berkas tidak tersedia'],n)+'</row>';
    if(row.filename){const id='rId'+(rels.length+1);rels.push('<Relationship Id="'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="../../Dokumentasi/'+encodeURIComponent(row.filename)+'" TargetMode="External"/>');hyperlinks.push('<hyperlink ref="D'+n+'" r:id="'+id+'"/>');}
  });
  const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="2" width="30" customWidth="1"/><col min="3" max="3" width="25" customWidth="1"/><col min="4" max="4" width="48" customWidth="1"/></cols><sheetData>'+sheetRows+'</sheetData>'+(hyperlinks.length?'<hyperlinks>'+hyperlinks.join('')+'</hyperlinks>':'')+'</worksheet>';
  return zipPack([
    {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'},
    {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
    {name:'xl/workbook.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Rekapitulasi Makrab" sheetId="1" r:id="rId1"/></sheets></workbook>'},
    {name:'xl/_rels/workbook.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'},
    {name:'xl/worksheets/sheet1.xml',data:sheet},
    {name:'xl/worksheets/_rels/sheet1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rels.join('')+'</Relationships>'}
  ]);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, res, limit) {
  try {
    const buf = await readBody(req, Number(limit) || MAX_JSON);
    const v = JSON.parse(buf.toString('utf8') || '{}');
    if (!isObj(v)) { fail(res, 400, 'invalid_argument', 'Isi harus berupa objek JSON.'); return null; }
    return v;
  } catch (e) {
    fail(res, e.message === 'too_large' ? 413 : 400, e.message === 'too_large' ? 'resource_exhausted' : 'invalid_argument', 'Data tidak valid atau terlalu besar.');
    return null;
  }
}
const clients = new Set();
function broadcast(p) {
  const msg = 'data: ' + JSON.stringify({ p: p }) + '\n\n';
  clients.forEach((res) => { try { res.write(msg); } catch (e) { clients.delete(res); } });
}

async function purgeTask(p, d) {
  if (!AUTO_DELETE) return;
  try {
    for (const sb of Object.values(isObj(d.subs) ? d.subs : {})) {
      const fid = sb && sb.berkas && sb.berkas.id;
      if (fid && /^[0-9a-f]{32}$/.test(fid)) {
        if (storage) { try { await storage.remove([fid]); } catch (e) { /* sudah tidak ada */ } }
        await deleteDoc('upl:' + fid);
      }
    }
    await deleteDoc(p);
  } catch (e) { console.error(e); }
}
async function dropExpired(rows) {
  // Tugas kedaluwarsa tetap menjadi arsip; jangan hapus data atau hasil pengumpulan.
  return rows;
}

/* ---------- unggahan ---------- */
const UPL = (id) => 'upl:' + id;
async function putMedia(id, dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+\/=]+)$/.exec(dataUrl);
  if (!m) throw new Error('gambar tidak valid');
  const { error } = await mediaStore.upload(id, Buffer.from(m[2], 'base64'), { contentType: m[1], upsert: true, cacheControl: '31536000' });
  if (error) throw error;
  const { data } = mediaStore.getPublicUrl(id);
  return data.publicUrl + '?v=' + Date.now(); // ?v= memaksa browser mengambil foto baru saat diganti
}
async function readMeta(id) {
  if (!/^[0-9a-f]{32}$/.test(String(id || ''))) return null;
  return await getDoc(UPL(id));
}
async function cleanFile(f, sess, expectedBucket) {
  if (f === null || f === undefined) return null;
  if (!isObj(f) || !/^[0-9a-f]{32}$/.test(f.id || '')) return undefined;
  const meta = await readMeta(f.id);
  if (!meta) return undefined;
  if (!sess.admin && meta.owner !== sess.no) return undefined;
  if (expectedBucket && bucketFor(meta) !== expectedBucket) return undefined;
  return { id: f.id, name: String(f.name || 'berkas').slice(0, 80), type: meta.type, bucket: bucketFor(meta) };
}

/* ---------- siapa melihat apa ---------- */
function pick(o, keys) {
  const r = {};
  if (!isObj(o)) return r;
  keys.forEach((k) => { if (o[k] !== undefined) r[k] = o[k]; });
  return r;
}
async function view(p, data, sess, context) {
  const parts = p.split('/'), root = parts[0];
  const me = sess ? String(sess.no) : null;
  const admin = !!(sess && sess.admin);
  if (root === 'students' || root === 'courses' || root === 'constructors' || root === 'media' || root === 'pengumuman' || root === 'classArchive') return data;
  if (root === 'presence') return sess ? { no: Number(data.no), lastSeen: Number(data.lastSeen) || 0, lastOnline: Number(data.lastOnline) || 0 } : null;
  if (root === 'greetings') {
    if (!sess || Number(data.senderNo) === Number(sess.no) || Date.now() - Number(data.createdAt || 0) > 120000) return null;
    return pick(data, ['senderNo', 'senderName', 'createdAt']);
  }
  if (root === 'birthdayGreetings') {
    if (!sess || Number(data.toNo) !== Number(sess.no) || Date.now() - Number(data.createdAt || 0) > 86400000) return null;
    return pick(data, ['toNo', 'senderNo', 'senderName', 'message', 'createdAt']);
  }
  if (root === 'greetingCooldown') return sess && parts.length === 2 && parts[1] === pad(sess.no) ? pick(data, ['at']) : null;
  if (root === 'paddockClub') {
    const out = Object.assign({}, data), poster = isObj(data.poster) ? data.poster : null;
    if (poster && /^[0-9a-f]{32}$/.test(poster.id || '')) {
      const meta = await readMeta(poster.id), bucket = bucketFor(meta), target = storeFor(bucket);
      if (meta && bucket === UPLOAD_BUCKET && target && /^image\/(jpeg|png|webp)$/.test(meta.type || '')) {
        let cached = publicPosterUrlCache.get(poster.id);
        if (!cached || cached.expiresAt <= Date.now() + 60000) {
          const signed = await target.createSignedUrl(poster.id, 3600);
          cached = !signed.error && signed.data ? { url: signed.data.signedUrl, expiresAt: Date.now() + 3500000 } : null;
          if (cached) publicPosterUrlCache.set(poster.id, cached);
          else publicPosterUrlCache.delete(poster.id);
        }
        out.poster = cached ? Object.assign({}, poster, { url: cached.url }) : null;
      } else out.poster = null;
    } else out.poster = null;
    return out;
  }
  if (root === 'course_updates') {
    if (!sess) return null;
    if (admin) return data;
    const out = Object.assign({}, data, { task_submissions: {}, task_group_submissions: {} });
    const me = String(sess.no);
    if (isObj(data.task_submissions) && data.task_submissions[me]) out.task_submissions[me] = data.task_submissions[me];
    if (data.task_mode === 'group') {
      const groups = context && Array.isArray(context.constructors) ? context.constructors : await listCol('constructors');
      const own = groups.find((row) => {
        const g = row.data || {};
        return g.courseCode === data.course_code && ((Array.isArray(g.members) && g.members.map(Number).includes(sess.no)) || Number(g.principal) === Number(sess.no));
      });
      if (own) {
        const gid = own.key.slice('constructors/'.length), sub = isObj(data.task_group_submissions) ? data.task_group_submissions[gid] : null;
        if (sub && typeof sub.at === 'number') out.task_group_submissions[gid] = Number((own.data || {}).principal) === Number(sess.no) ? sub : { at: sub.at };
      }
    }
    return out;
  }
  if (root === 'drives') return sess ? data : null; // folder Drive: hanya untuk yang sudah masuk
  if (root === 'platform') return sess ? data : null; // link absen platform: hanya untuk yang sudah masuk
  if (root === 'akun') {
    const out = { no: data.no, admin: adminRolePolicy.roleFor(data.no, data) !== 'student' };
    // NIM, tanggal lahir, dan WhatsApp dapat dilihat mahasiswa yang sudah login.
    if (sess) { out.nim = data.nim; out.tanggalLahir = data.tanggalLahir || ''; out.whatsapp = data.whatsapp || ''; }
    out.teamPrincipal = data.teamPrincipal || null;
    if (admin) { out.resetReq = data.resetReq || null; out.hash = !!data.hash; }
    else if (sess && sess.no === data.no) { out.hash = !!data.hash; }
    return out;
  }
  if (root === 'sessions') {
    const present = isObj(data.present) ? data.present : {};
    const rec = Object.keys(present).some((k) => !!present[k]);
    if (admin) return Object.assign({}, data, { rec: rec });
    const out = { k: data.k, n: data.n, activity_mode: data.activity_mode || null, tanggal: data.tanggal || '', tanggalAkhir: data.tanggalAkhir || '', topik: data.topik || '', rec: rec, closed: data.closed === true, present: {}, bukti: {} };
    if (me) {
      if (present[me]) out.present[me] = present[me];
      if (isObj(data.bukti) && data.bukti[me]) out.bukti[me] = data.bukti[me];
    }
    return out;
  }
  if (root === 'tugas') {
    if (admin) return data;
    const out = Object.assign({}, data, { subs: {}, groupSubs: {} });
    if (me && isObj(data.subs) && data.subs[me]) out.subs[me] = data.subs[me];
    if (sess && data.mode === 'group') {
      const groups = context && Array.isArray(context.constructors) ? context.constructors : await listCol('constructors');
      const own = groups.find((row) => {
        const g = row.data || {};
        return g.courseCode === data.k && ((Array.isArray(g.members) && g.members.map(Number).includes(sess.no)) || Number(g.principal) === Number(sess.no));
      });
      if (own) {
        const gid = own.key.slice('constructors/'.length), sub = isObj(data.groupSubs) ? data.groupSubs[gid] : null;
        if (sub && typeof sub.at === 'number') {
          out.groupSubs[gid] = Number((own.data || {}).principal) === Number(sess.no) ? sub : { at: sub.at };
        }
      }
    }
    return out;
  }
  if (root === 'berkas') {
    if (admin || (sess && data.no === sess.no)) return data;
    return null;
  }
  return null;
}

/* ---------- siapa boleh mengubah apa ---------- */
const ERR_FORBID = { err: [403, 'invalid_argument', 'Anda tidak punya izin untuk perubahan ini.'] };
const ERR_NEED = { err: [401, 'unauthenticated', 'Masuk dulu untuk melanjutkan.'] };
const ERR_BAD = (m) => ({ err: [400, 'invalid_argument', m || 'Data tidak valid.'] });
const ERR_MISSING = { err: [404, 'invalid_argument', 'Dokumen belum ada.'] };
const onlyKeys = (o, keys) => Object.keys(o).every((k) => keys.indexOf(k) >= 0);

function cleanAnn(b, base) {
  const judul = String(b.judul === undefined && base ? base.judul : b.judul || '').trim();
  if (!judul || judul.length > 120) return null;
  const isi = String(b.isi === undefined && base ? base.isi : b.isi || '').trim();
  if (isi.length > 1000) return null;
  const k = String(b.k === undefined && base ? base.k : b.k || '');
  return { judul: judul, isi: isi, k: k, at: base && base.at ? base.at : Date.now() };
}

async function decide(method, p, body, sess, existing) {
  const parts = p.split('/'), root = parts[0], id = parts[1];
  const admin = !!(sess && sess.admin);

  if (root === 'akun') {
    if (parts.length !== 2 || !/^(0[1-9]|[12]\d|3[0-2])$/.test(id)) return ERR_FORBID;
    if (method === 'PATCH' && existing && onlyKeys(body, ['resetReq']) && typeof body.resetReq === 'number') {
      return { data: Object.assign({}, existing, { resetReq: Date.now() }) };
    }
    if (!sess) return ERR_NEED;
    if (method === 'PATCH' && existing && sess.no === Number(id) && onlyKeys(body, ['tanggalLahir','whatsapp'])) {
      const tanggalLahir = String(body.tanggalLahir || '').trim();
      const whatsapp = String(body.whatsapp || '').trim();
      const parsedBirthDate = new Date(tanggalLahir + 'T00:00:00Z');
      if (tanggalLahir && (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalLahir) || !Number.isFinite(parsedBirthDate.getTime()) || parsedBirthDate.toISOString().slice(0,10) !== tanggalLahir || tanggalLahir > new Date().toISOString().slice(0,10))) return ERR_BAD('Tanggal lahir tidak valid.');
      if (whatsapp && !/^\+?[0-9]{8,16}$/.test(whatsapp)) return ERR_BAD('Nomor WhatsApp harus berisi 8–16 digit, boleh diawali +.');
      return { data: Object.assign({}, existing, { tanggalLahir: tanggalLahir, whatsapp: whatsapp }) };
    }
    if (!admin || method === 'DELETE' || method === 'POST') return ERR_FORBID;
    if (method === 'PATCH' && !existing) return ERR_MISSING;
    const changesAdminRole = Object.prototype.hasOwnProperty.call(body, 'admin');
    if (Number(id) === MAIN_ADMIN_NO && changesAdminRole) return ERR_FORBID;
    if (changesAdminRole && !adminRolePolicy.canChangeAdminRole(sess.no, Number(id))) return ERR_FORBID;
    const base = existing ? clone(existing) : { no: Number(id), nim: '', admin: false, hash: null, salt: null, resetReq: null };
    if (Number(id) === MAIN_ADMIN_NO) base.admin = true;
    let reset = false;
    for (const k of Object.keys(body)) {
      const v = body[k];
      if (k === 'nim' && isStr(v, 20)) base.nim = v;
      else if (k === 'admin' && typeof v === 'boolean' && adminRolePolicy.canChangeAdminRole(sess.no, Number(id))) base.admin = v;
      else if (k === 'teamPrincipal' && (v === null || (typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v)))) {
        if (v !== null && !(await getDoc('constructors/' + v))) return ERR_BAD('Kelompok untuk Team Principal tidak ditemukan.');
        if (v !== null) {
          for (let n=1;n<=32;n++) {
            if (n===Number(id)) continue;
            const other=await getDoc('akun/'+pad(n));
            if (other&&other.teamPrincipal===v) return ERR_BAD('Kelompok ini sudah memiliki Team Principal. Cabut role sebelumnya terlebih dahulu.');
          }
        }
        base.teamPrincipal = v;
      }
      else if (k === 'resetReq' && (v === null || typeof v === 'number')) base.resetReq = v;
      else if ((k === 'hash' || k === 'salt') && v === null) { base.hash = null; base.salt = null; reset = true; }
      else if (k === 'no') continue;
      else return ERR_BAD('Bidang akun tidak dikenal.');
    }
    return { data: base, resetNo: reset ? Number(id) : null };
  }

  if (root === 'presence') {
    if (!sess) return ERR_NEED;
    const match = /^(0[1-9]|[12]\d|3[0-2])-([a-f0-9]{32})$/.exec(id || '');
    if (parts.length !== 2 || !match || Number(match[1]) !== Number(sess.no)) return ERR_FORBID;
    if (method !== 'PUT' || !onlyKeys(body, ['no', 'lastSeen', 'sessionId']) || Number(body.no) !== Number(sess.no) || body.sessionId !== match[2] || !Number.isFinite(Number(body.lastSeen)) || Number(body.lastSeen) < 0) return ERR_BAD('Status aktif tidak valid.');
    const now = Date.now();
    const lastSeen = Number(body.lastSeen) === 0 ? 0 : now;
    return { data: { no: Number(sess.no), lastSeen: lastSeen, lastOnline: now, sessionId: match[2] } };
  }

  if (!sess) return ERR_NEED;

  if (root === 'greetings') {
    if (parts.length !== 2 || method !== 'POST' || !onlyKeys(body, [])) return ERR_FORBID;
    const now = Date.now(), cooldownPath = 'greetingCooldown/' + pad(sess.no), previous = await getDoc(cooldownPath);
    const remaining = GREETING_COOLDOWN_MS - (now - Number(previous && previous.at || 0));
    if (remaining > 0 || !take('greeting:' + sess.no, 1, GREETING_COOLDOWN_MS)) {
      const seconds = Math.max(1, Math.ceil(Math.max(remaining, 1000) / 1000));
      return { err: [429, 'rate_limited', 'Tunggu ' + seconds + ' detik sebelum mengirim sapaan lagi.'] };
    }
    const activeRows = await listCol('presence');
    const hasOnlineFriend = activeRows.some(row => { const p = row.data || {}; return Number(p.no) !== Number(sess.no) && Number(p.lastSeen) > 0 && now - Number(p.lastSeen) < 90000; });
    if (!hasOnlineFriend) return ERR_BAD('Tidak ada teman yang sedang online saat ini.');
    const student = await getDoc('students/' + pad(sess.no));
    const senderName = [student && student.depan, student && student.belakang].filter(Boolean).join(' ').trim().slice(0, 80) || ('Mahasiswa ' + sess.no);
    await setDoc(cooldownPath, { at: now });
    return { data: { senderNo: Number(sess.no), senderName: senderName, createdAt: now } };
  }
  if (root === 'birthdayGreetings') {
    if (parts.length !== 2 || method !== 'POST' || !onlyKeys(body, ['toNo','message'])) return ERR_FORBID;
    const toNo=Number(body.toNo),now=Date.now(),message=String(body.message||'').trim();
    if(!message||message.length>500)return ERR_BAD('Pesan ucapan wajib diisi dan maksimal 500 karakter.');
    if(!Number.isInteger(toNo)||toNo<1||toNo>32||toNo===Number(sess.no))return ERR_BAD('Penerima ucapan tidak valid.');
    const account=await getDoc('akun/'+pad(toNo)),dob=String(account&&account.tanggalLahir||'');
    const localParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const localDate=localParts.reduce((o,p)=>(o[p.type]=p.value,o),{});
    const todayKey=localDate.year+'-'+localDate.month+'-'+localDate.day;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dob)||dob.slice(5)!==todayKey.slice(5))return ERR_BAD('Mahasiswa ini tidak tercatat berulang tahun hari ini.');
    const cooldownPath='birthdayGreetingCooldown/'+pad(sess.no)+'-'+pad(toNo)+'-'+todayKey.replace(/-/g,'');
    if(await getDoc(cooldownPath))return ERR_BAD('Kamu sudah mengirim ucapan untuk mahasiswa ini hari ini.');
    const student=await getDoc('students/'+pad(sess.no));
    const senderName=[student&&student.depan,student&&student.belakang].filter(Boolean).join(' ').trim().slice(0,80)||('Mahasiswa '+sess.no);
    await setDoc(cooldownPath,{at:now});
    return {data:{toNo:toNo,senderNo:Number(sess.no),senderName:senderName,message:message,createdAt:now}};
  }

  if (root === 'course_updates') {
    if (!admin || parts.length !== 2) return ERR_FORBID;
    if (method === 'DELETE') return { del: true };
    if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH') return ERR_FORBID;
    const k = String(body.course_code || '').trim(), meeting = Number(body.meeting_number);
    const attendance = String(body.attendance_url || '').trim(), taskTitle = String(body.task_title || '').trim();
    const taskUrl = String(body.task_url || '').trim(), submission = String(body.submission_url || '').trim(), deadline = String(body.deadline || '').trim();
    if (!/^[A-Za-z0-9]{2,8}$/.test(k) || !Number.isInteger(meeting) || meeting < 1 || meeting > PERT) return ERR_BAD('Pilih mata kuliah dan pertemuan 1 sampai ' + PERT + '.');
    if ([attendance, taskUrl, submission].some(u => u && (!/^https:\/\//i.test(u) || !isHttpUrl(u)))) return ERR_BAD('Semua tautan harus menggunakan HTTPS.');
    if (taskTitle.length > 120 || (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline))) return ERR_BAD('Judul tugas atau tenggat tidak valid.');
    if (!(await getDoc('courses/' + k))) return ERR_BAD('Mata kuliah tidak ditemukan.');
    const now = Date.now(), mode = body.task_mode === 'group' ? 'group' : 'individual';
    const activityMode = body.task_activity_mode === 'online' ? 'online' : body.task_activity_mode === 'tatap_muka' ? 'tatap_muka' : '';
    const description = String(body.task_description || '').slice(0, 1000);
    if (body.task_attachments !== undefined && !Array.isArray(body.task_attachments)) return ERR_BAD('Daftar foto tugas tidak valid.');
    const rawAttachments = body.task_attachments === undefined
      ? (existing && Array.isArray(existing.task_attachments) ? existing.task_attachments : [])
      : body.task_attachments;
    if (rawAttachments.length > 10) return ERR_BAD('Maksimal 10 foto tugas.');
    const attachments = [];
    for (const item of rawAttachments) {
      const file = await cleanFile(item, sess, MEDIA_BUCKET);
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type || '')) return ERR_BAD('Foto tugas tidak cocok dengan akun atau formatnya. Unggah ulang foto JPG, PNG, atau WebP.');
      attachments.push(file);
    }
    const hasTask = !!(taskTitle || taskUrl || description || attachments.length);
    if (hasTask && !taskUrl && !description && !attachments.length) return ERR_BAD('Tambahkan tautan, petunjuk, atau foto tugas.');
    const finalTaskTitle = hasTask ? (taskTitle || ('Tugas pertemuan ' + meeting)) : null;
    const taskSubmissions = hasTask && existing && isObj(existing.task_submissions) ? Object.assign({}, existing.task_submissions) : {};
    if (hasTask && activityMode) {
      const meta = Object.assign({}, isObj(taskSubmissions.__meta) ? taskSubmissions.__meta : {});
      meta.activity_mode = activityMode;
      taskSubmissions.__meta = meta;
    }
    return { data: { course_code:k, meeting_number:meeting, attendance_url:attendance,
      task_title:finalTaskTitle, task_url:hasTask ? taskUrl : null,
      submission_url:submission, deadline:hasTask ? (deadline || null) : null,
      task_id:hasTask ? (existing && existing.task_id || id) : null,
      task_mode:hasTask ? mode : 'individual', task_description:hasTask ? description : '',
      task_attachments:hasTask ? attachments : [],
      task_submissions:taskSubmissions,
      task_group_submissions:hasTask && existing && isObj(existing.task_group_submissions) ? existing.task_group_submissions : {},
      task_created_at:hasTask ? (existing && existing.task_created_at || now) : null,
      created_at:existing && existing.created_at || new Date(now).toISOString(), updated_at:new Date(now).toISOString() } };
  }

  if (root === 'students' || root === 'courses' || root === 'pengumuman') {
    if (!admin || parts.length !== 2) return ERR_FORBID;
    if (method === 'DELETE') return { del: true };
    if (root === 'pengumuman') {
      if (method === 'PATCH' && !existing) return ERR_MISSING;
      const a = cleanAnn(method === 'PATCH' ? Object.assign({}, existing, body) : body, existing);
      return a ? { data: a } : ERR_BAD('Judul wajib diisi dan isi maksimal 1000 karakter.');
    }
    if (method === 'PATCH') {
      if (!existing) return ERR_MISSING;
      return { data: Object.assign(clone(existing), body) };
    }
    return { data: body };
  }

  if (root === 'drives') {
    if (!admin || parts.length !== 2 || !/^[A-Za-z0-9_]{1,20}$/.test(id)) return ERR_FORBID;
    if (method === 'DELETE') return { del: true };
    if (method !== 'PUT' && method !== 'PATCH') return ERR_FORBID;
    if (!isObj(body) || !onlyKeys(body, ['url']) || !isStr(body.url, 500) || !isDriveUrl(body.url)) return ERR_BAD('Tautan folder harus dari Google Drive (drive.google.com atau docs.google.com).');
    return { data: { url: body.url.trim() } };
  }

  /* Mata kuliah bertipe platform: link khusus tempat absen diisi (web lain, misalnya LMS kampus). Hanya admin yang mengubah. */
  if (root === 'platform') {
    if (!admin || parts.length !== 2 || !/^[A-Za-z0-9_]{1,20}$/.test(id)) return ERR_FORBID;
    if (method === 'DELETE') return { del: true };
    if (method !== 'PUT' && method !== 'PATCH') return ERR_FORBID;
    if (isObj(body) && onlyKeys(body, ['url']) && isStr(body.url, 500) && /^https:\/\//i.test(body.url.trim()) && isHttpUrl(body.url)) return { data: { url: body.url.trim() } };
    if (!isObj(body) || !onlyKeys(body, ['links', 'meeting_number', 'url', 'enabled', 'updatedAt']) || !isObj(body.links)) return ERR_BAD('Data link absensi pertemuan tidak valid.');
    if (body.enabled !== undefined && typeof body.enabled !== 'boolean') return ERR_BAD('Status tautan absensi tidak valid.');
    if (body.updatedAt !== undefined && (!Number.isFinite(body.updatedAt) || body.updatedAt < 0)) return ERR_BAD('Waktu pembaruan tautan absensi tidak valid.');
    const links = {};
    for (const meeting of Object.keys(body.links)) {
      const url = body.links[meeting];
      if (!/^(?:[1-9]|[12][0-9]|3[0-2])$/.test(meeting) || !isStr(url, 500) || !/^https:\/\//i.test(url.trim()) || !isHttpUrl(url)) return ERR_BAD('Setiap link absensi harus menggunakan HTTPS dan nomor pertemuan yang valid.');
      links[meeting] = url.trim();
    }
    const meetingNumber = Number(body.meeting_number);
    if (!Number.isInteger(meetingNumber) || meetingNumber < 1 || meetingNumber > 32 || !links[meetingNumber]) return ERR_BAD('Pilih pertemuan yang memiliki link absensi.');
    return { data: { links: links, meeting_number: meetingNumber, url: links[meetingNumber], enabled: body.enabled === undefined ? true : body.enabled, updatedAt: body.updatedAt === undefined ? Date.now() : body.updatedAt } };
  }

  if (root === 'media') {
    if (parts.length !== 2 || !/^[A-Za-z0-9_]{1,40}$/.test(id)) return ERR_FORBID;
    const m = /^s(\d\d)$/.exec(id);
    const own = m && Number(m[1]) === sess.no;
    const archiveKey = /^archive_[A-Za-z0-9]{6,24}$/.test(id);
    const canArchive = archiveKey;
    if (!admin && !own && !canArchive) return ERR_FORBID;
    if (method === 'DELETE') {
      if (archiveKey && !admin) return ERR_FORBID;
      return { del: true };
    }
    if (method !== 'PUT') return ERR_FORBID;
    if (archiveKey && isObj(body) && onlyKeys(body, ['url']) && isStr(body.url, 500)) {
      let parsed;
      try { parsed = new URL(body.url.trim()); } catch (e) { return ERR_BAD('Tautan foto arsip tidak valid.'); }
      const prefix = '/storage/v1/object/public/' + MEDIA_BUCKET + '/';
      const uploadedId = parsed.pathname.startsWith(prefix) ? parsed.pathname.slice(prefix.length) : '';
      if (parsed.protocol !== 'https:' || parsed.origin !== SUPA_ORIGIN || parsed.username || parsed.password ||
          !/^[0-9a-f]{32}$/.test(uploadedId) || parsed.pathname !== prefix + uploadedId ||
          (parsed.search && !/^\?v=\d+$/.test(parsed.search)) || parsed.hash) return ERR_BAD('Foto harus berasal dari unggahan Class Archive yang sah.');
      const meta = await readMeta(uploadedId);
      if (!meta || meta.bucket !== MEDIA_BUCKET || (!admin && meta.owner !== sess.no)) return ERR_BAD('Unggahan foto tidak cocok dengan akun ini.');
      return { data: { data: parsed.toString() } };
    }
    if (!isObj(body) || !onlyKeys(body, ['data']) || !isStr(body.data, 260000) || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/=]+$/.test(body.data)) return ERR_BAD('Gambar tidak valid.');
    return { upload: { id: id, dataUrl: body.data } };
  }
  if (root === 'sessions') {
    if (parts.length !== 2) return ERR_FORBID;
    const identity = activityModel.parseAttendanceSessionKey(id);
    if (!identity || identity.meetingNumber > PERT) return ERR_FORBID;
    const requestedMode = body && body.activity_mode;
    if (requestedMode !== undefined && !['online', 'tatap_muka'].includes(requestedMode)) return ERR_BAD('Jenis aktivitas absensi tidak valid.');
    if (identity.activityMode && requestedMode && identity.activityMode !== requestedMode) return ERR_BAD('Jenis aktivitas tidak cocok dengan identitas sesi.');
    const activityMode = identity.activityMode || requestedMode || (existing && existing.activity_mode) || '';
    if (method === 'DELETE') return admin ? { del: true } : ERR_FORBID;
    if (method === 'POST') return ERR_FORBID;
    if (admin) {
      if (method === 'PATCH') {
        if (!existing) return ERR_MISSING;
        const b = Object.assign(clone(existing), pick(body, ['tanggal', 'tanggalAkhir', 'topik']));
        if (typeof body.closed === 'boolean') b.closed = body.closed;
        if (isObj(body.present)) b.present = Object.assign({}, b.present, body.present);
        if (isObj(body.bukti)) b.bukti = Object.assign({}, b.bukti, body.bukti);
        if (Object.keys(isObj(b.present)?b.present:{}).some((no)=>b.present[no]==='K'&&!(b.bukti&&b.bukti[no]&&b.bukti[no].id))) return ERR_BAD('Kelas Berjalan memerlukan file bukti mahasiswa tersebut.');
        return { data: b };
      }
      const created = { k: identity.courseCode, n: identity.meetingNumber, tanggal: String(body.tanggal || ''), topik: String(body.topik || '').slice(0, 120), present: isObj(body.present) ? body.present : {}, bukti: isObj(body.bukti) ? body.bukti : {}, closed: body.closed === true };
        if (activityMode) created.activity_mode = activityMode;
      if (Object.keys(created.present).some((no)=>created.present[no]==='K'&&!(created.bukti[no]&&created.bukti[no].id))) return ERR_BAD('Kelas Berjalan memerlukan file bukti mahasiswa tersebut.');
      return { data: created };
    }
    const me = String(sess.no);
    if (method === 'PUT' && existing) return ERR_FORBID;
    if (method === 'PATCH' && !existing) return ERR_MISSING;
    if (existing && existing.closed) return ERR_FORBID;
    if (!onlyKeys(body, method === 'PUT' ? ['k', 'n', 'tanggal', 'topik', 'present', 'bukti', 'activity_mode'] : ['present', 'bukti'])) return ERR_FORBID;
    const out = existing ? clone(existing) : { k: identity.courseCode, n: identity.meetingNumber, tanggal: '', topik: '', present: {}, bukti: {} };
    if (activityMode) out.activity_mode = activityMode;
    if (!isObj(out.present)) out.present = {};
    if (!isObj(out.bukti)) out.bukti = {};
    if (body.present !== undefined) {
      if (!isObj(body.present) || !onlyKeys(body.present, [me])) return ERR_FORBID;
      const v = body.present[me];
      if (v !== undefined) {
        if (!(v === '' || v === 'H' || v === 'I' || v === 'S' || v === 'K')) return ERR_BAD('Status absen tidak valid.');
        out.present[me] = v;
      }
    }
    if (body.bukti !== undefined) {
      if (!isObj(body.bukti) || !onlyKeys(body.bukti, [me])) return ERR_FORBID;
      if (body.bukti[me] !== undefined) {
        const f = await cleanFile(body.bukti[me], sess, ATTENDANCE_BUCKET);
        if (f === undefined) return ERR_BAD('Berkas bukti tidak valid.');
        out.bukti[me] = f;
      }
    }
    if (out.present[me] === 'K' && !(out.bukti[me] && /^[0-9a-f]{32}$/.test(out.bukti[me].id || ''))) return ERR_BAD('Lampirkan file bukti terlebih dahulu untuk memilih Kelas Berjalan.');
    return { data: out };
  }

  if (root === 'tugas') {
    if (parts.length !== 2) return ERR_FORBID;
    if (method === 'DELETE') return admin ? { del: true } : ERR_FORBID;
    if (method === 'POST' || (method === 'PUT' && admin)) {
      if (!admin) return ERR_FORBID;
      const k = String(body.k || '').trim(), judul = String(body.judul || '').trim();
      if (!/^[A-Za-z0-9]{2,8}$/.test(k) || !judul || judul.length > 120) return ERR_BAD('Mata kuliah dan judul tugas wajib diisi.');
      if (!(await getDoc('courses/' + k))) return ERR_BAD('Mata kuliah tidak ditemukan.');
      const tenggat = String(body.tenggat || '');
      if (tenggat && !/^\d{4}-\d{2}-\d{2}$/.test(tenggat)) return ERR_BAD('Tenggat tidak valid.');
      const deskripsi = String(body.deskripsi || '').slice(0, 1000), link = String(body.link || '').trim();
      if (link && (link.length > 500 || !isHttpUrl(link))) return ERR_BAD('Tautan kerjakan harus diawali http:// atau https://.');
      const mode = body.mode === 'group' ? 'group' : 'individual';
      return { data: { k, judul, tenggat, deskripsi, link, mode,
        subs: existing && isObj(existing.subs) ? existing.subs : {},
        groupSubs: existing && isObj(existing.groupSubs) ? existing.groupSubs : {},
        dibuat: existing && existing.dibuat ? existing.dibuat : Date.now() } };
    }
    if (method === 'PATCH') {
      if (!existing) return ERR_MISSING;
      if (onlyKeys(body, ['closed']) && typeof body.closed === 'boolean') {
        if (!admin) return ERR_FORBID;
        const out = clone(existing); out.closed = body.closed; if (!isObj(out.subs)) out.subs = {};
        out.subs.__meta = Object.assign({}, out.subs.__meta || {}, { closed: body.closed });
        return { data: out };
      }
      if (onlyKeys(body, ['submission'])) {
        if (!admin || !isObj(body.submission)) return ERR_FORBID;
        const entries = Object.entries(body.submission);
        if (!entries.length || entries.length > N || entries.some(([rawNo, status]) => {
          const no = Number(rawNo);
          return !/^(?:[1-9]|[12]\\d|3[0-2])$/.test(rawNo) || !Number.isInteger(no) || no < 1 || no > N || !['submitted','missing'].includes(status);
        })) return ERR_BAD('Status pengumpulan tugas tidak valid.');
        const out = clone(existing); if (!isObj(out.subs)) out.subs = {};
        const at = Date.now();
        entries.forEach(([rawNo, status]) => {
          const key = String(Number(rawNo)), current = out.subs[key];
          if (status === 'submitted' && !current) out.subs[key] = { tautan: '', catatan: 'Dicatat oleh pengelola sebagai pengumpulan.', berkas: null, at: at, adminRecorded: true };
          else if (status === 'missing' && isObj(current) && current.adminRecorded === true) delete out.subs[key];
        });
        return { data: out };
      }
      if (onlyKeys(body, ['subs'])) {
        if (existing.closed || (dayDiffWib(existing.tenggat) !== null && dayDiffWib(existing.tenggat) < 0)) return ERR_BAD('Tugas sudah ditutup atau tenggat sudah lewat. Pengumpulan ditutup.');
        const me = String(sess.no);
        if (!isObj(body.subs) || !onlyKeys(body.subs, [me]) || !isObj(body.subs[me]) || existing.mode === 'group') return ERR_FORBID;
        const s = body.subs[me], tautan = String(s.tautan || '').trim().slice(0, 500);
        const berkas = await cleanFile(s.berkas, sess, UPLOAD_BUCKET), catatan = String(s.catatan || '').slice(0, 500);
        if (berkas === undefined) return ERR_BAD('Berkas tidak valid. Unggah ulang berkasnya.');
        if (tautan && !(/^https:\/\//i.test(tautan) && isHttpUrl(tautan))) return ERR_BAD('Tautan harus diawali https://');
        const platformConfirmation = s.platformConfirmation === true;
        if (platformConfirmation) {
          const platform = await getDoc('platform/' + existing.k);
          const onlineTask = !!(existing.link && isHttpUrl(existing.link));
          const platformTask = !!(platform && platform.enabled !== false);
          if (existing.mode === 'group' || (!onlineTask && !platformTask) || tautan || berkas) return ERR_FORBID;
        } else if (!tautan && !berkas) return ERR_BAD('Unggah berkas atau isi tautan tugas.');
        const out = clone(existing); if (!isObj(out.subs)) out.subs = {};
        out.subs[me] = { tautan, catatan, berkas, at: Date.now(), ...(platformConfirmation ? { platformConfirmation: true } : {}) }; return { data: out };
      }
      if (onlyKeys(body, ['groupSubs'])) {
        if (existing.mode !== 'group' || existing.closed || (dayDiffWib(existing.tenggat) !== null && dayDiffWib(existing.tenggat) < 0)) return ERR_FORBID;
        if (!isObj(body.groupSubs) || Object.keys(body.groupSubs).length !== 1) return ERR_FORBID;
        const gid = Object.keys(body.groupSubs)[0], s = body.groupSubs[gid];
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(gid) || !isObj(s)) return ERR_FORBID;
        const group = await getDoc('constructors/' + gid);
        if (!group || group.courseCode !== existing.k || Number(group.principal) !== Number(sess.no)) return ERR_FORBID;
        const tautan = String(s.tautan || '').trim().slice(0, 500), berkas = await cleanFile(s.berkas, sess, UPLOAD_BUCKET);
        const catatan = String(s.catatan || '').slice(0, 500);
        if (berkas === undefined) return ERR_BAD('Berkas tidak valid. Unggah ulang berkasnya.');
        if (tautan && !(/^https:\/\//i.test(tautan) && isHttpUrl(tautan))) return ERR_BAD('Tautan harus diawali https://');
        if (!tautan && !berkas) return ERR_BAD('Unggah berkas atau isi tautan tugas.');
        const out = clone(existing); if (!isObj(out.groupSubs)) out.groupSubs = {};
        out.groupSubs[gid] = { tautan, catatan, berkas, at: Date.now(), by: sess.no }; return { data: out };
      }
      if (!admin) return ERR_FORBID;
      const out = Object.assign(clone(existing), pick(body, ['judul', 'tenggat', 'deskripsi', 'link']));
      if (out.link !== undefined) { out.link = String(out.link || '').trim(); if (out.link && (out.link.length > 500 || !isHttpUrl(out.link))) return ERR_BAD('Tautan kerjakan harus diawali http:// atau https://.'); }
      return { data: out };
    }
    return ERR_FORBID;
  }

  if (root === 'constructors') {
    if (parts.length !== 2 || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return ERR_FORBID;
    if (method === 'DELETE') {
      if (!admin) return ERR_FORBID;
      if (Number(existing && existing.principal)) return ERR_BAD('Cabut role Team Principal sebelum menghapus kelompok.');
      return { del: true };
    }
    if (method === 'POST' || method === 'PUT') {
      if (!admin) return ERR_FORBID;
      const name=String(body.name||'').trim();
      const courseCode=String(body.courseCode||'');
      const members=Array.isArray(body.members)?body.members:[];
      if (!name || name.length>80 || !/^[A-Za-z0-9_-]{1,40}$/.test(courseCode) || !(await getDoc('courses/'+courseCode)) || members.length>32 || members.some(n=>!Number.isInteger(n)||n<1||n>32) || new Set(members).size!==members.length) return ERR_BAD('Nama Constructor, mata kuliah, atau daftar anggota tidak valid.');
      const others=await listCol('constructors');
      if(others.some(row=>{const g=row.data||{};return g.courseCode===courseCode&&((Array.isArray(g.members)&&g.members.some(n=>members.includes(Number(n))))||(members.includes(Number(g.principal))&&Number(g.principal)>0));}))return ERR_BAD('Mahasiswa sudah terdaftar di Constructor lain pada mata kuliah ini.');
      return { data:{courseCode:courseCode,name:name,members:members,principal:null,createdAt:existing&&existing.createdAt||Date.now()} };
    }
    if (method === 'PATCH') {
      if (!existing) return ERR_MISSING;
      if (!admin && Number(existing.principal)!==Number(sess.no) && !(Array.isArray(existing.members) && existing.members.map(Number).includes(Number(sess.no)))) return ERR_FORBID;
      if (!onlyKeys(body,['name','members','color','principal','courseCode'])) return ERR_FORBID;
      if (!admin && (body.principal!==undefined || body.courseCode!==undefined)) return ERR_FORBID;
      const name=String(body.name===undefined?existing.name||'':body.name).trim();
      const members=body.members===undefined?(Array.isArray(existing.members)?existing.members:[]):body.members;
      const colors=['red','blue','cyan','orange','yellow','green','purple','pink','silver','black'];
      const color=body.color===undefined?existing.color:body.color;
      const courseCode=body.courseCode===undefined?existing.courseCode:String(body.courseCode);
      const principal=body.principal===undefined?existing.principal:(body.principal===null?null:Number(body.principal));
      if (!name || name.length>80 || !Array.isArray(members) || members.length>32 || members.some(n=>!Number.isInteger(n)||n<1||n>32) || new Set(members).size!==members.length) return ERR_BAD('Nama kelompok atau daftar anggota tidak valid.');
      if (color!==undefined && !colors.includes(color)) return ERR_BAD('Pilihan warna Constructor tidak valid.');
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(String(courseCode||'')) || !(await getDoc('courses/'+courseCode))) return ERR_BAD('Mata kuliah Constructor tidak valid.');
      if (principal!==undefined && principal!==null && (!Number.isInteger(principal)||principal<1||principal>32)) return ERR_BAD('Team Principal tidak valid.');
      const others=await listCol('constructors');
      if(others.some(row=>{
        if(row.key==='constructors/'+id)return false;
        const g=row.data||{};
        if(g.courseCode!==courseCode)return false;
        const assigned=(Array.isArray(g.members)?g.members:[]).concat(Number(g.principal)||[]);
        const requested=members.concat(Number(principal)||[]);
        return assigned.some(n=>requested.includes(Number(n)));
      }))return ERR_BAD('Mahasiswa sudah terdaftar di Constructor lain pada mata kuliah ini.');
      return { data:Object.assign({},existing,{courseCode:courseCode,name:name,members:members,color:color,principal:principal,updatedAt:Date.now()}) };
    }
    return ERR_FORBID;
  }

  if (root === 'classArchive') {
    if (parts.length !== 2) return ERR_FORBID;
    if (method === 'DELETE') return admin ? { del: true } : ERR_FORBID;
    if (method === 'PATCH' && existing && onlyKeys(body, ['reaction'])) {
      const reaction = body.reaction, allowed = ['👍','❤️','😂','🔥'];
      if (reaction !== null && allowed.indexOf(reaction) < 0) return ERR_BAD('Reaction tidak valid.');
      const reactions = Object.assign({}, isObj(existing.reactions) ? existing.reactions : {}), key = String(sess.no);
      if (reaction === null) delete reactions[key]; else reactions[key] = reaction;
      return { data: Object.assign({}, existing, { reactions: reactions }) };
    }
    if (method === 'PATCH' && existing && onlyKeys(body, ['comment'])) {
      const comment = String(body.comment || '').trim();
      if (!comment || comment.length > 280) return ERR_BAD('Komentar harus berisi 1–280 karakter.');
      const comments = Array.isArray(existing.comments) ? existing.comments.slice(-99) : [];
      comments.push({ no: sess.no, text: comment, at: Date.now() });
      return { data: Object.assign({}, existing, { comments: comments }) };
    }
    if (method !== 'POST') return ERR_FORBID;
    const judul = String(body.judul || '').trim();
    const caption = String(body.caption || '').trim();
    const photoKey = String(body.photoKey || '');
    if (!judul || judul.length > 100 || caption.length > 300 || !/^archive_[A-Za-z0-9]{6,24}$/.test(photoKey)) return ERR_BAD('Judul, keterangan, atau foto tidak valid.');
    const photo = await getDoc('media/' + photoKey);
    if (!photo || typeof photo.data !== 'string' || !photo.data.startsWith('https://')) return ERR_BAD('Foto arsip belum tersedia.');
    return { data: { judul: judul, caption: caption, photoKey: photoKey, no: sess.no, at: Date.now() } };
  }

  if (root === 'paddockClub') {
    if (parts.length !== 2) return ERR_FORBID;
    if (method === 'DELETE') return admin ? { del: true } : ERR_FORBID;
    if (method !== 'POST' || !admin) return ERR_FORBID;
    if (!isObj(body) || !onlyKeys(body, ['title', 'registrationType', 'registrationUrl', 'contactPerson', 'contactPersonName', 'price', 'poster', 'createdAt'])) return ERR_BAD('Data seminar tidak valid.');
    const title = String(body.title || '').trim(), type = String(body.registrationType || 'link'), registrationUrl = String(body.registrationUrl || '').trim(), contactPerson = String(body.contactPerson || '').trim(), contactPersonName = String(body.contactPersonName || '').trim(), price = String(body.price || '').trim();
    if (!title || title.length > 160 || !price || price.length > 40) return ERR_BAD('Judul dan harga seminar wajib diisi.');
    if (type === 'link' && (!/^https:\/\//i.test(registrationUrl) || !isHttpUrl(registrationUrl))) return ERR_BAD('Tautan pendaftaran seminar tidak valid.');
    if (type === 'contact' && (!/^\d{9,15}$/.test(contactPerson) || !contactPersonName || contactPersonName.length > 80)) return ERR_BAD('Nama dan nomor contact person wajib diisi dengan benar.');
    if (type !== 'link' && type !== 'contact') return ERR_BAD('Metode pendaftaran tidak valid.');
    const poster = await cleanFile(body.poster, sess, UPLOAD_BUCKET);
    if (!poster || !/^image\/(jpeg|png|webp)$/.test(poster.type || '')) return ERR_BAD('Poster seminar harus berupa gambar JPG, PNG, atau WebP yang sudah diunggah.');
    return { data: { title: title, registrationType: type, registrationUrl: type === 'link' ? registrationUrl : '', contactPerson: type === 'contact' ? contactPerson : '', contactPersonName: type === 'contact' ? contactPersonName : '', price: price, poster: poster, createdAt: Date.now() } };
  }

  if (root === 'berkas') {
    if (parts.length !== 2) return ERR_FORBID;
    if (method === 'DELETE') {
      if (!existing) return { del: true };
      return admin || existing.no === sess.no ? { del: true } : ERR_FORBID;
    }
    if (method !== 'POST') return ERR_FORBID;
    const jenis = body.jenis;
    if (jenis !== 'ser' && jenis !== 'dok' && jenis !== 'makrab') return ERR_BAD('Jenis berkas tidak valid.');
    const judul = String(body.judul || '').trim().slice(0, 100);
    if (jenis === 'makrab') {
      const now = Date.now();
      if (now < MAKRAB_START_AT || now > MAKRAB_DEADLINE_AT) return ERR_BAD('Periode Bukti Absen Makrab ditutup. Pengumpulan hanya dibuka 1–30 November 2026 WIB.');
      const existingRows = await listCol('berkas');
      if (existingRows.some(row => row.data && Number(row.data.no) === Number(sess.no) && row.data.jenis === 'makrab')) return ERR_BAD('Bukti Absen Makrab hanya dapat dikumpulkan satu kali per mahasiswa.');
    }
    const file = await cleanFile(body.file, sess, jenis === 'ser' ? CERTIFICATE_BUCKET : UPLOAD_BUCKET);
    if (!file) return ERR_BAD('Pilih berkas dulu.');
    if (jenis === 'makrab') return { data: { no: sess.no, jenis: 'makrab', judul: 'Bukti Absen Makrab', eventTag: 'BUKTI ABSEN MAKRAB', eventKey: 'makrab-november-2026', eventStart: MAKRAB_START_AT, eventDeadline: MAKRAB_DEADLINE_AT, file: file, at: Date.now() } };
    return { data: { no: sess.no, jenis: jenis, judul: judul, file: file, at: Date.now() } };
  }

  return ERR_FORBID;
}

/* Semua kegagalan simpan (mis. kolom belum ada di Supabase) dijawab rapi sebagai error 500, tidak menjatuhkan server. */
async function commit(res, p, d) {
  try { return await commitInner(res, p, d); }
  catch (e) {
    console.error(e);
    if (res.headersSent) return res.end();
    const msg = e && /^Kolom rentang hari/.test(e.message || '') ? e.message : 'Gagal menyimpan data. Coba lagi.';
    return fail(res, 500, 'unavailable', msg);
  }
}
async function commitInner(res, p, d) {
  if (d.err) return fail(res, d.err[0], d.err[1], d.err[2]);
  if (d.del) {
    await deleteDoc(p);
    if (mediaStore && p.startsWith('media/')) { try { await mediaStore.remove([p.slice(6)]); } catch (e) { /* sudah tidak ada */ } }
  } else if (d.upload) {
    if (mediaStore) {
      try { await setDoc(p, { data: await putMedia(d.upload.id, d.upload.dataUrl) }); }
      catch (e) { console.error(e); return fail(res, 500, 'unavailable', 'Gagal menyimpan gambar.'); }
    } else await setDoc(p, { data: d.upload.dataUrl }); // tanpa kunci service: tetap simpan di database seperti sebelumnya
  } else await setDoc(p, d.data);
  if (d.resetNo) dropSessions(d.resetNo);
  broadcast(p);
  if (p.startsWith('course_updates/')) broadcast('tugas');
  return json(res, 200, { ok: true });
}

/* ---------- server ---------- */
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const method = req.method;
  const mutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

  /* During maintenance, regular visitors stay on the maintenance page.
   * A verified admin session may access the full application and its APIs. */
  const maintenanceApiAllowed =
    (pathname === '/api/maintenance/makrab/login' && method === 'POST') ||
    (pathname === '/api/maintenance/manager/login' && method === 'POST') ||
    (pathname === '/api/me' && method === 'GET') ||
    (pathname === '/api/upload' && method === 'POST') ||
    (pathname.startsWith('/api/upload/') && method === 'DELETE') ||
    (pathname === '/api/c/berkas' && (method === 'GET' || method === 'POST'));
  let maintenanceAdmin = false;
  if (MAINTENANCE_MODE) {
    try { const currentSession = await getSession(req); maintenanceAdmin = !!(currentSession && currentSession.admin); }
    catch (e) { maintenanceAdmin = false; }
  }
  const maintenancePageAllowed = pathname === '/' || pathname === '/index.html' || !!STATIC[pathname];
  if (MAINTENANCE_MODE && !maintenancePageAllowed && !maintenanceApiAllowed && !maintenanceAdmin) {
    const maintenance = fs.readFileSync(path.join(ROOT, 'public/maintenance.html'));
    res.writeHead(503, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Retry-After': '3600'
    });
    return res.end(method === 'HEAD' ? undefined : maintenance);
  }

  try {
    if (pathname.startsWith('/api/') && mutating && req.headers['x-requested-with'] !== 'gk') {
      return fail(res, 403, 'forbidden', 'Permintaan tidak diizinkan.');
    }
    if (pathname === '/api/ping') return json(res, 200, { ok: true });
    if (pathname === '/api/public-config' && method === 'GET') return json(res, 200, publicConfig());
    // Mentari Collector bridge: short-lived, one-use upload ticket. It cannot confirm imports.
    if (pathname === '/api/mentari/grades/sync/ticket' && method === 'POST') {
      const session = await getSession(req);
      if (!session) return fail(res, 401, 'unauthenticated', 'Silakan masuk kembali.');
      if (!session.admin) return fail(res, 403, 'forbidden', 'Hanya pengelola yang dapat menyinkronkan Mentari.');
      const ticket = { scope:'mentari-grade-upload', no:session.no, nonce:crypto.randomUUID(), exp:Date.now()+5*60*1000 };
      const body = Buffer.from(JSON.stringify(ticket)).toString('base64url');
      const signature = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
      return json(res, 200, { ok:true, ticket:body+'.'+signature, expiresAt:new Date(ticket.exp).toISOString() });
    }

    if (pathname === '/api/mentari/grades/sync/upload' && method === 'POST') {
      const auth = String(req.headers.authorization || '');
      const token = /^Bearer ([A-Za-z0-9_.-]{20,2048})$/.exec(auth);
      if (!token) return fail(res, 401, 'unauthenticated', 'Token sinkronisasi tidak tersedia.');
      const parts = token[1].split('.');
      if (parts.length !== 2) return fail(res, 401, 'invalid_ticket', 'Token sinkronisasi tidak valid.');
      const expected = crypto.createHmac('sha256', SECRET).update(parts[0]).digest('base64url');
      const supplied = parts[1];
      if (supplied.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected)))
        return fail(res, 401, 'invalid_ticket', 'Token sinkronisasi tidak valid.');
      let ticket;
      try { ticket = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch (_) { ticket = null; }
      if (!ticket || ticket.scope !== 'mentari-grade-upload' || !Number.isInteger(ticket.no) ||
          !/^[0-9a-f-]{36}$/i.test(ticket.nonce || '') || !Number.isFinite(ticket.exp) || ticket.exp < Date.now())
        return fail(res, 401, 'expired_ticket', 'Token sinkronisasi kedaluwarsa atau tidak valid.');
      if (!(await isAdminNo(ticket.no))) return fail(res, 403, 'forbidden', 'Hak akses pengelola sudah tidak berlaku.');
      const payload = await readJson(req, res, 5 * 1024 * 1024); if (!payload) return;
      payload.batch_id = 'mentari-sync:' + ticket.nonce;
      const accountRows = must(await supabase.from('app_data').select('key,content').like('key', 'akun/%'));
      const accountIndex = new Map();
      for (const row of (accountRows.data || [])) {
        const content = row.content || {};
        const nim = String(content.nim || '').trim();
        if (nim && !accountIndex.has(nim)) accountIndex.set(nim, { key: row.key });
      }
      const preview = mentariGradeImport.normalizeImport(payload, accountIndex);
      if (!preview.ok) return json(res, 422, { ok:false, errors:preview.errors, warnings:preview.warnings, summary:preview.summary });
      if (!preview.rows.length) return fail(res, 422, 'no_complete_snapshot', 'Belum ada snapshot kuis lengkap yang dapat disinkronkan.');
      const sourceBatchId = payload.batch_id;
      const duplicateBatch = must(await supabase.from('quiz_import_batches').select('batch_id').eq('source_batch_id',sourceBatchId).maybeSingle());
      if (duplicateBatch.data) return fail(res, 409, 'already_exists', 'Token ini sudah pernah digunakan untuk membuat preview.');
      const batchId = crypto.randomUUID();
      const stagedRows = preview.rows.map(row => Object.assign({}, row, { row_hash:crypto.createHash('sha256').update(JSON.stringify(row)).digest('hex') }));
      const payloadHash = crypto.createHash('sha256').update(stagedRows.slice().sort((a,b)=>(a.external_activity_id<b.external_activity_id?-1:a.external_activity_id>b.external_activity_id?1:0)||(a.nim<b.nim?-1:a.nim>b.nim?1:0)).map(row=>row.row_hash).join('|')).digest('hex');
      const summary = Object.assign({}, preview.summary, { semester:preview.semester, activities:preview.activities, warnings:preview.warnings });
      must(await supabase.from('quiz_import_batches').insert({
        batch_id:batchId, source_batch_id:sourceBatchId, semester:preview.semester, status:'preview', payload_hash:payloadHash,
        summary, created_by:ticket.no, expires_at:new Date(Date.now()+30*60*1000).toISOString()
      }));
      for (let offset=0; offset<stagedRows.length; offset+=500) {
        const chunk = stagedRows.slice(offset, offset+500).map(row => ({
          batch_id:batchId, account_key:row.account_key, nim:row.nim, course_code:row.course_code,
          meeting_number:row.meeting_number, quiz_type:row.quiz_type,
          external_activity_id:row.external_activity_id, title:row.title, grade:row.grade,
          result_status:row.result_status, captured_at:row.captured_at, row_hash:row.row_hash
        }));
        const inserted = await supabase.from('quiz_import_staging').insert(chunk);
        if (inserted.error) {
          await supabase.from('quiz_import_batches').delete().eq('batch_id',batchId);
          throw inserted.error;
        }
      }
      return json(res, 200, { ok:true, batchId, expiresAt:new Date(Date.now()+30*60*1000).toISOString(),
        warnings:preview.warnings, summary });
    }

    // Mentari Personal Grade Recap: all writes are admin-only and server-side.
    if (pathname === '/api/mentari/grades/import/preview' && method === 'POST') {
      const session = await getSession(req);
      if (!session) return fail(res, 401, 'unauthenticated', 'Silakan masuk kembali.');
      if (!session.admin) return fail(res, 403, 'forbidden', 'Hanya pengelola yang dapat mengimpor nilai.');
      const payload = await readJson(req, res, 5 * 1024 * 1024); if (!payload) return;
      const accountRows = must(await supabase.from('app_data').select('key,content').like('key', 'akun/%'));
      const accountIndex = new Map();
      for (const row of (accountRows.data || [])) {
        const content = row.content || {};
        const nim = String(content.nim || '').trim();
        if (nim && !accountIndex.has(nim)) accountIndex.set(nim, { key: row.key });
      }
      const preview = mentariGradeImport.normalizeImport(payload, accountIndex);
      if (!preview.ok) return json(res, 422, { ok:false, errors:preview.errors, warnings:preview.warnings, summary:preview.summary });
      const sourceBatchId = String(payload.batch_id || '').trim();
      const duplicateBatch = must(await supabase.from('quiz_import_batches').select('batch_id').eq('source_batch_id',sourceBatchId).maybeSingle());
      if (duplicateBatch.data) return fail(res, 409, 'already_exists', 'Batch Collector ini sudah pernah diimpor.');
      const batchId = crypto.randomUUID();
      const normalized = preview.rows;
      const stagedRows = normalized.map(row => Object.assign({}, row, { row_hash:crypto.createHash('sha256').update(JSON.stringify(row)).digest('hex') }));
      const payloadHash = crypto.createHash('sha256').update(stagedRows.slice().sort((a,b)=>(a.external_activity_id<b.external_activity_id?-1:a.external_activity_id>b.external_activity_id?1:0)||(a.nim<b.nim?-1:a.nim>b.nim?1:0)).map(row=>row.row_hash).join('|')).digest('hex');
      const summary = Object.assign({}, preview.summary, { semester:preview.semester, activities:preview.activities, warnings:preview.warnings });
      must(await supabase.from('quiz_import_batches').insert({
        batch_id:batchId, source_batch_id:sourceBatchId, semester:preview.semester, status:'preview', payload_hash:payloadHash,
        summary, created_by:session.no, expires_at:new Date(Date.now()+30*60*1000).toISOString()
      }));
      for (let offset=0; offset<stagedRows.length; offset+=500) {
        const chunk = stagedRows.slice(offset, offset+500).map(row => ({
          batch_id:batchId, account_key:row.account_key, nim:row.nim, course_code:row.course_code,
          meeting_number:row.meeting_number, quiz_type:row.quiz_type,
          external_activity_id:row.external_activity_id, title:row.title, grade:row.grade,
          result_status:row.result_status, captured_at:row.captured_at, row_hash:row.row_hash
        }));
        const inserted = await supabase.from('quiz_import_staging').insert(chunk);
        if (inserted.error) {
          await supabase.from('quiz_import_batches').delete().eq('batch_id',batchId);
          throw inserted.error;
        }
      }
      return json(res, 200, { ok:true, batchId, expiresAt:new Date(Date.now()+30*60*1000).toISOString(),
        warnings:preview.warnings, summary });
    }

    if (pathname === '/api/mentari/grades/import/confirm' && method === 'POST') {
      const session = await getSession(req);
      if (!session) return fail(res, 401, 'unauthenticated', 'Silakan masuk kembali.');
      if (!session.admin) return fail(res, 403, 'forbidden', 'Hanya pengelola yang dapat mengonfirmasi impor.');
      const body = await readJson(req, res); if (!body) return;
      const batchId = String(body.batchId || '');
      if (!/^[0-9a-f-]{36}$/i.test(batchId)) return fail(res, 400, 'invalid_argument', 'ID batch tidak valid.');
      const result = must(await supabase.rpc('mentari_commit_grade_import', {
        p_batch_id:batchId, p_actor_no:session.no
      }));
      return json(res, 200, { ok:true, result:result.data });
    }


    if (pathname === '/api/mentari/activities/import/preview' && method === 'POST') {
      const session=await getSession(req); if(!session)return fail(res,401,'unauthenticated','Silakan masuk kembali.');
      if(!session.admin)return fail(res,403,'forbidden','Hanya pengelola yang dapat menyinkronkan aktivitas Mentari.');
      const payload=await readJson(req,res,5*1024*1024); if(!payload)return;
      const accountRows=must(await supabase.from('app_data').select('key,content').like('key','akun/%')),accountIndex=new Map();
      for(const row of(accountRows.data||[])){const nim=String((row.content||{}).nim||'').trim();if(nim&&!accountIndex.has(nim))accountIndex.set(nim,{key:row.key});}
      const preview=mentariActivityImport.normalizeImport(payload,accountIndex);
      if(!preview.ok)return json(res,422,{ok:false,errors:preview.errors,warnings:preview.warnings,summary:preview.summary});
      const duplicate=must(await supabase.from('mentari_activity_import_batches').select('batch_id').eq('source_batch_id',preview.batchId).maybeSingle());
      if(duplicate.data)return fail(res,409,'already_exists','Batch Collector ini sudah pernah diimpor.');
      const batchId=crypto.randomUUID();
      must(await supabase.from('mentari_activity_import_batches').insert({batch_id:batchId,source_batch_id:preview.batchId,semester:preview.semester,status:'preview',payload:{activities:preview.activities},summary:preview.summary,warnings:preview.warnings,created_by:session.no,expires_at:new Date(Date.now()+30*60*1000).toISOString()}));
      return json(res,200,{ok:true,batchId,expiresAt:new Date(Date.now()+30*60*1000).toISOString(),summary:preview.summary,warnings:preview.warnings});
    }
    if (pathname === '/api/mentari/activities/import/confirm' && method === 'POST') {
      const session=await getSession(req);if(!session)return fail(res,401,'unauthenticated','Silakan masuk kembali.');
      if(!session.admin)return fail(res,403,'forbidden','Hanya pengelola yang dapat mengonfirmasi sinkronisasi.');
      const body=await readJson(req,res);if(!body)return;const batchId=String(body.batchId||'');
      if(!/^[0-9a-f-]{36}$/i.test(batchId))return fail(res,400,'invalid_argument','ID batch tidak valid.');
      const result=must(await supabase.rpc('mentari_commit_activity_import',{p_batch_id:batchId,p_actor_no:session.no}));
      return json(res,200,{ok:true,result:result.data});
    }
    if (pathname === '/api/mentari/activities' && method === 'GET') {
      const session=await getSession(req);if(!session)return fail(res,401,'unauthenticated','Silakan masuk kembali.');
      const base=must(await supabase.from('mentari_activities').select('id,course_code,meeting_number,section_code,activity_type,title,forum_id,data_complete,captured_at,roster_count,participated_count,not_started_count,unknown_count,updated_at').eq('semester','20261').in('activity_type',['PRE_TEST','POST_TEST','FORUM']).order('course_code').order('meeting_number'));
      const ids=(base.data||[]).map(x=>x.id);if(!ids.length)return json(res,200,{activities:[]});
      // Supabase/PostgREST may cap a response at 1,000 rows. Activity
      // summaries cover every activity, so page participant rows as well;
      // otherwise later activities appear to have no participant detail.
      const participantRows=[];
      for(let offset=0;;offset+=500){
        let query=supabase.from('mentari_activity_participants').select('activity_id,account_key,nim,status,reply_count,attempt_status');
        query=session.admin?query.in('activity_id',ids):query.eq('account_key','akun/'+pad(session.no)).in('activity_id',ids);
        const page=must(await query.order('activity_id',{ascending:true}).order('account_key',{ascending:true}).range(offset,offset+499));
        const rows=page.data||[];
        participantRows.push(...rows);
        if(rows.length<500)break;
      }
      const byActivity=new Map();
      for(const row of participantRows){const list=byActivity.get(row.activity_id)||[];list.push({account_no:Number(String(row.account_key).slice(5)),nim:session.admin?row.nim:undefined,status:row.status,reply_count:row.reply_count,attempt_status:row.attempt_status});byActivity.set(row.activity_id,list);}
      let studentNames=new Map();
      if(session.admin){
        const students=await listCol('students');
        for(const row of students){
          const no=Number(String(row.key).slice('students/'.length));
          if(Number.isInteger(no)&&no>=1&&no<=32){
            const data=row.data||{};
            studentNames.set(no,((String(data.depan||'')+' '+String(data.belakang||'')).trim())||('Mahasiswa '+no));
          }
        }
      }
      return json(res,200,{activities:(base.data||[]).map(x=>Object.assign({},x,{participants:(byActivity.get(x.id)||[]).map(p=>session.admin?Object.assign({},p,{student_name:studentNames.get(p.account_no)||('Mahasiswa '+p.account_no)}):p)}))});
    }

    if (pathname === '/api/mentari/grades/mine' && method === 'GET') {
      const session = await getSession(req);
      if (!session) return fail(res, 401, 'unauthenticated', 'Silakan masuk kembali.');
      const accountKey = 'akun/' + pad(session.no);
      const result = must(await supabase.from('quiz_results')
        .select('id,account_key,nim,grade,result_status,updated_at,activity_id')
        .eq('account_key',accountKey));
      const activityIds = Array.from(new Set((result.data || []).map(x=>x.activity_id)));
      let activities = [];
      if (activityIds.length) {
        const a = must(await supabase.from('quiz_activities')
          .select('id,semester,course_code,meeting_number,quiz_type,title')
          .in('id',activityIds));
        activities = a.data || [];
      }
      const byId = new Map(activities.map(x=>[x.id,x]));
      return json(res, 200, { results:(result.data || []).map(x=>({
        grade:x.grade, status:x.result_status, updatedAt:x.updated_at,
        activity:byId.get(x.activity_id) || null
      })).filter(x=>x.activity) });
    }

    if (pathname === '/api/mentari/grades/history' && method === 'GET') {
      const session = await getSession(req);
      if (!session) return fail(res, 401, 'unauthenticated', 'Silakan masuk kembali.');
      if (!session.admin) return fail(res, 403, 'forbidden', 'Hanya pengelola yang dapat melihat riwayat impor.');
      const batches = must(await supabase.from('quiz_import_batches')
        .select('batch_id,semester,status,summary,created_by,created_at,committed_at')
        .order('created_at',{ascending:false}).limit(50));
      const logs = must(await supabase.from('quiz_sync_logs')
        .select('batch_id,actor_no,action,details,created_at')
        .order('created_at',{ascending:false}).limit(100));
      return json(res, 200, { batches:batches.data || [], logs:logs.data || [] });
    }

    if (pathname.startsWith('/api/mentari/grades/history/') && method === 'GET') {
      const session = await getSession(req);
      if (!session) return fail(res, 401, 'unauthenticated', 'Silakan masuk kembali.');
      if (!session.admin) return fail(res, 403, 'forbidden', 'Hanya pengelola yang dapat melihat detail riwayat impor.');
      const batchId = pathname.slice('/api/mentari/grades/history/'.length);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(batchId))
        return fail(res, 400, 'invalid_batch_id', 'ID batch tidak valid.');
      const batch = must(await supabase.from('quiz_import_batches')
        .select('batch_id,semester,status,summary,created_by,created_at,committed_at,expires_at')
        .eq('batch_id',batchId).maybeSingle());
      if (!batch.data) return fail(res, 404, 'not_found', 'Riwayat impor tidak ditemukan.');
      const staged = must(await supabase.from('quiz_import_staging')
        .select('external_activity_id,result_status')
        .eq('batch_id',batchId));
      const history = mentariGradeHistory.backfillLegacyStatusCounts(
        Array.isArray(batch.data.summary && batch.data.summary.activities) ? batch.data.summary.activities : [],
        staged.data || []
      );
      const activities = history.activities;
      const warnings = Array.isArray(batch.data.summary && batch.data.summary.warnings)
        ? batch.data.summary.warnings
        : [];
      const summary = Object.assign({},batch.data.summary || {},history.summary,{activities});
      return json(res,200,{batch:Object.assign({},batch.data,{summary}),activities,warnings});
    }


    if (pathname === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(': ok\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    if (pathname === '/api/me' && method === 'GET') {
      const s = await getSession(req);
      return json(res, 200, s ? { no: s.no, admin: s.admin, mainAdmin: s.mainAdmin } : { no: null, admin: false, mainAdmin: false });
    }

    if (pathname === '/api/maintenance/makrab/login' && method === 'POST') {
      const body = await readJson(req, res); if (!body) return;
      const nim = String(body.nim || '').trim();
      const password = body.password;
      if (!nim || nim.length > 40 || typeof password !== 'string' || password.length > 200) {
        return fail(res, 400, 'invalid_argument', 'NIM dan password wajib diisi.');
      }
      const accountRows = await listCol('akun');
      const match = accountRows.find(row => row.data && String(row.data.nim || '').trim().toLowerCase() === nim.toLowerCase());
      const no = match ? Number(String(match.key).split('/').pop()) : 0;
      if (!Number.isInteger(no) || no < 1 || no > N) {
        await rlFail('ip:' + ipKey(req), ...LIMITS.ip);
        return fail(res, 401, 'bad_credentials', 'NIM atau password salah.');
      }
      const lk = loginKeys(req, no);
      const wait = await rlWait([lk.pair, lk.acc, lk.ip]);
      if (wait) { res.setHeader('Retry-After', String(wait)); return fail(res, 429, 'rate_limited', 'Terlalu banyak percobaan. Coba lagi dalam ' + Math.ceil(wait / 60) + ' menit.'); }
      const acc = await getDoc('akun/' + pad(no));
      const ok = !!(acc && acc.nim && String(acc.nim).trim().toLowerCase() === nim.toLowerCase() && await checkPw(acc, password));
      if (!ok) { await recordFail(req, no); return fail(res, 401, 'bad_credentials', 'NIM atau password salah.'); }
      await deleteDoc(RL(lk.pair));
      setCookie(req, res, signToken(no, acc), Math.floor(SESSION_MS / 1000));
      return json(res, 200, { no: no, admin: await isAdminNo(no), mainAdmin: adminRolePolicy.isMainAdmin(no) });
    }

    if (pathname === '/api/maintenance/manager/login' && method === 'POST') {
      const body = await readJson(req, res); if (!body) return;
      const nim = String(body.nim || '').trim();
      const password = body.password;
      if (!nim || nim.length > 40 || typeof password !== 'string' || password.length > 200) {
        return fail(res, 400, 'invalid_argument', 'NIM dan password wajib diisi.');
      }
      const accountRows = await listCol('akun');
      const match = accountRows.find(row => row.data && String(row.data.nim || '').trim().toLowerCase() === nim.toLowerCase());
      const no = match ? Number(String(match.key).split('/').pop()) : 0;
      if (!Number.isInteger(no) || no < 1 || no > N) {
        await rlFail('ip:' + ipKey(req), ...LIMITS.ip);
        return fail(res, 401, 'bad_credentials', 'Akun pengelola tidak ditemukan atau kredensial salah.');
      }
      const lk = loginKeys(req, no);
      const wait = await rlWait([lk.pair, lk.acc, lk.ip]);
      if (wait) { res.setHeader('Retry-After', String(wait)); return fail(res, 429, 'rate_limited', 'Terlalu banyak percobaan. Coba lagi dalam ' + Math.ceil(wait / 60) + ' menit.'); }
      const acc = await getDoc('akun/' + pad(no));
      const ok = !!(acc && acc.nim && String(acc.nim).trim().toLowerCase() === nim.toLowerCase() && await checkPw(acc, password));
      if (!ok || !(await isAdminNo(no))) {
        await recordFail(req, no);
        return fail(res, 401, 'bad_credentials', 'Akun pengelola tidak ditemukan atau kredensial salah.');
      }
      await deleteDoc(RL(lk.pair));
      setCookie(req, res, signToken(no, acc), Math.floor(SESSION_MS / 1000));
      return json(res, 200, { no: no, admin: true, mainAdmin: adminRolePolicy.isMainAdmin(no) });
    }

    if (pathname === '/api/login' && method === 'POST') {
      const body = await readJson(req, res); if (!body) return;
      const nim = isStr(body.nim, 40) ? String(body.nim).trim() : '';
      const password = isStr(body.password, 200) ? body.password : '';
      const hasNo = body.no !== undefined && body.no !== null && body.no !== '';
      let no = hasNo ? Number(body.no) : null;
      if (!nim || !password || (hasNo && (!Number.isInteger(no) || no < 1 || no > N))) {
        await rlFail('ip:' + ipKey(req), ...LIMITS.ip);
        return fail(res, 401, 'bad_credentials', 'NIM atau password salah.');
      }
      let acc = null;
      if (no === null) {
        const accountRows = must(await supabase.from('app_data').select('key,content').like('key', 'akun/%'));
        const matched = (accountRows.data || []).find(row =>
          row.content && row.content.nim &&
          String(row.content.nim).trim().toLowerCase() === nim.toLowerCase()
        );
        if (matched) {
          const match = /^akun\/(\d{2})$/.exec(String(matched.key || ''));
          if (match) { no = Number(match[1]); acc = matched.content; }
        }
      }
      if (no === null) {
        await rlFail('ip:' + ipKey(req), ...LIMITS.ip);
        return fail(res, 401, 'bad_credentials', 'NIM atau password salah.');
      }
      const lk = loginKeys(req, no);
      const wait = await rlWait([lk.pair, lk.acc, lk.ip]);
      if (wait) { res.setHeader('Retry-After', String(wait)); return fail(res, 429, 'rate_limited', 'Terlalu banyak percobaan. Coba lagi dalam ' + Math.ceil(wait / 60) + ' menit.'); }
      if (!acc) acc = await getDoc('akun/' + pad(no));
      const ok = !!(acc && acc.nim && String(acc.nim).trim().toLowerCase() === nim.toLowerCase() && await checkPw(acc, password));
      if (!ok) { await recordFail(req, no); return fail(res, 401, 'bad_credentials', 'NIM atau password salah.'); }
      await deleteDoc(RL(lk.pair));
      const token = signToken(no, acc);
      setCookie(req, res, token, Math.floor(SESSION_MS / 1000));
      return json(res, 200, { no: no, admin: await isAdminNo(no), mainAdmin: adminRolePolicy.isMainAdmin(no) });
    }

    if (pathname === '/api/logout' && method === 'POST') {
      const s = await getSession(req);
      setCookie(req, res, '', 0);
      return json(res, 200, { ok: true });
    }

    if (pathname === '/api/password' && method === 'POST') {
      const s = await getSession(req);
      if (!s) return fail(res, 401, 'unauthenticated', 'Masuk dulu untuk melanjutkan.');
      const body = await readJson(req, res); if (!body) return;
      const acc = await getDoc('akun/' + pad(s.no));
      if (!acc || !isStr(body.old, 200) || !isStr(body.new, 200)) return fail(res, 400, 'invalid_argument', 'Data tidak valid.');
      const pk = 'pw:' + pad(s.no);
      const pwait = await rlWait([pk]);
      if (pwait) { res.setHeader('Retry-After', String(pwait)); return fail(res, 429, 'rate_limited', 'Terlalu banyak percobaan. Coba lagi nanti.'); }
      if (!(await checkPw(acc, body.old))) { await rlFail(pk, 5, 15 * 60000, 15 * 60000); return fail(res, 400, 'invalid_argument', 'Password lama salah.'); }
      if (body.new.length < 6) return fail(res, 400, 'invalid_argument', 'Password baru minimal 6 karakter.');
      const salt = crypto.randomBytes(12).toString('hex');
      acc.hash = await pbk(body.new, salt);
      acc.salt = salt;
      acc.resetReq = null;
      await setDoc('akun/' + pad(s.no), acc);
      setCookie(req, res, signToken(s.no, acc), Math.floor(SESSION_MS / 1000));
      broadcast('akun/' + pad(s.no));
      return json(res, 200, { ok: true });
    }

    if (pathname === '/api/upload' && method === 'POST') {
      const s = await getSession(req);
      if (!s) return fail(res, 401, 'unauthenticated', 'Masuk dulu untuk melanjutkan.');
      if (!SERVICE_KEY) return fail(res, 500, 'unavailable', 'Penyimpanan berkas belum dikonfigurasi.');
      if (!take('up:' + s.no, 60, 600000)) return fail(res, 429, 'rate_limited', 'Terlalu banyak unggahan. Coba lagi nanti.');
      const body = await readJson(req, res); if (!body) return;
      const type = String(body.type || '').split(';')[0].trim().toLowerCase();
      const size = Number(body.size), bucket = String(body.bucket || UPLOAD_BUCKET), target = storeFor(bucket);
      if (!target) return fail(res, 400, 'invalid_bucket', 'Tujuan penyimpanan tidak valid.');
      const allowed = bucket === MEDIA_BUCKET ? /^image\/(jpeg|png|webp|gif)$/.test(type) : FILE_TYPES.indexOf(type) >= 0;
      if (!allowed) return fail(res, 415, 'unsupported_type', 'Format belum didukung untuk bucket ini.');
      if (!Number.isFinite(size) || size <= 0) return fail(res, 400, 'invalid_request', 'Berkas kosong.');
      const maxSize = bucket === CERTIFICATE_BUCKET ? 10 * 1024 * 1024 : bucket === MEDIA_BUCKET ? 5 * 1024 * 1024 : MAX_FILE;
      if (size > maxSize) return fail(res, 413, 'too_large', 'Berkas melebihi batas ukuran bucket.');
      const id = crypto.randomBytes(16).toString('hex');
      const { data, error } = await target.createSignedUploadUrl(id);
      if (error || !data) { console.error(error); return fail(res, 500, 'unavailable', 'Tidak bisa menyiapkan unggahan.'); }
      await setDoc(UPL(id), { type: type, size: size, owner: s.no, bucket: bucket, at: Date.now() });
      const publicUrl = bucket === MEDIA_BUCKET ? SUPABASE_URL.replace(/\/$/, '') + '/storage/v1/object/public/' + MEDIA_BUCKET + '/' + id : null;
      return json(res, 200, { id: id, uploadUrl: data.signedUrl, contentType: type, publicUrl: publicUrl });
    }
    if (pathname.startsWith('/api/upload/') && method === 'DELETE') {
      const s = await getSession(req);
      if (!s) return fail(res, 401, 'unauthenticated', 'Masuk dulu untuk melanjutkan.');
      const id = pathname.slice(12), meta = await readMeta(id), target = storeFor(bucketFor(meta));
      if (meta && (s.admin || meta.owner === s.no)) {
        if (target) { try { await target.remove([id]); } catch (e) { /* sudah tidak ada */ } }
        await deleteDoc(UPL(id));
      }
      return json(res, 200, { deleted: !!meta });
    }
    if (pathname.startsWith('/_blob/') && method === 'GET') {
      const id = pathname.slice(7), s = await getSession(req), meta = await readMeta(id), target = storeFor(bucketFor(meta));
      if (!meta || !s || !target || !(s.admin || meta.owner === s.no)) { res.writeHead(404); return res.end(); }
      if (bucketFor(meta) === MEDIA_BUCKET) {
        const url = SUPABASE_URL.replace(/\/$/, '') + '/storage/v1/object/public/' + MEDIA_BUCKET + '/' + id;
        res.writeHead(302, { Location: url, 'Cache-Control': 'public, max-age=300' }); return res.end();
      }
      const { data, error } = await target.createSignedUrl(id, 300);
      if (error || !data) { res.writeHead(404); return res.end(); }
      res.writeHead(302, { Location: data.signedUrl, 'Cache-Control': 'private, max-age=120' });
      return res.end();
    }


    if (pathname === '/api/export/makrab.zip' && method === 'GET') {
      const s=await getSession(req);
      if(!s)return fail(res,401,'unauthenticated','Masuk dulu untuk melanjutkan.');
      if(!s.admin)return fail(res,403,'forbidden','Ekspor dokumentasi Makrab hanya dapat dilakukan pengelola.');
      if(!SERVICE_KEY)return fail(res,503,'unavailable','Penyimpanan berkas belum dikonfigurasi.');
      const all=await listCol('berkas'),latest=new Map();
      all.forEach(row=>{const d=row.data||{},no=Number(d.no);if(d.jenis!=='makrab'||!Number.isInteger(no)||no<1||no>N)return;const old=latest.get(no);if(!old||Number(d.at||0)>Number(old.data.at||0))latest.set(no,{id:row.key.slice('berkas/'.length),data:d});});
      const students=await listCol('students'),names=new Map();
      students.forEach(row=>{const d=row.data||{},no=Number(String(row.key).split('/').pop());if(Number.isInteger(no))names.set(no,[d.depan,d.belakang].filter(Boolean).join(' ').trim()||('Mahasiswa '+no));});
      const files=[],recap=[];let total=0;
      for(const [no,item] of Array.from(latest.entries()).sort((a,b)=>a[0]-b[0])){
        const d=item.data,f=d.file||{},id=String(f.id||'');
        const date=d.at?new Date(Number(d.at)).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'';
        let filename='';
        if(id){
          const meta=await readMeta(id),bucket=bucketFor(meta),target=storeFor(bucket);
          if(!meta||Number(meta.owner)!==no||bucket!==UPLOAD_BUCKET||!target)return fail(res,409,'file_unavailable','Dokumentasi No. '+no+' tidak ditemukan atau metadata penyimpanannya tidak cocok. Ekspor dibatalkan agar tidak ada file terlewat.');
          const size=Number(meta.size)||0;
          if(size>MAX_FILE||total+size>150*1024*1024)return fail(res,413,'too_large','Total dokumentasi melebihi batas ekspor 150 MB. Ekspor dibatalkan.');
          const result=await target.download(id);
          if(result.error||!result.data)return fail(res,502,'storage_error','Gagal mengambil dokumentasi No. '+no+'. Coba ulangi ekspor.');
          const bytes=Buffer.from(await result.data.arrayBuffer());total+=bytes.length;
          const ext={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif','application/pdf':'.pdf'};
          let original=String(f.name||('Dokumentasi'+(ext[meta.type]||'.bin'))).replace(/[\\\\/:*?"<>|\\x00-\\x1f]/g,'_').trim().slice(0,90);
          if(!/\\.[A-Za-z0-9]{1,8}$/.test(original))original+=ext[meta.type]||'.bin';
          const student=(names.get(no)||('Mahasiswa '+no)).replace(/[^A-Za-z0-9 _-]/g,'').trim().replace(/\\s+/g,'_').slice(0,35)||('Mahasiswa_'+no);
          filename='No-'+pad(no)+'_'+student+'_'+original;files.push({name:'Dokumentasi/'+filename,data:bytes});
        }
        recap.push({no:no,name:names.get(no)||('Mahasiswa '+no),date:date,filename:filename});
      }
      const workbook=makrabXlsx(recap);
      const archive=zipPack([{name:'Rekapitulasi Makrab.xlsx',data:workbook},{name:'README.txt',data:'Arsip Dokumentasi Absensi Makrab\\n\\nBuka Rekapitulasi Makrab.xlsx. Kolom Dokumentasi berisi tautan relatif ke folder Dokumentasi. Ekstrak seluruh isi ZIP sebelum membuka tautan agar file dapat dibuka secara offline.\\n'}].concat(files));
      res.writeHead(200,{'Content-Type':'application/zip','Content-Length':archive.length,'Content-Disposition':"attachment; filename*=UTF-8''Dokumentasi-Absensi-Makrab.zip",'Cache-Control':'no-store'});
      return res.end(archive);
    }

    if (pathname === '/api/sektor' && method === 'GET') {
      // Hanya jumlah hadir per mahasiswa per mata kuliah (bukan status/bukti), untuk peringkat Sektor Absensi.
      const s = await getSession(req);
      if (!s) return fail(res, 401, 'unauthenticated', 'Masuk dulu untuk melanjutkan.');
      const out = {};
      (await listCol('sessions')).forEach((row) => {
        const d = row.data;
        const identity = activityModel.parseAttendanceSessionKey(String(row.key || '').replace(/^sessions\//, ''));
        // Semua sesi absensi yang memiliki identitas valid masuk ke total,
        // termasuk sesi yang belum diisi siapa pun (present masih kosong).
        if (!isObj(d) || !identity || d.k !== identity.courseCode || Number(d.n) !== identity.meetingNumber) return;
        const present = isObj(d.present) ? d.present : {};
        const c = out[d.k] || (out[d.k] = { t: 0, h: {} });
        c.t++;
        Object.keys(present).forEach((no) => { if (present[no] === 'H' || present[no] === 'K') c.h[no] = (c.h[no] || 0) + 1; });
      });
      return json(res, 200, { courses: out });
    }

    if (pathname === '/api/hasil' && method === 'GET') {
      // Hanya waktu pengumpulan per mahasiswa per tugas (bukan tautan, berkas, atau catatan), untuk podium dan time tower.
      const s = await getSession(req);
      if (!s) return fail(res, 401, 'unauthenticated', 'Masuk dulu untuk melanjutkan.');
      const out = {}, groupOut = {};
      (await listCol('tugas')).forEach((row) => {
        const d = row.data;
        if (!isObj(d)) return;
        const m = {};
        Object.keys(isObj(d.subs) ? d.subs : {}).forEach((no) => {
          const at = d.subs[no] && d.subs[no].at;
          if (/^\d{1,2}$/.test(no) && typeof at === 'number') m[no] = at;
        });
        const taskId = row.key.slice('tugas/'.length);
        out[taskId] = m;
        if (isObj(d.groupSubs)) {
          groupOut[taskId] = {};
          Object.keys(d.groupSubs).forEach((gid) => {
            const at = d.groupSubs[gid] && d.groupSubs[gid].at;
            if (typeof at === 'number') groupOut[taskId][gid] = at;
          });
        }
      });
      return json(res, 200, { tugas: out, groupTugas: groupOut });
    }

    if (pathname.startsWith('/api/c/')) {
      const cp = parsePath(pathname.slice(7), 'col');
      if (!cp) return fail(res, 400, 'invalid_argument', 'Path koleksi tidak valid.');
      const sess = await getSession(req);
      if (method === 'GET') {
        const docs = [];
        let rows = await listCol(cp);
        if (cp === 'tugas') rows = await dropExpired(rows);
        const needsConstructorContext = !!sess && !sess.admin &&
          (cp === 'tugas' || cp === 'course_updates') &&
          rows.some((row) => row.data && (row.data.mode === 'group' || row.data.task_mode === 'group'));
        const context = needsConstructorContext ? { constructors: await listCol('constructors') } : null;
        for (const row of rows) {
          const v = await view(row.key, row.data, sess, context);
          if (v !== null) docs.push({ id: row.key.slice(cp.length + 1), data: v });
        }
        docs.sort((a, b) => (a.id < b.id ? -1 : 1));
        return json(res, 200, { docs: docs });
      }
      if (method === 'POST') {
        const body = await readJson(req, res); if (!body) return;
        const id = crypto.randomBytes(10).toString('hex');
        const p = cp + '/' + id;
        return commit(res, p, await decide('POST', p, body, sess, undefined));
      }
    }

    if (pathname.startsWith('/api/d/')) {
      const dp = parsePath(pathname.slice(7), 'doc');
      if (!dp) return fail(res, 400, 'invalid_argument', 'Path dokumen tidak valid.');
      const sess = await getSession(req);
      const docData = await getDoc(dp);
      // Tugas kedaluwarsa tetap dapat dibaca sebagai riwayat dan sumber achievement.
      if (method === 'GET') {
        const v = docData !== null ? await view(dp, docData, sess) : null;
        return json(res, 200, v === null ? { exists: false } : { exists: true, data: v });
      }
      if (method === 'PUT' || method === 'PATCH') {
        const body = await readJson(req, res); if (!body) return;
        return commit(res, dp, await decide(method, dp, body, sess, docData));
      }
      if (method === 'DELETE') {
        const d = await decide('DELETE', dp, {}, sess, docData);
        const result = await commit(res, dp, d);
        // Saat sesi absensi dihapus, bersihkan juga bukti unggahan yang hanya direferensikan sesi tersebut.
        if (d.del && dp.startsWith('sessions/')) {
          const proofIds = Object.values(isObj(docData && docData.bukti) ? docData.bukti : {})
            .map((file) => file && file.id).filter((id) => /^[0-9a-f]{32}$/.test(id || ''));
          for (const fid of proofIds) {
            if (attendanceStore) { try { await attendanceStore.remove([fid]); } catch (e) { /* berkas mungkin sudah tidak ada */ } }
            try { await deleteDoc('upl:' + fid); } catch (e) { console.error('Gagal membersihkan metadata bukti absensi', e); }
          }
        }
        return result;
      }
    }

    if ((method === 'GET' || method === 'HEAD') && STATIC[pathname]) {
      const f = STATIC[pathname];
      const buf = fs.readFileSync(path.join(process.cwd(), f[0]));
      const h = { 'Content-Type': f[1], 'Cache-Control': 'no-cache' };
      let body = buf;
      if (f[0] === 'public/index.html') {
        // Allow only this page's early theme bootstrap script through a per-response CSP nonce.
        const nonce = crypto.randomBytes(18).toString('base64');
        body = Buffer.from(buf.toString('utf8').replace(
          '<script nonce="__CSP_NONCE__">',
          '<script nonce="' + nonce + '">\nwindow.GRID_KELAS_MAINTENANCE = ' + (MAINTENANCE_MODE ? 'true' : 'false') + ';window.GRID_KELAS_MAINTENANCE_ADMIN = ' + (maintenanceAdmin ? 'true' : 'false') + ';'
        ), 'utf8');
        h['Content-Security-Policy'] = CSP.replace(
          "script-src 'self'",
          "script-src 'self' 'nonce-" + nonce + "'"
        );
      }
      res.writeHead(200, h);
      return res.end(method === 'HEAD' ? undefined : body);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Tidak ditemukan');
  } catch (e) {
    console.error(e);
    if (!res.headersSent) fail(res, 500, 'unavailable', 'Terjadi kesalahan di server.');
    else res.end();
  }
});

server.listen(PORT, () => {
  console.log('Grid Kelas berjalan di http://localhost:' + PORT);
});