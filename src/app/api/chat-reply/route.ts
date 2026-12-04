import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generateGroupChatReplyWithGemini } from '@/lib/ai-engine';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      senderName = 'Warga Rantau',
      groupName = 'SUNDA RANTAU JOGJA',
      userPrompt = ''
    } = body || {};

    const settings = db.getSettings();
    const employees = db.getAiEmployees();
    const chatBuddy = employees.find((e) => e.id === 'chat_buddy');

    const recentBotReplies = db
      .getAiActivityEvents()
      .filter((ev) => ev.employeeId === 'chat_buddy')
      .slice(0, 10)
      .map((ev) => ev.detail);

    const replyText = await generateGroupChatReplyWithGemini({
      senderName,
      groupName,
      userPrompt,
      botName: chatBuddy?.name || 'Teh Rini',
      geminiApiKey: settings?.geminiApiKey,
      recentBotReplies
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
