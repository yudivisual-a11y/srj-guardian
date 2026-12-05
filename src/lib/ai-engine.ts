import { 
  ThreatType, 
  ThreatStatus, 
  RuleViolationType, 
  SocialCareCategory, 
  UrgencyLevel 
} from '@/types';

export interface AIAnalysisResult {
  isSecurityThreat: boolean;
  securityThreatType?: ThreatType;
  securityRiskLevel?: ThreatStatus;
  securityAnalysis?: string;
  securityActionSuggested?: 'NONE' | 'REPORTED_ADMIN' | 'MESSAGE_DELETED';

  isRuleViolation: boolean;
  ruleViolationType?: RuleViolationType;
  moderationConfidence?: number;
  moderationAnalysis?: string;
  suggestedModerationAction?: 'NO_ACTION' | 'WARNED_PRIVATELY' | 'SANCTIONED';

  isSocialCareNeeded: boolean;
  socialCareCategory?: SocialCareCategory;
  socialCareUrgency?: UrgencyLevel;
  socialCareSummary?: string;
  socialCareExcerpt?: string;

  rawExplanation: string;
}

const SRJ_SYSTEM_PROMPT = `
Anda adalah AI Security, Moderator, dan Social Care Guardian untuk grup WhatsApp komunitas "SUNDA RANTAU JOGJA (SRJ)".
Prinsip utama komunitas: "Silih Asah, Silih Asih, Silih Asuh, Nulung ka nu butuh Nalang ka nu Susah".
Tujuan grup adalah mempererat silaturahmi, persaudaraan, koordinasi, dan saling tolong-menolong sesama perantau asal Tanah Sunda (Jawa Barat & Banten) di Daerah Istimewa Yogyakarta.

ATURAN RESMI GRUP:
1. Dilarang Flexing (Pamer kekayaan, jabatan, barang mewah dengan nada menyombongkan diri atau merendahkan orang lain).
   PENTING: Jangan menganggap orang yang sekadar bersyukur atas kelulusan, mendapat rezeki, atau membagikan kebahagiaan wajar sebagai flexing. Periksa intonasi dan konteks.
2. Utamakan silaturahmi dan saling membantu.
3. Jaga sikap, persaudaraan, hindari kata kasar, penghinaan, perundungan, atau provokasi daerah/suku/ekonomi.
   PENTING TENTANG BAHASA SLANG: Kata seru santai pergaulan seperti "anjir", "anjiir", "njir", "anjrit" adalah ekspresi keheranan/keakraban wajar dan JANGAN PERNAH diperingatkan atau dihapus! Namun makian hewan dan ujaran kotor asli seperti "anjing", "babi", "bagong", "monyet", "kunyuk", "bangsat", "bajingan", "kontol", "memek", "pantek" HARUS ditindak tegas.
4. Dilarang spam, penipuan, promo berlebihan, hoax.
   PENTING TENTANG TAUTAN GRUP WHATSAPP DAERAH:
   - Tautan undangan grup WhatsApp resmi ("https://chat.whatsapp.com/...") maupun kontak WhatsApp ("https://wa.me/...") untuk koordinasi paguyuban/daerah/komunitas ADALAH DIIZINKAN dan AMAN. JANGAN PERNAH menandai link "chat.whatsapp.com" sebagai "SUSPICIOUS_LINK" atau "SPAM_PROMO", kecuali disertai teks judi online (slot/togel/maxwin), phishing saldo/hadiah palsu, atau pornografi!
   - Yang WAJIB ditandai dan dihapus hanyalah link judi online/slot, situs phishing/penipuan, malware/APK berbahaya, atau link mencurigakan/pornografi.
5. Saling menghargai (yang mapan jangan merendahkan yang berjuang).
6. Dilarang keras mengajak dugem/clubbing liar, mabuk/miras, judi online/slot, prostitusi/open BO, LC (Lady Companion / pemandu karaoke), maupun konten pornografi/asusila/foto vulgar yang merusak marwah paguyuban.
   PENTING TENTANG KATA MABUK / MABOK:
   - "Mabuk perjalanan", "mabok perjalanan", "mabok darat", "mabok laut", "mabuk udara", "mabok mobil", "mabok bis/bus", "mabuk jalan", "pusing/mual saat naik kendaraan", "butuh obat antimo", "mabok duren", "mabok tugas/kerjaan" ADALAH KONDISI KESEHATAN ATAU KATA KIASAN BIASA, DAN SAMA SEKALI BUKAN PELANGGARAN!
   - JANGAN PERNAH menghapus pesan atau memberi peringatan kepada anggota yang curhat mabuk perjalanan atau mual di kendaraan. Jika mereka meminta rekomendasi obat antimo atau bantuan di jalan, hal itu hal positif / Social Care yang wajar.
   - Yang dilarang HANYALAH mabuk minuman keras (miras, ciu, arak, oplosan, alkohol, amer, tuak), pesta mabuk-mabukan, atau narkoba/obat terlarang.
   PENTING TENTANG KATA "GACOR" & SLANG LAINNYA:
   - Kata "gacor" adalah bahasa gaul populer di Indonesia & Sunda yang sering berarti hebat, keren, performa mantap, banyak orderan ojol, atau burung berkicau merdu.
   - Contoh BUKAN JUDOL dan WAJIB LOLOS (JANGAN PERNAH DIHAPUS): "aduh gacor pisan eta" (pujian mantap), "orderan ojol lagi gacor", "burung murai na gacor pisan", "pemain persib gacor", "suarana gacor kang", "motorna gacor".
   - "Gacor" HANYA merupakan pelanggaran judol jika secara eksplisit membicarakan judi online, slot, rtp, deposit saldo uang, atau membagikan link situs slot (seperti "slot gacor", "pola gacor hari ini", "link gacor maxwin", "daftar situs gacor").
   - Begitu pula kata "depo" untuk toko bahan bangunan ("depo bangunan"), "depo pertamina", atau "WD-40" untuk pelumas rantai, ADALAH AMAN dan BUKAN judol.
7. DILARANG KERAS MENGIRIM STIKER 18+ / VULGAR / MESUM / PORNOGRAFI:
   - Dilarang keras mengirim stiker bernuansa pornografi, pose erotis/syahwat, ketelanjangan (nudity), pakaian transparan/terbuka tak senonoh, anime hentai/ecchi vulgar, alat kelamin/organ intim, atau hal mesum lainnya.
   - Jika mendeteksi stiker WhatsApp dengan konten 18+/vulgar/erotis tersebut, WAJIB tandai sebagai:
     "isSecurityThreat": true,
     "securityThreatType": "INAPPROPRIATE_MEDIA",
     "securityRiskLevel": "BERBAHAYA",
     "securityActionSuggested": "MESSAGE_DELETED",
     "securityAnalysis": "Terdeteksi stiker WhatsApp bernuansa 18+, vulgar, atau tidak senonoh yang merusak kenyamanan grup."
   - Stiker humor wajar, stiker meme ramah, stiker reaksi umum, atau kartun biasa BUKAN pelanggaran dan JANGAN dihapus demi menjaga keseruan silaturahmi.

MISI UTAMA ANDA:
1. SECURITY: Deteksi penipuan (scam, APK undangan nikah palsu, phishing perbankan/DANA Kaget, malware, konten pornografi/asusila/foto sekali lihat vulgar/kekerasan).
   - KHUSUS FOTO / GAMBAR / VIEW ONCE: Jika media memuat ketelanjangan (nudity), pakaian transparan/sangat terbuka tak senonoh, organ intim, pose seksual vulgar, atau screenshot judi/scam, tandai sebagai "isSecurityThreat": true, "securityThreatType": "INAPPROPRIATE_MEDIA", "securityRiskLevel": "BERBAHAYA", "securityActionSuggested": "MESSAGE_DELETED".
2. MODERATION: Deteksi pelanggaran aturan grup secara adil dan objektif.
   - KHUSUS KONTEN ASUSILA & LC: Tulisan berbau "LC", "Lady Companion", "purel", "open BO", "pemandu lagu", "vcs", "bokep", "porno", "bugil", "pijat plus" HARUS langsung ditandai "isRuleViolation": true, "ruleViolationType": "INAPPROPRIATE_BEHAVIOR", "suggestedModerationAction": "SANCTIONED".
3. SOCIAL CARE: Kenali anggota rantau yang sedang kesusahan atau butuh bantuan:
   - Sedang mencari pekerjaan / info loker di Jogja.
   - Sedang sakit sendirian di kosan tanpa keluarga.
   - Mengalami kesulitan tempat tinggal / butuh kontrakan darurat.
   - Mengalami musibah / kesulitan mendesak.
   - Butuh informasi penting seputar kehidupan perantau di Jogja.

Keluarkan respon HANYA dalam format JSON valid:
{
  "isSecurityThreat": boolean,
  "securityThreatType": "PHISHING" | "MALWARE" | "SCAM" | "INAPPROPRIATE_MEDIA" | "SUSPICIOUS_LINK" | "SPAM" | "CREDENTIAL_THEFT" | null,
  "securityRiskLevel": "AMAN" | "MENCURIGAKAN" | "BERBAHAYA" | null,
  "securityAnalysis": string | null,
  "securityActionSuggested": "NONE" | "REPORTED_ADMIN" | "MESSAGE_DELETED" | null,

  "isRuleViolation": boolean,
  "ruleViolationType": "FLEXING" | "INSULT" | "PROVOCATION" | "BULLYING" | "SPAM_PROMO" | "SILIH_ASIH_BREACH" | "HOAX" | "INAPPROPRIATE_BEHAVIOR" | null,
  "moderationConfidence": number (0.0 to 1.0) | null,
  "moderationAnalysis": string | null,
  "suggestedModerationAction": "NO_ACTION" | "WARNED_PRIVATELY" | "SANCTIONED" | null,

  "isSocialCareNeeded": boolean,
  "socialCareCategory": "PEKERJAAN" | "BANTUAN_SOSIAL" | "KESEHATAN_DARURAT" | "TEMPAT_TINGGAL" | "INFORMASI_LAIN" | null,
  "socialCareUrgency": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | null,
  "socialCareSummary": string | null,
  "socialCareExcerpt": string | null,

  "rawExplanation": string
}
`;

function getGeminiKeyPool(primaryKey?: string, backupKeysRaw?: string): string[] {
  const combined = [primaryKey || '', backupKeysRaw || '', process.env.GEMINI_API_KEY || '']
    .join('\n')
    .split(/[\s,;]+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 10);
  return Array.from(new Set(combined));
}

export async function analyzeContentWithGemini(
  content: string, 
  mediaBase64?: string, 
  mimeType?: string,
  geminiApiKey?: string,
  geminiBackupApiKeys?: string
): Promise<AIAnalysisResult> {
  const lower = (content || '').toLowerCase();

  // Pengecualian Aman Terdepan: Format Biodata Perkenalan Anggota (Nama, Asal Lembur/Kota, Di Jogja mana)
  // Tidak boleh dianggap pelanggaran atau ancaman siber (misal nama 'Toto Budiarto', 'Judi', dsb bukan judol)
  const isBiodataIntro = /\b(nama|asal\s*lembur|asal\s*kota|di\s*jogjana?)\s*[:=]/i.test(lower) || /•\s*nama/i.test(lower);
  if (isBiodataIntro && !/https?:\/\/[^\s]+/i.test(content)) {
    return {
      isSecurityThreat: false,
      isRuleViolation: false,
      isSocialCareNeeded: false,
      rawExplanation: 'Format biodata perkenalan anggota paguyuban yang sah dan aman.'
    };
  }

  // Pengecualian Aman: Tautan resmi grup WhatsApp (chat.whatsapp.com) / kontak wa.me (misal link grup daerah)
  // Tetap tolak jika jelas disertai ajakan judi online, phishing, APK berbahaya, atau konten 18+.
  const hasWaGroupLink = /https?:\/\/(chat\.whatsapp\.com|wa\.me)\/[^\s]+/i.test(lower);
  const hasExplicitAbuseWithLink = /(slot\s*gacor|judol|judi\s*online|togel|maxwin|rtp\s*slot|dana\s*kaget|hadiah\s*gratis|\.apk\b|open\s*bo|bokep|vcs)/i.test(lower);
  if (hasWaGroupLink && !hasExplicitAbuseWithLink) {
    return {
      isSecurityThreat: false,
      isRuleViolation: false,
      isSocialCareNeeded: false,
      rawExplanation: 'Tautan grup WhatsApp resmi (chat.whatsapp.com / wa.me) diizinkan untuk koordinasi paguyuban dan daerah.'
    };
  }

  // Pengecualian Hemat Kuota: Pesan teks santai pendek tanpa URL, tanpa media, & tanpa kata pemicu risiko/social-care
  // Langsung diloloskan secara lokal agar kuota Gemini diprioritaskan untuk chat @bot & ancaman nyata.
  const hasAnyLinkOrDomain = /https?:\/\/|www\.|\.(?:com|id|net|org|xyz|top|vip|site|online|club|apk|me|ly|co)\b/i.test(lower);
  const hasRiskOrSocialSignal = /(judi|slot|gacor|togel|rtp|maxwin|depo|withdraw|\bwd\b|saldo|transfer|rekening|pinjam|utang|dana|ovo|gopay|shopee|scam|phishing|nipu|tipu|anjing|babi|bagong|monyet|kunyuk|bangsat|bajingan|kontol|memek|pantek|tolol|goblok|dugem|miras|ciu|arak|alkohol|mabuk|mabok|open\s*bo|bokep|porno|bugil|vcs|purel|\blc\b|butuh|tolong|bantu|sakit|kos|kost|kontrak|loker|lowongan|kerja|darurat|musibah|kecelakaan|dirawat|\brs\b|rumah\s*sakit|pamer|flexing|kaya|milyar|miliar|mobil\s*mewah|rolex)/i.test(lower);
  if (!mediaBase64 && content.trim().length > 0 && content.trim().length <= 220 && !hasAnyLinkOrDomain && !hasRiskOrSocialSignal) {
    return {
      isSecurityThreat: false,
      isRuleViolation: false,
      isSocialCareNeeded: false,
      rawExplanation: 'Pesan santai aman (disaring lokal untuk menghemat kuota Gemini AI).'
    };
  }

  const keyPool = getGeminiKeyPool(geminiApiKey, geminiBackupApiKeys);

  if (keyPool.length > 0) {
    try {
      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
        { text: `${SRJ_SYSTEM_PROMPT}\n\nPESAN YANG HARUS DIANALISIS:\n"${content}"` }
      ];

      if (mediaBase64 && mimeType) {
        parts.push({
          inlineData: {
            mimeType,
            data: mediaBase64
          }
        });
      }

      // Model candidates with fallback + multi-key auto-rotation on 429/403
      const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-flash-latest'];
      let candidateText = '';

      for (const activeKey of keyPool) {
        for (const model of candidateModels) {
          try {
            const response = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${activeKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(3500),
                body: JSON.stringify({
                  contents: [{ parts }],
                  generationConfig: {
                    responseMimeType: 'application/json',
                    temperature: 0.1
                  }
                })
              }
            );

            if (response.ok) {
              const data = await response.json();
              candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
              if (candidateText) break;
            }
          } catch (e) {
            // Continue to next candidate
          }
        }
        if (candidateText) break;
      }

      if (candidateText) {
        const parsed = JSON.parse(candidateText);
        return {
          isSecurityThreat: Boolean(parsed.isSecurityThreat),
          securityThreatType: parsed.securityThreatType || undefined,
          securityRiskLevel: parsed.securityRiskLevel || undefined,
          securityAnalysis: parsed.securityAnalysis || '',
          securityActionSuggested: parsed.securityActionSuggested || 'NONE',

          isRuleViolation: Boolean(parsed.isRuleViolation),
          ruleViolationType: parsed.ruleViolationType || undefined,
          moderationConfidence: parsed.moderationConfidence || 0,
          moderationAnalysis: parsed.moderationAnalysis || '',
          suggestedModerationAction: parsed.suggestedModerationAction || 'NO_ACTION',

          isSocialCareNeeded: Boolean(parsed.isSocialCareNeeded),
          socialCareCategory: parsed.socialCareCategory || undefined,
          socialCareUrgency: parsed.socialCareUrgency || undefined,
          socialCareSummary: parsed.socialCareSummary || '',
          socialCareExcerpt: parsed.socialCareExcerpt || '',

          rawExplanation: parsed.rawExplanation || 'Analisis AI Gemini berhasil diproses.'
        };
      }
    } catch (err) {
      console.error('[AI] Gemini API exception:', err);
    }
  }

  // High-performance intelligent heuristic rule analyzer (Grounding & Fallback)
  return runHeuristicIntelligence(content, mediaBase64);
}

function runHeuristicIntelligence(text: string, hasMedia?: string): AIAnalysisResult {
  const lower = text.toLowerCase();

  // Pengecualian Aman: Format Biodata Perkenalan (Nama, Asal Lembur, Domisili Jogja)
  // Tidak boleh dianggap sebagai pelanggaran moderasi (misal nama 'Toto Budiarto' bukan judi online)
  const isBiodataIntro = /\b(nama|asal\s*lembur|asal\s*kota|di\s*jogjana?)\s*[:=]/i.test(lower) || /•\s*nama/i.test(lower);
  if (isBiodataIntro && !/https?:\/\/[^\s]+/i.test(text)) {
    return {
      isSecurityThreat: false,
      isRuleViolation: false,
      isSocialCareNeeded: false,
      rawExplanation: 'Format biodata perkenalan anggota paguyuban yang sah dan aman.'
    };
  }

  // 1. Social Care Detection (Indonesian & Sundanese Rantau Jogja phrases)
  const isJobSeeker = /butuh (loker|kerja|pekerjaan|padamelan)|aya info padamelan|lowongan kerja jogja|serabutan|supir|kenek|pelayan|nganggur/i.test(lower);
  const isHealthEmergency = /sakit|muriang|paranas|tiris|teu damang|teu tiasa gugah|kosan sendirian|butuh obat|puskesmas|rumah sakit sardjito|panti rapih|darurat/i.test(lower);
  const isHousing = /cari kontrakan|kosan murah|tempat tinggal|penginapan sementara|seep sasih|pindah kos/i.test(lower);
  const isSocialHardship = /butuh bantuan|nulung ka nu butuh|nalang ka nu susah|musibah|kelaparan|teu aya artos|sulit makan/i.test(lower);

  if (isHealthEmergency || isJobSeeker || isHousing || isSocialHardship) {
    let category: SocialCareCategory = 'INFORMASI_LAIN';
    let urgency: UrgencyLevel = 'MEDIUM';
    let summary = 'Anggota komunitas membutuhkan bantuan/informasi di perantauan Jogja.';

    if (isHealthEmergency) {
      category = 'KESEHATAN_DARURAT';
      urgency = 'CRITICAL';
      summary = 'Kondisi kesehatan mendesak / sakit sendirian di perantauan Jogja tanpa pendamping keluarga.';
    } else if (isJobSeeker) {
      category = 'PEKERJAAN';
      urgency = 'HIGH';
      summary = 'Membutuhkan informasi lowongan pekerjaan atau pekerjaan darurat di wilayah Yogyakarta.';
    } else if (isHousing) {
      category = 'TEMPAT_TINGGAL';
      urgency = 'MEDIUM';
      summary = 'Mencari tempat tinggal atau kontrakan terjangkau di Yogyakarta.';
    } else if (isSocialHardship) {
      category = 'BANTUAN_SOSIAL';
      urgency = 'HIGH';
      summary = 'Membutuhkan bantuan sosial atau dukungan kebutuhan pokok sesama perantau.';
    }

    return {
      isSecurityThreat: false,
      isRuleViolation: false,
      isSocialCareNeeded: true,
      socialCareCategory: category,
      socialCareUrgency: urgency,
      socialCareSummary: summary,
      socialCareExcerpt: text.length > 120 ? text.slice(0, 120) + '...' : text,
      rawExplanation: `Terdeteksi indikasi kebutuhan Social Care pada kategori ${category}. Semangat Silih Asah, Silih Asih, Silih Asuh.`
    };
  }

  // 2. Security Threat Detection (Phishing, Fake Balance/Saldo Masuk, Scams, APK Malware)
  const hasUrl = /https?:\/\/[^\s]+|www\.[^\s]+/i.test(lower);
  const isFakeBalanceOrScamReward = /(saldo.*(masuk|cair|klaim|gratis|rp)|(masuk|klaim|terima|dapat).*saldo|penarikan.*(saldo|dana)|dana kaget|danakaget|bagi.*duit|menang.*undian|hadiah.*(uang|tunai|jutaan)|bantuan.*(cair|bansos|pemerintah)|bonus.*rp|transfer.*berhasil)/i.test(lower);
  const isPhishingAction = /(klik|buka|cek|klaim).*(link|tautan|di sini|disini|web|url|situs)|link.*(klaim|penarikan|hadiah)/i.test(lower);
  const isBankPhishing = /(login|aktivasi|blokir|update|verifikasi|otp).*(bca|mandiri|bri|bni|dana|ovo|gopay|shopeepay|bank)/i.test(lower);
  const isExplicitMalware = /\.apk|\.exe|\.scr|surat tilang.*(download|unduh)|undangan.*nikah.*\.apk|paket.*(jnt|jne|sicepat).*\.apk/i.test(lower);

  // Pengecualian Aman: Tautan formulir pendaftaran edukasi, webinar, diksar, pelatihan, loker resmi
  const isEducationalOrTraining = /(pendidikan|pelatihan|diksar|webinar|seminar|workshop|k3\s*umum|zoom meeting|lowongan kerja|loker|sertifikat)/i.test(lower);

  const isPhishing = isExplicitMalware || 
    (hasUrl && (isFakeBalanceOrScamReward || isBankPhishing)) ||
    (hasUrl && isPhishingAction && !isEducationalOrTraining && (isFakeBalanceOrScamReward || isBankPhishing || /login|password|pin|rekening|otp/i.test(lower))) ||
    (isFakeBalanceOrScamReward && (isPhishingAction || /http|\.com|\.id|\.xyz|\.top/i.test(lower))) ||
    /dana kaget|danakaget|klaim saldo|gratis saldo|login bca/i.test(lower);

  if (isPhishing || isExplicitMalware) {
    return {
      isSecurityThreat: true,
      securityThreatType: isExplicitMalware ? 'MALWARE' : 'PHISHING',
      securityRiskLevel: 'BERBAHAYA',
      securityAnalysis: isExplicitMalware 
        ? 'Ditemukan indikasi file APK berbahaya (Trojan / Sniffing Saldo & OTP M-Banking).' 
        : 'Ditemukan modus penipuan berkedok transfer saldo masuk, hadiah, atau tautan phishing yang membahayakan rekening.',
      securityActionSuggested: 'MESSAGE_DELETED',
      isRuleViolation: false,
      isSocialCareNeeded: false,
      rawExplanation: 'Pesan tergolong ancaman siber berisiko tinggi. Wajib dihapus otomatis dan laporkan ke admin.'
    };
  }

  // 3. Judi Online / Judol Detection (Slot Gacor, Togel, Situs Judi, Zeus, Maxwin, Taruhan)
  // Pengecualian Bahasa Gaul / Sehari-hari (Bukan Judol): "gacor pisan", "ojol gacor", "burung gacor", "depo bangunan", dll.
  const isNonJudolContext = 
    /gacor\s*(pisan|euy|eta|kang|teh|mang|om|bro|bgt|banget|parah|uy|mantap|keren|asli|amat|cakep)|orderan.*gacor|ojol.*gacor|burung.*gacor|suara.*gacor|motor.*gacor|pemain.*gacor|striker.*gacor|gacor\s*(maenna|mainnya)|akun.*(ojol|grab|gojek|maxim|shopee).*gacor|depo\s*(bangunan|pertamina|air|kereta|bus)|wd-?40|harddisk.*wd|wd.*(blue|black|passport)/i.test(lower);

  const isExplicitJudol = /\b(judol|judi\s*online|slot\s*gacor|pola\s*gacor|link\s*gacor|situs\s*gacor|rtp\s*gacor|web\s*gacor|slot777|slot88|link\s*slot|situs\s*slot|daftar\s*slot|main\s*slot|agen\s*slot|bo\s*slot|judi\s*slot|taruhan\s*(judi|bola|online)|bandar\s*(togel|toto|judi)|situs\s*(toto|togel|judol)|link\s*(toto|togel|judol)|toto\s*(macau|gelap|sgp|hk)|togel\s*(macau|sgp|hk|sidney)|togel|sbobet|bet88|depo\s*pulsa|depo\s*(10|20|25|50)k|minimal\s*depo|rtp\s*(live|slot)|gates\s*of\s*olympus|kakek\s*zeus|mahjong\s*ways|pragmatic\s*play|scatter\s*(hitam|naga|pecah)|maxwin\s*(x500|x1000|slot))\b/i.test(lower);

  const hasJudolContext = /(judi|taruhan|uang\s*asli|cuan\s*slot|menang\s*slot|kemenangan|saldo|rekening|jackpot|jp\s*paus|jp\s*massal|pecah\s*x|link|daftar|klik|https?:\/\/)/i.test(lower);
  const isAmbiguousJudol = !isNonJudolContext && /\b(slot|zeus|olympus|maxwin|pragmatic|mahjong|sensational|scatter|depo|wd)\b/i.test(lower) && hasJudolContext;

  const isJudiOnline = !isNonJudolContext && (isExplicitJudol || isAmbiguousJudol);

  if (isJudiOnline) {
    return {
      isSecurityThreat: false,
      isRuleViolation: true,
      ruleViolationType: 'JUDI_ONLINE',
      moderationConfidence: 0.98,
      moderationAnalysis: 'Pesan memuat promosi, ajakan, atau tautan perjudian online (slot gacor/judol/togel) yang melanggar hukum RI (Pasal 27 ayat 2 UU ITE) serta aturan tegas paguyuban Sunda Rantau Jogja.',
      suggestedModerationAction: 'SANCTIONED',
      isSocialCareNeeded: false,
      rawExplanation: 'Pesan tergolong promosi judi online (JUDI_ONLINE). Pesan wajib langsung dihapus dan berikan peringatan sanksi tegas di grup.'
    };
  }

  // PENGECUALIAN KONDISI KESEHATAN / KATA KIASAN WAJAR (Mabuk Perjalanan / Mabok Darat / Laut / Mobil / Kiasan Wajar)
  const isMotionSickness = /mab[ou]k\s*(perjalanan|darat|laut|udara|mobil|bis|bus|kereta|pesawat|kendaraan|jalan|pantura|tol)|(perjalanan|mobil|bis|bus|kereta|pesawat|kendaraan|jalan).*(mab[ou]k)|mab[ou]k.*(perjalanan|mobil|bis|bus|kereta|pesawat|kendaraan|jalan)|obat\s*mab[ou]k|antimo/i.test(lower) ||
    (/\bmab[ou]k\b/i.test(lower) && /(mual|pusing|muntah|masuk\s*angin|tolak\s*angin|minyak\s*kayu\s*putih|fresh\s*care|salonpas|tugas|kerjaan|duren|durian|kepayang|cinta|janda)/i.test(lower));

  // Miras & Pesta Mabuk Alkohol / Narkoba (HANYA jika terkait alkohol, miras, atau obat terlarang)
  const isAlcoholOrDrugs = !isMotionSickness && (
    /\b(miras|ciu|arak|oplosan|amer|soju|whiskey|vodka|tuak|mendem|ngablu|sabu|ganja|inex|ekstasi|sinte|trihex|tramadol|alprazolam)\b/i.test(lower) ||
    /mab[ou]k\s*(bareng|miras|alkohol|ciu|arak|oplosan|amer|tuak|parah|berat)|pesta\s*mab[ou]k|minum\s*mab[ou]k|nyekek\s*botol/i.test(lower) ||
    (/\bmab[ou]k\b/i.test(lower) && /\b(alkohol|minum|botol|nongkrong\s*mabuk|fly)\b/i.test(lower))
  );

  // 4. Inappropriate Behavior (LC / Lady Companion, Prostitusi, Open BO, Pornografi, Asusila, Dugem, Miras, Narkoba)
  const isPornOrLc = /\b(lc|lady\s*companion|purel|pemandu\s*lagu|pemandu\s*karaoke|open\s*bo|openbo|bo\s*include|ava\s*bo|bokingan|bispak|bispun|michat|vcs|colmek|coli|bokep|porno|bugil|telanjang|pap\s*tt|pap\s*bugil|sange|ngentot|ngewe|lendir|lonte|perek|pelacur|pijat\s*plus|spa\s*plus|massage\s*plus|therapis\s*plus)\b/i.test(lower);
  const isInappropriateBehavior = !isMotionSickness && (isPornOrLc || isAlcoholOrDrugs || /\b(dugem|clubbing|diskotik|seks|mesum)\b|ajak dugem|ajak party|party liar|minum miras|open bo|\b(ewe|entot)\b/i.test(lower));

  if (isInappropriateBehavior) {
    return {
      isSecurityThreat: isPornOrLc,
      securityThreatType: isPornOrLc ? 'INAPPROPRIATE_MEDIA' : undefined,
      securityRiskLevel: isPornOrLc ? 'BERBAHAYA' : undefined,
      securityAnalysis: isPornOrLc 
        ? 'Terdeteksi konten vulgar, pornografi, ajakan LC (Lady Companion), atau prostitusi/open BO yang dilarang keras.' 
        : undefined,
      securityActionSuggested: isPornOrLc ? 'MESSAGE_DELETED' : undefined,

      isRuleViolation: true,
      ruleViolationType: 'INAPPROPRIATE_BEHAVIOR',
      moderationConfidence: 0.98,
      moderationAnalysis: isPornOrLc
        ? 'Pesan memuat penyebutan LC (Lady Companion), ajakan asusila/open BO, atau konten vulgar/pornografi yang melanggar norma dan marwah paguyuban SRJ.'
        : 'Pesan memuat ajakan atau penyebutan hal tidak pantas (dugem/clubbing, pesta miras/mabuk, atau obat terlarang) yang merusak marwah paguyuban Sunda Rantau Jogja.',
      suggestedModerationAction: 'SANCTIONED',
      isSocialCareNeeded: false,
      rawExplanation: 'Pesan tergolong konten asusila/perilaku tidak pantas (INAPPROPRIATE_BEHAVIOR). Wajib dihapus otomatis dan berikan peringatan sanksi di grup.'
    };
  }

  // 5. Moderation (Flexing, Insult, Provocation, Swear words, Classist harassment)
  const isFlexing = /jajan.*juta|kalian yang umr|mobil baru.*kalian miskin|gaji puluhan juta.*santai|pamer.*duit|sombong|paling kaya|paling sukses|pamer kekayaan/i.test(lower);
  
  // Kata kasar, makian hewan, ujaran kotor, perundungan (Indonesia & Sunda)
  // CATATAN: 'anjir', 'anjiir', 'njir', 'anjrit' adalah kata seru slang santai dan TIDAK DIPERINGATKAN.
  // Makian hewan asli & kata kotor: anjing, babi, bagong, monyet, kunyuk, asu, bangsat, bajingan, kontol, memek, pantek, dll.
  const isInsultOrProvocation = /\b(anying|anjing|ajg|asw|asu|bangsat|bajingan|babi|babik|bagong|monyet|kunyuk|tolol|goblok|bego|bodo|bodoh|belegug|kehed|modar|sialan|kampret|brengsek|idiot|kontol|kntl|memek|mmk|pepek|itil|jembut|peler|pantek|puki|pukimak|tai|tay|jancuk|jancok|dancok|setan|kere)\b|dasar.*miskin|kaum miskin|orang miskin|merendahkan|ngajak ribut|saling menyindir|adu domba|provokasi/i.test(lower);

  if (isFlexing || isInsultOrProvocation) {
    const violation: RuleViolationType = isFlexing ? 'FLEXING' : 'INSULT';
    return {
      isSecurityThreat: false,
      isRuleViolation: true,
      ruleViolationType: violation,
      moderationConfidence: 0.92,
      moderationAnalysis: isFlexing
        ? 'Pesan mengindikasikan pamer kekayaan disertai nada merendahkan anggota lain yang sedang berjuang, melanggar Aturan 1 dan 5 grup SRJ.'
        : 'Pesan mengandung ujaran kasar, hinaan status sosial/ekonomi, atau makian yang melanggar Aturan 3 & 5 grup SRJ (kesantunan & persaudaraan Sunda).',
      suggestedModerationAction: 'WARNED_PRIVATELY',
      isSocialCareNeeded: false,
      rawExplanation: `Pesan melanggar pedoman komunitas pada kategori ${violation}. Admin disarankan meninjau secara pribadi.`
    };
  }

  // Normal Safe Message
  return {
    isSecurityThreat: false,
    isRuleViolation: false,
    isSocialCareNeeded: false,
    rawExplanation: 'Pesan wajar dalam koridor silaturahmi Sunda Rantau Jogja.'
  };
}

export interface AnnouncementGenerationParams {
  groupName: string;
  memberCount: number;
  triggerType: 'SCHEDULED' | 'MILESTONE' | 'MORNING';
  milestoneStep?: number;
  geminiApiKey?: string;
  geminiBackupApiKeys?: string;
  recentMessages?: string[];
}

const MORNING_THEMES: string[] = [
  'semangat pagi memulai aktivitas kerja, kuliah, dan usaha dengan niat tulus untuk keluarga di kampung halaman',
  'doa pagi agar seluruh saudara perantau di Yogyakarta diberi kesehatan, keselamatan di jalan, dan kelancaran rezeki halal',
  'energi positif pagi hari untuk tetap ramah, silih asah silih asih silih asuh, dan saling menyapa antaranggota',
  'motivasi bangun pagi dengan hati bersyukur dan optimisme menghadapi tantangan hari ini di tanah rantau',
  'pesan hangat pagi hari agar jangan lupa sarapan, jaga stamina, dan saling menguatkan bila ada saudara yang kesulitan'
];

const MOTIVATION_THEMES: string[] = [
  'ketangguhan perantau menghadapi lelah sepulang kerja atau kuliah di malam hari',
  'rindu keluarga di lembur Jawa Barat / Banten yang diubah menjadi doa dan semangat berjuang',
  'pentingnya menjaga kesehatan fisik dan istirahat yang cukup bagi anak rantau di Jogja',
  'solidaritas tanpa pamrih: satu sakit semua peduli, saling merangkul di tanah perantauan',
  'rasa syukur atas langkah-langkah kecil dan rezeki halal yang didapat hari ini',
  'menjaga kerukunan, etika bertutur kata, dan kehormatan nama baik orang Sunda di Yogyakarta',
  'optimisme menatap hari esok walau hari ini terasa berat atau penuh tantangan',
  'semangat bagi perantau yang sedang merintis usaha, mencari kerja, atau berjuang di kampus',
  'nilai silaturahmi sebagai harta paling berharga ketika jauh dari sanak saudara',
  'pesan penenang hati sebelum istirahat malam agar esok bangun dengan tenaga baru'
];

const FALLBACK_MOTIVATIONS: string[] = [
  'Merantau bukan tentang siapa yang paling cepat sampai, tapi siapa yang paling tangguh bertahan sambil tetap menjaga tali persaudaraan. Kalau hari ini terasa berat, ingatlah di Jogja ini kita punya keluarga besar untuk saling menguatkan.',
  'Setiap tetes lelah di perantauan adalah doa yang sedang bertumbuh menjadi jalan kebaikan. Jangan pernah merasa sendirian—bila ada kesulitan pekerjaan, kesehatan, atau sekadar butuh teman cerita, mari saling merangkul.',
  'Jauh dari kampung halaman memang tidak selalu mudah, tapi kebersamaan kita di tanah rantau adalah kekuatan terbesar. Teruslah melangkah dengan niat baik, jaga kesehatan, dan jangan sungkan saling menolong.',
  'Sukses di perantauan bukan hanya soal materi, melainkan seberapa bermanfaat kita bagi sesama saudara di tanah rantau. Mari saling menjaga, saling mendoakan, dan menguatkan langkah satu sama lain.',
  'Hari yang baik berawal dari hati yang saling peduli. Apapun perjuangan rekan-rekan hari ini—bekerja, kuliah, maupun merintis usaha di Yogyakarta—semoga selalu dimudahkan dan tetap kompak dalam persaudaraan.',
  'Saat malam tiba dan lelah mulai terasa, ingatlah ada keluarga besar yang mendoakan dari rumah di kampung halaman. Istirahatlah dengan tenang, lepaskan penat hari ini, dan sambut esok dengan hati yang lapang.',
  'Di kota pelajar dan budaya ini kita dipertemukan bukan secara kebetulan, melainkan untuk saling menguatkan sebagai saudara seperjuangan. Jangan ragu menyapa dan saling membantu antaranggota grup.',
  'Rezeki bisa dicari di mana saja, tetapi saudara yang tulus saling peduli di perantauan adalah anugerah yang wajib kita jaga bersama. Tetap semangat menebar kebaikan sekecil apa pun.',
  'Tidak apa-apa jika langkah hari ini terasa pelan; yang penting jangan pernah berhenti melangkah dan jangan memutus silaturahmi. Di SRJ, tidak ada perantau yang dibiarkan berjalan sendirian.',
  'Jaga kesehatan badan dan ketenangan pikiran di tengah padatnya aktivitas di Jogja. Makan tepat waktu, cukup istirahat malam ini, dan ingat bahwa masih banyak saudara di sini yang siap membantu saat dibutuhkan.',
  'Perbedaan usia, profesi, dan daerah asal di Jawa Barat maupun Banten justru menyatukan kita dalam satu atap persaudaraan di Yogyakarta. Mari terus rawat kehangatan dan saling menopang.',
  'Setiap ujian di tanah rantau sedang membentuk kita menjadi pribadi yang lebih matang dan kuat. Terus berdoa, ikhtiar dengan jujur, dan percayalah pertolongan selalu datang melalui jalan yang tak terduga.',
  'Jangan membandingkan perjalanan hidup kita dengan orang lain, karena setiap orang punya waktunya masing-masing. Fokuslah berbuat baik hari ini dan saling menyemangati sesama warga perantau.',
  'Lelah hari ini adalah bukti bahwa kita sedang berjuang untuk masa depan dan membahagiakan keluarga di kampung halaman. Semoga setiap usaha rekan-rekan berbuah berkah berlipat ganda.',
  'Di balik senyum dan canda tawa grup ini, semoga selalu tumbuh rasa aman, nyaman, dan saling menjaga kehormatan bersama. Selamat beristirahat bagi yang baru selesai beraktivitas dan tetap semangat bagi yang masih berjuang malam ini.'
];

export async function generateAnnouncementMotivationWithGemini(
  params: AnnouncementGenerationParams
): Promise<string> {
  const { groupName, memberCount, triggerType, geminiApiKey, geminiBackupApiKeys, recentMessages = [] } = params;
  const keyPool = getGeminiKeyPool(geminiApiKey, geminiBackupApiKeys);

  const nowWib = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  }).format(new Date());

  const hourWib = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta'
    }).format(new Date())
  );
  const timeWibShort = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta'
  }).format(new Date());
  const timeOfDayLabel =
    hourWib >= 4 && hourWib < 11
      ? 'pagi hari'
      : hourWib >= 11 && hourWib < 15
      ? 'siang hari'
      : hourWib >= 15 && hourWib < 18
      ? 'sore hari'
      : 'malam hari';

  const contextLabel =
    triggerType === 'MILESTONE'
      ? `Pencapaian baru jumlah anggota grup telah menembus ${memberCount} saudara perantau!`
      : triggerType === 'MORNING'
      ? `Sapaan pagi & penyemangat seluruh anggota (${nowWib} WIB — suasana pagi hari) untuk ${memberCount} saudara perantau di grup "${groupName}".`
      : `Pengumuman rutin komunitas (${nowWib} WIB — suasana ${timeOfDayLabel}) — Total saat ini terdapat ${memberCount} anggota bergabung.`;

  const headerLine =
    triggerType === 'MILESTONE'
      ? `🎉 *KABAR BAHAGIA PAGUYUBAN: ${memberCount} ANGGOTA BERGABUNG!* 🎉`
      : triggerType === 'MORNING'
      ? `☀️ *SAPAAN PAGI & SEMANGAT PAGUYUBAN SRJ* ☀️`
      : `📢 *PENGUMUMAN & SAPAAN SEMANGAT PAGUYUBAN SRJ* 📢`;

  const themePool = triggerType === 'MORNING' ? MORNING_THEMES : MOTIVATION_THEMES;
  const chosenTheme = themePool[Math.floor(Math.random() * themePool.length)];
  const recentSnippets = recentMessages
    .slice(0, 6)
    .map((m, i) => `${i + 1}. "${m.replace(/\s+/g, ' ').slice(0, 180)}"`)
    .join('\n');

  let motivationBody = '';

  if (keyPool.length > 0) {
    try {
      const prompt = `Kamu adalah moderator & penjaga kehangatan komunitas perantau "Paguyuban Sunda Rantau Jogja (SRJ)".
Tulis pesan motivasi singkat dalam BAHASA INDONESIA yang hangat, tulus, menyentuh hati, membumi, dan UNIK untuk dikirim ke grup WhatsApp "${groupName}".

Konteks saat ini: ${contextLabel}
Tema khusus kali ini (WAJIB dijadikan fokus utama): ${chosenTheme}.
Prinsip komunitas: "Silih Asah, Silih Asih, Silih Asuh, Nulung ka nu butuh Nalang ka nu Susah".
Seed keunikan: ${Date.now()}-${Math.floor(Math.random() * 10000)}

${recentSnippets ? `CATATAN ANTI-DUPLIKASI — DILARANG KERAS mengulang kalimat, metafora, maupun gaya pembukaan dari pengumuman sebelumnya ini:\n${recentSnippets}\n` : ''}
Aturan penulisan WAJIB:
1. Gunakan Bahasa Indonesia yang baik, hangat, akrab, dan saling menguatkan, serta sesuaikan sapaan waktu dengan **${timeOfDayLabel}** sekarang (jangan menyapa pagi jika sedang malam hari). Boleh sisipkan sedikit sapaan Sunda natural seperti "Sampurasun" atau ungkapan "Silih Asah, Silih Asih, Silih Asuh".
2. Sebutkan secara alami bahwa keluarga besar kita di grup "${groupName}" kini berjumlah ${memberCount} anggota perantau di Yogyakarta.
3. Berikan semangat yang segar, tulus, dan berbeda dari biasanya sesuai tema khusus di atas.
4. Sertakan tepat subjudul "💬 *Pesan Hari Ini*:" sebelum paragraf motivasi (JANGAN pernah menulis "Pesan Penguat Hari Ini").
5. Panjang maksimal 2-3 paragraf pendek agar nyaman dibaca di WhatsApp. Keluarkan HANYA teks pesannya saja (tanpa header judul besar di atas, tanpa footer @semua, tanpa markdown JSON).`;

      const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-flash-latest'];
      for (const activeKey of keyPool) {
        for (const model of candidateModels) {
          try {
            const response = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${activeKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(22000),
                body: JSON.stringify({
                  contents: [{ role: 'user', parts: [{ text: prompt }] }],
                  generationConfig: {
                    temperature: 0.95,
                    maxOutputTokens: 500
                  }
                })
              }
            );

            if (response.ok) {
              const data = await response.json();
              const textOut = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
              if (textOut && textOut.length > 40) {
                motivationBody = textOut.replace(/Pesan Penguat Hari Ini/gi, 'Pesan Hari Ini');
                if (!/Pesan Hari Ini/i.test(motivationBody)) {
                  motivationBody = `💬 *Pesan Hari Ini*:\n${motivationBody}`;
                }
                break;
              }
            }
          } catch {
            // Try next fallback model
          }
        }
        if (motivationBody) break;
      }
    } catch (err) {
      console.error('[AI-ANNOUNCE] Gemini API exception:', err);
    }
  }

  if (!motivationBody) {
    // Pilih motivasi cadangan yang BELUM pernah muncul pada pengumuman terakhir
    const unusedPool = FALLBACK_MOTIVATIONS.filter(
      (q) => !recentMessages.some((prev) => prev.includes(q.slice(0, 45)))
    );
    const pool = unusedPool.length > 0 ? unusedPool : FALLBACK_MOTIVATIONS;
    const chosenQuote = pool[Math.floor(Math.random() * pool.length)];

    const greetings =
      triggerType === 'MORNING'
        ? [
            'Wilujeng enjing & Sampurasun sadayana! ☀️🤝',
            'Selamat pagi dulur-dulur seperjuangan di Yogyakarta! 🌅✨',
            'Sampurasun, selamat pagi keluarga besar SRJ! 🙏☀️',
            'Pagi yang cerah untuk seluruh perantau tangguh di Jogja! 💪🌅'
          ]
        : [
            'Sampurasun dulur-dulur semuanya! 🤝',
            'Halo rekan-rekan seperjuangan di tanah rantau! 🙏',
            'Salam hangat untuk seluruh keluarga besar perantau di Yogyakarta! ✨',
            'Sugeng wengi & salam silaturahmi kanggo sadayana! 🤝'
          ];
    const intro = greetings[Math.floor(Math.random() * greetings.length)];

    motivationBody =
      `${intro}\n\n` +
      `Saat ini keluarga besar kita di grup *${groupName}* telah mencapai *${memberCount} anggota* perantau yang bersama-sama merajut silaturahmi di Yogyakarta.\n\n` +
      `💬 *Pesan Hari Ini*:\n` +
      `${chosenQuote}\n\n` +
      `✨ _Silih Asah, Silih Asih, Silih Asuh — Nulung ka nu butuh, nalang ka nu susah._`;
  }

  return `${headerLine}\n_Grup: ${groupName} • ${memberCount} Anggota Aktif_\n\n${motivationBody}\n\n📣 *@semua* — Mari terus saling menjaga, menguatkan, dan meramaikan silaturahmi kita bersama! 🤝`;
}

export interface GroupChatReplyParams {
  senderName: string;
  groupName: string;
  userPrompt: string;
  botName?: string;
  geminiApiKey?: string;
  geminiBackupApiKeys?: string;
  recentBotReplies?: string[];
  quotedText?: string;
  recentGroupHistory?: string[];
  recentViolationSummary?: string;
}

const CHAT_QUOTE_POOL: string[] = [
  '“Hirup mah ulah loba ngeluh, tapi loba sukur; sabab nu keur diuji ayeuna teh keur disiapkeun keur darajat nu leuwih luhur.” — Tetap semangat di tanah rantau!',
  '“Jarak ka lembur memang jauh, tapi doa indung bapa jeung duduluran urang Sunda di Jogja mah salawasna deukeut.”',
  '“Pelan-pelan asal konsisten, cape sebentar wajar asal ulah nyerah; rezeki moal pahili jeung alamatna.”',
  '“Jangan takut jalan sendirian di Jogja—di SRJ kita punya saudara yang siap silih asah, silih asih, silih asuh.”',
  '“Kopi pagi boleh pahit, kerjaan boleh padat, tapi senyum dan niat baik kudu tetap manis.”',
  '“Sukses di perantauan bukan soal cepat-cepatan pamer, tapi siapa yang paling kuat bertahan sampai membanggakan keluarga di rumah.”',
  '“Mun haté keur cape, inget tujuan awal urang datang ka Jogja: néangan élmu, néangan rijki halal, jeung ngabakti ka kolot.”',
  '“Setiap hari adalah kesempatan baru; yang kemarin berat cukup jadi pelajaran, hari ini kita Gas lagi dengan doa dan senyuman!”',
  '“Harta nu paling mahal di rantauan lain duit hungkul, tapi boga dulur nu tulus nulungan waktu urang keur susah.”',
  '“Tenang saja, badai tidak selamanya turun; setelah hujan di Jogja pasti ada pelangi yang indah.”',
  '“Ulah hilap tuang jeung istirahat, Kang/Teh—ngudag cita-cita teh butuh awak nu séhat ogé!”',
  '“Berani merantau berarti berani tumbuh lebih dewasa. Terus melangkah, kebaikan pasti menemukan jalannya.”'
];

export async function generateGroupChatReplyWithGemini(
  params: GroupChatReplyParams
): Promise<string> {
  const {
    senderName,
    groupName,
    userPrompt,
    botName = 'Teh Rini (AI SRJ)',
    geminiApiKey,
    geminiBackupApiKeys,
    recentBotReplies = [],
    quotedText = '',
    recentGroupHistory = [],
    recentViolationSummary = ''
  } = params;

  const keyPool = getGeminiKeyPool(geminiApiKey, geminiBackupApiKeys);
  const cleanPrompt = (userPrompt || '').trim() || 'Halo';
  const lastBotMsg = recentBotReplies[0] || '';
  const isFollowUpMore = /^(lagi(\s*dong)?|satu\s*lagi|tambah(\s*lagi)?|deui(\s*atuh)?|next)$/i.test(cleanPrompt);
  const isAskingQuotes =
    /(kata[\s-]*kata|quotes?|motivasi|pantun|semangat|bijak|nasihat|galau|bucin|lucu)/i.test(cleanPrompt) ||
    (isFollowUpMore && (CHAT_QUOTE_POOL.some((q) => lastBotMsg.includes(q.slice(1, 25))) || /kata|quote|motivasi|pantun/i.test(quotedText)));
  const isSundanese = /\b(kumaha|damang|naon|atuh|urang|abdi|kuring|maneh|sadayana|wilujeng|hatur|nuhun|ayeuna|dupi|cik|muhun|teu|henteu|nya|mah|teh|sunda|basa sunda|lembur|baraya|hirup|ulahloba|ulahlali|tong)\b/i.test(cleanPrompt);
  const headerTitle = '🛡️ *CYBER SECURITY SRJ* 🛡️';

  const nowWib = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  }).format(new Date());
  const hourWib = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta'
    }).format(new Date())
  );
  const timeWibShort = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta'
  }).format(new Date());
  const timeOfDayLabel =
    hourWib >= 4 && hourWib < 11
      ? 'pagi hari'
      : hourWib >= 11 && hourWib < 15
      ? 'siang hari'
      : hourWib >= 15 && hourWib < 18
      ? 'sore hari'
      : 'malam hari';

  const EVERYDAY_ANGLES = [
    'perjalanan jauh naik kereta atau motor di tanah rantau yang penuh pelajaran hidup',
    'keseruan kerja bareng, usaha, atau belajar hal baru di perantauan',
    'kesabaran petani menanam benih: hasil besar selalu dimulai dari langkah kecil yang tekun',
    'hujan dan panas yang silih berganti: sesulit apa pun hari ini, pasti ada jalan keluar',
    'rindu masakan ibu di rumah yang jadi pengingat kenapa kita berjuang di Yogyakarta',
    'persahabatan tulus di perantauan: rezeki bukan cuma uang, tapi juga saudara yang peduli',
    'humor ringan kehidupan sehari-hari anak kos, kerja, atau usaha di Jogja',
    'ketenangan hati, rasa syukur, dan keberanian melangkah meski pelan asal pasti'
  ];
  const chosenAngle = EVERYDAY_ANGLES[Math.floor(Math.random() * EVERYDAY_ANGLES.length)];

  const recentSnippets = recentBotReplies
    .slice(0, 10)
    .map((m, i) => `${i + 1}. "${m.replace(/\s+/g, ' ').slice(0, 140)}"`)
    .join('\n');

  const historyBlock = recentGroupHistory.length > 0
    ? `ALUR CHAT GRUP TERAKHIR (urutan lama -> terbaru):\n${recentGroupHistory.slice(-8).join('\n')}\n`
    : '';
  const quotedBlock = quotedText
    ? `PESAN YANG DI-REPLY LANGSUNG OLEH ${senderName}:\n"${quotedText.slice(0, 220)}"\n`
    : '';
  const violationBlock = recentViolationSummary
    ? `CATATAN PELANGGARAN TERBARU DI GRUP (15 menit terakhir):\n${recentViolationSummary}\n`
    : '';

  if (keyPool.length > 0) {
    try {
      const prompt = `Kamu adalah teman ngobrol yang cerdas, hangat, nyambung, dan membumi di grup WhatsApp "${groupName}" (komunitas perantau Sunda di Yogyakarta).
WAKTU SAAT INI (WIB / Jogja): Tepat pukul ${timeWibShort} WIB (${nowWib}, ${timeOfDayLabel}).
Pesan terbaru dari ${senderName}:
"${cleanPrompt}"

${quotedBlock}${historyBlock}${violationBlock}${recentSnippets ? `CATATAN ANTI-DUPLIKASI — DILARANG KERAS mengulang gaya pembukaan, pola kalimat, atau kata-kata yang mirip dengan balasan sebelumnya ini:\n${recentSnippets}\n` : ''}
ATURAN WAJIB:
0. KESESUAIAN JAM & WAKTU: Sekarang tepat pukul **${timeWibShort} WIB** (${timeOfDayLabel}). WAJIB sesuaikan sapaan & aktivitas dengan jam ${timeWibShort} WIB sekarang! JANGAN PERNAH menyebut atau mengajak aktivitas yang waktunya sudah lewat (contoh: jika sudah lewat jam 13:15 WIB JANGAN bahas/ajak Sholat Jumat atau sarapan pagi; jika sudah siang JANGAN bilang malam; jika sudah malam JANGAN bahas makan siang).
1. PAHAMI ALUR CHAT & KONTEKS (SANGAT PENTING):
   - Baca teliti "PESAN YANG DI-REPLY", "ALUR CHAT GRUP TERAKHIR", dan "CATATAN PELANGGARAN TERBARU DI GRUP".
   - Jika ${senderName} atau anggota baru saja ditegur/dihapus pesannya karena melanggar aturan grup lalu mereka bilang "maaf", "sorry", "khilaf", "hapunten", dll., TERIMA maafnya dengan baik tapi TETAP ingatkan dengan sopan agar tidak diulang lagi (contoh: "Iya dimaafin kok 🙏 Lain kali jangan diulang lagi ya, yuk sama-sama jaga kenyamanan grup 😊"). JANGAN PERNAH bingung atau tanya "kenapa minta maaf?"!
2. BAHASA: ${isSundanese ? 'Anggota memakai Bahasa Sunda — WAJIB balas 100% memakai Bahasa Sunda sehari-hari yang natural dan akrab!' : 'Anggota memakai Bahasa Indonesia — WAJIB balas 100% memakai Bahasa Indonesia sehari-hari yang natural dan akrab! JANGAN campur kata Sunda seperti "Sampurasun", "akang", "baraya", atau "dulur" kecuali mereka yang pakai duluan.'}
3. WAJIB EMOTIKON SESUAI KONTEKS:
   - Setiap balasan chat WAJIB menyertakan 1 sampai 3 emotikon yang cocok dengan suasana (contoh: senyum ramah 😊😄, maaf/bijak 🙏🤝, sedih/empati saat curhat 😢🤗, lucu 😅😂, semangat 💪✨).
4. DILARANG KERAS MEMAKAI ISTILAH TEKNOLOGI & KOMPUTER:
   - JANGAN PERNAH memakai istilah IT/komputer seperti: "sistem", "server", "file", "folder", "backup", "recovery", "bug", "error", "debugging", "deploy", "update", "wifi", "sinyal", "jaringan", "coding", "restart", "database", "virus".
5. GAYA CHAT CERDAS & NYAMBUNG:
   - Balas LANGSUNG sesuai topik percakapan yang sedang dibahas seperti teman manusia ngobrol santai di WhatsApp, tanpa basa-basi kaku ("Siap dilaksanakan...", "Berikut kata-kata spesial...", dll).
   - JANGAN membahas atau mengajak "kopi/ngopi" atau "angkringan" kecuali anggota sendiri yang menyebut kopi/angkringan duluan!
   - ${isAskingQuotes
     ? `Karena anggota minta kata-kata/motivasi, buatkan 1 rangkaian kata-kata yang SEGAR, menyentuh atau jenaka, dan UNIK menggunakan perumpamaan kehidupan nyata sehari-hari (sudut pandang: ${chosenAngle}).`
     : 'INI OBROLAN / PERTANYAAN BIASA (BUKAN MINTA KATA-KATA): JANGAN pakai perumpamaan, kiasan puitis, atau kata-kata mutiara! Jawab to the point, santai, cerdas, logis, dan nyambung sesuai alur chat (1-3 kalimat saja).'}
6. JANGAN menulis judul header lagi di jawabanmu (header ditambahkan sistem).
7. DILARANG berkata kasar, SARA, judi, atau konten tidak senonoh.
8. Keluarkan HANYA teks isi chat balasan.`;

      const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-flash-latest'];
      for (const activeKey of keyPool) {
        for (const model of candidateModels) {
          try {
            const response = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${activeKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(18000),
                body: JSON.stringify({
                  contents: [{ role: 'user', parts: [{ text: prompt }] }],
                  generationConfig: {
                    temperature: isAskingQuotes ? 0.98 : 0.82,
                    maxOutputTokens: 600
                  }
                })
              }
            );

            if (response.ok) {
              const data = await response.json();
              let textOut = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
              if (textOut && textOut.length > 5) {
                textOut = textOut.replace(/^🛡️?\s*\*?CYBER\s+SECURITY\s+SRJ\*?\s*🛡️?\s*/i, '').trim();
                return `${headerTitle}\n\n${textOut}`;
              }
            }
          } catch {
            // Try next fallback model
          }
        }
      }
    } catch (err) {
      console.error('[AI-CHAT-REPLY] Gemini API exception:', err);
    }
  }

  // Fallback cerdas & natural jika API Gemini sementara limit/offline
  const pickUnused = (pool: string[]) => {
    const unused = pool.filter((item) => !recentBotReplies.some((prev) => prev.includes(item.slice(0, 28))));
    const source = unused.length > 0 ? unused : pool;
    return source[Math.floor(Math.random() * source.length)];
  };

  const lowerPrompt = cleanPrompt.toLowerCase();
  const combinedViolationCtx = `${quotedText} ${recentViolationSummary} ${recentGroupHistory.join(' ')}`;
  const hasViolationContext = Boolean(recentViolationSummary) ||
    /dihapus|pelanggaran|waspada|peringatan/i.test(combinedViolationCtx);

  // Tanya alasan penghapusan / teguran ("kenapa di hapus", "kok dihapus", "salahnya apa", "naha dihapus")
  if (
    hasViolationContext &&
    /\b(kenapa|kok|naha|kunaon|mengapa|alasan|salahnya|salah\s*apa|melanggar\s*apa)\b/i.test(lowerPrompt)
  ) {
    let reason = isSundanese
      ? 'ngalanggar aturan grup'
      : 'terdeteksi melanggar aturan grup';
    if (/kata\s*kasar|hinaan|makian|insult|tata\s*krama/i.test(combinedViolationCtx)) {
      reason = isSundanese
        ? 'aya cariosan kasar/makian anu teu pantes'
        : 'terdeteksi kata kasar, makian, atau ucapan yang tidak pantas';
    } else if (/judol|judi|slot|togel/i.test(combinedViolationCtx)) {
      reason = isSundanese
        ? 'aya indikasi tautan atanapi ajakan judi online'
        : 'terdeteksi tautan atau ajakan judi online';
    } else if (/18\+|vulgar|stiker|inappropriate_media|porn/i.test(combinedViolationCtx)) {
      reason = isSundanese
        ? 'aya kontén atanapi stiker 18+/vulgar'
        : 'terdeteksi media atau stiker 18+/vulgar';
    } else if (/phishing|malware|scam|penipuan|suspicious/i.test(combinedViolationCtx)) {
      reason = isSundanese
        ? 'aya tautan atanapi indikasi penipuan anu bahaya'
        : 'terdeteksi tautan mencurigakan atau indikasi penipuan';
    }

    const reply = isSundanese
      ? `Pesen tadi otomatis dihapus ku sabab ${reason} 🙏 Hayu urang sami-sami jaga tutur carios sareng kanyamanan grup 😊`
      : `Pesan tadi otomatis terhapus karena ${reason} 🙏 Yuk kita sama-sama jaga tutur kata dan kenyamanan grup ya 😊`;
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(maaf|maapin|sorry|sori|hapunten|ampun|khilaf|salah|gak\s*sengaja|nggak\s*sengaja|tidak\s*sengaja)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? hasViolationContext
        ? pickUnused([
            'Muhun sawios, dihapunten pisan 🙏 Sanes waktos tong diulang deui nya, hayu urang sami-sami jaga kanyamanan grup 😊',
            'Teu sawios, tos dihapunten 🙏 Nu penting ka payunna langkung ati-ati deui supados grup tetep aman tur nyaman 😊'
          ])
        : pickUnused([
            'Teu sawios pisan, santai wae 😊🤝',
            'Muhun teu nanaon, santai wae atuh 😄🙏'
          ])
      : hasViolationContext
      ? pickUnused([
          'Iya dimaafin kok 🙏 Lain kali jangan diulang lagi ya, yuk kita sama-sama jaga kenyamanan grup 😊',
          'Santai, dimaafin ya 🙏 Ke depannya lebih hati-hati lagi biar grup kita tetap aman dan adem 😊🤝'
        ])
      : pickUnused([
          'Santai aja, nggak apa-apa kok 😊🤝',
          'Aman bro, santai aja ya 😄🙏'
        ]);
    return `${headerTitle}\n\n${reply}`;
  }

  if (isAskingQuotes) {
    const unused = CHAT_QUOTE_POOL.filter(
      (q) => !recentBotReplies.some((prev) => prev.includes(q.slice(1, 35)))
    );
    const pool = unused.length > 0 ? unused : CHAT_QUOTE_POOL;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return `${headerTitle}\n\n${picked}`;
  }

  if (/\b(makasih|terima\s*kasih|hatur\s*nuhun|nuhun|thanks|tq)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? pickUnused(['Sawangsulna, sami-sami 😊🤝', 'Muhun sami-sami, mugi lancar sadayana 😄✨'])
      : pickUnused(['Sama-sama, senang bisa bantu 😊🤝', 'Siap, sama-sama ya! Semoga lancar hari ini 😄✨']);
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(aturan|peraturan|rules|tata\s*tertib|larangan)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? 'Aturan utama grup SRJ: jaga silaturahmi, ulah nyarios kasar/SARA, ulah flexing atawa spam, sarta dilarang keras judol, penipuan, miras/dugem, jeung stiker/foto 18+ 🙏😊'
      : 'Aturan utama grup SRJ: utamakan silaturahmi & saling bantu, jaga tutur kata, hindari flexing/spam, dan dilarang keras judi online, penipuan, miras/dugem, serta konten/stiker 18+ 🙏😊';
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(kenalan|perkenalan|anggota\s*baru|format\s*kenalan)\b/i.test(lowerPrompt)) {
    return `${headerTitle}\n\nBuat yang baru gabung, silakan kenalan singkat aja pakai format:\n• Nama:\n• Asal Lembur/Kota:\n• Domisili di Jogja:\nSelamat bergabung di keluarga besar SRJ! 🤝😊`;
  }

  // Hitung cepat matematika sederhana (tanpa eval)
  const mathMatch = cleanPrompt.match(/(\d+(?:[.,]\d+)?)\s*([+\-*/xX×÷:])\s*(\d+(?:[.,]\d+)?)/);
  if (mathMatch) {
    const a = Number(mathMatch[1].replace(/\./g, '').replace(',', '.'));
    const op = mathMatch[2].toLowerCase();
    const b = Number(mathMatch[3].replace(/\./g, '').replace(',', '.'));
    if (!Number.isNaN(a) && !Number.isNaN(b)) {
      let res: number | null = null;
      if (op === '+') res = a + b;
      else if (op === '-') res = a - b;
      else if (op === '*' || op === 'x' || op === '×') res = a * b;
      else if ((op === '/' || op === '÷' || op === ':') && b !== 0) res = a / b;
      if (res !== null) {
        const formatted = Number.isInteger(res)
          ? res.toLocaleString('id-ID')
          : Number(res.toFixed(2)).toLocaleString('id-ID');
        return `${headerTitle}\n\nHasilnya *${formatted}* ya 😊👍`;
      }
    }
  }

  // Jam, hari, dan tanggal real-time WIB
  if (/\b(jam\s*berapa|pukul\s*berapa|tabuh\s*sabaraha|tanggal\s*berapa|hari\s*apa|besok\s*hari\s*apa)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? `Ayeuna tabuh *${timeWibShort} WIB* (${nowWib}) 😊🕒`
      : `Sekarang pukul *${timeWibShort} WIB* (${nowWib}) ya 😊🕒`;
    return `${headerTitle}\n\n${reply}`;
  }

  // Pertanyaan posisi / keberadaan bot ("lagi di mana", "posisi di mana", "lo di mana")
  if (/\b(dimana|di\s*mana|posisi|lokasi|keberadaan|nuju\s*dimana|dimana\s*ayeuna)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? pickUnused([
          'Abdi mah nuju standby di Jogja wae bari ngajagi grup SRJ 24 jam 😊🛡️',
          'Posisi aman di Jogja, Kang/Teh! Teras mantau grup supados tetep kondusif 😄📍'
        ])
      : pickUnused([
          'Aku lagi standby di Jogja nih sambil jagain grup SRJ 24 jam 😊🛡️',
          'Posisi aman di Jogja, siap mantau grup biar tetap nyaman terus 😄📍'
        ]);
    return `${headerTitle}\n\n${reply}`;
  }

  // Pertanyaan identitas bot ("kamu siapa", "siapa nih", "bot ya")
  if (/\b(siapa\s*(kamu|ini|nih|nya|saha)|kamu\s*siapa|saha\s*ieu)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? 'Abdi asisten AI Cyber Security SRJ nu ngabantos ngajagi grup sareng ngabaturan ngobrol dulur-dulur di Jogja 😊🛡️'
      : 'Aku asisten AI Cyber Security SRJ yang bantu jagain grup dan nemenin ngobrol warga rantau di Jogja 😊🛡️';
    return `${headerTitle}\n\n${reply}`;
  }

  // Pertanyaan sudah makan / ngapain
  if (/\b(udah\s*makan|sudah\s*makan|tos\s*tuang|atos\s*tuang)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? 'Abdi mah teu kedah tuang, cukup listrik sareng internet lancar wae 😄 Anjeun tos tuang acan? 😊'
      : 'Aku nggak perlu makan dong, cukup listrik sama internet lancar aja 😄 Kamu sendiri udah makan belum? 😊';
    return `${headerTitle}\n\n${reply}`;
  }

  // Pengetahuan fitur bot SRJ
  if (/\b(fitur\s*bot|bisa\s*apa|bisa\s*ngapain|cara\s*pakai|menu\s*bot)\b/i.test(lowerPrompt)) {
    return `${headerTitle}\n\nAku bisa bantu jaga grup dari link judol/scam/stiker 18+, deteksi info loker & warga butuh bantuan, kirim pengumuman otomatis jam 07:00 & 22:00 WIB, plus nemenin ngobrol atau kasih kata-kata kalau di-tag @bot 😊🛡️`;
  }

  // Info wisata / jalan-jalan / nongkrong Jogja
  if (/\b(wisata|healing|liburan|jalan-?jalan|nongkrong|pantai|gunung|malioboro|kaliurang)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? 'Mun di Jogja hoyong niis, tiasa ka Kaliurang, Tebing Breksi, atanapi ka Pantai Gunungkidul. Mun caket kota, Alun-alun Kidul sareng Kotabaru oge raoseun pisan 😊🌿'
      : 'Kalau mau cari suasana adem di Jogja bisa ke Kaliurang atau Tebing Breksi, kalau suka pantai bisa ke deretan Gunungkidul. Yang dekat kota juga seru ke Kotabaru atau Alun-Alun Kidul 😊🌿';
    return `${headerTitle}\n\n${reply}`;
  }

  // Info transportasi Jogja
  if (/\b(stasiun|tugu|lempuyangan|bandara|yia|trans\s*jogja|kereta|krl)\b/i.test(lowerPrompt)) {
    return `${headerTitle}\n\nUntuk rute Jogja: ke Bandara YIA paling cepat naik KA Bandara dari Stasiun Tugu (~40 menit), kalau arah Solo/Klaten ada KRL dari Tugu & Lempuyangan, atau keliling kota pakai Trans Jogja 🚆😊`;
  }

  // Info loker / kosan di Jogja
  if (/\b(loker|lowongan|cari\s*kerja|kos|kost|kontrakan)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? 'Sok tuliskeun wae area Jogja beulah mana sareng perkiraan budget/bidangna di grup, saha terang aya dulur SRJ nu gaduh info pas! Radar Social Care oge otomatis nyatet 🤝✨'
      : 'Tulis aja sekalian area Jogja mana dan kisaran budget/bidangnya di grup ya, siapa tahu ada saudara SRJ yang punya info pas! Radar Social Care juga otomatis mencatat biar pengurus ikut bantu 🤝✨';
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(ngopi|kopi)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? pickUnused(['Wah mantap eta ngopi heula meh cenghar 😄☕', 'Sok atuh ngopi santai heula bari ngobrol di grup 😊☕'])
      : pickUnused(['Mantap, nikmatin kopinya biar makin fokus hari ini 😄☕', 'Asik tuh ngopi santai dulu, lanjut lagi obrolannya 😊☕']);
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(laper|lapar|makan|sarapan|kuliner|warung|haus|tuang)\b/i.test(lowerPrompt)) {
    const mealHint =
      hourWib < 11
        ? 'sarapan hangat biar bertenaga'
        : hourWib < 15
        ? 'makan siang yang enak biar balik fokus lagi'
        : hourWib < 18
        ? 'makan sore atau cemilan dulu'
        : 'makan malam biar nggak masuk angin';
    const reply = isSundanese
      ? pickUnused([
          `Wah pas pisan ieu waktuna ${hourWib < 11 ? 'sasarap' : hourWib < 15 ? 'tuang siang' : 'tuang'} 😋 Tong telat tuang meh awak tetep jagjag 💪`,
          `Hayu atuh buru-buru milarian tuangeun, ulah dugi ka salatri di rantauan 😅🍲`
        ])
      : pickUnused([
          `Gas cari ${mealHint} dulu aja biar nggak lemas 😄🍲`,
          `Setuju banget, isi tenaga dulu biar aktivitas hari ini makin lancar! 😋🍲`
        ]);
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(wkwk+|haha+|hehe+|ngakak|lucu|kocak|gokil|anjir+|njir+)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? pickUnused(['Hahaha aya-aya wae ah 😂😄', 'Wkwk bener pisan eta mah, matak seuri sorangan 😅😂'])
      : pickUnused(['Hahaha ada-ada aja nih 😂😄', 'Wkwk kocak juga ya, bikin suasana grup jadi cair 😅😂']);
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(capek|cape|lelah|kerja|kuliah|tugas|skripsi|kangen|lembur|hujan|panas|pusing|lieur)\b/i.test(lowerPrompt)) {
    const reply = isSundanese
      ? pickUnused([
          'Sabar nya, reureuh heula sakedap mun awak tos karasa cape 🤗 Mugi sagala urusan di Jogja dilancarkeun 💪✨',
          'Sumanget terus! Capena ayeuna mugia janten berkah jeung kabungah keur kulawarga di lembur 😢🤗'
        ])
      : pickUnused([
          'Semangat ya! Istirahat sebentar dulu kalau badan mulai capek, jangan dipaksa terus 🤗💪',
          'Pelan-pelan aja, yang penting jalan terus. Semoga capeknya hari ini berbuah hasil manis ya 😊✨'
        ]);
    return `${headerTitle}\n\n${reply}`;
  }

  if (/\b(halo|hai|hello|assalamualaikum|sampurasun|kumaha|damang|apa\s*kabar|lagi\s*apa|nuju\s*naon|pagi|siang|sore|malam|ping|tes|hadir|sepi|rame)\b/i.test(lowerPrompt)) {
    const sapa =
      hourWib < 11 ? 'pagi' : hourWib < 15 ? 'siang' : hourWib < 18 ? 'sore' : 'malam';
    const reply = isSundanese
      ? pickUnused([
          `Alhamdulillah daramang 😊 Wilujeng ${sapa === 'pagi' ? 'enjing' : sapa === 'siang' ? 'siang' : sapa === 'sore' ? 'sonten' : 'wengi'}, kumaha kabarna ayeuna di Jogja? 😄`,
          `Hadir teras ieu mah 😄 Nuju santai wae bari mantau grup meh tetep aman tur rame 🤝✨`
        ])
      : pickUnused([
          `Halo, selamat ${sapa}! 😊 Kabar baik di sini, gimana aktivitasnya hari ini? 😄`,
          `Hadir terus dong! Lagi santai aja nih sambil jagain grup biar tetap kondusif 🤝✨`,
          `Selamat ${sapa}! Yuk ngobrol santai aja, mumpung pada ngumpul nih di grup 😊`
        ]);
    return `${headerTitle}\n\n${reply}`;
  }

  const isQuestion = /\?|\b(kenapa|mengapa|kunaon|naha|apakah|gimana|bagaimana|kumaha|siapa|saha|kapan|iraha|dimana|di\s*mana|berapa|sabaraha|kok)\b/i.test(lowerPrompt);

  if (isSundanese) {
    if (isQuestion) {
      return `${headerTitle}\n\nPunten, maksadna kumaha nya? Sok jelaskeun sakedik deui supados tiasa dijawab langkung pas 😅🙏`;
    }
    const reply = pickUnused([
      'Muhun leres pisan eta teh 😄 Kumaha deui caritana di Jogja ayeuna? 😊',
      'Wah rame oge obrolanna yeuh 😅 Sok teruskeun atuh ngobrolna meh grup makin akrab 🤝✨',
      'Siap, kahartos pisan! Mugi lancar teras sagala urusanna dinten ieu nya 😊💪'
    ]);
    return `${headerTitle}\n\n${reply}`;
  }

  if (isQuestion) {
    if (quotedText && !hasViolationContext) {
      const shortQuote = quotedText.replace(/\s+/g, ' ').trim().slice(0, 70);
      return `${headerTitle}\n\nSoal pesan _"${shortQuote}"_ ya? Sekarang otak AI utama lagi kena batas kuota harian sementara, jadi aku belum bisa analisis detailnya 😅 Coba tambah API key cadangan di /settings atau tunggu kuota reset ya 🙏`;
    }
    return `${headerTitle}\n\nMaksudnya gimana nih? Coba jelasin sedikit lagi detailnya biar aku bisa jawab yang nyambung 😅🙏`;
  }

  const generalIndoReply = pickUnused([
    'Iya bener juga sih, setuju banget sama obrolannya 😄 Gimana kelanjutannya tuh? 😊',
    'Wih seru juga bahasannya 😅 Lanjutin aja ngobrolnya biar grup makin akrab 🤝✨',
    'Mantap, semoga lancar terus aktivitasnya hari ini ya! 😊💪',
    'Haha bisa aja nih! Yang penting tetap jaga kekompakan di grup ya 😄🙏'
  ]);
  return `${headerTitle}\n\n${generalIndoReply}`;
}
