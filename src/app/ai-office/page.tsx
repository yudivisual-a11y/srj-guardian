'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  Cpu,
  Edit3,
  Check,
  X,
  RefreshCw,
  ExternalLink,
  Camera,
  Sparkles,
  Activity,
  Radio,
  Clock,
  Layers
} from 'lucide-react';
import type { AiEmployeeId } from '@/types';
import type { RoomTelemetryClient } from '@/components/AiOffice3DScene';

const AiOffice3DScene = dynamic(() => import('@/components/AiOffice3DScene'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[580px] sm:h-[620px] rounded-2xl border border-charcoal-800 bg-[#05080f] flex flex-col items-center justify-center gap-3">
      <Cpu className="w-10 h-10 text-cyan-400 animate-spin" />
      <p className="text-sm font-semibold text-white">Memuat Engine 3D Markas Karyawan AI...</p>
      <p className="text-xs text-charcoal-400">Menyiapkan 6 ruang operasi cyber &amp; avatar karyawan</p>
    </div>
  )
});

interface AiOfficePayload {
  waStatus: string;
  botPhone: string;
  activeGroupsCount: number;
  rooms: RoomTelemetryClient[];
}

export default function AiOfficePage() {
  const [data, setData] = useState<AiOfficePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedRoomId, setSelectedRoomId] = useState<AiEmployeeId>('security');
  const [focusRoomId, setFocusRoomId] = useState<AiEmployeeId | 'all'>('all');

  // Inline Edit Name / Role / Room Title Form State
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editRoomTitle, setEditRoomTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [simulatingId, setSimulatingId] = useState<AiEmployeeId | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchOfficeState = useCallback(async () => {
    try {
      const res = await fetch('/api/ai-office', { cache: 'no-store' });
      const json = await res.json();
      if (json.success && json.data) {
        setData(json.data);
      }
    } catch (err) {
      console.error('Failed to fetch AI Office state:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOfficeState();
    const timer = setInterval(fetchOfficeState, 4000);
    return () => clearInterval(timer);
  }, [fetchOfficeState]);

  const rooms = data?.rooms || [];
  const selectedRoom = rooms.find((r) => r.profile.id === selectedRoomId) || rooms[0] || null;

  useEffect(() => {
    if (selectedRoom && !isEditing) {
      setEditName(selectedRoom.profile.name);
      setEditRole(selectedRoom.profile.role);
      setEditRoomTitle(selectedRoom.profile.roomTitle);
    }
  }, [selectedRoom, isEditing]);

  const handleSelectRoom = (id: AiEmployeeId) => {
    setSelectedRoomId(id);
    setIsEditing(false);
    setFeedback(null);
  };

  const handleStartEdit = () => {
    if (!selectedRoom) return;
    setEditName(selectedRoom.profile.name);
    setEditRole(selectedRoom.profile.role);
    setEditRoomTitle(selectedRoom.profile.roomTitle);
    setIsEditing(true);
    setFeedback(null);
  };

  const handleSaveRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/ai-office', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedRoom.profile.id,
          name: editName.trim(),
          role: editRole.trim(),
          roomTitle: editRoomTitle.trim()
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyimpan perubahan nama.');
      }
      setIsEditing(false);
      setFeedback({ type: 'ok', text: json.message || 'Identitas karyawan AI diperbarui!' });
      await fetchOfficeState();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSimulateAction = async (room: RoomTelemetryClient) => {
    setSimulatingId(room.profile.id);
    setFeedback(null);
    const sampleActions: Record<AiEmployeeId, { title: string; detail: string }> = {
      security: {
        title: 'Hapus Chat Judol Instan',
        detail: 'Simulasi deteksi link slot/judol & penghapusan pesan pelanggaran otomatis.'
      },
      moderation: {
        title: 'Teguran Etika & Adab Grup',
        detail: 'Simulasi AI memoderasi percakapan sensitif agar tetap kondusif.'
      },
      scanner: {
        title: 'Blokir Media / Stiker 18+',
        detail: 'Simulasi deep scan media & URL mencurigakan sebelum menyebar ke anggota.'
      },
      social_care: {
        title: 'Deteksi Warga Butuh Bantuan',
        detail: 'Simulasi radar Social Care mencatat info darurat / loker Jogja untuk pengurus.'
      },
      announcements: {
        title: 'Broadcast 22:00 & @semua',
        detail: 'Simulasi pengiriman laporan jumlah anggota paguyuban dan Pesan Hari Ini.'
      },
      privacy: {
        title: 'Tolak Call & Jawab Japri Otomatis',
        detail: 'Simulasi tameng privasi menolak panggilan masuk dan mengirim notice keamanan.'
      },
      chat_buddy: {
        title: 'Balas Chat & Kata-Kata (@Bot)',
        detail: 'Simulasi Teh Rini menjawab sapaan anggota & merangkai kata-kata motivasi unik.'
      }
    };

    try {
      const sample = sampleActions[room.profile.id];
      const res = await fetch('/api/ai-office', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: room.profile.id,
          actionTitle: sample.title,
          detail: sample.detail,
          groupName: 'Simulasi Markas 3D',
          severity: 'info'
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memicu simulasi.');
      }
      setFocusRoomId(room.profile.id);
      setSelectedRoomId(room.profile.id);
      setFeedback({ type: 'ok', text: `${room.profile.name} langsung masuk mode BERAKSI di kamar 3D!` });
      await fetchOfficeState();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setSimulatingId(null);
    }
  };

  const activeCount = rooms.filter((r) => r.status === 'ACTION').length;
  const totalHandledAll = rooms.reduce((acc, r) => acc + r.totalHandled, 0);

  return (
    <div className="space-y-5">
      {/* Header Cyber Bar */}
      <div className="cyber-card cyber-card-cyan hud-corner p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                <Cpu className="w-3.5 h-3.5" />
                MARKAS 3D KARYAWAN AI
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  data?.waStatus === 'CONNECTED'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-red-500/15 text-red-300 border-red-500/30'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    data?.waStatus === 'CONNECTED' ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'
                  }`}
                />
                {data?.waStatus === 'CONNECTED' ? 'LIVE CONNECTED' : 'BOT OFFLINE'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Ruang Kerja 3D Karyawan AI Paguyuban SRJ
            </h1>
            <p className="text-xs sm:text-sm text-charcoal-400 mt-1">
              Pantau 6 divisi AI bekerja secara real-time di kamarnya masing-masing. Klik kamar manapun untuk melihat log aksi atau mengubah nama karyawan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-charcoal-950/90 border border-charcoal-800 text-xs">
              <div className="text-charcoal-400 text-[10px] uppercase tracking-wider">Sedang Beraksi</div>
              <div className="text-base font-bold text-emerald-300">
                {activeCount} / {rooms.length || 6} Kamar
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-charcoal-950/90 border border-charcoal-800 text-xs">
              <div className="text-charcoal-400 text-[10px] uppercase tracking-wider">Total Tugas Terselesaikan</div>
              <div className="text-base font-bold text-cyan-300">{totalHandledAll} Log</div>
            </div>
            <button
              type="button"
              onClick={fetchOfficeState}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 border border-charcoal-700 text-xs font-semibold text-white transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              Sinkronkan
            </button>
          </div>
        </div>

        {/* Camera Quick-Focus Strip */}
        <div className="mt-4 pt-3.5 border-t border-charcoal-800/80 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-charcoal-400 mr-1">
            <Camera className="w-3.5 h-3.5 text-cyan-400" />
            Fokus Kamera:
          </span>
          <button
            type="button"
            onClick={() => setFocusRoomId('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              focusRoomId === 'all'
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                : 'bg-charcoal-900/80 text-charcoal-300 border-charcoal-800 hover:border-charcoal-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Semua Kamar
          </button>
          {rooms.map((room) => (
            <button
              key={room.profile.id}
              type="button"
              onClick={() => {
                setFocusRoomId(room.profile.id);
                handleSelectRoom(room.profile.id);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                focusRoomId === room.profile.id
                  ? 'bg-charcoal-800 text-white border-white/40'
                  : 'bg-charcoal-900/70 text-charcoal-300 border-charcoal-800 hover:border-charcoal-700'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  room.status === 'ACTION'
                    ? 'animate-ping bg-emerald-400'
                    : room.status === 'MONITORING'
                    ? 'bg-cyan-400'
                    : 'bg-charcoal-600'
                }`}
              />
              <span>
                0{room.profile.roomNumber}. {room.profile.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout: 3D Scene (8 cols) + Room Inspector & Rename Drawer (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8">
          {loading || rooms.length === 0 ? (
            <div className="w-full h-[580px] sm:h-[620px] rounded-2xl border border-charcoal-800 bg-[#05080f] flex flex-col items-center justify-center gap-3">
              <Cpu className="w-10 h-10 text-cyan-400 animate-spin" />
              <p className="text-sm font-semibold text-white">Mengambil Telemetri Markas 3D...</p>
            </div>
          ) : (
            <AiOffice3DScene
              rooms={rooms}
              selectedRoomId={selectedRoom?.profile.id || null}
              focusRoomId={focusRoomId}
              onSelectRoom={handleSelectRoom}
            />
          )}
        </div>

        {/* Right Inspector & Identity Customization Panel */}
        <div className="xl:col-span-4 cyber-card p-4 sm:p-5 space-y-4">
          {selectedRoom ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: `${selectedRoom.profile.accentHex}24`,
                        color: selectedRoom.profile.accentHex
                      }}
                    >
                      Kamar 0{selectedRoom.profile.roomNumber}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        selectedRoom.status === 'ACTION'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : selectedRoom.status === 'MONITORING'
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-charcoal-800 text-charcoal-400'
                      }`}
                    >
                      {selectedRoom.status === 'ACTION' ? (
                        <>
                          <Activity className="w-3 h-3 animate-pulse" /> SEDANG BERAKSI
                        </>
                      ) : selectedRoom.status === 'MONITORING' ? (
                        <>
                          <Radio className="w-3 h-3" /> SIAGA MEMANTAU
                        </>
                      ) : (
                        'OFFLINE'
                      )}
                    </span>
                  </div>
                  <h2 className="text-lg font-extrabold text-white leading-snug">{selectedRoom.profile.name}</h2>
                  <p className="text-xs font-semibold text-cyan-300">{selectedRoom.profile.role}</p>
                  <p className="text-xs text-charcoal-400 mt-0.5">{selectedRoom.profile.roomTitle}</p>
                </div>

                {!isEditing && (
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-charcoal-900 hover:bg-charcoal-800 border border-charcoal-700 text-xs font-semibold text-white shrink-0 transition"
                    title="Ubah nama karyawan, jabatan, atau judul kamar"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-srjgold-400" />
                    Ubah Nama
                  </button>
                )}
              </div>

              {feedback && (
                <div
                  className={`p-2.5 rounded-xl text-xs font-medium border ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                      : 'bg-red-500/15 border-red-500/30 text-red-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {/* Inline Rename Form */}
              {isEditing && (
                <form
                  onSubmit={handleSaveRename}
                  className="p-3.5 rounded-xl bg-charcoal-950/90 border border-cyan-500/30 space-y-3"
                >
                  <div className="text-xs font-bold text-cyan-300">Sesuaikan Identitas Karyawan AI</div>
                  <div>
                    <label className="block text-[11px] text-charcoal-400 mb-1">Nama Karyawan AI</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-charcoal-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                      placeholder="Contoh: Kang Raka"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-charcoal-400 mb-1">Jabatan / Tugas</label>
                    <input
                      type="text"
                      required
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-charcoal-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-charcoal-400 mb-1">Nama Ruangan</label>
                    <input
                      type="text"
                      required
                      value={editRoomTitle}
                      onChange={(e) => setEditRoomTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-charcoal-900 border border-charcoal-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {saving ? 'Menyimpan...' : 'Simpan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-charcoal-800 hover:bg-charcoal-700 text-xs font-semibold text-charcoal-200 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                      Batal
                    </button>
                  </div>
                </form>
              )}

              {/* Specialty & Quick Actions */}
              <div className="p-3 rounded-xl bg-charcoal-950/80 border border-charcoal-800/80 text-xs text-charcoal-300 leading-relaxed">
                <span className="font-semibold text-white">Tugas Utama: </span>
                {selectedRoom.profile.specialty}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={simulatingId === selectedRoom.profile.id}
                  onClick={() => handleSimulateAction(selectedRoom)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-bold text-emerald-200 transition disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {simulatingId === selectedRoom.profile.id ? 'Memicu...' : 'Tes Aksi 3D'}
                </button>
                <Link
                  href={selectedRoom.profile.routeHref}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 border border-charcoal-700 text-xs font-semibold text-white transition"
                >
                  Buka Modul
                  <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                </Link>
              </div>

              {/* Recent Activity Feed */}
              <div className="pt-2 border-t border-charcoal-800/80">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold text-white">Log Pekerjaan Terbaru</span>
                  <span className="text-[11px] text-charcoal-400">{selectedRoom.totalHandled} total</span>
                </div>

                {selectedRoom.recentLogs.length === 0 ? (
                  <div className="p-4 rounded-xl bg-charcoal-950/60 border border-charcoal-800/70 text-center text-xs text-charcoal-400">
                    Belum ada insiden/tugas terbaru. Karyawan AI tetap aktif memantau grup secara real-time.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                    {selectedRoom.recentLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-xl bg-charcoal-950/85 border border-charcoal-800/80 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">{log.actionTitle}</span>
                          <span className="inline-flex items-center gap-1 text-[10px] text-charcoal-400 shrink-0">
                            <Clock className="w-2.5 h-2.5" />
                            {new Date(log.timestamp).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                        {log.groupName && (
                          <div className="text-[10px] font-semibold text-cyan-400 truncate">Grup: {log.groupName}</div>
                        )}
                        <p className="text-[11px] text-charcoal-300 line-clamp-2">{log.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-charcoal-400 py-8 text-center">Pilih salah satu kamar 3D untuk inspeksi.</div>
          )}
        </div>
      </div>
    </div>
  );
}
