'use client';

import React, { useState, useEffect } from 'react';
import {
  Megaphone,
  Users,
  Clock,
  Sparkles,
  CheckCircle2,
  Save,
  RefreshCw,
  Trash2,
  TrendingUp,
  Calendar,
  ShieldCheck,
  Radio
} from 'lucide-react';
import { AnnouncementConfig, AnnouncementLog, MonitoredGroup } from '@/types';

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export default function AnnouncementsPage() {
  const [config, setConfig] = useState<AnnouncementConfig>({
    enabled: true,
    targetGroupJids: [],
    scheduleEnabled: true,
    scheduleFrequency: 'daily',
    scheduleTimeWib: '22:00',
    scheduleWeeklyDay: 1,
    morningEnabled: true,
    morningTimeWib: '07:00',
    milestoneEnabled: true,
    milestoneStep: 10,
    lastAnnouncedCountByGroup: {}
  });
  const [groups, setGroups] = useState<MonitoredGroup[]>([]);
  const [logs, setLogs] = useState<AnnouncementLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewType, setPreviewType] = useState<'SCHEDULED' | 'MILESTONE' | 'MORNING'>('SCHEDULED');
  const [previewText, setPreviewText] = useState('');

  const fetchAll = async () => {
    try {
      const res = await fetch('/api/announcements');
      const json = await res.json();
      if (json.success && json.data) {
        setConfig(json.data.config);
        setGroups(json.data.groups || []);
        setLogs(json.data.logs || []);
      }
    } catch (e) {
      console.error('Failed loading announcements:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const toggleGroupTarget = (jid: string) => {
    setConfig((prev) => {
      const exists = prev.targetGroupJids.includes(jid);
      return {
        ...prev,
        targetGroupJids: exists
          ? prev.targetGroupJids.filter((id) => id !== jid)
          : [...prev.targetGroupJids, jid]
      };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice('');
    try {
      const res = await fetch('/api/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      const json = await res.json();
      if (json.success) {
        setSavedNotice('Konfigurasi pengumuman & motivasi otomatis berhasil disimpan.');
        setTimeout(() => setSavedNotice(''), 4000);
        await fetchAll();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePreview = async () => {
    setPreviewLoading(true);
    try {
      const sampleGroup =
        groups.find((g) => config.targetGroupJids.includes(g.groupJid)) ||
        groups.find((g) => g.isActive) ||
        groups[0];

      const res = await fetch('/api/announcements/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupJid: sampleGroup?.groupJid || 'preview',
          groupName: sampleGroup?.groupName || 'SUNDA RANTAU JOGJA',
          memberCount: sampleGroup?.memberCount || 150,
          triggerType: previewType,
          previewOnly: true
        })
      });
      const json = await res.json();
      if (json.success && json.data?.messageText) {
        setPreviewText(json.data.messageText);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleClearLogs = async () => {
    try {
      const res = await fetch('/api/announcements', { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        setLogs([]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const selectedGroups = groups.filter((g) => config.targetGroupJids.includes(g.groupJid));
  const totalSelectedMembers = selectedGroups.reduce((acc, g) => acc + (g.memberCount || 0), 0);

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-srjgreen-500/10 text-srjgreen-400 border border-srjgreen-500/25">
              <Megaphone className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Pengumuman Anggota & Motivasi AI
              </h1>
              <p className="text-xs sm:text-sm text-charcoal-400 mt-0.5">
                Pengiriman otomatis berbasis jadwal WIB & pencapaian jumlah anggota — dirangkai segar oleh Gemini AI.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving || loading}
          className="px-5 py-2.5 rounded-xl bg-srjgreen-600 hover:bg-srjgreen-500 disabled:opacity-50 text-charcoal-950 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-glow-green shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}</span>
        </button>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-srjgreen-950/60 border border-srjgreen-500/40 text-xs text-srjgreen-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-srjgreen-400 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Top HUD Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="cyber-card p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-charcoal-400">Status Sistem</p>
            <p className={`text-lg font-bold mt-1 ${config.enabled ? 'text-srjgreen-400' : 'text-charcoal-400'}`}>
              {config.enabled ? 'OTOMATIS AKTIF' : 'NONAKTIF'}
            </p>
            <p className="text-[11px] text-charcoal-500 mt-0.5">Mode penuh tanpa spam manual</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-charcoal-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-srjgreen-500" />
          </label>
        </div>

        <div className="cyber-card cyber-card-cyan p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-charcoal-400">Grup Target & Anggota</p>
            <p className="text-lg font-bold text-white mt-1">
              {selectedGroups.length} Grup <span className="text-cyan-400 font-mono text-sm">({totalSelectedMembers} Anggota)</span>
            </p>
            <p className="text-[11px] text-charcoal-500 mt-0.5">Terhitung otomatis dari WhatsApp</p>
          </div>
          <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="cyber-card cyber-card-gold p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-charcoal-400">Pengumuman Terkirim</p>
            <p className="text-lg font-bold text-white mt-1">
              {logs.length} <span className="text-xs font-normal text-charcoal-400">Riwayat</span>
            </p>
            <p className="text-[11px] text-charcoal-500 mt-0.5">
              {config.lastDailySentDate ? `Terakhir rutin: ${config.lastDailySentDate}` : 'Menunggu jadwal berikutnya'}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-srjgold-500/10 text-srjgold-400 border border-srjgold-500/20">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Config Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Target Group Picker */}
        <div className="cyber-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-charcoal-800">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <Radio className="w-4 h-4 text-cyan-400" />
              <span>Pilih Grup Target Pengumuman</span>
            </div>
            <span className="text-[11px] font-mono text-charcoal-400">
              {selectedGroups.length} dipilih
            </span>
          </div>

          <p className="text-xs text-charcoal-400">
            Centang grup yang akan menerima pengumuman jumlah anggota dan kalimat motivasi Bahasa Indonesia secara otomatis.
          </p>

          {loading ? (
            <div className="py-8 text-center text-xs text-charcoal-500">Memuat daftar grup...</div>
          ) : groups.length === 0 ? (
            <div className="py-8 text-center text-xs text-charcoal-500">
              Belum ada grup tersinkronisasi dari WhatsApp.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {groups.map((g) => {
                const isSelected = config.targetGroupJids.includes(g.groupJid);
                const count = g.memberCount || 0;
                const step = config.milestoneStep || 10;
                const nextTarget = (Math.floor(count / step) + 1) * step;
                return (
                  <label
                    key={g.groupJid}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      isSelected
                        ? 'bg-srjgreen-950/35 border-srjgreen-500/45'
                        : 'bg-charcoal-900/70 border-charcoal-800 hover:border-charcoal-700'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleGroupTarget(g.groupJid)}
                        className="mt-1 rounded text-srjgreen-500 focus:ring-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white truncate">{g.groupName}</span>
                          {g.isActive && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-srjgreen-500/15 text-srjgreen-400 border border-srjgreen-500/25">
                              AKTIF
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-charcoal-500 truncate mt-0.5">{g.groupJid}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="px-2 py-1 rounded-lg bg-charcoal-950 border border-charcoal-800 text-xs font-mono font-semibold text-cyan-400 block">
                        {count} Anggota
                      </span>
                      {isSelected && config.milestoneEnabled && count > 0 && (
                        <span className="text-[10px] text-srjgold-400 font-mono mt-1 block">
                          Target: {nextTarget}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Routine Schedule + Milestone Triggers */}
        <div className="space-y-5">
          {/* Card 1: Jadwal Rutin */}
          <div className="cyber-card p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-charcoal-800">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Clock className="w-4 h-4 text-srjgreen-400" />
                <span>Jadwal Rutin Otomatis (WIB)</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.scheduleEnabled}
                  onChange={(e) => setConfig({ ...config, scheduleEnabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-charcoal-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-srjgreen-500" />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-charcoal-300 font-semibold mb-1.5">Frekuensi Kirim</label>
                <select
                  value={config.scheduleFrequency}
                  onChange={(e) =>
                    setConfig({ ...config, scheduleFrequency: e.target.value as 'daily' | 'weekly' })
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-charcoal-900 border border-charcoal-750 text-white text-xs focus:outline-none focus:border-srjgreen-500"
                >
                  <option value="daily">Setiap Hari (Harian)</option>
                  <option value="weekly">Seminggu Sekali (Mingguan)</option>
                </select>
              </div>

              <div>
                <label className="block text-charcoal-300 font-semibold mb-1.5">Jam Pengiriman (WIB)</label>
                <input
                  type="time"
                  value={config.scheduleTimeWib}
                  onChange={(e) => setConfig({ ...config, scheduleTimeWib: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-charcoal-900 border border-charcoal-750 text-white font-mono text-xs focus:outline-none focus:border-srjgreen-500"
                />
              </div>

              <div className="sm:col-span-2 pt-3 mt-1 border-t border-charcoal-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-charcoal-200 font-bold text-xs flex items-center gap-1.5">
                    <span>☀️ Sapaan Pagi Semangat + @semua</span>
                  </div>
                  <p className="text-[11px] text-charcoal-400">
                    Kirim kata-kata penyemangat otomatis setiap pagi ke seluruh anggota grup.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="time"
                    value={config.morningTimeWib || '07:00'}
                    onChange={(e) => setConfig({ ...config, morningTimeWib: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg bg-charcoal-900 border border-charcoal-750 text-white font-mono text-xs focus:outline-none focus:border-srjgreen-500"
                  />
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.morningEnabled !== false}
                      onChange={(e) => setConfig({ ...config, morningEnabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-charcoal-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500" />
                  </label>
                </div>
              </div>

              {config.scheduleFrequency === 'weekly' && (
                <div className="sm:col-span-2">
                  <label className="block text-charcoal-300 font-semibold mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-srjgreen-400" />
                    <span>Pilih Hari Mingguan</span>
                  </label>
                  <select
                    value={config.scheduleWeeklyDay}
                    onChange={(e) => setConfig({ ...config, scheduleWeeklyDay: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-charcoal-900 border border-charcoal-750 text-white text-xs focus:outline-none focus:border-srjgreen-500"
                  >
                    {DAY_NAMES.map((day, idx) => (
                      <option key={day} value={idx}>
                        Setiap Hari {day}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Pemicu Kelipatan Anggota */}
          <div className="cyber-card cyber-card-gold p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-charcoal-800">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <TrendingUp className="w-4 h-4 text-srjgold-400" />
                <span>Pemicu Kelipatan Anggota Baru</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.milestoneEnabled}
                  onChange={(e) => setConfig({ ...config, milestoneEnabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-charcoal-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-srjgold-500" />
              </label>
            </div>

            <div className="text-xs space-y-3">
              <div>
                <label className="block text-charcoal-300 font-semibold mb-1.5">
                  Umumkan Otomatis Setiap Kelipatan Anggota:
                </label>
                <select
                  value={config.milestoneStep}
                  onChange={(e) => setConfig({ ...config, milestoneStep: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-charcoal-900 border border-charcoal-750 text-white text-xs focus:outline-none focus:border-srjgold-500"
                >
                  <option value={5}>Setiap kelipatan +5 anggota (5, 10, 15, ...)</option>
                  <option value={10}>Setiap kelipatan +10 anggota (100, 110, 120, ...)</option>
                  <option value={25}>Setiap kelipatan +25 anggota (100, 125, 150, ...)</option>
                  <option value={50}>Setiap kelipatan +50 anggota (100, 150, 200, ...)</option>
                  <option value={100}>Setiap kelipatan +100 anggota (100, 200, 300, ...)</option>
                </select>
              </div>
              <p className="text-[11px] text-charcoal-400 leading-relaxed">
                Saat total anggota grup menembus angka kelipatan baru, bot langsung mengumumkan pencapaian anggota beserta motivasi penguat di grup tanpa memicu spam berulang.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Gemini AI Preview Section (Local Simulation Only) */}
      <div className="cyber-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-charcoal-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-srjgreen-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Pratinjau Teks AI Gemini (Simulasi Lokal)</h2>
              <p className="text-[11px] text-charcoal-400">
                Uji variasi kalimat motivasi Bahasa Indonesia yang dibuat Gemini AI — hanya tampil di layar, tidak dikirim ke grup.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={previewType}
              onChange={(e) => setPreviewType(e.target.value as 'SCHEDULED' | 'MILESTONE' | 'MORNING')}
              className="px-3 py-2 rounded-xl bg-charcoal-900 border border-charcoal-750 text-white text-xs focus:outline-none"
            >
              <option value="SCHEDULED">Mode Pengumuman Malam (22:00)</option>
              <option value="MORNING">Mode Sapaan Pagi (@semua)</option>
              <option value="MILESTONE">Mode Kelipatan Anggota</option>
            </select>
            <button
              onClick={handleGeneratePreview}
              disabled={previewLoading}
              className="px-4 py-2 rounded-xl bg-charcoal-800 hover:bg-charcoal-700 border border-charcoal-700 text-white text-xs font-semibold flex items-center gap-2 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-srjgreen-400 ${previewLoading ? 'animate-spin' : ''}`} />
              <span>{previewLoading ? 'Merangkai...' : 'Buat Contoh AI'}</span>
            </button>
          </div>
        </div>

        {previewText ? (
          <div className="p-4 rounded-xl bg-charcoal-950 border border-srjgreen-500/25 text-xs text-charcoal-200 whitespace-pre-wrap leading-relaxed font-sans">
            {previewText}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-charcoal-900/50 border border-charcoal-800 text-xs text-charcoal-500 text-center">
            Klik <strong className="text-charcoal-300">&ldquo;Buat Contoh AI&rdquo;</strong> untuk melihat contoh hasil pengumuman &amp; motivasi Bahasa Indonesia dari Gemini AI.
          </div>
        )}
      </div>

      {/* Automatic Announcement History */}
      <div className="cyber-card p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-charcoal-800">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <ShieldCheck className="w-4 h-4 text-srjgreen-400" />
            <span>Riwayat Pengumuman & Motivasi Terkirim</span>
          </div>
          {logs.length > 0 && (
            <button
              onClick={handleClearLogs}
              className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 text-[11px] font-semibold flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Bersihkan Riwayat</span>
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <div className="py-8 text-center text-xs text-charcoal-500">
            Belum ada pengumuman otomatis yang terkirim. Pengumuman akan tercatat di sini setelah jadwal WIB tercapai atau grup mencapai kelipatan anggota baru.
          </div>
        ) : (
          <div className="space-y-3">
            {logs.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-charcoal-900/75 border border-charcoal-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-mono font-semibold ${
                        item.triggerType === 'MILESTONE'
                          ? 'bg-srjgold-500/15 text-srjgold-400 border border-srjgold-500/30'
                          : 'bg-srjgreen-500/15 text-srjgreen-400 border border-srjgreen-500/30'
                      }`}
                    >
                      {item.triggerType === 'MILESTONE' ? 'KELIPATAN ANGGOTA' : 'JADWAL RUTIN'}
                    </span>
                    <span className="font-bold text-white">{item.groupName}</span>
                    <span className="text-cyan-400 font-mono">({item.memberCount} Anggota)</span>
                  </div>
                  <span className="text-charcoal-500 font-mono">
                    {new Date(item.timestamp).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                  </span>
                </div>
                <p className="text-xs text-charcoal-300 whitespace-pre-wrap leading-relaxed">
                  {item.messageText}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
