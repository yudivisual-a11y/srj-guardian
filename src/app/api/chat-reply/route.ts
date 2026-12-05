import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generateGroupChatReplyWithGemini } from '@/lib/ai-engine';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      senderName = 'Warga Rantau',
      senderJid = '',
      groupJid = '',
      groupName = 'SUNDA RANTAU JOGJA',
      userPrompt = '',
      quotedText = '',
      recentGroupHistory = []
    } = body || {};

    const settings = db.getSettings();
    const employees = db.getAiEmployees();
    const chatBuddy = employees.find((e) => e.id === 'chat_buddy');

    const recentBotReplies = db
      .getAiActivityEvents()
      .filter((ev) => ev.employeeId === 'chat_buddy')
      .slice(0, 10)
      .map((ev) => ev.detail);

    // Cari apakah dalam 15 menit terakhir ada pelanggaran yang baru dihapus di grup ini / oleh pengirim ini
    const cutoffMs = Date.now() - 15 * 60 * 1000;
    const recentIncidents = db
      .getSecurityIncidents()
      .filter(
        (i) =>
          new Date(i.timestamp).getTime() >= cutoffMs &&
          ((groupJid && i.groupJid === groupJid) || (senderJid && i.senderJid === senderJid) || i.senderName === senderName)
      )
      .slice(0, 3)
      .map((i) => `- Pesan ${i.senderName} baru dihapus (${i.threatType}): "${(i.rawContent || '').slice(0, 80)}"`);

    const recentMods = db
      .getModerationLogs()
      .filter(
        (m) =>
          new Date(m.timestamp).getTime() >= cutoffMs &&
          ((groupJid && m.groupJid === groupJid) || (senderJid && m.senderJid === senderJid) || m.senderName === senderName)
      )
      .slice(0, 3)
      .map((m) => `- Pelanggaran ${m.senderName} (${m.ruleViolation}): "${(m.rawContent || '').slice(0, 80)}"`);

    const recentViolationSummary = [...recentIncidents, ...recentMods].join('\n');

    const replyText = await generateGroupChatReplyWithGemini({
      senderName,
      groupName,
      userPrompt,
      botName: chatBuddy?.name || 'Teh Rini',
      geminiApiKey: settings?.geminiApiKey,
      geminiBackupApiKeys: settings?.geminiBackupApiKeys,
      recentBotReplies,
      quotedText,
      recentGroupHistory: Array.isArray(recentGroupHistory) ? recentGroupHistory : [],
      recentViolationSummary
    });

    db.addAiActivityEvent({
      id: `chat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      employeeId: 'chat_buddy',
      actionTitle: `Balas Chat ${senderName}`,
      detail: replyText,
      groupName,
      severity: 'success'
    });

    return NextResponse.json({
      success: true,
      data: { replyText }
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
