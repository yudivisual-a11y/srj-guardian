const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, '.data');
const PID_FILE = path.join(DATA_DIR, 'runner.pid');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Single-Instance Guard: cegah duplikasi proses runner agar tidak terjadi Error 440
if (fs.existsSync(PID_FILE)) {
  try {
    const existingPid = Number(fs.readFileSync(PID_FILE, 'utf-8').trim());
    if (existingPid && existingPid !== process.pid) {
      process.kill(existingPid, 0);
      console.log(`[RUNNER-LOCK] SRJ Guardian sudah aktif berjalan di PID ${existingPid}. Keluar agar tidak bentrok.`);
      process.exit(0);
    }
  } catch {
    // PID lama sudah tidak aktif, lanjutkan
  }
}

fs.writeFileSync(PID_FILE, String(process.pid), 'utf-8');

// macOS Caffeinate Keepawake: jaga sistem & jaringan tetap aktif saat layar padam / idle
if (process.platform === 'darwin') {
  try {
    if (fs.existsSync('/usr/bin/caffeinate')) {
      const caf = spawn('/usr/bin/caffeinate', ['-i', '-s', '-m', '-w', String(process.pid)], {
        detached: true,
        stdio: 'ignore'
      });
      caf.unref();
      console.log('[RUNNER-POWER] ☕ macOS Caffeinate aktif! Sistem terlindungi dari sleep saat layar padam.');
    }
  } catch (e) {}
}

console.log('====================================================');
console.log('  SRJ GUARDIAN — 24/7 BACKGROUND SERVICE RUNNER     ');
console.log('  Memulai Web Dashboard + WhatsApp Baileys Daemon   ');
console.log('====================================================');

const port = process.env.PORT || 3000;
let isShuttingDown = false;
let nextProcess = null;
let daemonProcess = null;

// 1. Jalankan Next.js Web Dashboard (langsung via Node bin agar kompatibel dengan launchd)
function startNext() {
  if (isShuttingDown) return;
  console.log('[RUNNER] Memulai Next.js Web Server...');
  const nextBin = require.resolve('next/dist/bin/next', { paths: [ROOT_DIR] });
  nextProcess = spawn(process.execPath, [nextBin, 'start', '-p', String(port)], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: process.env
  });

  nextProcess.on('exit', (code) => {
    if (isShuttingDown) return;
    console.warn(`[RUNNER] Next.js keluar dengan kode ${code}. Memulai ulang dalam 3 detik...`);
    setTimeout(startNext, 3000);
  });
}

startNext();

// 2. Jalankan WhatsApp Background Daemon (dengan auto-restart jika putus)
function startDaemon() {
  if (isShuttingDown) return;
  console.log('[RUNNER] Memulai WhatsApp Daemon Worker...');
  daemonProcess = spawn(process.execPath, ['--max-old-space-size=4096', path.join(__dirname, 'daemon.js')], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: process.env
  });

  daemonProcess.on('exit', (code) => {
    if (isShuttingDown) return;
    console.warn(`[RUNNER] WhatsApp Daemon terhenti (kode: ${code}). Memulai ulang dalam 4 detik...`);
    setTimeout(startDaemon, 4000);
  });
}

// Berikan jeda 2 detik agar Next.js siap terlebih dahulu sebelum daemon melakukan fetch
setTimeout(startDaemon, 2000);

function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[RUNNER] Menerima sinyal ${signal}. Menghentikan layanan dengan aman...`);
  try { if (daemonProcess && !daemonProcess.killed) daemonProcess.kill('SIGTERM'); } catch {}
  try { if (nextProcess && !nextProcess.killed) nextProcess.kill('SIGTERM'); } catch {}
  try {
    if (fs.existsSync(PID_FILE) && fs.readFileSync(PID_FILE, 'utf-8').trim() === String(process.pid)) {
      fs.unlinkSync(PID_FILE);
    }
  } catch {}
  setTimeout(() => process.exit(0), 1000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// 3. Self-Keepalive (Mencegah Free Tier Cloud seperti Render tertidur / sleep)
const selfUrl = process.env.RENDER_EXTERNAL_URL || process.env.APP_URL;
if (selfUrl) {
  console.log(`[RUNNER] Keepalive aktif untuk URL: ${selfUrl}`);
  setInterval(() => {
    try {
      const client = selfUrl.startsWith('https') ? require('https') : require('http');
      client.get(`${selfUrl}/api/health`, (res) => {
        res.on('data', () => {});
      }).on('error', () => {});
    } catch (e) {}
  }, 4 * 60 * 1000);
}
