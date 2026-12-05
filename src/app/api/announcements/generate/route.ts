import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generateAnnouncementMotivationWithGemini } from '@/lib/ai-engine';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      groupJid,
      groupName = 'SUNDA RANTAU JOGJA',
      memberCount = 0,
      triggerType = 'SCHEDULED',
      previewOnly = false
    } = body || {};

    const settings = db.getSettings();
    const recentMessages = db.getAnnouncementLogs().slice(0, 12).map((l) => l.messageText);

    const normalizedTrigger: 'SCHEDULED' | 'MILESTONE' | 'MORNING' =
      triggerType === 'MILESTONE' ? 'MILESTONE' : triggerType === 'MORNING' ? 'MORNING' : 'SCHEDULED';

    const messageText = await generateAnnouncementMotivationWithGemini({
      groupName,
      memberCount: Number(memberCount) || 0,
      triggerType: normalizedTrigger,
      geminiApiKey: settings?.geminiApiKey,
      geminiBackupApiKeys: settings?.geminiBackupApiKeys,
      recentMessages
    });

    let log = null;
    if (!previewOnly && groupJid) {
      log = db.addAnnouncementLog({
        id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        groupJid,
        groupName,
        memberCount: Number(memberCount) || 0,
        triggerType: normalizedTrigger,
        messageText
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        messageText,
        log
      }
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
