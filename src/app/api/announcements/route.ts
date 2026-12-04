import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET() {
  const config = db.getAnnouncementConfig();
  const logs = db.getAnnouncementLogs();
  const groups = db.getMonitoredGroups();

  return NextResponse.json({
    success: true,
    data: {
      config,
      logs,
      groups
    }
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const updatePayload: Record<string, any> = {};

    if (body.enabled !== undefined) updatePayload.enabled = Boolean(body.enabled);
    if (Array.isArray(body.targetGroupJids)) updatePayload.targetGroupJids = body.targetGroupJids;
    if (body.scheduleEnabled !== undefined) updatePayload.scheduleEnabled = Boolean(body.scheduleEnabled);
    if (body.scheduleFrequency === 'daily' || body.scheduleFrequency === 'weekly') {
      updatePayload.scheduleFrequency = body.scheduleFrequency;
    }
    if (typeof body.scheduleTimeWib === 'string' && /^\d{2}:\d{2}$/.test(body.scheduleTimeWib)) {
      updatePayload.scheduleTimeWib = body.scheduleTimeWib;
    }
    if (body.morningEnabled !== undefined) updatePayload.morningEnabled = Boolean(body.morningEnabled);
    if (typeof body.morningTimeWib === 'string' && /^\d{2}:\d{2}$/.test(body.morningTimeWib)) {
      updatePayload.morningTimeWib = body.morningTimeWib;
    }
    if (body.scheduleWeeklyDay !== undefined) {
      const dayNum = Number(body.scheduleWeeklyDay);
      if (dayNum >= 0 && dayNum <= 6) {
        updatePayload.scheduleWeeklyDay = dayNum;
      }
    }
    if (body.milestoneEnabled !== undefined) updatePayload.milestoneEnabled = Boolean(body.milestoneEnabled);
    if (body.milestoneStep !== undefined) {
      const stepNum = Math.max(1, Number(body.milestoneStep) || 10);
      updatePayload.milestoneStep = stepNum;
    }

    const updated = db.updateAnnouncementConfig(updatePayload);

    return NextResponse.json({
      success: true,
      message: 'Konfigurasi pengumuman & motivasi otomatis berhasil disimpan.',
      data: updated
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const deletedCount = db.clearAnnouncementLogs();
    return NextResponse.json({
      success: true,
      deletedCount,
      message: `${deletedCount} riwayat pengumuman berhasil dibersihkan.`
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
