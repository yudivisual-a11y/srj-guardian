import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { AiActivityEvent, AiEmployeeId, AiEmployeeProfile } from '@/types';

export interface RoomTelemetry {
  profile: AiEmployeeProfile;
  status: 'ACTION' | 'MONITORING' | 'OFFLINE';
  totalHandled: number;
  lastEvent: AiActivityEvent | null;
  recentLogs: AiActivityEvent[];
}

export async function GET() {
  const state = db.getState();
  const employees = db.getAiEmployees();
  const waStatus = state.whatsappConnection?.status || 'DISCONNECTED';
  const isOnline = waStatus === 'CONNECTED';
  const customEvents = db.getAiActivityEvents();

  const bucket: Record<AiEmployeeId, AiActivityEvent[]> = {
    security: [],
    moderation: [],
    scanner: [],
    social_care: [],
    announcements: [],
    privacy: [],
    chat_buddy: []
  };

  for (const ev of customEvents) {
    if (bucket[ev.employeeId]) {
      bucket[ev.employeeId].push(ev);
    }
  }

  for (const inc of state.securityIncidents || []) {
    const isMedia = inc.threatType === 'INAPPROPRIATE_MEDIA';
    const target: AiEmployeeId = isMedia ? 'scanner' : 'security';
    bucket[target].push({
      id: inc.id,
      timestamp: inc.timestamp,
      employeeId: target,
      actionTitle: inc.actionTaken === 'MESSAGE_DELETED' ? `Hapus ${inc.threatType}` : `Deteksi ${inc.threatType}`,
      detail: inc.aiAnalysis || inc.rawContent,
      groupName: inc.groupName,
      severity: inc.riskLevel === 'BERBAHAYA' ? 'danger' : 'warning'
    });
  }

  for (const mod of state.moderationLogs || []) {
    const target: AiEmployeeId = mod.ruleViolation === 'JUDI_ONLINE' ? 'security' : 'moderation';
    bucket[target].push({
      id: mod.id,
      timestamp: mod.timestamp,
      employeeId: target,
      actionTitle: mod.ruleViolation === 'JUDI_ONLINE' ? 'Hapus Judol Instan' : `Moderasi ${mod.ruleViolation}`,
      detail: mod.contextAnalysis || mod.rawContent,
      groupName: mod.groupName,
      severity: mod.ruleViolation === 'JUDI_ONLINE' ? 'danger' : 'warning'
    });
  }

  for (const url of state.urlScans || []) {
    bucket.scanner.push({
      id: url.id,
      timestamp: url.timestamp,
      employeeId: 'scanner',
      actionTitle: `Scan URL (${url.threatStatus})`,
      detail: `${url.domain} — Skor Risiko ${url.riskScore}/100`,
      severity: url.threatStatus === 'BERBAHAYA' ? 'danger' : 'info'
    });
  }

  for (const help of state.helpReports || []) {
    bucket.social_care.push({
      id: help.id,
      timestamp: help.timestamp,
      employeeId: 'social_care',
      actionTitle: `Social Care: ${help.category}`,
      detail: help.summary || help.excerpt,
      groupName: help.groupName,
      severity: 'success'
    });
  }

  for (const ann of state.announcementLogs || []) {
    bucket.announcements.push({
      id: ann.id,
      timestamp: ann.timestamp,
      employeeId: 'announcements',
      actionTitle: `Kirim Pengumuman (${ann.memberCount} Anggota + @semua)`,
      detail: ann.messageText.slice(0, 140),
      groupName: ann.groupName,
      severity: 'success'
    });
  }

  const nowMs = Date.now();
  const rooms: RoomTelemetry[] = employees.map((profile) => {
    const events = bucket[profile.id] || [];
    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    // Deduplicate consecutive entries with identical IDs
    const seen = new Set<string>();
    const deduped: AiActivityEvent[] = [];
    for (const ev of events) {
      if (!seen.has(ev.id)) {
        seen.add(ev.id);
        deduped.push(ev);
      }
    }

    const lastEvent = deduped[0] || null;
    const lastAgeSec = lastEvent ? (nowMs - new Date(lastEvent.timestamp).getTime()) / 1000 : Infinity;
    const status: RoomTelemetry['status'] = !isOnline
      ? 'OFFLINE'
      : lastAgeSec <= 180
      ? 'ACTION'
      : 'MONITORING';

    return {
      profile,
      status,
      totalHandled: deduped.length,
      lastEvent,
      recentLogs: deduped.slice(0, 12)
    };
  });

  return NextResponse.json({
    success: true,
    data: {
      waStatus,
      botPhone: state.whatsappConnection?.phoneNumber || '+6285780459052',
      activeGroupsCount: (state.monitoredGroups || []).filter(g => g.isActive).length,
      rooms
    }
  });
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, name, role, roomTitle } = body || {};
    if (!id) {
      return NextResponse.json({ error: 'ID karyawan AI wajib diisi.' }, { status: 400 });
    }
    const updated = db.updateAiEmployee(id, { name, role, roomTitle });
    if (!updated) {
      return NextResponse.json({ error: 'Karyawan AI tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      message: `Identitas Karyawan AI berhasil diperbarui menjadi "${updated.name}".`,
      data: updated
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { employeeId, actionTitle, detail, groupName, severity } = body || {};
    if (!employeeId || !actionTitle) {
      return NextResponse.json({ error: 'employeeId dan actionTitle wajib diisi.' }, { status: 400 });
    }
    const created = db.addAiActivityEvent({
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      employeeId,
      actionTitle,
      detail: detail || actionTitle,
      groupName,
      severity: severity || 'info'
    });
    return NextResponse.json({ success: true, data: created });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
