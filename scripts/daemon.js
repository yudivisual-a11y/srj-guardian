/**
 * SRJ GUARDIAN — 24/7 Background Worker Daemon
 * Paguyuban SUNDA RANTAU JOGJA (SRJ)
 * 
 * Features:
 * - Baileys Multi-Device WebSocket Engine (Official WhatsApp connection)
 * - Dual Pairing: 8-Digit Pairing Code (sock.requestPairingCode) & Dynamic QR Code
 * - File-based IPC with Next.js (/api/whatsapp)
 * - Auto-Discovery of Existing Groups (sock.groupFetchAllParticipating)
 * - 24/7 Message Monitoring, Anti-Phishing/Malware Scanning, Content Moderation
 * - Auto-Delete Threats in Group (when Bot is Admin)
 * - Private Admin Alerts via WhatsApp
 */

const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');

// =========================================================================
// TAMENG ERROR GLOBAL: MENCEGAH BOT CRASH KARENA NETWORK / DNS ERROR
// Menjamin bot tetap berjalan meskipun koneksi WiFi terputus/offline
// =========================================================================
process.on('uncaughtException', (err) => {
  console.error('[DAEMON-UNCAUGHT] Terjadi kesalahan tak terduga (bot tetap berjalan):', err.message);
});

process.on('unhandledRejection', (reason) => {
  console.error('[DAEMON-UNHANDLED] Penolakan promise tak tertangani (bot tetap berjalan):', reason?.message || reason);
});

const DATA_DIR = path.join(__dirname, '..', '.data');
const DB_PATH = path.join(DATA_DIR, 'srj_guardian_db.json');
const AUTH_FOLDER = path.join(DATA_DIR, 'baileys_auth_info');
const QR_FILE = path.join(DATA_DIR, 'current_qr.txt');
const STATE_FILE = path.join(DATA_DIR, 'wa_state.json');
const CMD_FILE = path.join(DATA_DIR, 'wa_command.json');
const RESP_FILE = path.join(DATA_DIR, 'wa_response.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readDb() {
  try {
    if (fs.existsSync(DB_PATH)) {
      return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
    }
  } catch (e) {
    console.error('[DAEMON] Error reading DB:', e.message);
  }
  return null;
}

function updateDb(updateFn) {
  try {
    const db = readDb();
    if (db) {
      updateFn(db);
      fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
    }
  } catch (e) {
    console.error('[DAEMON] Error saving DB:', e.message);
  }
}

function writeWaState(stateUpdate) {
  try {
    let current = {};
    if (fs.existsSync(STATE_FILE)) {
      try {
        current = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
      } catch (e) {}
    }
    const merged = { ...current, ...stateUpdate, updatedAt: new Date().toISOString() };
    fs.writeFileSync(STATE_FILE, JSON.stringify(merged, null, 2), 'utf-8');
  } catch (err) {
    console.error('[DAEMON] Gagal menulis wa_state.json:', err.message);
  }
}

function readWaState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    }
  } catch (e) {}
  return null;
}

function reportAiOfficeActivity(employeeId, actionTitle, detail, groupName, severity = 'info') {
  try {
    fetch('http://127.0.0.1:3000/api/ai-office', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId,
        actionTitle,
        detail: String(detail || actionTitle).slice(0, 220),
        groupName,
        severity
      })
    }).catch(() => {});
  } catch (e) {}
}

let currentSock = null;
let connectionState = 'DISCONNECTED'; // 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED'
let reconnectTimer = null;
let currentPairingCode = null;
let triggerSyncGroups = null;
let triggerDispatchAnnouncements = null;
let activeSocketIntervals = [];
const daemonBootSec = Math.floor(Date.now() / 1000);

function clearSocketIntervals() {
  for (const id of activeSocketIntervals) {
    try { clearInterval(id); } catch (e) {}
  }
  activeSocketIntervals = [];
}

// =========================================================================
// PENGECEKAN JARINGAN & REKONEKSI TUNGGAL (ZERO-RACE CONNECTION MANAGER)
// Menjamin hanya ADA 1 socket yang aktif, mencegah Error 440 (connectionReplaced),
// dan otomatis menyambung saat internet kembali setelah berjam-jam offline.
// =========================================================================
function checkInternetConnection() {
  return new Promise((resolve) => {
    require('dns').lookup('web.whatsapp.com', (err) => {
      if (!err) return resolve(true);
      require('dns').lookup('google.com', (err2) => {
        resolve(!err2);
      });
    });
  });
}

function scheduleReconnect(delayMs = 3000, reason = '') {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  console.log(`[DAEMON-RECONNECT] ⏳ Menjadwalkan koneksi ulang dalam ${Math.round(delayMs / 1000)} detik (Alasan: ${reason})...`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;

    const isOnline = await checkInternetConnection();
    if (!isOnline) {
      console.log('[DAEMON-NET] 📡 Jaringan internet sedang offline/terputus. Menunggu jaringan pulih...');
      return scheduleReconnect(5000, 'menunggu jaringan internet pulih');
    }

    console.log('[DAEMON-NET] 🌐 Jaringan internet aktif! Memulai koneksi bot WhatsApp...');
    startWhatsAppDaemon(false);
  }, delayMs);
}

function getOfflineThresholdSec() {
  const state = readWaState();
  const nowSec = Math.floor(Date.now() / 1000);
  if (state?.lastOnlineTimestamp) {
    // Mulai scan dari 2 menit sebelum bot offline (untuk margin of safety)
    const lastOnlineSec = Math.floor(state.lastOnlineTimestamp / 1000) - 120;
    // Maksimal 48 jam ke belakang (WhatsApp admin deletion window)
    const maxCatchupSec = nowSec - (48 * 3600);
    return Math.max(lastOnlineSec, maxCatchupSec);
  }
  // Default jika belum ada timestamp: 24 jam terakhir
  return nowSec - (24 * 3600);
}

// =========================================================================
// JALUR KILAT (FAST-PATH RULES): DETEKSI INSTAN TANPA JEDA (<50ms)
// =========================================================================
function inspectFastRules(rawText) {
  const text = (rawText || '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // Pengecualian Aman: Format Biodata Perkenalan (Nama, Asal Lembur, Domisili Jogja)
  // Tidak boleh dianggap pelanggaran atau ancaman siber (misal nama 'Toto Budiarto', 'Judi', dsb bukan judol)
  const isBiodataIntro = /\b(nama|asal\s*lembur|asal\s*kota|di\s*jogjana?)\s*[:=]/i.test(lower) || /•\s*nama/i.test(lower);
  if (isBiodataIntro && !/https?:\/\/[^\s]+/i.test(text)) {
    return null; // Mutlak aman, lewatkan langsung!
  }

  // 1. Judi Online / Judol / Slot (Pengecualian: Slang bahasa sehari-hari 'gacor pisan', 'ojol gacor', 'depo bangunan', 'wd-40')
  const isNonJudolContext = 
    /gacor\s*(pisan|euy|eta|kang|teh|mang|om|bro|bgt|banget|parah|uy|mantap|keren|asli|amat|cakep)|orderan.*gacor|ojol.*gacor|burung.*gacor|suara.*gacor|motor.*gacor|pemain.*gacor|striker.*gacor|gacor\s*(maenna|mainnya)|akun.*(ojol|grab|gojek|maxim|shopee).*gacor|depo\s*(bangunan|pertamina|air|kereta|bus)|wd-?40|harddisk.*wd|wd.*(blue|black|passport)/i.test(lower);

  const isExplicitJudol = /\b(judol|judi\s*online|slot\s*gacor|pola\s*gacor|link\s*gacor|situs\s*gacor|rtp\s*gacor|web\s*gacor|slot777|slot88|link\s*slot|situs\s*slot|daftar\s*slot|main\s*slot|agen\s*slot|bo\s*slot|judi\s*slot|taruhan\s*(judi|bola|online)|bandar\s*(togel|toto|judi)|situs\s*(toto|togel|judol)|link\s*(toto|togel|judol)|toto\s*(macau|gelap|sgp|hk)|togel\s*(macau|sgp|hk|sidney)|togel|sbobet|bet88|depo\s*pulsa|depo\s*(10|20|25|50)k|minimal\s*depo|rtp\s*(live|slot)|gates\s*of\s*olympus|kakek\s*zeus|mahjong\s*ways|pragmatic\s*play|scatter\s*(hitam|naga|pecah)|maxwin\s*(x500|x1000|slot))\b/i.test(lower);

  const hasJudolContext = /(judi|taruhan|uang\s*asli|cuan\s*slot|menang\s*slot|kemenangan|saldo|rekening|jackpot|jp\s*paus|jp\s*massal|pecah\s*x|link|daftar|klik|https?:\/\/)/i.test(lower);
  const isAmbiguousJudol = !isNonJudolContext && /\b(slot|zeus|olympus|maxwin|pragmatic|mahjong|sensational|scatter|depo|wd)\b/i.test(lower) && hasJudolContext;

  const isJudol = !isNonJudolContext && (isExplicitJudol || isAmbiguousJudol);
  if (isJudol) {
    return {
      type: 'JUDI_ONLINE',
      category: 'MODERATION',
      rule: 'JUDI_ONLINE',
      title: '🎰 *PERINGATAN KERAS DARI CYBER SECURITY: LINK JUDI ONLINE (JUDOL)* 🎰',
      threatHeader: '📌 *Terdeteksi*: Promosi Tautan / Ajakan Judi Online (Slot Gacor / Togel / Taruhan Online)',
      advice: '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
        'Penyebaran tautan perjudian online melanggar hukum RI (Pasal 27 ayat 2 UU ITE) serta dilarang keras di komunitas SRJ.\n\n' +
        '🛑 *SANKSI KHUSUS JUDOL*:\n' +
        '*1 KALI LAGI* terdeteksi membagikan tautan/ajakan judol, nomor Anda akan *LANGSUNG DI-KICK & DIBLOKIR PERMANEN* dari seluruh grup jaringan SRJ!'
    };
  }

  // 2. APK Malicious / Sniffer Trojan
  const isApk = /\.apk\b/i.test(lower) || /undangan.*\.apk|paket.*\.apk|tilang.*\.apk|tagihan.*\.apk/i.test(lower);
  if (isApk) {
    return {
      type: 'MALWARE',
      category: 'SECURITY',
      threatType: 'MALWARE',
      title: '🛡️ *PERINGATAN KERAS DARI CYBER SECURITY: VIRUS & MALWARE (.APK)* 🛡️',
      threatHeader: '📌 *Terdeteksi*: File Aplikasi Berbahaya (.APK Trojan Sniffer)',
      advice: '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
        'File APK asing berisiko mencuri kode OTP dan menguras saldo rekening M-Banking!\n\n' +
        '🛑 *SANKSI PENGAMANAN SIBER*:\n' +
        '*1 KALI LAGI* menyebarkan file APK asing, nomor Anda akan *LANGSUNG DI-KICK & DI-BLACKLIST* oleh sistem!'
    };
  }

  // 3. Saldo Masuk Palsu / Dana Kaget Scam / Phishing
  const isSaldoScam = /\b(dana\s*kaget|danakaget|saldo\s*gratis|klaim\s*saldo|tarik\s*tunai\s*gratis|klaim\s*hadiah|pencairan\s*dana|bagi-bagi\s*saldo|undian\s*berhadiah|giveaway\s*resmi|saldo.*masuk|cek\s*saldo|penarikan\s*dana|cairkan\s*saldo)\b/i.test(lower);
  if (isSaldoScam) {
    return {
      type: 'PHISHING',
      category: 'SECURITY',
      threatType: 'PHISHING',
      title: '🛡️ *PERINGATAN KERAS DARI CYBER SECURITY: PENIPUAN SALDO & PHISHING* 🛡️',
      threatHeader: '📌 *Terdeteksi*: Modus Penipuan Saldo Masuk / Link Pencairan Palsu / Phishing',
      advice: '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
        '1. JANGAN PERNAH mengklik tautan/link yang menjanjikan saldo masuk, transfer gratis, hadiah tunai, atau undian!\n' +
        '2. JANGAN mengisi nomor rekening, PIN, atau kode OTP di tautan tidak resmi.\n\n' +
        '🛑 *SANKSI PENGAMANAN SIBER*:\n' +
        'Jika nomor Anda terus menyebarkan link penipuan serupa (indikasi akun telah dibajak), nomor Anda akan *SEKETIKA DI-KICK* demi melindungi rekening anggota grup!'
    };
  }

  // 4. Kata Kasar / Makian Hewan / Ujaran Kotor (Insult)
  // CATATAN: 'anjir', 'anjiir', 'njir', 'anjrit' adalah kata seru slang santai dan TIDAK DIPERINGATKAN.
  // Makian hewan asli & ujaran kotor: anjing, babi, bagong, monyet, kunyuk, asu, bangsat, bajingan, kontol, memek, pantek, dll.
  const isKasar = /\b(anjing|anying|anyink|ajg|babi|babik|bagong|monyet|kunyuk|bangsat|bajingan|kontol|kntl|memek|mmk|pantek|pepek|itil|jembut|peler|puki|pukimak|asu|perek|lonte|jablay|tolol|goblok|bego|idiot|bodoh|setan|iblis|sontoloyo|bangke|tai|kehed|belegug|modar|jancuk|jancok|dancok)\b/i.test(lower);
  if (isKasar) {
    return {
      type: 'INSULT',
      category: 'MODERATION',
      rule: 'INSULT',
      title: '⚠️ *PERINGATAN TATA KRAMA & ETIKA TUTUR KATA* ⚠️',
      threatHeader: '📌 *Terdeteksi*: Penggunaan Kata Kasar / Hinaan / Makian Tidak Pantas',
      advice: '💡 *HIMBAUAN ETIKA*:\n' +
        'Mohon jaga lisan dan kesopanan tutur kata saat berkomunikasi di grup. Mari saling menghargai sesama warga perantau.'
    };
  }

  // 5. Konten Vulgar / Pornografi / Asusila / LC (Lady Companion) / Open BO / Prostitusi
  const isPornOrLc = /\b(lc|lady\s*companion|purel|pemandu\s*lagu|pemandu\s*karaoke|open\s*bo|openbo|bo\s*include|ava\s*bo|bokingan|bispak|bispun|michat|vcs|colmek|coli|bokep|porno|bugil|telanjang|pap\s*tt|pap\s*bugil|sange|ngentot|ngewe|lendir|lonte|perek|pelacur|pijat\s*plus|spa\s*plus|massage\s*plus|therapis\s*plus)\b/i.test(lower);
  if (isPornOrLc) {
    return {
      type: 'INAPPROPRIATE_BEHAVIOR',
      category: 'MODERATION',
      rule: 'INAPPROPRIATE_BEHAVIOR',
      title: '⛔ *PERINGATAN KERAS CYBER SECURITY: LARANGAN KONTEN VULGAR / PORNO / LC / ASUSILA* ⛔',
      threatHeader: '📌 *Terdeteksi*: Konten Vulgar / Pornografi / Ajakan Asusila / LC / Prostitusi',
      advice: '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY & PENGURUS*:\n' +
        'Grup Paguyuban Sunda Rantau Jogja (SRJ) adalah wadah silaturahmi perantau yang terhormat, sopan, dan bermartabat.\n' +
        'Dilarang keras menyebarkan tulisan berbau pornografi, ajakan LC/karaoke malam, open BO, maupun konten asusila lainnya!\n\n' +
        '🛑 *SANKSI TEGAS*:\n' +
        '*1 KALI LAGI* terdeteksi membagikan konten asusila, nomor Anda akan *LANGSUNG DI-KICK DARI GRUP*!'
    };
  }

  // 6. Dugem / Miras / Mabuk / Narkoba / Maksiat Lainnya (Pengecualian: Mabuk Perjalanan / Motion Sickness)
  const isMotionSickness = /mab[ou]k\s*(perjalanan|darat|laut|udara|mobil|bis|bus|kereta|pesawat|kendaraan|jalan)|obat\s*mab[ou]k|antimo/i.test(lower);
  const isMaksiat = !isMotionSickness && /\b(dugem|mabuk\s*bareng|miras|oplosan|pesta\s*miras|ciu|arak|tuak|mendem|ngablu|sabu|ganja|inex|ekstasi|sinte|tramadol)\b/i.test(lower);
  if (isMaksiat) {
    return {
      type: 'INAPPROPRIATE_BEHAVIOR',
      category: 'MODERATION',
      rule: 'INAPPROPRIATE_BEHAVIOR',
      title: '⛔ *PERINGATAN KETERTIBAN: LARANGAN MAKSIAT & KONTEN TIDAK PANTAS* ⛔',
      threatHeader: '📌 *Terdeteksi*: Ajakan / Konten Tidak Pantas (Dugem / Miras / Mabuk / Narkoba)',
      advice: '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY & PENGURUS*:\n' +
        'Grup Paguyuban Sunda Rantau Jogja (SRJ) adalah wadah silaturahmi perantau yang tertib dan bermartabat. Dilarang keras mengajak pesta malam/dugem atau mabuk miras!\n\n' +
        '🛑 *SANKSI PELANGGARAN ATURAN*:\n' +
        '*1 KALI LAGI* melakukan tindakan yang sama, hak keanggotaan Anda akan dicabut dan Anda akan *LANGSUNG DI-KICK* dari paguyuban!'
    };
  }

  return null;
}

// =========================================================================
// ANTI-SPOOFING / DETEKSI DUPLIKASI TEMPLATE CYBER SECURITY
// Mendeteksi jika ada anggota yang meniru / menyalin template teks resmi
// =========================================================================
function inspectTemplateSpoofing(rawText) {
  const text = (rawText || '').trim();
  if (!text) return false;
  const lower = text.toLowerCase();

  // Pengecualian mutlak: Jika anggota meng-copy template biodata perkenalan (Nama, Asal Lembur, Di Jogja mana)
  // atau sedang mengisi data perkenalan, MAKA JANGAN PERNAH DIHAPUS!
  if (/\b(nama|asal\s*lembur|asal\s*kota|di\s*jogjana?)\s*[:=]/i.test(lower) || /•\s*nama/i.test(lower)) {
    return false;
  }

  const isSpoofing = 
    /srj\s*(guardian|cyber\s*guardian)/i.test(lower) ||
    /sistem\s*keamanan\s*siber/i.test(lower) ||
    /peringatan\s*keras\s*dari\s*cyber\s*security/i.test(lower) ||
    /peringatan\s*tata\s*krama\s*&\s*etika/i.test(lower) ||
    /peringatan\s*ketertiban:\s*larangan/i.test(lower) ||
    /sapaan\s*ramah\s*ti\s*cyber\s*security/i.test(lower) ||
    /sanksi\s*khusus\s*judol/i.test(lower) ||
    /sanksi\s*pengamanan\s*siber/i.test(lower) ||
    /pemberitahuan\s*keamanan\s*siber/i.test(lower);

  return Boolean(isSpoofing);
}

// =========================================================================
// SISTEM ANTI-SLEEP / KEEPAWAKE MACOS (Apple Silicon M3 / Intel)
// Menjaga CPU, memori, & WiFi tetap aktif meskipun layar padam/terkunci
// =========================================================================
let caffeinateProc = null;
if (process.platform === 'darwin' && !caffeinateProc) {
  try {
    const { spawn } = require('child_process');
    if (fs.existsSync('/usr/bin/caffeinate')) {
      caffeinateProc = spawn('/usr/bin/caffeinate', ['-i', '-s', '-m', '-w', String(process.pid)], {
        detached: true,
        stdio: 'ignore'
      });
      caffeinateProc.unref();
      console.log('[DAEMON-POWER] ☕ macOS Caffeinate aktif! Sistem dijaga tetap online & WiFi aktif meskipun layar padam/terkunci.');
    }
  } catch (cafErr) {
    console.warn('[DAEMON-POWER] Gagal mengaktifkan caffeinate:', cafErr.message);
  }
}

async function startWhatsAppDaemon(freshPairing = false) {
  if (connectionState === 'CONNECTING') {
    console.log('[DAEMON] Socket sedang dalam proses inisialisasi / handshake. Menunggu...');
    return;
  }

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  // Bersihkan seluruh interval dan socket lama agar tidak menumpuk saat rekoneksi
  clearSocketIntervals();
  if (currentSock) {
    try {
      currentSock.ev?.removeAllListeners();
      currentSock.ws?.close();
    } catch (e) {}
    currentSock = null;
  }

  connectionState = 'CONNECTING';

  console.log('====================================================');
  console.log('  SRJ GUARDIAN — AI WHATSAPP SECURITY & MODERATOR   ');
  console.log('  KOMUNITAS: SUNDA RANTAU JOGJA (SRJ)               ');
  console.log('  Prinsip: Silih Asah, Silih Asih, Silih Asuh       ');
  console.log('  Status: 24/7 WHATSAPP MULTI-DEVICE DAEMON ACTIVE  ');
  console.log('====================================================');

  try {
    const { 
      default: makeWASocket, 
      useMultiFileAuthState, 
      DisconnectReason, 
      Browsers,
      downloadMediaMessage,
      normalizeMessageContent,
      fetchLatestWaWebVersion,
      fetchLatestBaileysVersion
    } = await import('@whiskeysockets/baileys');

    let waVersion = [2, 3000, 1057137051];
    try {
      if (typeof fetchLatestWaWebVersion === 'function') {
        const res = await Promise.race([
          fetchLatestWaWebVersion({}),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))
        ]);
        if (Array.isArray(res?.version) && res.version.length === 3) {
          waVersion = res.version;
        }
      } else if (typeof fetchLatestBaileysVersion === 'function') {
        const res = await fetchLatestBaileysVersion();
        if (Array.isArray(res?.version) && res.version.length === 3) {
          waVersion = res.version;
        }
      }
      console.log(`[DAEMON-VERSION] Menggunakan versi WhatsApp Web terbaru: ${waVersion.join('.')}`);
    } catch (verErr) {
      console.warn(`[DAEMON-VERSION] Gagal cek versi terbaru, memakai fallback ${waVersion.join('.')}: ${verErr.message}`);
    }

    if (freshPairing && fs.existsSync(AUTH_FOLDER)) {
      console.log('[DAEMON] Membersihkan sesi lama untuk memulai pairing baru...');
      fs.rmSync(AUTH_FOLDER, { recursive: true, force: true });
    }

    if (!fs.existsSync(AUTH_FOLDER)) {
      fs.mkdirSync(AUTH_FOLDER, { recursive: true });
    }

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_FOLDER);

    const sock = makeWASocket({
      version: waVersion,
      auth: state,
      printQRInTerminal: false,
      browser: Browsers ? Browsers.macOS('Desktop') : ['Mac OS', 'Chrome', '14.4.1'],
      syncFullHistory: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 30000
    });

    currentSock = sock;

    // Pastikan antrean offline selesai terkuras sehingga pesan/panggilan real-time langsung mengalir
    let offlineBatchDone = false;
    let offlineBatchDoneAt = 0;
    let offlineDrainInterval = null;
    let lastInboundStanzaAt = Date.now();
    let lastOfflineBatchSentAt = 0;

    const markInboundStanza = () => {
      lastInboundStanzaAt = Date.now();
    };
    sock.ws.on('CB:message', (node) => {
      markInboundStanza();
      const from = node?.attrs?.from || '';
      if (from && !from.endsWith('@g.us') && !from.includes('broadcast') && !from.endsWith('@newsletter')) {
        console.log('[RAW-WS-DM]', JSON.stringify({ from, participant: node?.attrs?.participant, type: node?.attrs?.type, offline: node?.attrs?.offline, t: node?.attrs?.t, id: node?.attrs?.id }));
      }
    });
    sock.ws.on('CB:notification', markInboundStanza);
    sock.ws.on('CB:receipt', markInboundStanza);
    sock.ws.on('CB:call', (node) => {
      markInboundStanza();
      console.log('[RAW-WS-CALL]', JSON.stringify(node?.attrs), 'children:', JSON.stringify((node?.content || []).map(c => ({ tag: c?.tag, attrs: c?.attrs }))));
    });

    sock.ws.on('CB:ib,,offline_preview', (node) => {
      offlineBatchDone = false;
      lastOfflineBatchSentAt = Date.now();
      console.log('[RAW-WS-OFFLINE-PREVIEW]', JSON.stringify(node));
      if (offlineDrainInterval) clearInterval(offlineDrainInterval);
      offlineDrainInterval = setInterval(async () => {
        if (offlineBatchDone) {
          clearInterval(offlineDrainInterval);
          offlineDrainInterval = null;
          return;
        }
        const isAlive = (sock?.ws?.isOpen || sock?.ws?.socket?.readyState === 1);
        if (!isAlive) return;
        const nowMs = Date.now();
        if (nowMs - lastInboundStanzaAt >= 1200 && nowMs - lastOfflineBatchSentAt >= 2000) {
          lastOfflineBatchSentAt = nowMs;
          console.log('[DAEMON-OFFLINE-DRAIN] Menguras sisa antrean offline (offline_batch count=1000)...');
          await sock.sendNode({
            tag: 'ib',
            attrs: {},
            content: [{ tag: 'offline_batch', attrs: { count: '1000' } }]
          }).catch(e => console.warn('[DAEMON-OFFLINE-DRAIN] Error sendNode:', e.message));
        }
      }, 1500);
      activeSocketIntervals.push(offlineDrainInterval);
    });

    sock.ws.on('CB:ib,,offline', (node) => {
      offlineBatchDone = true;
      offlineBatchDoneAt = Date.now();
      if (offlineDrainInterval) {
        clearInterval(offlineDrainInterval);
        offlineDrainInterval = null;
      }
      console.log('[RAW-WS-OFFLINE-DONE] ✅ Seluruh antrean offline selesai terkuras! Mode real-time penuh aktif:', JSON.stringify(node));
    });

    // Jika dalam 10 detik setelah terhubung tidak ada offline_preview, aktifkan mode real-time langsung
    setTimeout(() => {
      if (!offlineDrainInterval && !offlineBatchDone && connectionState === 'CONNECTED') {
        offlineBatchDone = true;
        offlineBatchDoneAt = Date.now();
      }
    }, 10000);

    // Active Network Keepalive Heartbeat: Jaga WiFi Mac & Socket tetap bangun 24 jam nonstop
    const networkKeepaliveInterval = setInterval(() => {
      try {
        const isAlive = (sock?.ws?.isOpen || sock?.ws?.socket?.readyState === 1);
        if (isAlive) {
          sock.ws.ping();
          writeWaState({ lastOnlineTimestamp: Date.now() });
        }
      } catch (e) {}
    }, 15000);
    activeSocketIntervals.push(networkKeepaliveInterval);

    sock.ev.on('creds.update', saveCreds);

    let isSyncingGroups = false;
    let lastSyncTime = 0;

    async function dispatchAnnouncementForGroup(targetJid, targetName, memberCount, triggerType) {
      try {
        const isAlive = connectionState === 'CONNECTED' && (sock?.ws?.isOpen || sock?.ws?.socket?.readyState === 1);
        if (!isAlive) return false;

        let liveName = targetName;
        let liveCount = memberCount;
        let mentionJids = [];

        try {
          const liveMeta = await sock.groupMetadata(targetJid);
          if (liveMeta?.subject) liveName = liveMeta.subject;
          if (Array.isArray(liveMeta?.participants)) {
            liveCount = liveMeta.participants.length;
            const myRaw = sock.user?.id ? sock.user.id.split(':')[0] : '';
            mentionJids = liveMeta.participants
              .map(p => p.id)
              .filter(id => Boolean(id) && (!myRaw || !id.startsWith(myRaw)));
          }
        } catch {}

        console.log(`[ANNOUNCEMENT-AI] 📣 Menyiapkan pengumuman [${triggerType}] untuk "${liveName}" (${liveCount} anggota, mention @semua: ${mentionJids.length})...`);
        const res = await fetch('http://127.0.0.1:3000/api/announcements/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            groupJid: targetJid,
            groupName: liveName,
            memberCount: liveCount,
            triggerType
          })
        });

        const data = await res.json();
        const messageText = data?.data?.messageText;
        if (res.ok && messageText) {
          await sock.sendMessage(targetJid, {
            text: messageText,
            mentions: mentionJids
          });
          console.log(`[ANNOUNCEMENT-AI] ✅ Pengumuman & motivasi (@semua -> ${mentionJids.length} peserta) terkirim ke "${liveName}" (${targetJid})!`);
          reportAiOfficeActivity(
            'announcements',
            triggerType === 'MORNING'
              ? `Kirim Sapaan Pagi (@semua)`
              : `Kirim Pengumuman (${liveCount} Anggota + @semua)`,
            messageText.slice(0, 140),
            liveName,
            'success'
          );
          return true;
        }
      } catch (err) {
        console.error(`[ANNOUNCEMENT-AI] Gagal mengirim pengumuman ke ${targetJid}:`, err.message);
      }
      return false;
    }

    triggerDispatchAnnouncements = async (overrideGroupJids, triggerType = 'SCHEDULED') => {
      const dbNow = readDb();
      const targetJids = Array.isArray(overrideGroupJids) && overrideGroupJids.length > 0
        ? overrideGroupJids
        : (dbNow?.announcementConfig?.targetGroupJids || []);
      const mode = triggerType === 'MORNING' ? 'MORNING' : 'SCHEDULED';
      const results = [];
      for (const gjid of targetJids) {
        const meta = dbNow?.monitoredGroups?.find(g => g.groupJid === gjid);
        const ok = await dispatchAnnouncementForGroup(gjid, meta?.groupName || 'SUNDA RANTAU JOGJA', meta?.memberCount || 0, mode);
        results.push({ groupJid: gjid, groupName: meta?.groupName || gjid, sent: ok });
        await new Promise(r => setTimeout(r, 1200));
      }
      return results;
    };

    function getWibClockInfo() {
      const now = new Date();
      const dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(now);
      const timeStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(now);
      const dayShort = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta',
        weekday: 'short'
      }).format(now);
      const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const [hh, mm] = timeStr.split(':').map(Number);
      return {
        dateStr,
        timeStr,
        totalMinutes: (hh * 60) + mm,
        dayOfWeek: dayMap[dayShort] ?? 0
      };
    }

    async function syncGroups(force = false) {
      if (isSyncingGroups) return 0;
      const now = Date.now();
      if (!force && now - lastSyncTime < 10000) return 0; // Debounce 10 detik kecuali force

      isSyncingGroups = true;
      lastSyncTime = now;
      let foundCount = 0;
      const pendingMilestones = [];

      try {
        const myJid = sock.user?.id ? sock.user.id.split(':')[0] + '@s.whatsapp.net' : '';
        const phone = sock.user?.id ? '+' + sock.user.id.split(':')[0].replace(/[^0-9]/g, '') : '';
        console.log(`[DAEMON-DISCOVERY] Memindai grup dari WhatsApp untuk nomor (${phone})...`);
        const participating = await sock.groupFetchAllParticipating();
        const groups = Object.values(participating || {});
        foundCount = groups.length;
        console.log(`[DAEMON-DISCOVERY] Ditemukan ${foundCount} grup di akun WhatsApp saat ini.`);

        const currentJids = new Set(groups.map(g => g.id));

        updateDb((db) => {
          if (!db.monitoredGroups) db.monitoredGroups = [];

          // Ambil map grup yang sudah ada
          const existingMap = new Map();
          for (const m of db.monitoredGroups) {
            if (currentJids.has(m.groupJid)) {
              existingMap.set(m.groupJid, m);
            }
          }

          const updatedList = [];

          for (const g of groups) {
            const isBotAdmin = g.participants?.some(p => p.id === myJid && (p.admin === 'admin' || p.admin === 'superadmin')) || false;
            const existing = existingMap.get(g.id);
            const isSrjOrSecurity = /srj|sunda|keamanan|security|rantau|jogja/i.test(g.subject || '');
            const memberCount = Array.isArray(g.participants) ? g.participants.length : (existing?.memberCount || 0);

            if (existing) {
              existing.groupName = g.subject || existing.groupName;
              existing.memberCount = memberCount;
              existing.autoDeleteThreats = isBotAdmin;
              // Jika grup bernuansa SRJ / Keamanan, pastikan aktif
              if (isSrjOrSecurity && !existing.isActive) {
                existing.isActive = true;
              }
              updatedList.push(existing);
            } else {
              // GRUP BARU TERDETEKSI:
              // Otomatis aktifkan jika bernuansa SRJ/Keamanan atau paguyuban!
              const newGrp = {
                id: `grp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                groupJid: g.id,
                groupName: g.subject || 'Grup WhatsApp',
                memberCount,
                isActive: isSrjOrSecurity, // Otomatis aktif untuk grup SRJ!
                autoScanUrls: true,
                autoModContent: true,
                socialCareEnabled: true,
                autoDeleteThreats: isBotAdmin,
                rulesSummary: g.desc || 'Grup Komunitas Sunda Rantau Jogja. Silih Asah, Silih Asih, Silih Asuh.',
                createdAt: new Date().toISOString()
              };
              updatedList.push(newGrp);
              console.log(`[DAEMON-DISCOVERY] Grup terdeteksi: "${g.subject}" (${memberCount} anggota, Status: ${isSrjOrSecurity ? 'OTOMATIS AKTIF' : 'NONAKTIF'}, Admin: ${isBotAdmin ? 'YA' : 'BELUM'})`);
            }
          }

          db.monitoredGroups = updatedList;

          // Inisialisasi konfigurasi pengumuman jika belum ada + evaluasi kelipatan anggota
          if (!db.announcementConfig) {
            const defaultTargets = updatedList
              .filter(g => g.isActive && /srj|sunda|rantau|jogja/i.test(g.groupName))
              .map(g => g.groupJid);
            db.announcementConfig = {
              enabled: true,
              targetGroupJids: defaultTargets,
              scheduleEnabled: true,
              scheduleFrequency: 'daily',
              scheduleTimeWib: '22:00',
              scheduleWeeklyDay: 1,
              milestoneEnabled: true,
              milestoneStep: 10,
              lastAnnouncedCountByGroup: {},
              updatedAt: new Date().toISOString()
            };
          }

          const cfg = db.announcementConfig;
          if (!cfg.lastAnnouncedCountByGroup) cfg.lastAnnouncedCountByGroup = {};
          const step = Math.max(1, Number(cfg.milestoneStep) || 10);

          if (cfg.enabled && cfg.milestoneEnabled && Array.isArray(cfg.targetGroupJids)) {
            for (const grp of updatedList) {
              if (!cfg.targetGroupJids.includes(grp.groupJid)) continue;
              const count = grp.memberCount || 0;
              if (count <= 0) continue;

              const currentMilestone = Math.floor(count / step) * step;
              const recorded = cfg.lastAnnouncedCountByGroup[grp.groupJid];

              if (recorded === undefined) {
                // Catat baseline awal tanpa memicu spam saat bot pertama aktif
                cfg.lastAnnouncedCountByGroup[grp.groupJid] = currentMilestone;
              } else if (currentMilestone > recorded && currentMilestone > 0) {
                cfg.lastAnnouncedCountByGroup[grp.groupJid] = currentMilestone;
                pendingMilestones.push({
                  groupJid: grp.groupJid,
                  groupName: grp.groupName,
                  memberCount: count
                });
              }
            }
          }
        });

        for (const item of pendingMilestones) {
          await dispatchAnnouncementForGroup(item.groupJid, item.groupName, item.memberCount, 'MILESTONE');
        }
      } catch (err) {
        console.error('[DAEMON-DISCOVERY] Gagal sinkronisasi grup:', err.message);
        if (err.message && err.message.includes('rate-overlimit')) {
          console.log('[DAEMON-DISCOVERY] Rate-limit WhatsApp aktif, pending sinkronisasi ulang selama 60 detik.');
          setTimeout(() => {
            lastSyncTime = 0;
            syncGroups(true);
          }, 60000);
        }
      } finally {
        isSyncingGroups = false;
      }
      return foundCount;
    }

    triggerSyncGroups = syncGroups;

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const dataUrl = await QRCode.toDataURL(qr, {
            width: 320,
            margin: 2,
            color: { dark: '#070A0D', light: '#FFFFFF' }
          });

          fs.writeFileSync(QR_FILE, dataUrl, 'utf-8');
          console.log('[DAEMON] >>> KODE QR ASLI WHATSAPP SIAP & TERSIMPAN! (Ukuran: ' + dataUrl.length + ')');

          writeWaState({
            status: 'PAIRING',
            qrCodeDataUrl: dataUrl,
            qrTimestamp: Date.now()
          });

          updateDb((db) => {
            db.whatsappConnection.status = 'PAIRING';
            db.whatsappConnection.qrCodeData = dataUrl;
          });
        } catch (qrErr) {
          console.error('[DAEMON] QR generation error:', qrErr);
        }
      }

      if (connection === 'close') {
        connectionState = 'DISCONNECTED';
        clearSocketIntervals();
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        console.log(`[DAEMON] Connection closed (${statusCode}). Reconnecting: ${shouldReconnect}`);

        if (fs.existsSync(QR_FILE)) {
          try { fs.unlinkSync(QR_FILE); } catch (e) {}
        }

        if (shouldReconnect) {
          writeWaState({
            status: 'CONNECTING',
            lastDisconnectReason: String(statusCode || 'closed')
          });

          // Bersihkan listener dan socket yang terputus
          try {
            sock.ev?.removeAllListeners();
            sock.ws?.close();
          } catch (e) {}
          if (currentSock === sock) currentSock = null;

          if (statusCode === 440) {
            scheduleReconnect(8000, 'Koneksi digantikan (Error 440)');
          } else if (statusCode === 515) {
            scheduleReconnect(2000, 'Restart diperlukan (515)');
          } else if (statusCode === 428) {
            scheduleReconnect(4000, 'Precondition required (428)');
          } else {
            scheduleReconnect(3000, `Koneksi terputus (${statusCode || 'network drop'})`);
          }
        } else {
          // Logged out
          console.log('[DAEMON] Sesi WhatsApp telah logout.');
          if (fs.existsSync(AUTH_FOLDER)) {
            fs.rmSync(AUTH_FOLDER, { recursive: true, force: true });
          }
          writeWaState({
            status: 'DISCONNECTED',
            phoneNumber: null,
            qrCodeDataUrl: null,
            pairingCode: null
          });
          updateDb((db) => {
            db.whatsappConnection.status = 'DISCONNECTED';
            db.whatsappConnection.phoneNumber = null;
            db.whatsappConnection.qrCodeData = null;
            db.whatsappConnection.coAdminVerified = false;
          });
        }
      } else if (connection === 'open') {
        connectionState = 'CONNECTED';
        const botJid = sock.user?.id || '';
        const phone = '+' + botJid.split(':')[0].replace(/[^0-9]/g, '');
        console.log(`[DAEMON] SUKSES! Bot WhatsApp terhubung dengan nomor: ${phone}`);

        if (fs.existsSync(QR_FILE)) {
          try { fs.unlinkSync(QR_FILE); } catch (e) {}
        }

        currentPairingCode = null;

        writeWaState({
          status: 'CONNECTED',
          phoneNumber: phone,
          qrCodeDataUrl: null,
          pairingCode: null,
          lastConnectedAt: new Date().toISOString(),
          lastOnlineTimestamp: Date.now()
        });

        updateDb((db) => {
          db.whatsappConnection.status = 'CONNECTED';
          db.whatsappConnection.phoneNumber = phone;
          db.whatsappConnection.qrCodeData = null;
          db.whatsappConnection.lastConnectedAt = new Date().toISOString();
          db.whatsappConnection.coAdminVerified = true;
        });

        // Tunggu 2.5 detik agar koneksi WebSocket stabil sebelum query grup ke WhatsApp
        setTimeout(async () => {
          await syncGroups(true);
        }, 2500);
      }
    });

    sock.ev.on('groups.update', async (ev) => {
      console.log('[DAEMON-EVENT] groups.update terdeteksi!');
      await syncGroups(true);
    });

    sock.ev.on('groups.upsert', async (newGroups) => {
      console.log(`[DAEMON-EVENT] groups.upsert terdeteksi: ${newGroups?.length || 0} grup baru.`);
      await syncGroups(true);
    });

    sock.ev.on('group-participants.update', async (ev) => {
      try {
        if (!offlineBatchDone || (Date.now() - offlineBatchDoneAt < 5000)) {
          // Saat menguras antrean offline lama, tandai saja anggota tanpa mengirim sapaan spam
          if (ev.action === 'add' && Array.isArray(ev.participants)) {
            updateDb((db) => {
              if (!Array.isArray(db.welcomedMembers)) db.welcomedMembers = [];
              for (const p of ev.participants) {
                const rawP = typeof p === 'string' ? p : (p?.id || p?.jid || '');
                const num = rawP.replace(/[^0-9]/g, '');
                if (num && !db.welcomedMembers.includes(num)) db.welcomedMembers.push(num);
              }
            });
          }
          return;
        }
        console.log(`[DAEMON-EVENT] group-participants.update: ${ev.id} (${ev.action})`);
        await syncGroups(true);

        // =========================================================================
        // FITUR SAPAAN HALUS TI CYBER SECURITY: ANGGOTA BARU GABUNG (1 KALI PER NOMOR)
        // =========================================================================
        if (ev.action === 'add' && Array.isArray(ev.participants)) {
          const groupJid = ev.id;
          const dbCheck = readDb() || {};
          if (!Array.isArray(dbCheck.welcomedMembers)) {
            dbCheck.welcomedMembers = [];
          }
          const welcomedSet = new Set(dbCheck.welcomedMembers);
          const myNum = sock.user?.id ? sock.user.id.split(':')[0].replace(/[^0-9]/g, '') : '';

          for (const participant of ev.participants) {
            const rawParticipant = typeof participant === 'string' ? participant : (participant?.id || participant?.jid || '');
            const phoneNum = rawParticipant.replace(/[^0-9]/g, '');
            if (!phoneNum || phoneNum === myNum) continue;

            // Aturan ketat: per nomor hanya 1 kali sambutan seumur hidup
            if (welcomedSet.has(phoneNum)) {
              console.log(`[WELCOME-GUARD] Nomor +${phoneNum} sudah pernah disapa sebelumnya. Melewati sambutan.`);
              continue;
            }

            // Jangan kirim sapaan jika socket belum sepenuhnya stabil terhubung (menghindari spam saat sync history)
            const isSocketReady = connectionState === 'CONNECTED' && (sock?.ws?.isOpen || sock?.ws?.socket?.readyState === 1);
            if (!isSocketReady) {
              console.log(`[WELCOME-GUARD] Socket belum sepenuhnya stabil (status: ${connectionState}). Menandai +${phoneNum} tanpa spam.`);
              welcomedSet.add(phoneNum);
              updateDb((db) => {
                if (!Array.isArray(db.welcomedMembers)) db.welcomedMembers = [];
                if (!db.welcomedMembers.includes(phoneNum)) {
                  db.welcomedMembers.push(phoneNum);
                }
              });
              continue;
            }

            // Catat ke memori dan database secara permanen
            welcomedSet.add(phoneNum);
            updateDb((db) => {
              if (!Array.isArray(db.welcomedMembers)) db.welcomedMembers = [];
              if (!db.welcomedMembers.includes(phoneNum)) {
                db.welcomedMembers.push(phoneNum);
              }
            });

            // 1. Pesan Pertama: Sapaan Ramah ti Cyber Security SRJ
            const welcomeGreeting = 
              `Sampurasun Kang/Teh @${phoneNum}! 🙏\n` +
              `Wilujeng sumping di grup resmi Paguyuban Sunda Rantau Jogja (SRJ).\n\n` +
              `🛡️ *Sapaan Ramah ti Cyber Security SRJ*:\n` +
              `Selamat bergabung di wadah silaturahmi perantau asal Tanah Sunda (Jawa Barat & Banten) di Daerah Istimewa Yogyakarta.\n\n` +
              `Paguyuban ini berlandaskan falsafah luhur leluhur urang Sunda:\n` +
              `✨ *Silih Asah, Silih Asih, Silih Asuh* ✨\n` +
              `_Nulung ka nu butuh, nalang ka nu susah._\n\n` +
              `Mugi-mugi betah, guyub rukun, berkah, sareng tiasa silih rojong di tanah perantauan. Rahayu! 🤝`;

            // 2. Pesan Kedua: Format Biodata Khusus untuk Disalin & Diisi Anggota Baru
            const biodataTemplate = 
              `Mangga Kang/Teh disalin (copy) kanggo nepangkeun supados langkung wanoh & akrab:\n\n` +
              `• *Nama*:\n` +
              `• *Asal Lembur* (Kab/Kota di Jabar/Banten):\n` +
              `• *Di Jogjana di mana* (Daerah/Wilayah di Jogja):`;

            console.log(`[WELCOME-GUARD] Mengirim sapaan resmi (Pesan 1) ke +${phoneNum} di grup ${groupJid}...`);
            await sock.sendMessage(groupJid, {
              text: welcomeGreeting,
              mentions: [rawParticipant]
            }).catch(err => console.error('[WELCOME-GUARD] Gagal kirim sambutan:', err.message));

            // Jeda 1 detik lalu kirim format biodata perkenalan (Pesan 2)
            setTimeout(async () => {
              try {
                console.log(`[WELCOME-GUARD] Mengirim format biodata perkenalan (Pesan 2) ke grup ${groupJid}...`);
                await sock.sendMessage(groupJid, { text: biodataTemplate });
              } catch (e) {
                console.error('[WELCOME-GUARD] Gagal kirim template biodata:', e.message);
              }
            }, 1000);
          }
        }
      } catch (err) {
        console.error('[DAEMON-EVENT] Error on group-participants.update:', err.message);
      }
    });

    // Auto-sync berkala setiap 10 menit agar tidak memicu rate-overlimit dari WhatsApp
    const periodicGroupSync = setInterval(async () => {
      try {
        if (currentSock && sock?.user?.id) {
          await syncGroups(false);
        }
      } catch (e) {}
    }, 10 * 60 * 1000);
    activeSocketIntervals.push(periodicGroupSync);

    // =========================================================================
    // PENJADWAL OTOMATIS PENGUMUMAN ANGGOTA & MOTIVASI AI GEMINI
    // Memeriksa jadwal rutin harian/mingguan (WIB) setiap 60 detik
    // =========================================================================
    const announcementScheduler = setInterval(async () => {
      try {
        const isAlive = connectionState === 'CONNECTED' && (sock?.ws?.isOpen || sock?.ws?.socket?.readyState === 1);
        if (!isAlive) return;

        const dbNow = readDb();
        const cfg = dbNow?.announcementConfig;
        if (!cfg || !cfg.enabled) return;
        if (!Array.isArray(cfg.targetGroupJids) || cfg.targetGroupJids.length === 0) return;

        const wib = getWibClockInfo();

        // 1. Sapaan Pagi Semangat & @semua (default 07:00 WIB)
        if (cfg.morningEnabled !== false && cfg.lastMorningSentDate !== wib.dateStr) {
          const [mornH, mornM] = (cfg.morningTimeWib || '07:00').split(':').map(Number);
          const morningTotalMinutes = (mornH * 60) + mornM;
          if (wib.totalMinutes >= morningTotalMinutes && wib.totalMinutes <= morningTotalMinutes + 59) {
            updateDb((db) => {
              if (db.announcementConfig) {
                db.announcementConfig.lastMorningSentDate = wib.dateStr;
                db.announcementConfig.updatedAt = new Date().toISOString();
              }
            });

            for (const groupJid of cfg.targetGroupJids) {
              const groupMetaDb = dbNow.monitoredGroups?.find(g => g.groupJid === groupJid);
              let groupName = groupMetaDb?.groupName || 'SUNDA RANTAU JOGJA';
              let memberCount = groupMetaDb?.memberCount || 0;
              try {
                const liveMeta = await sock.groupMetadata(groupJid);
                if (liveMeta?.subject) groupName = liveMeta.subject;
                if (Array.isArray(liveMeta?.participants)) {
                  memberCount = liveMeta.participants.length;
                }
              } catch {}
              await dispatchAnnouncementForGroup(groupJid, groupName, memberCount, 'MORNING');
              await new Promise(r => setTimeout(r, 1500));
            }
          }
        }

        // 2. Pengumuman Anggota & Pesan Hari Ini Malam (default 22:00 WIB)
        if (!cfg.scheduleEnabled) return;
        if (cfg.lastDailySentDate === wib.dateStr) return;

        if (cfg.scheduleFrequency === 'weekly' && wib.dayOfWeek !== Number(cfg.scheduleWeeklyDay)) {
          return;
        }

        const [schedH, schedM] = (cfg.scheduleTimeWib || '22:00').split(':').map(Number);
        const scheduledTotalMinutes = (schedH * 60) + schedM;

        // Kirim jika waktu WIB saat ini berada dalam rentang [jam jadwal, jam jadwal + 59 menit]
        if (wib.totalMinutes < scheduledTotalMinutes || wib.totalMinutes > scheduledTotalMinutes + 59) {
          return;
        }

        // Kunci tanggal kirim segera sebelum mengirim agar tidak terpicu ganda
        updateDb((db) => {
          if (db.announcementConfig) {
            db.announcementConfig.lastDailySentDate = wib.dateStr;
            db.announcementConfig.updatedAt = new Date().toISOString();
          }
        });

        for (const groupJid of cfg.targetGroupJids) {
          const groupMetaDb = dbNow.monitoredGroups?.find(g => g.groupJid === groupJid);
          let groupName = groupMetaDb?.groupName || 'SUNDA RANTAU JOGJA';
          let memberCount = groupMetaDb?.memberCount || 0;

          try {
            const liveMeta = await sock.groupMetadata(groupJid);
            if (liveMeta?.subject) groupName = liveMeta.subject;
            if (Array.isArray(liveMeta?.participants)) {
              memberCount = liveMeta.participants.length;
            }
          } catch {}

          await dispatchAnnouncementForGroup(groupJid, groupName, memberCount, 'SCHEDULED');
          await new Promise(r => setTimeout(r, 1500));
        }
      } catch (schedErr) {
        console.error('[ANNOUNCEMENT-SCHED] Error scheduler:', schedErr.message);
      }
    }, 60 * 1000);
    activeSocketIntervals.push(announcementScheduler);

    // =========================================================================
    // FITUR DETEKSI WAKE-FROM-SLEEP: DETEKSI KETIKA LAPTOP BANGUN DARI TIDUR
    // =========================================================================
    let lastHeartbeat = Date.now();
    const sleepDetector = setInterval(async () => {
      const now = Date.now();
      const elapsed = now - lastHeartbeat;
      lastHeartbeat = now;

      // Jika jeda timer 3 detik tiba-tiba melompat lebih dari 10 detik,
      // artinya laptop baru saja dibuka atau dibangunkan dari mode Sleep / Layar Ditutup!
      if (elapsed > 10000) {
        const sleepSec = Math.round(elapsed / 1000);
        console.log(`[DAEMON-WAKE] ☀️ LAPTOP BARU SAJA BANGUN DARI TIDUR! (Sleep terdeteksi selama ~${sleepSec} detik)`);
        console.log('[DAEMON-WAKE] Memulihkan koneksi & memindai ulang seluruh grup WhatsApp secara instan...');

        // Beri jeda 2.5 detik agar kartu WiFi / jaringan laptop stabil terhubung ke internet
        setTimeout(async () => {
          try {
            if (currentSock) {
              await syncGroups(true);
              console.log('[DAEMON-WAKE] ✅ Sinkronisasi grup pasca bangun tidur selesai!');
            }
          } catch (wakeErr) {
            console.error('[DAEMON-WAKE] Gagal sinkronisasi saat bangun tidur:', wakeErr.message);
          }
        }, 2500);
      }
    }, 3000);
    activeSocketIntervals.push(sleepDetector);

    // =========================================================================
    // TAMENG PRIVASI 1: AUTO-REJECT PANGGILAN SUARA / VIDEO (ANTI-STALKER)
    // =========================================================================
    const processedCallIds = new Set();
    sock.ev.on('call', async (callEvents) => {
      try {
        for (const call of callEvents || []) {
          console.log(`[CALL-GUARD-EVENT] status=${call.status} from=${call.from} chatId=${call.chatId} callerPn=${call.callerPn || '-'} id=${call.id} offline=${Boolean(call.offline)}`);

          if (call.status === 'offer' || call.status === 'ringing') {
            if (!call.id || processedCallIds.has(call.id)) continue;
            processedCallIds.add(call.id);
            if (processedCallIds.size > 500) {
              const firstCall = processedCallIds.values().next().value;
              processedCallIds.delete(firstCall);
            }

            const callAgeSec = call.date ? (Date.now() - new Date(call.date).getTime()) / 1000 : 0;
            if (call.offline && callAgeSec > 120) {
              console.log(`[CALL-GUARD] Melewati riwayat panggilan lama (${Math.round(callAgeSec)}s lalu).`);
              continue;
            }

            console.log(`[CALL-GUARD] 🚨 Panggilan terdeteksi dari ${call.from} (PN: ${call.callerPn || '-'}, id: ${call.id}). Menolak otomatis & mengirim peringatan...`);
            reportAiOfficeActivity(
              'privacy',
              'Tolak Panggilan Masuk Otomatis',
              `Menolak panggilan (${call.callerPn || call.from}) & mengirim peringatan keamanan siber.`,
              'Jalur Pribadi (Call)',
              'warning'
            );

            // 1. Tolak panggilan tanpa memblokir pengiriman pesan peringatan (timeout 4 detik)
            const rejectTargets = [...new Set([call.from, call.chatId].filter(Boolean))];
            for (const target of rejectTargets) {
              Promise.race([
                sock.rejectCall(call.id, target),
                new Promise((_, rej) => setTimeout(() => rej(new Error('rejectCall timeout 4s')), 4000))
              ])
                .then(() => console.log(`[CALL-GUARD] ✅ Panggilan ${call.id} berhasil ditolak via ${target}`))
                .catch(e => console.warn(`[CALL-GUARD] rejectCall (${target}) info:`, e.message));
            }

            // 2. Langsung kirim pesan peringatan otomatis ke penelpon
            const rejectNotice = `🛡️ *SRJ CYBER GUARDIAN — SISTEM KEAMANAN SIBER* 🛡️\n\n` +
              `⚠️ *PANGGILAN DITOLAK OTOMATIS*\n\n` +
              `Nomor ini dikelola langsung oleh *Cyber Security Paguyuban Sunda Rantau Jogja (SRJ)*.\n` +
              `• Jalur ini beroperasi 24 jam dan *TIDAK MENERIMA* panggilan suara atau video dalam bentuk apa pun.\n` +
              `• Semua riwayat panggilan masuk dicatat oleh sistem keamanan siber.\n\n` +
              `_Untuk keperluan paguyuban, silakan hubungi nomor resmi Pengurus SRJ._`;

            const notifyTargets = [...new Set([call.callerPn, call.chatId, call.from].filter(Boolean))];
            let noticeSent = false;
            for (const dest of notifyTargets) {
              if (noticeSent) break;
              try {
                await sock.sendMessage(dest, { text: rejectNotice });
                noticeSent = true;
                console.log(`[CALL-GUARD] ✅ Peringatan panggilan ditolak terkirim ke ${dest}`);
              } catch (sendErr) {
                console.warn(`[CALL-GUARD] Gagal kirim peringatan ke ${dest}:`, sendErr.message);
              }
            }
          }
        }
      } catch (callErr) {
        console.error('[CALL-GUARD] Error menangani panggilan:', callErr.message);
      }
    });

    // Inbound Message Ingestion & Buffer
    const recentGroupMessages = new Map();
    const recentDmReplies = new Map();

    const processedMessageIds = new Set();

    async function handleOneMessage(msg, isBacklog = false) {
      try {
        if (!msg || !msg.message || msg.key?.fromMe) return;

        const remoteJid = msg.key?.remoteJid || '';
        // 1. FILTER INSTAN: Abaikan siaran status WhatsApp (status@broadcast) dan Saluran (@newsletter)
        if (remoteJid === 'status@broadcast' || remoteJid.includes('broadcast') || remoteJid.endsWith('@newsletter')) return;

      const msgId = msg.key?.id;
      if (!msgId || processedMessageIds.has(msgId)) return;
      processedMessageIds.add(msgId);
      if (processedMessageIds.size > 5000) {
        const first = processedMessageIds.values().next().value;
        processedMessageIds.delete(first);
      }

      // Parse timestamp secara aman (termasuk protobuf Long { low, high })
      const rawTs = msg.messageTimestamp;
      const timestampSec = (typeof rawTs === 'object' && rawTs !== null)
        ? Number(rawTs.low ?? rawTs.toNumber?.() ?? Math.floor(Date.now() / 1000))
        : Number(rawTs || Math.floor(Date.now() / 1000));
      const ageSeconds = (Date.now() / 1000) - timestampSec;
      const isGroup = remoteJid.endsWith('@g.us');

      // ANTI-SPAM CHAT LAMA:
      // - Untuk GRUP: hanya proses pesan real-time <= 120 detik (dan abaikan 'append' sebelum bot menyala)
      // - Untuk JAPRI (DM): balas semua chat pribadi <= 120 detik meskipun sempat tertahan saat restart
      if (ageSeconds > 120) {
        if (!isGroup) {
          console.log(`[PRIVACY-GUARD-SKIP] Melewati japri lama dari ${remoteJid} (umur: ${Math.round(ageSeconds)}s)`);
        }
        return { actionTaken: false };
      }
      if (isGroup && isBacklog && timestampSec < daemonBootSec - 15) return { actionTaken: false };
      const groupJid = remoteJid;
      const senderJid = msg.key.participant || remoteJid;
      const senderName = msg.pushName || 'Warga Rantau';

      // =========================================================================
      // EKSTRAKSI PESAN & UNPACK DISAPPEARING / VIEW ONCE (NORMALIZED)
      // =========================================================================
      const normalized = typeof normalizeMessageContent === 'function'
        ? (normalizeMessageContent(msg.message) || msg.message)
        : msg.message;
      const rawContent = normalized || msg.message;

      // Abaikan paket sistem internal WhatsApp (protocolMessage, reactionMessage, key distribution)
      if (
        rawContent?.protocolMessage ||
        rawContent?.senderKeyDistributionMessage ||
        rawContent?.reactionMessage ||
        rawContent?.pollUpdateMessage
      ) {
        return { actionTaken: false };
      }

      const viewOnceMsg = msg.message?.viewOnceMessage?.message || 
                           msg.message?.viewOnceMessageV2?.message || 
                           msg.message?.viewOnceMessageV2Extension?.message ||
                           msg.message?.ephemeralMessage?.message?.viewOnceMessage?.message ||
                           msg.message?.ephemeralMessage?.message?.viewOnceMessageV2?.message;

      const innerMsg = viewOnceMsg || rawContent;
      const isViewOnce = Boolean(viewOnceMsg);
      const imageMsg = innerMsg?.imageMessage;
      const videoMsg = innerMsg?.videoMessage;
      const stickerMsg = innerMsg?.stickerMessage;
      const isSticker = Boolean(stickerMsg);

      const text = 
        innerMsg?.conversation || 
        innerMsg?.extendedTextMessage?.text || 
        imageMsg?.caption || 
        videoMsg?.caption || 
        innerMsg?.documentWithCaptionMessage?.message?.documentMessage?.caption ||
        innerMsg?.documentMessage?.fileName ||
        '';

      // =========================================================================
      // TAMENG PRIVASI 2: AUTO-RESPONDER JAPRI & BLOKIR PELACAKAN PRIBADI
      // Jalankan SEBELUM filter media agar DM berupa file/dokumen/VN/pesan sementara tetap dibalas!
      // =========================================================================
      if (!isGroup) {
        console.log(`[PRIVACY-GUARD] Pesan japri masuk dari ${senderJid} (${senderName}): ${(text || '[Media/File/Pesan Pribadi]').slice(0, 45)}...`);

        // Cooldown singkat (10 detik) per nomor agar responsif saat dites namun tetap aman dari flooding
        const now = Date.now();
        const dmKey = senderJid.split('@')[0] || senderJid;
        const lastReplied = recentDmReplies.get(dmKey) || 0;
        if (now - lastReplied > 10 * 1000) {
          recentDmReplies.set(dmKey, now);
          reportAiOfficeActivity(
            'privacy',
            'Balas Otomatis Tameng Japri',
            `Menolak chat pribadi dari ${senderName} & mengirim pemberitahuan Cyber Security SRJ.`,
            'Chat Pribadi (DM)',
            'info'
          );

          const autoReplyDm = `🛡️ *SRJ CYBER GUARDIAN — SISTEM KEAMANAN SIBER* 🛡️\n\n` +
            `Sampurasun Kang/Teh _${senderName}_.\n` +
            `Nomor ini dikelola langsung oleh *Cyber Security Paguyuban Sunda Rantau Jogja (SRJ)*.\n\n` +
            `📌 *Pemberitahuan Keamanan Siber*:\n` +
            `1. Akun ini dioperasikan langsung oleh Cyber Security SRJ, bukan nomor pribadi.\n` +
            `2. Sistem *TIDAK MEMBUKA LINK / FILE* apa pun yang dikirim melalui jalur pribadi demi keamanan siber.\n` +
            `3. Nomor ini tidak melayani obrolan pribadi (japri) maupun panggilan telepon.\n\n` +
            `_Untuk urusan paguyuban, silakan berinteraksi di dalam grup resmi atau hubungi kontak Pengurus Paguyuban Sunda Rantau Jogja._`;

          const replyTargets = [groupJid, msg.key?.remoteJidAlt].filter(Boolean);
          let sent = false;
          for (const target of replyTargets) {
            if (sent) break;
            console.log(`[PRIVACY-GUARD] Mengirim auto-reply japri ke ${target}...`);
            try {
              await sock.sendMessage(target, { text: autoReplyDm }, { quoted: msg });
              sent = true;
              console.log(`[PRIVACY-GUARD] ✅ Berhasil kirim auto-reply japri ke ${target}`);
            } catch (e1) {
              try {
                await sock.sendMessage(target, { text: autoReplyDm });
                sent = true;
                console.log(`[PRIVACY-GUARD] ✅ Berhasil kirim auto-reply japri (tanpa quote) ke ${target}`);
              } catch (e2) {
                console.error(`[PRIVACY-GUARD] Gagal kirim auto-reply japri ke ${target}:`, e2.message);
              }
            }
          }
        } else {
          console.log(`[PRIVACY-GUARD] Pesan japri dari ${senderJid} diabaikan (cooldown aktif).`);
        }
        return { actionTaken: true }; // Hentikan di sini, jangan teruskan pesan japri ke pipeline moderasi grup
      }

      // Jika di grup tidak ada teks DAN bukan berkas gambar/video/stiker, lewati
      if (!text.trim() && !imageMsg && !videoMsg && !stickerMsg) return;

      // Download buffer media jika pesan berupa gambar / video / view once / stiker (DENGAN TIMEOUT AMAN 4s)
      let mediaBase64 = null;
      let mediaMimeType = null;
      if (imageMsg || videoMsg || stickerMsg) {
        // HANYA unduh jika ini Foto Sekali Lihat (View Once), Stiker, ATAU pesan langsung (live)
        // Backlog media lama saat offline diabaikan agar soket tidak beku
        if (isViewOnce || isSticker || !isBacklog || ageSeconds <= 60) {
          try {
            mediaMimeType = stickerMsg?.mimetype || imageMsg?.mimetype || videoMsg?.mimetype || (stickerMsg ? 'image/webp' : (imageMsg ? 'image/jpeg' : 'video/mp4'));
            if (isViewOnce) {
              console.log(`[VIEW-ONCE-GUARD] 👁️ Foto sekali lihat (View Once) terdeteksi dari ${senderName} (${senderJid}) di ${groupJid}! Membuka & mendekripsi media...`);
            } else if (isSticker) {
              console.log(`[STICKER-GUARD] 🎨 Stiker WhatsApp diterima dari ${senderName} (${senderJid}) di ${groupJid}. Mengunduh & memeriksa stiker...`);
            }
            const downloadPromise = downloadMediaMessage(
              msg,
              'buffer',
              {},
              { reuploadRequest: sock.updateMediaMessage }
            );
            const timeoutPromise = new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Media download timeout (4s)')), 4000)
            );
            const buffer = await Promise.race([downloadPromise, timeoutPromise]);
            if (buffer && buffer.length > 0) {
              if (isViewOnce) {
                console.log(`[VIEW-ONCE-GUARD] 🔓 Berhasil membuka & mendekripsi foto sekali lihat (${Math.round(buffer.length / 1024)} KB)`);
                reportAiOfficeActivity(
                  'scanner',
                  'Scan Foto Sekali Lihat (View Once)',
                  `Membuka & memeriksa keamanan foto View Once dari ${senderName} (${Math.round(buffer.length / 1024)} KB).`,
                  groupJid,
                  'warning'
                );
              } else if (isSticker) {
                console.log(`[STICKER-GUARD] 📦 Berhasil mengunduh stiker (${Math.round(buffer.length / 1024)} KB, ${mediaMimeType})`);
                reportAiOfficeActivity(
                  'scanner',
                  'Scan Stiker WhatsApp (Anti-18+)',
                  `Memeriksa stiker dari ${senderName} (${Math.round(buffer.length / 1024)} KB) terhadap konten 18+/sara.`,
                  groupJid,
                  'info'
                );
              }
              if (buffer.length < 5 * 1024 * 1024) {
                mediaBase64 = buffer.toString('base64');
              }
            }
          } catch (mediaErr) {
            console.warn('[MEDIA-INSPECT] Skip unduh media:', mediaErr.message);
          }
        }
      }

          // =========================================================================
          // DETEKSI OTOMATIS & PEMANTAUAN GRUP WHATSAPP
          // =========================================================================
          let dbCheck = readDb();
          let targetGroup = dbCheck?.monitoredGroups?.find(g => g.groupJid === groupJid);

          // Jika grup baru belum terdaftar di database, otomatis deteksi & daftarkan!
          if (!targetGroup) {
            console.log(`[DAEMON-DISCOVERY] 🚀 Aktivitas pesan terdeteksi dari grup baru: ${groupJid}`);
            try {
              const meta = await sock.groupMetadata(groupJid).catch(() => null);
              const myJid = sock.user?.id ? sock.user.id.split(':')[0] + '@s.whatsapp.net' : '';
              const isBotAdmin = meta?.participants?.some(p => p.id === myJid && (p.admin === 'admin' || p.admin === 'superadmin')) || false;
              const groupSubject = meta?.subject || 'Grup WhatsApp Baru';
              const isSrjOrSecurity = /srj|sunda|keamanan|security|rantau|jogja/i.test(groupSubject);

              targetGroup = {
                id: `grp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                groupJid,
                groupName: groupSubject,
                isActive: true, // Otomatis aktifkan agar langsung melindungi grup!
                autoScanUrls: true,
                autoModContent: true,
                socialCareEnabled: true,
                autoDeleteThreats: isBotAdmin,
                rulesSummary: meta?.desc || 'Grup Komunitas Sunda Rantau Jogja. Silih Asah, Silih Asih, Silih Asuh.',
                createdAt: new Date().toISOString()
              };

              updateDb((db) => {
                if (!db.monitoredGroups) db.monitoredGroups = [];
                if (!db.monitoredGroups.some(g => g.groupJid === groupJid)) {
                  db.monitoredGroups.push(targetGroup);
                }
              });

              console.log(`[DAEMON-DISCOVERY] ✅ Grup "${groupSubject}" berhasil didaftarkan & OTOMATIS DIAKTIFKAN untuk perlindungan siber! (Admin: ${isBotAdmin ? 'YA' : 'BELUM'})`);
            } catch (metaErr) {
              console.error('[DAEMON-DISCOVERY] Gagal mengambil metadata grup:', metaErr.message);
            }
          }

          if (!targetGroup || !targetGroup.isActive) {
            // Jika grup sengaja dinonaktifkan manual oleh admin di dashboard, abaikan pesan
            return;
          }

          // =========================================================================
          // FITUR PEMANGGILAN BOT MANUAL: KODE PERINTAH ADMIN (bot 01, bot 02, dst.)
          // =========================================================================
          const cleanText = text.trim();
          const matchBotCode = cleanText.match(/^(!|#|\/)?bot\s*(0[1-9]|[1-9])\b/i);
          const matchCodeBot = cleanText.match(/^(!|#|\/)?(0[1-9]|[1-9])\s*bot\b/i);
          const matchHelp = cleanText.match(/^(!|#|\/)?bot\s*(menu|help|panduan|info)\b|^(!|#|\/)?(menu|help|panduan|info)\s*bot\b/i);

          const isCmd = Boolean(matchBotCode || matchCodeBot || matchHelp);
          const code = matchBotCode 
            ? matchBotCode[2].padStart(2, '0') 
            : (matchCodeBot ? matchCodeBot[2].padStart(2, '0') : null);

          if (isCmd && isGroup) {
            // Panduan Menu Bot
            if (matchHelp || code === '04') {
              const menuText = `📋 *MENU PERINTAH BOT SRJ GUARDIAN* 📋\n` +
                `_Sistem Keamanan & Penjaga Marwah Paguyuban Sunda Rantau Jogja_\n\n` +
                `Balas *(quote/reply)* pesan target lalu ketik salah satu kode:\n\n` +
                `• *bot 01* : Hapus kata kasar / makian + Peringatan etika tutur kata Sunda\n` +
                `• *bot 02* : Hapus penipuan / saldo masuk palsu + Peringatan anti-phishing & rekening\n` +
                `• *bot 03* : Hapus ajakan dugem / miras / judi / maksiat + Peringatan tegas\n` +
                `• *bot 04* : Tampilkan menu panduan perintah bot ini\n` +
                `• *bot 05* : Tandai anggota butuh bantuan darurat / peduli sosial (Social Care)\n` +
                `• *bot 06* : Kirim sapaan hangat Cyber Security SRJ & ajakan perkenalan untuk anggota ini\n\n` +
                `_Falsafah: Silih Asah, Silih Asih, Silih Asuh_`;

              await sock.sendMessage(groupJid, { text: menuText }, { quoted: msg }).catch(() => {});
              return;
            }

            console.log(`[DAEMON-CMD] Perintah admin terdeteksi: code [${code}] dari ${senderName} (${senderJid}) di ${groupJid}`);

            const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
            const quotedStanzaId = contextInfo?.stanzaId;
            const quotedParticipant = contextInfo?.participant;
            const quotedText = contextInfo?.quotedMessage?.conversation || contextInfo?.quotedMessage?.extendedTextMessage?.text || '';

            const history = recentGroupMessages.get(groupJid) || [];

            // Cari pesan sasaran (dari reply/quote atau dari history terakhir)
            let targetId = quotedStanzaId;
            let targetSender = quotedParticipant;
            let targetName = 'Anggota Grup';
            let targetContent = quotedText;

            if (!targetId) {
              const lastOtherMsg = history.find(h => h.senderJid !== senderJid) || history[0];
              if (lastOtherMsg) {
                targetId = lastOtherMsg.messageId;
                targetSender = lastOtherMsg.senderJid;
                targetName = lastOtherMsg.senderName;
                targetContent = lastOtherMsg.text;
              }
            }

            const targetNumber = targetSender ? targetSender.replace(/[^0-9]/g, '') : '';

            // 1. KODE 01: HAPUS KATA KASAR / MAKIANT + PERINGATAN ETIKA TUTUR KATA SUNDA
            if (code === '01') {
              if (targetId && targetSender) {
                console.log(`[CMD-01] Menghapus pesan kata kasar ${targetId} dari ${targetSender}`);
                await sock.sendMessage(groupJid, {
                  delete: {
                    remoteJid: groupJid,
                    fromMe: false,
                    id: targetId,
                    participant: targetSender
                  }
                }).catch(e => console.error('[CMD-01] Gagal hapus sasaran:', e.message));

                await sock.sendMessage(groupJid, { delete: msg.key }).catch(() => {});

                const warningText = `⚠️ *PERINGATAN TATA KRAMA & ETIKA TUTUR KATA* ⚠️\n` +
                  `_SRJ GUARDIAN — PENJAGA KETERTIBAN GRUP_\n\n` +
                  `Pesan dari @${targetNumber} telah *DIHAPUS* oleh sistem atas panggilan pengurus *[bot 01]*.\n\n` +
                  `📌 *Alasan*: Penggunaan Kata Kasar / Hinaan / Ujaran Tidak Pantas\n\n` +
                  `💡 *HIMBAUAN ETIKA*:\n` +
                  `Mohon jaga lisan dan kesopanan tutur kata saat berkomunikasi di grup. Mari saling menghargai sesama warga perantau.`;

                await sock.sendMessage(groupJid, {
                  text: warningText,
                  mentions: [targetSender]
                }).catch(e => console.error('[CMD-01] Gagal kirim peringatan:', e.message));

                updateDb((db) => {
                  if (!db.moderationLogs) db.moderationLogs = [];
                  db.moderationLogs.unshift({
                    id: `mod-${Date.now()}`,
                    timestamp: new Date().toISOString(),
                    groupJid,
                    groupName: 'Grup WhatsApp',
                    senderJid: targetSender,
                    senderName: targetName,
                    messageId: targetId,
                    ruleViolation: 'INSULT',
                    confidenceScore: 1.0,
                    contextAnalysis: `Pesan kata kasar dihapus via perintah admin [bot 01] oleh ${senderName}.`,
                    rawContent: targetContent || '[Pesan Dihapus via bot 01]',
                    adminDecision: 'SANCTIONED'
                  });
                });
              }
              return;
            }

            // 2. KODE 02: HAPUS PENIPUAN / SALDO MASUK PALSU / PHISHING + PERINGATAN KEAMANAN SIBER
            if (code === '02') {
              if (targetId && targetSender) {
                console.log(`[CMD-02] Menghapus pesan penipuan/phishing ${targetId} dari ${targetSender}`);
                await sock.sendMessage(groupJid, {
                  delete: {
                    remoteJid: groupJid,
                    fromMe: false,
                    id: targetId,
                    participant: targetSender
                  }
                }).catch(e => console.error('[CMD-02] Gagal hapus sasaran:', e.message));

                await sock.sendMessage(groupJid, { delete: msg.key }).catch(() => {});

                const warningText = `🛡️ *PERINGATAN KERAS DARI CYBER SECURITY: ANTI-PENIPUAN & PHISHING* 🛡️\n` +
                  `_SRJ GUARDIAN — SISTEM KEAMANAN SIBER_\n\n` +
                  `🚨 *WASPADA*: Pesan dari @${targetNumber} telah *DIHAPUS* oleh sistem atas panggilan pengurus *[bot 02]*.\n\n` +
                  `📌 *Alasan*: Terindikasi Penipuan Siber / Modus Saldo Masuk / Link Phishing Berbahaya\n\n` +
                  `⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n` +
                  `1. JANGAN PERNAH mengklik tautan/link yang menjanjikan saldo masuk, hadiah, transfer uang, atau undian!\n` +
                  `2. JANGAN unduh file APK asing karena berisiko mencuri kode OTP dan membobol rekening M-Banking.\n\n` +
                  `🛑 *SANKSI PENGAMANAN SIBER*:\n` +
                  `Nomor yang terindikasi diretas atau sengaja menyebarkan link penipuan akan *LANGSUNG DI-KICK* demi melindungi keamanan rekening seluruh anggota grup!`;

                await sock.sendMessage(groupJid, {
                  text: warningText,
                  mentions: [targetSender]
                }).catch(e => console.error('[CMD-02] Gagal kirim peringatan siber:', e.message));

                updateDb((db) => {
                  if (!db.securityIncidents) db.securityIncidents = [];
                  db.securityIncidents.unshift({
                    id: `sec-${Date.now()}`,
                    timestamp: new Date().toISOString(),
                    groupJid,
                    groupName: 'Grup WhatsApp',
                    senderJid: targetSender,
                    senderName: targetName,
                    messageId: targetId,
                    threatType: 'PHISHING',
                    riskLevel: 'BERBAHAYA',
                    rawContent: targetContent || '[Pesan Dihapus via bot 02]',
                    aiAnalysis: `Pesan penipuan/phishing dihapus via perintah admin [bot 02] oleh ${senderName}.`,
                    actionTaken: 'MESSAGE_DELETED',
                    adminStatus: 'ACKNOWLEDGED',
                    detectedUrls: []
                  });
                });
              }
              return;
            }

            // 3. KODE 03: HAPUS AJAKAN DUGEM / MIRAS / JUDI SLOT / MAKSIAT + PERINGATAN TEGAS
            if (code === '03') {
              if (targetId && targetSender) {
                console.log(`[CMD-03] Menghapus pesan dugem/miras ${targetId} dari ${targetSender}`);
                await sock.sendMessage(groupJid, {
                  delete: {
                    remoteJid: groupJid,
                    fromMe: false,
                    id: targetId,
                    participant: targetSender
                  }
                }).catch(e => console.error('[CMD-03] Gagal hapus sasaran:', e.message));

                await sock.sendMessage(groupJid, { delete: msg.key }).catch(() => {});

                const warningText = `⛔ *PERINGATAN KETERTIBAN & LARANGAN MAKSIAT* ⛔\n` +
                  `_SRJ GUARDIAN — PENEGAK ATURAN PAGUYUBAN_\n\n` +
                  `Pesan dari @${targetNumber} telah *DIHAPUS* oleh sistem atas panggilan pengurus *[bot 03]*.\n\n` +
                  `📌 *Alasan*: Ajakan / Konten Tidak Pantas (Dugem / Miras / Mabuk / Judi Online / Asusila)\n\n` +
                  `🛑 *SANKSI TEGAS*:\n` +
                  `*1 KALI LAGI* Anda melakukan tindakan yang sama atau menyebarkan konten serupa, kami akan *LANGSUNG MENG-KICK (MENGELUARKAN)* Anda secara permanen dari grup paguyuban!`;

                await sock.sendMessage(groupJid, {
                  text: warningText,
                  mentions: [targetSender]
                }).catch(e => console.error('[CMD-03] Gagal kirim peringatan maksiat:', e.message));

                updateDb((db) => {
                  if (!db.moderationLogs) db.moderationLogs = [];
                  db.moderationLogs.unshift({
                    id: `mod-${Date.now()}`,
                    timestamp: new Date().toISOString(),
                    groupJid,
                    groupName: 'Grup WhatsApp',
                    senderJid: targetSender,
                    senderName: targetName,
                    messageId: targetId,
                    ruleViolation: 'INAPPROPRIATE_BEHAVIOR',
                    confidenceScore: 1.0,
                    contextAnalysis: `Pesan ajakan dugem/miras dihapus via perintah admin [bot 03] oleh ${senderName}.`,
                    rawContent: targetContent || '[Pesan Dihapus via bot 03]',
                    adminDecision: 'SANCTIONED'
                  });
                });
              }
              return;
            }

            // 5. KODE 05: TANDAI ANGGOTA BUTUH BANTUAN (SOCIAL CARE)
            if (code === '05') {
              const targetSenderSafe = targetSender || senderJid;
              const targetTextSafe = targetContent || text;
              const targetNumberSafe = targetSenderSafe.replace(/[^0-9]/g, '');

              updateDb((db) => {
                if (!db.helpReports) db.helpReports = [];
                db.helpReports.unshift({
                  id: `help-${Date.now()}`,
                  timestamp: new Date().toISOString(),
                  groupJid,
                  groupName: 'Grup WhatsApp',
                  senderJid: targetSenderSafe,
                  senderName: `@${targetNumberSafe}`,
                  messageId: targetId || msg.key.id,
                  category: 'BANTUAN_SOSIAL',
                  urgency: 'HIGH',
                  summary: 'Anggota ditandai membutuhkan bantuan perantau melalui perintah [bot 05].',
                  excerpt: targetTextSafe,
                  rawMessage: targetTextSafe,
                  status: 'NEW'
                });
              });

              await sock.sendMessage(groupJid, {
                text: `🤝 *AI SOCIAL CARE SRJ*\n\nPesan dari @${targetNumberSafe} telah ditandai dan diteruskan ke tim pengurus & relawan SRJ.\n_Nulung ka nu butuh, nalang ka nu susah._`,
                mentions: [targetSenderSafe]
              }, { quoted: msg }).catch(() => {});
              return;
            }

            // 6. KODE 06: SAPA ANGGOTA SECARA MANUAL VIA PERINTAH [bot 06] / [bot sapa]
            if (code === '06' || cleanText.toLowerCase().includes('bot sapa') || cleanText.toLowerCase().includes('sapa bot')) {
              const targetSenderSafe = targetSender || senderJid;
              const targetNumberSafe = targetSenderSafe.replace(/[^0-9]/g, '');

              updateDb((db) => {
                if (!Array.isArray(db.welcomedMembers)) db.welcomedMembers = [];
                if (!db.welcomedMembers.includes(targetNumberSafe)) {
                  db.welcomedMembers.push(targetNumberSafe);
                }
              });

              // 1. Pesan Pertama: Sapaan Ramah ti Cyber Security SRJ
              const welcomeGreeting = 
                `Sampurasun Kang/Teh @${targetNumberSafe}! 🙏\n` +
                `Wilujeng sumping di grup resmi Paguyuban Sunda Rantau Jogja (SRJ).\n\n` +
                `🛡️ *Sapaan Ramah ti Cyber Security SRJ*:\n` +
                `Selamat bergabung di wadah silaturahmi perantau asal Tanah Sunda (Jawa Barat & Banten) di Daerah Istimewa Yogyakarta.\n\n` +
                `Paguyuban ini berlandaskan falsafah luhur leluhur urang Sunda:\n` +
                `✨ *Silih Asah, Silih Asih, Silih Asuh* ✨\n` +
                `_Nulung ka nu butuh, nalang ka nu susah._\n\n` +
                `Mugi-mugi betah, guyub rukun, berkah, sareng tiasa silih rojong di tanah perantauan. Rahayu! 🤝`;

              // 2. Pesan Kedua: Format Biodata Khusus untuk Disalin & Diisi
              const biodataTemplate = 
                `Mangga Kang/Teh disalin (copy) kanggo nepangkeun supados langkung wanoh & akrab:\n\n` +
                `• *Nama*:\n` +
                `• *Asal Lembur* (Kab/Kota di Jabar/Banten):\n` +
                `• *Di Jogjana di mana* (Daerah/Wilayah di Jogja):`;

              console.log(`[CMD-06] Mengirim sapaan manual (Pesan 1) atas perintah bot 06 ke @${targetNumberSafe} di ${groupJid}`);
              await sock.sendMessage(groupJid, {
                text: welcomeGreeting,
                mentions: [targetSenderSafe]
              }, { quoted: msg }).catch(e => console.error('[CMD-06] Gagal kirim sambutan:', e.message));

              // Jeda 1 detik lalu kirim format biodata perkenalan (Pesan 2)
              setTimeout(async () => {
                try {
                  console.log(`[CMD-06] Mengirim format biodata perkenalan (Pesan 2) ke grup ${groupJid}...`);
                  await sock.sendMessage(groupJid, { text: biodataTemplate });
                } catch (e) {
                  console.error('[CMD-06] Gagal kirim template biodata:', e.message);
                }
              }, 1000);

              return;
            }
          }

          // Simpan riwayat pesan untuk referensi perintah tanpa quote
          if (!recentGroupMessages.has(groupJid)) {
            recentGroupMessages.set(groupJid, []);
          }
          const groupHistory = recentGroupMessages.get(groupJid);
          groupHistory.unshift({
            messageId: msg.key.id,
            senderJid,
            senderName,
            text,
            timestamp: Date.now()
          });
          if (groupHistory.length > 25) groupHistory.pop();

          console.log(`[DAEMON-MSG] [${groupJid}] ${senderName}: ${text.slice(0, 45)}...`);

          // =========================================================================
          // ANTI-SPOOFING / ANTI-DUPLIKASI TEMPLATE CYBER SECURITY
          // Menghapus pesan anggota yang meniru / menyalin template bot resmi (HAPUS SENYAP)
          // =========================================================================
          if (isGroup && inspectTemplateSpoofing(text)) {
            console.log(`[DAEMON-ANTI-SPOOF] 🚨 Duplikasi template resmi terdeteksi dari ${senderName} (${senderJid}) di ${groupJid}! Menghapus senyap tanpa klarifikasi...`);

            // Langsung hapus pesan duplikat dari grup secara senyap
            await sock.sendMessage(groupJid, {
              delete: {
                remoteJid: groupJid,
                fromMe: false,
                id: msg.key.id,
                participant: senderJid
              }
            }).catch(e => {
              console.error('[DAEMON-ANTI-SPOOF] Gagal hapus pesan duplikat:', e.message);
            });

            return { actionTaken: true }; // Selesai, hapus langsung tanpa klarifikasi apa pun ke grup
          }

          // =========================================================================
          // JALUR KILAT (FAST-PATH INSTANT ACTION): EKSEKUSI DALAM HITUNGAN MILIDETIK (<50ms)
          // =========================================================================
          const fastViolation = isGroup ? inspectFastRules(text) : null;
          if (fastViolation && isGroup) {
            console.log(`[DAEMON-FAST-PATH] ⚡ Pelanggaran instan terdeteksi [${fastViolation.type}] ${isBacklog ? '(OFFLINE CATCH-UP)' : ''} dari ${senderName} di ${groupJid}! Menghapus langsung tanpa jeda...`);
            reportAiOfficeActivity(
              'security',
              `Hapus Pelanggaran Instan (${fastViolation.type})`,
              `Menghapus pesan pelanggaran dari ${senderName}: "${String(text || '').slice(0, 90)}"`,
              targetGroup?.name || groupJid,
              'danger'
            );

            // 1. LANGSUNG HAPUS PESAN DARI WHATSAPP DALAM MILIDETIK
            await sock.sendMessage(groupJid, {
              delete: {
                remoteJid: groupJid,
                fromMe: false,
                id: msg.key.id,
                participant: senderJid
              }
            }).catch(e => {
              console.error('[DAEMON-DELETE-FAST] Gagal hapus pesan:', e.message);
              if (e.message?.includes('admin') || e.message?.includes('403') || e.message?.includes('forbidden')) {
                console.warn('[DAEMON-ADMIN-WARN] Nomor bot (+6285780459052) belum menjadi Admin di grup ini. Harap jadikan Admin agar bot bisa menghapus pesan!');
              }
            });

            // 2. LANGSUNG KIRIM PERINGATAN RESMI CYBER SECURITY KE GRUP
            const senderNumber = senderJid.replace(/[^0-9]/g, '');
            const warningHeader = isBacklog 
              ? `🚨 *WASPADA*: Pesan masuk saat sistem pengawas offline dari @${senderNumber} telah *DIHAPUS OTOMATIS* demi keamanan grup.`
              : `🚨 *WASPADA*: Pesan dari @${senderNumber} telah *DIHAPUS OTOMATIS* demi keamanan grup.`;

            const warningText = `${fastViolation.title}\n_SRJ GUARDIAN — SISTEM KEAMANAN SIBER_\n\n` +
              `${warningHeader}\n\n` +
              `${fastViolation.threatHeader}\n\n` +
              `${fastViolation.advice}`;

            await sock.sendMessage(groupJid, {
              text: warningText,
              mentions: [senderJid]
            }).catch(e => console.error('[DAEMON-WARN-FAST] Gagal kirim peringatan:', e.message));

            groupHistory.unshift({
              messageId: `bot-warn-${Date.now()}`,
              senderJid: 'bot',
              senderName: 'CYBER SECURITY SRJ (Bot)',
              text: `[BOT MENGHAPUS PESAN PELANGGARAN ${fastViolation.type} dari ${senderName}]: ${warningText.slice(0, 140)}`,
              timestamp: Date.now()
            });
            if (groupHistory.length > 25) groupHistory.pop();

            // 3. JAPRI ADMIN RESMI
            const currentDb = readDb();
            const adminPhone = currentDb?.settings?.primaryAdminPhone?.replace(/[^0-9]/g, '');
            if (adminPhone) {
              const alertAdmin = `🛡️ *SRJ GUARDIAN — PERINGATAN KILAT SIBER*\n\n` +
                `⚠️ Ancaman: *${fastViolation.type}* (${fastViolation.category})\n` +
                `👥 Grup: WhatsApp Group\n` +
                `👤 Pengirim: ${senderName} (+${senderNumber})\n` +
                `💬 Pesan: "${text}"\n` +
                `🎯 Tindakan: Otomatis Dihapus Instan dari Grup (<50ms)`;

              sock.sendMessage(`${adminPhone}@s.whatsapp.net`, { text: alertAdmin }).catch(() => {});
            }

            // 4. DISPATCH KE PIPELINE SECARA BACKGROUND (ASYNCHRONOUS) UNTUK RECORD DATABASE & DASHBOARD
            fetch('http://127.0.0.1:3000/api/pipeline/ingest', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                groupJid,
                groupName: isGroup ? 'SUNDA RANTAU JOGJA' : 'Private Chat',
                senderJid,
                senderName,
                messageId: msg.key.id,
                text: text || (isViewOnce ? '[FOTO SEKALI LIHAT / VIEW ONCE]' : (mediaBase64 ? '[MEDIA GAMBAR/VIDEO]' : '')),
                mediaBase64,
                mediaMimeType
              })
            }).catch(e => console.error('[DAEMON-FAST-LOG] Gagal background log:', e.message));

            return { actionTaken: true }; // Selesai seketika!
          }

          // =========================================================================
          // CHAT BUDDY (@MENTION BOT): BALAS OBROLAN & KATA-KATA OTOMATIS ANGGOTA GRUP
          // =========================================================================
          if (isGroup && !isBacklog && text.trim().length > 0) {
            const msgContext = innerMsg?.extendedTextMessage?.contextInfo || rawContent?.extendedTextMessage?.contextInfo;
            const mentionedJids = Array.isArray(msgContext?.mentionedJid) ? msgContext.mentionedJid : [];
            const myPhoneBase = sock.user?.id ? sock.user.id.split(':')[0].split('@')[0] : '6285780459052';
            const myLidBase = sock.user?.lid ? sock.user.lid.split(':')[0].split('@')[0] : '';

            const isMentionedInMeta = mentionedJids.some(
              (j) => (myPhoneBase && j.startsWith(myPhoneBase)) || (myLidBase && j.startsWith(myLidBase))
            );
            const isReplyToBot = Boolean(
              msgContext?.participant &&
              ((myPhoneBase && msgContext.participant.startsWith(myPhoneBase)) ||
               (myLidBase && msgContext.participant.startsWith(myLidBase)))
            );
            const isTextMention =
              (myPhoneBase && new RegExp(`@(?:${myPhoneBase}|0${myPhoneBase.slice(2)})\\b`, 'i').test(text)) ||
              /^@(?:syber|cyber|bot)\b/i.test(text.trim());

            if (isMentionedInMeta || isReplyToBot || isTextMention) {
              const cleanedPrompt = text
                .replace(/@\d{6,20}/g, '')
                .replace(/^[\s,]*(?:syber|cyber|bot)\b[\s,:-]*/i, '')
                .replace(/@(?:syber|cyber|bot)\b/gi, '')
                .trim();

              const quotedMsgObj = msgContext?.quotedMessage;
              const quotedText = (
                quotedMsgObj?.conversation ||
                quotedMsgObj?.extendedTextMessage?.text ||
                quotedMsgObj?.imageMessage?.caption ||
                quotedMsgObj?.videoMessage?.caption ||
                ''
              ).slice(0, 260);

              const recentGroupHistory = groupHistory
                .slice(1, 9)
                .reverse()
                .map((h) => `${h.senderName}: ${String(h.text || '').replace(/\s+/g, ' ').slice(0, 130)}`);

              console.log(`[CHAT-BUDDY] 💬 Mention/balasan ke bot terdeteksi dari ${senderName} di "${targetGroup?.name || groupJid}": "${cleanedPrompt || '[sapaan]'}"`);

              void (async () => {
                try {
                  const chatRes = await fetch('http://127.0.0.1:3000/api/chat-reply', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      senderName,
                      senderJid,
                      groupJid,
                      groupName: targetGroup?.name || 'SUNDA RANTAU JOGJA',
                      userPrompt: cleanedPrompt || 'Sapa aku dengan ramah',
                      quotedText,
                      recentGroupHistory
                    })
                  });
                  const chatJson = await chatRes.json();
                  const replyText = chatJson?.data?.replyText;
                  if (chatRes.ok && replyText) {
                    await sock.sendMessage(groupJid, {
                      text: replyText,
                      mentions: [senderJid]
                    }, { quoted: msg });
                    groupHistory.unshift({
                      messageId: `bot-chat-${Date.now()}`,
                      senderJid: 'bot',
                      senderName: 'CYBER SECURITY SRJ (Bot)',
                      text: replyText.slice(0, 160),
                      timestamp: Date.now()
                    });
                    if (groupHistory.length > 25) groupHistory.pop();
                    console.log(`[CHAT-BUDDY] ✅ Balasan AI terkirim ke ${senderName} di "${targetGroup?.name || groupJid}"`);
                  }
                } catch (chatErr) {
                  console.error('[CHAT-BUDDY] Gagal membalas mention:', chatErr.message);
                }
              })();
            }
          }

          // =========================================================================
          // TUGAS 3: SERAHKAN KE ANTREAN ASINKRON (BACKGROUND WORKER QUEUE)
          // Membebaskan socket Baileys dalam <1ms agar WhatsApp tetap super lancar & tidak freeze!
          // =========================================================================
          enqueuePipelineTask({
            groupJid,
            groupName: isGroup ? 'SUNDA RANTAU JOGJA' : 'Private Chat',
            senderJid,
            senderName,
            messageId: msg.key.id,
            text: text || (isSticker ? '[STIKER WHATSAPP]' : (isViewOnce ? '[FOTO SEKALI LIHAT / VIEW ONCE]' : (mediaBase64 ? '[MEDIA GAMBAR/VIDEO]' : ''))),
            mediaBase64,
            mediaMimeType,
            isViewOnce,
            isSticker,
            isBacklog,
            isGroup
          });

          return { actionTaken: false };
      } catch (err) {
        console.error('[DAEMON] Error handleOneMessage:', err.message);
      }
      return { actionTaken: false };
    }

    // =========================================================================
    // SISTEM PEMBAGIAN TUGAS (ASYNC PIPELINE WORKER QUEUE)
    // Memisahkan penanganan Socket WhatsApp dari beban berat AI / Database
    // =========================================================================
    const pipelineTaskQueue = [];
    let isQueueWorkerRunning = false;

    function enqueuePipelineTask(task) {
      if (pipelineTaskQueue.length > 300) {
        pipelineTaskQueue.shift();
      }
      pipelineTaskQueue.push(task);
      startQueueWorker();
    }

    async function startQueueWorker() {
      if (isQueueWorkerRunning || pipelineTaskQueue.length === 0) return;
      isQueueWorkerRunning = true;

      while (pipelineTaskQueue.length > 0) {
        const task = pipelineTaskQueue.shift();
        if (!task) break;
        try {
          await executePipelineTask(task);
        } catch (taskErr) {
          console.error('[ASYNC-WORKER] Error executing pipeline task:', taskErr.message);
        }
        await new Promise(r => setTimeout(r, 100));
      }

      isQueueWorkerRunning = false;
    }

    async function executePipelineTask(task) {
      const {
        groupJid,
        groupName,
        senderJid,
        senderName,
        messageId,
        text,
        mediaBase64,
        mediaMimeType,
        isViewOnce,
        isSticker,
        isBacklog,
        isGroup
      } = task;

      try {
        const res = await fetch('http://127.0.0.1:3000/api/pipeline/ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            groupJid,
            groupName: groupName || (isGroup ? 'SUNDA RANTAU JOGJA' : 'Private Chat'),
            senderJid,
            senderName,
            messageId,
            text,
            mediaBase64,
            mediaMimeType
          })
        });

        const data = await res.json();
        const result = data?.data;

        if (result) {
          // Hapus pesan otomatis jika terdeteksi ancaman keamanan atau pelanggaran aturan moderasi
          if (isGroup && (result.actionTaken === 'MESSAGE_DELETED' || result.securityIncident || result.moderationLog)) {
            console.log(`[DAEMON-ACTION] Menghapus pesan ${messageId} dari ${senderName} di grup ${groupJid}`);
            await sock.sendMessage(groupJid, {
              delete: {
                remoteJid: groupJid,
                fromMe: false,
                id: messageId,
                participant: senderJid
              }
            }).catch(e => {
              console.error('[DAEMON-DELETE] Gagal hapus pesan:', e.message);
              if (e.message?.includes('admin') || e.message?.includes('403') || e.message?.includes('forbidden')) {
                console.warn('[DAEMON-ADMIN-WARN] Nomor bot (+6285780459052) belum menjadi Admin di grup ini. Harap jadikan Admin agar bot bisa menghapus pesan!');
              }
            });
          }

          // 1. KIRIM PERINGATAN LANGSUNG KE DALAM GRUP WHATSAPP SAAT TERDETEKSI
          if (isGroup) {
            const senderNumber = senderJid.replace(/[^0-9]/g, '');

            // A. Peringatan Ancaman Keamanan Siber
            if (result.securityIncident) {
              const threat = result.securityIncident.threatType;
              const rawLower = (text || '').toLowerCase();
              const isSaldoScam = /saldo.*masuk|cek saldo|penarikan|cairkan|klaim.*saldo|dana kaget|danakaget|hadiah|undian/i.test(rawLower);
              const isJudolLink = /slot|gacor|judol|judi\s*online|zeus|maxwin|olympus|togel|toto\s*macau|situs\s*toto|bandar\s*toto|sbobet|bet88|rtp|depo/i.test(rawLower);
              const isStickerViolation = isSticker || /stiker/i.test(text || '') || /stiker/i.test(result.securityIncident.aiAnalysis || '');

              let secTitle = '🛡️ *PERINGATAN KEAMANAN SIBER & ANTI-PENIPUAN* 🛡️';
              let threatHeader = '';
              let advice = '';

              if (isStickerViolation) {
                secTitle = '⛔ *PERINGATAN TERTIB: LARANGAN STIKER 18+ & KONTEN VULGAR* ⛔';
                threatHeader = '📌 *Terdeteksi*: Stiker Bernuansa 18+ / Vulgar / Pornografi / Tidak Pantas';
                advice = '⚠️ *PERINGATAN KERAS DEMI KENYAMANAN BERSAMA*:\n' +
                  'Grup Paguyuban Sunda Rantau Jogja (SRJ) adalah wadah silaturahmi perantau yang beradab dan guyub rukun. Dilarang keras mengirimkan stiker 18+, gambar mesum, atau konten tidak senonoh!\n\n' +
                  '🛑 *SANKSI PELANGGARAN*:\n' +
                  '*1 KALI LAGI* mengirimkan stiker serupa, nomor Anda akan *LANGSUNG DI-KICK* dari grup!';
              } else if (threat === 'INAPPROPRIATE_MEDIA' || /vulgar|porno|asusila|bugil|sensual|view once|foto sekali lihat/i.test(result.securityIncident.aiAnalysis || '')) {
                secTitle = '⛔ *PERINGATAN KERAS CYBER SECURITY: FOTO / KONTEN VULGAR & ASUSILA* ⛔';
                threatHeader = isViewOnce
                  ? '📌 *Terdeteksi*: Foto Sekali Lihat (View Once) Vulgar / Pornografi / Asusila'
                  : '📌 *Terdeteksi*: Foto / Media Vulgar / Pornografi / Konten Tidak Senonoh';
                advice = '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
                  'Dilarang keras membagikan foto sekali lihat maupun media bernuansa pornografi/asusila di grup paguyuban SRJ!\n\n' +
                  '🛑 *SANKSI PENGAMANAN SIBER*:\n' +
                  '*1 KALI LAGI* terdeteksi membagikan konten asusila, nomor Anda akan *LANGSUNG DI-KICK & DI-BLACKLIST*!';
              } else if (isJudolLink) {
                secTitle = '🎰 *PERINGATAN KERAS DARI CYBER SECURITY: LINK JUDI ONLINE (JUDOL)* 🎰';
                threatHeader = '📌 *Terdeteksi*: Tautan / Situs Perjudian Online (Slot Gacor / Togel / Taruhan)';
                advice = '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
                  'Tautan perjudian online dilarang keras dan melanggar hukum RI (Pasal 27 ayat 2 UU ITE).\n\n' +
                  '🛑 *SANKSI KHUSUS JUDOL*:\n' +
                  '*1 KALI LAGI* membagikan tautan judol, nomor Anda akan *LANGSUNG DI-KICK & DIBLOKIR PERMANEN* dari seluruh grup SRJ!';
              } else if (threat === 'MALWARE' || rawLower.includes('.apk')) {
                secTitle = '🛡️ *PERINGATAN KERAS DARI CYBER SECURITY: VIRUS & MALWARE (.APK)* 🛡️';
                threatHeader = '📌 *Terdeteksi*: File Aplikasi Berbahaya (.APK Trojan Sniffer)';
                advice = '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
                  'File APK asing berisiko mencuri kode OTP dan menguras saldo rekening M-Banking!\n\n' +
                  '🛑 *SANKSI PENGAMANAN SIBER*:\n' +
                  '*1 KALI LAGI* menyebarkan file APK asing, nomor Anda akan *LANGSUNG DI-KICK & DI-BLACKLIST* oleh sistem!';
              } else if (isSaldoScam) {
                secTitle = '🛡️ *PERINGATAN KERAS DARI CYBER SECURITY: PENIPUAN SALDO & PHISHING* 🛡️';
                threatHeader = '📌 *Terdeteksi*: Modus Penipuan Saldo Masuk / Link Pencairan Palsu / Phishing';
                advice = '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
                  '1. JANGAN PERNAH mengklik tautan/link yang menjanjikan saldo masuk, transfer gratis, hadiah tunai, atau undian!\n' +
                  '2. JANGAN mengisi nomor rekening, PIN, atau kode OTP di tautan tidak resmi.\n\n' +
                  '🛑 *SANKSI PENGAMANAN SIBER*:\n' +
                  'Jika nomor Anda terus menyebarkan link penipuan serupa (indikasi akun telah dibajak), nomor Anda akan *SEKETIKA DI-KICK* demi melindungi rekening anggota grup!';
              } else {
                threatHeader = '📌 *Terdeteksi*: Tautan / Konten Phishing Berbahaya';
                advice = '⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n' +
                  'Tautan mencurigakan dapat mencuri data pribadi dan akun Anda. Jangan klik tautan asing!\n\n' +
                  '🛑 *SANKSI PENGAMANAN SIBER*:\n' +
                  '*1 KALI LAGI* mengirimkan tautan mencurigakan, nomor Anda akan *DI-KICK SEMENTARA* demi keamanan grup!';
              }

              const warningHeader = isStickerViolation
                ? `🚨 *PEMBERITAHUAN*: Stiker dari @${senderNumber} telah *DIHAPUS OTOMATIS* demi kenyamanan bersama di grup.`
                : (isBacklog 
                    ? `🚨 *WASPADA*: Pesan masuk saat pengawas offline dari @${senderNumber} telah *DIHAPUS OTOMATIS* demi keamanan grup.`
                    : `🚨 *WASPADA*: Pesan dari @${senderNumber} telah *DIHAPUS OTOMATIS* demi keamanan grup.`);

              const subHeader = isStickerViolation 
                ? '_SRJ GUARDIAN — SISTEM KEAMANAN SIBER & PENJAGA KENYAMANAN GRUP_'
                : '_SRJ GUARDIAN — SISTEM KEAMANAN SIBER_';

              const securityWarningText = `${secTitle}\n${subHeader}\n\n` +
                `${warningHeader}\n\n` +
                `${threatHeader}\n\n` +
                `${advice}`;

              console.log(`[DAEMON-ACTION] Mengirim peringatan keamanan siber khusus ke grup ${groupJid}`);
              await sock.sendMessage(groupJid, {
                text: securityWarningText,
                mentions: [senderJid]
              }).catch(e => console.error('Gagal kirim peringatan keamanan ke grup:', e.message));

              const gHist = recentGroupMessages.get(groupJid) || [];
              gHist.unshift({
                messageId: `bot-sec-${Date.now()}`,
                senderJid: 'bot',
                senderName: 'CYBER SECURITY SRJ (Bot)',
                text: `[BOT MENGHAPUS PESAN PELANGGARAN dari ${senderName}]: ${securityWarningText.slice(0, 140)}`,
                timestamp: Date.now()
              });
              if (gHist.length > 25) gHist.pop();
              recentGroupMessages.set(groupJid, gHist);

            } else if (result.moderationLog) {
              const rule = result.moderationLog.ruleViolation;

              if (rule === 'JUDI_ONLINE') {
                const groupWarningText = `🎰 *PERINGATAN KERAS DARI CYBER SECURITY: LARANGAN SITUS JUDI ONLINE (JUDOL)* 🎰\n` +
                  `_SRJ GUARDIAN — SISTEM KEAMANAN SIBER_\n\n` +
                  `🚨 *PEMBERITAHUAN SIBER*: Tautan / ajakan judi online dari @${senderNumber} telah *DIHAPUS OTOMATIS* dari grup!\n\n` +
                  `📌 *Terdeteksi*: Promosi Tautan / Ajakan Judi Online (Slot Gacor / Togel / Taruhan Online)\n\n` +
                  `⚠️ *PERINGATAN KERAS DARI CYBER SECURITY*:\n` +
                  `Penyebaran tautan perjudian online melanggar hukum RI (Pasal 27 ayat 2 UU ITE) serta dilarang keras di komunitas SRJ. Nomor pengirim telah dicatat oleh sistem keamanan siber.\n\n` +
                  `🛑 *SANKSI KHUSUS JUDOL*:\n` +
                  `*1 KALI LAGI* terdeteksi membagikan tautan/ajakan judol, nomor Anda akan *LANGSUNG DI-KICK & DIBLOKIR PERMANEN* dari seluruh grup jaringan SRJ!`;

                console.log(`[DAEMON-ACTION] Mengirim peringatan judi online ke grup ${groupJid}`);
                await sock.sendMessage(groupJid, {
                  text: groupWarningText,
                  mentions: [senderJid]
                }).catch(e => console.error('Gagal kirim peringatan judi online ke grup:', e.message));

              } else if (rule === 'INAPPROPRIATE_BEHAVIOR') {
                const groupWarningText = `⛔ *PERINGATAN KETERTIBAN: LARANGAN MAKSIAT & KONTEN TIDAK PANTAS* ⛔\n` +
                  `_SRJ GUARDIAN — PENEGAK ATURAN PAGUYUBAN_\n\n` +
                  `Perhatian Kang/Teh @${senderNumber},\n` +
                  `Pesan Anda telah *DIHAPUS* oleh Cyber Security SRJ.\n\n` +
                  `📌 *Terdeteksi*: Ajakan / Konten Tidak Pantas (Dugem / Miras / Mabuk / Maksiat / Asusila)\n\n` +
                  `⚠️ *PERINGATAN KERAS DARI CYBER SECURITY & PENGURUS*:\n` +
                  `Grup Paguyuban Sunda Rantau Jogja (SRJ) adalah wadah silaturahmi perantau yang tertib dan bermartabat. Dilarang keras mengajak pesta malam/dugem, mabuk miras, atau konten asusila!\n\n` +
                  `🛑 *SANKSI PELANGGARAN ATURAN*:\n` +
                  `*1 KALI LAGI* melakukan tindakan yang sama, hak keanggotaan Anda akan dicabut dan Anda akan *LANGSUNG DI-KICK* dari paguyuban!`;

                console.log(`[DAEMON-ACTION] Mengirim peringatan maksiat/dugem ke grup ${groupJid}`);
                await sock.sendMessage(groupJid, {
                  text: groupWarningText,
                  mentions: [senderJid]
                }).catch(e => console.error('Gagal kirim peringatan perilaku ke grup:', e.message));

              } else if (rule === 'INSULT') {
                const groupWarningText = `⚠️ *PERINGATAN TATA KRAMA & ETIKA TUTUR KATA* ⚠️\n` +
                  `_SRJ GUARDIAN — PENJAGA KETERTIBAN GRUP_\n\n` +
                  `Sampurasun Kang/Teh @${senderNumber},\n` +
                  `Pesan Anda telah *DIHAPUS* oleh Cyber Security SRJ.\n\n` +
                  `📌 *Terdeteksi*: Penggunaan Kata Kasar / Hinaan / Makian Tidak Pantas\n\n` +
                  `💡 *HIMBAUAN ETIKA*:\n` +
                  `Harap jaga lisan, kesopanan, dan etika tutur kata saat berkomunikasi di grup. Dilarang mencaci, menghina, atau menggunakan kata-kata kotor. Mari saling menghargai sesama warga perantau.`;

                console.log(`[DAEMON-ACTION] Mengirim peringatan tata krama ke grup ${groupJid}`);
                await sock.sendMessage(groupJid, {
                  text: groupWarningText,
                  mentions: [senderJid]
                }).catch(e => console.error('Gagal kirim peringatan tata krama ke grup:', e.message));

              } else if (rule === 'FLEXING') {
                const groupWarningText = `⚠️ *PERINGATAN KESETARAAN & EMPATI WARGA* ⚠️\n` +
                  `_SRJ GUARDIAN — PENJAGA KETERTIBAN GRUP_\n\n` +
                  `Sampurasun Kang/Teh @${senderNumber},\n` +
                  `Pesan Anda telah *DIHAPUS* oleh Cyber Security SRJ.\n\n` +
                  `📌 *Terdeteksi*: Pamer Kekayaan / Merendahkan Kondisi Anggota Lain\n\n` +
                  `🛑 *SANKSI SOSIAL*:\n` +
                  `Grup ini adalah wadah silaturahmi perantau untuk saling menguatkan. Pelanggaran berulang akan dikenakan sanksi *PEMBATASAN CHAT (MUTE)* di grup!`;

                console.log(`[DAEMON-ACTION] Mengirim peringatan flexing ke grup ${groupJid}`);
                await sock.sendMessage(groupJid, {
                  text: groupWarningText,
                  mentions: [senderJid]
                }).catch(e => console.error('Gagal kirim peringatan flexing ke grup:', e.message));

              } else {
                const groupWarningText = `⚠️ *PERINGATAN KETERTIBAN PAGUYUBAN* ⚠️\n` +
                  `_SRJ GUARDIAN — PENJAGA KETERTIBAN GRUP_\n\n` +
                  `Sampurasun Kang/Teh @${senderNumber},\n` +
                  `Pesan Anda telah *DIHAPUS* oleh Cyber Security SRJ demi ketenteraman bersama.\n\n` +
                  `📌 *Terdeteksi*: Ujaran Bernada Provokasi / Adu Domba / Bikin Gaduh\n\n` +
                  `🛑 *SANKSI PEMBUAT KEGADUHAN*:\n` +
                  `*1 KALI LAGI* memicu keributan atau memprovokasi anggota lain di grup, Anda akan *LANGSUNG DI-KICK* tanpa toleransi!`;

                console.log(`[DAEMON-ACTION] Mengirim peringatan provokasi ke grup ${groupJid}`);
                await sock.sendMessage(groupJid, {
                  text: groupWarningText,
                  mentions: [senderJid]
                }).catch(e => console.error('Gagal kirim peringatan provokasi ke grup:', e.message));
              }
            }
          }

          // 2. LAPORAN PRIBADI JAPRI KE WHATSAPP ADMIN UTAMA
          const currentDb = readDb();
          const adminPhone = currentDb?.settings?.primaryAdminPhone?.replace(/[^0-9]/g, '');
          if (adminPhone && (result.securityIncident || result.helpReport || result.moderationLog)) {
            let alertMsg = '';
            if (result.securityIncident) {
              alertMsg = `🛡️ *SRJ GUARDIAN — ALERT KEAMANAN*\n\n` +
                `⚠️ Ancaman: *${result.securityIncident.threatType}* (${result.securityIncident.riskLevel})\n` +
                `👥 Grup: ${isGroup ? 'Grup WhatsApp' : 'Private'}\n` +
                `👤 Pengirim: ${senderName} (+${senderJid.replace(/[^0-9]/g, '')})\n` +
                `💬 Pesan: "${text}"\n` +
                `🧠 Analisis: ${result.securityIncident.aiAnalysis}\n` +
                `🎯 Tindakan: ${result.actionTaken === 'MESSAGE_DELETED' ? 'Otomatis Dihapus dari Grup' : 'Lapor Admin'}`;
            } else if (result.moderationLog) {
              alertMsg = `⚖️ *SRJ GUARDIAN — PERINGATAN MODERASI*\n\n` +
                `⚠️ Pelanggaran: *${result.moderationLog.ruleViolation}*\n` +
                `👥 Grup: ${isGroup ? 'Grup WhatsApp' : 'Private'}\n` +
                `👤 Pengirim: ${senderName} (+${senderJid.replace(/[^0-9]/g, '')})\n` +
                `💬 Pesan: "${text}"\n` +
                `🧠 Analisis: ${result.moderationLog.contextAnalysis}\n\n` +
                `_Keputusan sanksi ada di tangan Admin (tinjau di dashboard SRJ Guardian)._`;
            } else if (result.helpReport) {
              alertMsg = `🤝 *SRJ GUARDIAN — AI SOCIAL CARE*\n\n` +
                `📌 Kategori: *${result.helpReport.category}* (Urgensi: ${result.helpReport.urgency})\n` +
                `👥 Grup: ${isGroup ? 'Grup WhatsApp' : 'Private'}\n` +
                `👤 Anggota: ${senderName} (+${senderJid.replace(/[^0-9]/g, '')})\n` +
                `💬 Pesan: "${result.helpReport.excerpt}"\n` +
                `📝 Rangkuman: ${result.helpReport.summary}\n\n` +
                `_Segera japri anggota secara bersahabat sesuai prinsip Silih Asih & Silih Asuh._`;
            }

            if (alertMsg) {
              await sock.sendMessage(`${adminPhone}@s.whatsapp.net`, { text: alertMsg }).catch(e => console.error('Gagal notif admin:', e.message));
            }
          }
        }
      } catch (apiErr) {
        console.error('[ASYNC-WORKER] Gagal dispatch ke pipeline:', apiErr.message);
      }
    }

    // 1. Inbound Messages Listener (filter pesan lama berdasarkan timestamp di handleOneMessage,
    // sehingga pesan live yang tiba dalam batch 'append' atau pesan sementara/japri tetap terjawab!)
    sock.ev.on('messages.upsert', async (m) => {
      try {
        const isAppend = m.type !== 'notify';
        let freshCount = 0;
        let skippedOld = 0;
        for (const msg of m.messages || []) {
          const remote = msg.key?.remoteJid || '';
          const isGrp = remote.endsWith('@g.us');
          const rawTs = msg.messageTimestamp;
          const ts = (typeof rawTs === 'object' && rawTs !== null)
            ? Number(rawTs.low ?? rawTs.toNumber?.() ?? Math.floor(Date.now() / 1000))
            : Number(rawTs || Math.floor(Date.now() / 1000));
          const age = (Date.now() / 1000) - ts;

          // Chat lama >120s dilewati; untuk grup 'append' sebelum bot hidup juga dilewati agar tidak spam.
          // Untuk japri (DM) baru <=120s tetap diproses agar auto-responder tidak terlewat!
          if (age > 120 || (isGrp && isAppend && ts < daemonBootSec - 15)) {
            skippedOld++;
            continue;
          }
          freshCount++;
          await handleOneMessage(msg, isAppend);
        }
        if (isAppend && skippedOld > 0) {
          console.log(`[DAEMON-SKIP-OLD] ⏭️ Melewati ${skippedOld} chat lama/offline (type: ${m.type}) agar tidak spam grup (diproses live: ${freshCount}).`);
        }
      } catch (err) {
        console.error('[DAEMON] Error message upsert handling:', err.message);
      }
    });

    // 2. Offline / Messaging History Sync Listener — Lewati chat lama yang belum terbaca agar tidak menjadi spam saat baru hidup
    sock.ev.on('messaging-history.set', async ({ messages }) => {
      try {
        if (messages && messages.length > 0) {
          console.log(`[DAEMON-SKIP-OLD] ⏭️ Sinkronisasi riwayat lama (${messages.length} pesan) dilewati otomatis agar tidak memicu spam di grup.`);
        }
      } catch (err) {
        console.error('[DAEMON-SKIP-OLD] Error skipping history set:', err.message);
      }
    });

  } catch (fatalErr) {
    connectionState = 'DISCONNECTED';
    currentSock = null;
    console.error('[DAEMON] Fatal worker error:', fatalErr.message);
    scheduleReconnect(5000, `Fatal error: ${fatalErr.message}`);
  }
}

// =========================================================================
// PENGAWAS JARINGAN AKTIF (NETWORK WATCHDOG 24/7)
// Menjaga status koneksi dan otomatis menjadwalkan rekoneksi jika socket terputus
// =========================================================================
setInterval(async () => {
  try {
    const isSocketAlive = (currentSock?.ws?.isOpen || currentSock?.ws?.socket?.readyState === 1) && connectionState === 'CONNECTED';

    if (isSocketAlive) {
      writeWaState({
        lastOnlineTimestamp: Date.now()
      });
    } else if (connectionState === 'DISCONNECTED' && !reconnectTimer) {
      console.log('[NETWORK-WATCHDOG] ⚠️ Koneksi offline. Menjadwalkan rekoneksi...');
      scheduleReconnect(2000, 'Watchdog mendeteksi koneksi terputus');
    } else if (connectionState === 'CONNECTED' && !isSocketAlive && !reconnectTimer) {
      console.log('[NETWORK-WATCHDOG] ⚠️ Socket terputus tanpa event close. Memulihkan koneksi...');
      clearSocketIntervals();
      connectionState = 'DISCONNECTED';
      scheduleReconnect(2000, 'Socket terputus diam-diam');
    }
  } catch (e) {}
}, 5000);

// IPC Command Poller (Checks .data/wa_command.json every 250ms)
setInterval(async () => {
  if (!fs.existsSync(CMD_FILE)) return;

  try {
    const raw = fs.readFileSync(CMD_FILE, 'utf-8');
    if (!raw.trim()) return;
    const cmd = JSON.parse(raw);

    // Delete command file immediately to prevent duplicate runs
    fs.unlinkSync(CMD_FILE);

    console.log(`[DAEMON-IPC] Memproses perintah: ${cmd.command} (ID: ${cmd.id})`);

    if (cmd.command === 'REQUEST_PAIRING_CODE') {
      let rawPhone = cmd.phoneNumber || '';
      let cleanPhone = rawPhone.replace(/[^0-9]/g, '');
      if (cleanPhone.startsWith('0')) {
        cleanPhone = '62' + cleanPhone.slice(1);
      }

      if (!cleanPhone || cleanPhone.length < 8) {
        fs.writeFileSync(RESP_FILE, JSON.stringify({
          id: cmd.id,
          success: false,
          error: 'Format nomor telepon tidak valid. Gunakan format internasional (contoh: 6281234567890).'
        }, null, 2));
        return;
      }

      if (!currentSock) {
        fs.writeFileSync(RESP_FILE, JSON.stringify({
          id: cmd.id,
          success: false,
          error: 'Koneksi socket WhatsApp belum siap. Silakan coba kembali dalam 3 detik.'
        }, null, 2));
        return;
      }

      try {
        console.log(`[DAEMON-PAIRING] Meminta kode pairing 8 digit untuk: ${cleanPhone}...`);
        const rawCode = await currentSock.requestPairingCode(cleanPhone);
        
        // Format with hyphen: e.g. "ABCD-1234"
        const formattedCode = rawCode?.match(/.{1,4}/g)?.join('-') || rawCode;
        currentPairingCode = formattedCode;

        console.log(`[DAEMON-PAIRING] Kode pairing didapatkan dari WhatsApp: ${formattedCode}`);

        writeWaState({
          status: 'PAIRING',
          pairingCode: formattedCode,
          pairingPhoneNumber: '+' + cleanPhone
        });

        fs.writeFileSync(RESP_FILE, JSON.stringify({
          id: cmd.id,
          success: true,
          pairingCode: formattedCode
        }, null, 2));
      } catch (pairErr) {
        console.error('[DAEMON-PAIRING] Gagal mendapatkan kode pairing:', pairErr.message);
        fs.writeFileSync(RESP_FILE, JSON.stringify({
          id: cmd.id,
          success: false,
          error: pairErr.message || 'Gagal meminta kode pairing dari WhatsApp.'
        }, null, 2));
      }
    } else if (cmd.command === 'REFRESH_QR') {
      console.log('[DAEMON-IPC] Memulai ulang sesi untuk QR code segar...');
      if (currentSock) {
        try {
          currentSock.ev?.removeAllListeners();
          currentSock.ws?.close();
        } catch (e) {}
        currentSock = null;
      }
      connectionState = 'DISCONNECTED';
      setTimeout(() => startWhatsAppDaemon(true), 1000);
      fs.writeFileSync(RESP_FILE, JSON.stringify({ id: cmd.id, success: true }, null, 2));
    } else if (cmd.command === 'SYNC_GROUPS' || cmd.command === 'REFRESH_GROUPS') {
      console.log('[DAEMON-IPC] Memproses permintaan sinkronisasi paksa grup...');
      try {
        let count = 0;
        if (triggerSyncGroups) {
          count = await triggerSyncGroups(true);
        }
        const dbNow = readDb();
        const total = dbNow?.monitoredGroups?.length || count;
        console.log(`[DAEMON-IPC] Sinkronisasi selesai: ${total} grup terdaftar.`);
        fs.writeFileSync(RESP_FILE, JSON.stringify({
          id: cmd.id,
          success: true,
          groupsCount: total,
          message: `Berhasil menemukan dan menyinkronkan ${total} grup WhatsApp.`
        }, null, 2));
      } catch (syncErr) {
        console.error('[DAEMON-IPC] Gagal sinkronisasi grup:', syncErr.message);
        fs.writeFileSync(RESP_FILE, JSON.stringify({
          id: cmd.id,
          success: false,
          error: syncErr.message || 'Gagal sinkronisasi grup.'
        }, null, 2));
      }
    } else if (cmd.command === 'DISPATCH_ANNOUNCEMENTS') {
      console.log(`[DAEMON-IPC] Menjalankan pengiriman [${cmd.triggerType || 'SCHEDULED'}] + @semua sekarang...`);
      try {
        if (!triggerDispatchAnnouncements) throw new Error('Daemon WhatsApp belum siap');
        const results = await triggerDispatchAnnouncements(cmd.groupJids, cmd.triggerType || 'SCHEDULED');
        fs.writeFileSync(RESP_FILE, JSON.stringify({ id: cmd.id, success: true, results }, null, 2));
      } catch (err) {
        console.error('[DAEMON-IPC] Gagal dispatch pengumuman:', err.message);
        fs.writeFileSync(RESP_FILE, JSON.stringify({ id: cmd.id, success: false, error: err.message }, null, 2));
      }
    } else if (cmd.command === 'SEND_MESSAGE') {
      console.log(`[DAEMON-IPC] Mengirim pesan manual via socket ke ${cmd.to}...`);
      try {
        if (!currentSock) throw new Error('Socket WhatsApp belum terhubung');
        await currentSock.sendMessage(cmd.to, {
          text: cmd.text,
          mentions: cmd.mentions || []
        });
        fs.writeFileSync(RESP_FILE, JSON.stringify({ id: cmd.id, success: true }, null, 2));
        console.log(`[DAEMON-IPC] ✅ Berhasil kirim pesan manual ke ${cmd.to}`);
      } catch (err) {
        console.error(`[DAEMON-IPC] Gagal kirim pesan manual:`, err.message);
        fs.writeFileSync(RESP_FILE, JSON.stringify({ id: cmd.id, success: false, error: err.message }, null, 2));
      }
    } else if (cmd.command === 'DISCONNECT') {
      console.log('[DAEMON-IPC] Memutuskan sesi WhatsApp...');
      if (currentSock) {
        try { await currentSock.logout(); } catch (e) {}
      }
      if (fs.existsSync(AUTH_FOLDER)) {
        fs.rmSync(AUTH_FOLDER, { recursive: true, force: true });
      }
      writeWaState({
        status: 'DISCONNECTED',
        phoneNumber: null,
        qrCodeDataUrl: null,
        pairingCode: null
      });
      updateDb((db) => {
        db.whatsappConnection.status = 'DISCONNECTED';
        db.whatsappConnection.phoneNumber = null;
        db.whatsappConnection.qrCodeData = null;
        db.whatsappConnection.coAdminVerified = false;
        db.monitoredGroups = []; // Bersihkan riwayat grup lama agar tidak campur aduk ke nomor lain
      });
      fs.writeFileSync(RESP_FILE, JSON.stringify({ id: cmd.id, success: true }, null, 2));
    }
  } catch (ipcErr) {
    console.error('[DAEMON-IPC] Error:', ipcErr.message);
  }
}, 250);

// Initial state setup
writeWaState({ status: 'PAIRING' });

// Start Daemon
const currentDb = readDb();
const shouldFresh = !currentDb?.whatsappConnection?.phoneNumber;
startWhatsAppDaemon(shouldFresh);
