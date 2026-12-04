import fs from 'fs';
import path from 'path';
import { 
  SecurityIncident, 
  ModerationLog, 
  HelpReport, 
  UrlScanResult, 
  WhatsAppConnection, 
  MonitoredGroup, 
  SystemSettings,
  AdminUser,
  AnnouncementConfig,
  AnnouncementLog,
  AiEmployeeId,
  AiEmployeeProfile,
  AiActivityEvent
} from '@/types';

const DATA_DIR = path.join(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'srj_guardian_db.json');

export interface DatabaseState {
  admins: AdminUser[];
  whatsappConnection: WhatsAppConnection;
  monitoredGroups: MonitoredGroup[];
  securityIncidents: SecurityIncident[];
  moderationLogs: ModerationLog[];
  helpReports: HelpReport[];
  urlScans: UrlScanResult[];
  welcomedMembers?: string[];
  announcementConfig: AnnouncementConfig;
  announcementLogs: AnnouncementLog[];
  aiEmployees: AiEmployeeProfile[];
  aiActivityEvents: AiActivityEvent[];
  settings: SystemSettings;
}

export const defaultAiEmployees: AiEmployeeProfile[] = [
  {
    id: 'security',
    roomNumber: 1,
    name: 'Kang Raka',
    role: 'Komandan Siber & Auto-Purge',
    roomTitle: 'Ruang Security & Hapus Pelanggaran',
    specialty: 'Hapus chat judol, phishing saldo, malware APK, dan peringatan sanksi <50ms',
    accentHex: '#ef4444',
    routeHref: '/security',
    shirtHex: '#dc2626',
    hairStyle: 'fade'
  },
  {
    id: 'moderation',
    roomNumber: 2,
    name: 'Teh Nisa',
    role: 'Penjaga Tata Krama & Etika',
    roomTitle: 'Ruang Moderasi Etika Grup',
    specialty: 'Jaga tutur kata Sunda, antomaksiat/LC, cegah flexing & provokasi',
    accentHex: '#06b6d4',
    routeHref: '/moderation',
    shirtHex: '#0891b2',
    hairStyle: 'hijab'
  },
  {
    id: 'scanner',
    roomNumber: 3,
    name: 'Kang Deden',
    role: 'Analis URL, View-Once & Stiker',
    roomTitle: 'Ruang Scanner Link, Foto & Stiker 18+',
    specialty: 'Bedah tautan berbahaya, buka foto sekali lihat, hapus stiker 18+',
    accentHex: '#a855f7',
    routeHref: '/url-scanner',
    shirtHex: '#7c3aed',
    hairStyle: 'spiky'
  },
  {
    id: 'social_care',
    roomNumber: 4,
    name: 'Teh Sinta',
    role: 'Koordinator Silih Asih & Loker',
    roomTitle: 'Ruang Radar Social Care',
    specialty: 'Deteksi warga sakit di kos, info loker Jogja & bantuan sosial',
    accentHex: '#f59e0b',
    routeHref: '/social-care',
    shirtHex: '#d97706',
    hairStyle: 'bun'
  },
  {
    id: 'announcements',
    roomNumber: 5,
    name: 'Kang Galih',
    role: 'Penyiar Motivasi & Rekap Anggota',
    roomTitle: 'Ruang Pengumuman 22:00 & @semua',
    specialty: 'Rangkai Pesan Hari Ini via Gemini AI, pantau kelipatan & kirim @semua',
    accentHex: '#10b981',
    routeHref: '/announcements',
    shirtHex: '#059669',
    hairStyle: 'short'
  },
  {
    id: 'privacy',
    roomNumber: 6,
    name: 'Teh Maya',
    role: 'Pengawal Anti-Telepon & Japri',
    roomTitle: 'Ruang Tameng Call & Japri',
    specialty: 'Tolak panggilan suara/video otomatis & kirim auto-reply japri siber',
    accentHex: '#3b82f6',
    routeHref: '/whatsapp',
    shirtHex: '#2563eb',
    hairStyle: 'bob'
  },
  {
    id: 'chat_buddy',
    roomNumber: 7,
    name: 'Teh Rini',
    role: 'Sahabat Chat AI & Kata-Kata',
    roomTitle: 'Ruang Chat AI & Sapaan @Bot',
    specialty: 'Membalas obrolan & permintaan kata-kata unik anggota saat bot di-mention (@bot)',
    accentHex: '#f97316',
    routeHref: '/ai-office',
    shirtHex: '#ea580c',
    hairStyle: 'bun'
  }
];

const defaultAnnouncementConfig: AnnouncementConfig = {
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
  lastAnnouncedCountByGroup: {},
  updatedAt: new Date().toISOString()
};

// Clean, authentic initial state with ZERO mock/fake records
const cleanInitialDatabase: DatabaseState = {
  admins: [
    {
      id: 'adm-primary',
      email: 'admin@sundarantaujogja.id',
      name: 'Admin Utama SRJ',
      phoneNumber: '',
      role: 'SUPER_ADMIN',
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
    }
  ],
  whatsappConnection: {
    id: 'conn-primary',
    instanceName: 'SRJ_GUARDIAN_PROD',
    phoneNumber: null,
    botName: 'SRJ GUARDIAN',
    status: 'DISCONNECTED',
    qrCodeData: null,
    lastConnectedAt: null,
    coAdminVerified: false,
    updatedAt: new Date().toISOString(),
  },
  monitoredGroups: [],
  securityIncidents: [],
  moderationLogs: [],
  helpReports: [],
  urlScans: [],
  welcomedMembers: [],
  announcementConfig: { ...defaultAnnouncementConfig },
  announcementLogs: [],
  aiEmployees: defaultAiEmployees.map(e => ({ ...e })),
  aiActivityEvents: [],
  settings: {
    aiSensitivity: 'balanced',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    safeBrowsingApiKey: process.env.SAFE_BROWSING_API_KEY || '',
    primaryAdminPhone: process.env.PRIMARY_ADMIN_PHONE || '',
    autoDeleteDangerous: true,
    privateNotifyAdmin: true,
    enableImageScan: true,
    enableVideoScan: true,
  }
};

class DatabaseManager {
  private state: DatabaseState;

  constructor() {
    this.ensureDataDir();
    this.state = this.load();
  }

  private ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  public load(): DatabaseState {
    try {
      this.ensureDataDir();
      if (fs.existsSync(DB_FILE)) {
        const content = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed: DatabaseState = JSON.parse(content);
        if (!parsed.announcementConfig) {
          const defaultSrjTargets = (parsed.monitoredGroups || [])
            .filter(g => g.isActive && /srj|sunda|rantau|jogja/i.test(g.groupName))
            .map(g => g.groupJid);
          parsed.announcementConfig = {
            ...defaultAnnouncementConfig,
            targetGroupJids: defaultSrjTargets,
            updatedAt: new Date().toISOString()
          };
        }
        if (!Array.isArray(parsed.announcementLogs)) {
          parsed.announcementLogs = [];
        }
        if (!Array.isArray(parsed.aiEmployees) || parsed.aiEmployees.length === 0) {
          parsed.aiEmployees = defaultAiEmployees.map(e => ({ ...e }));
        } else {
          for (const defEmp of defaultAiEmployees) {
            if (!parsed.aiEmployees.some((e: AiEmployeeProfile) => e.id === defEmp.id)) {
              parsed.aiEmployees.push({ ...defEmp });
            }
          }
        }
        if (!Array.isArray(parsed.aiActivityEvents)) {
          parsed.aiActivityEvents = [];
        }
        return parsed;
      }
    } catch (err) {
      console.error('[DB] Failed reading db file:', err);
    }
    this.save(cleanInitialDatabase);
    return cleanInitialDatabase;
  }

  public resetToClean(): DatabaseState {
    this.save(cleanInitialDatabase);
    this.state = cleanInitialDatabase;
    return this.state;
  }

  private save(data: DatabaseState) {
    try {
      this.ensureDataDir();
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[DB] Failed saving db file:', err);
    }
  }

  public getState(): DatabaseState {
    this.state = this.load();
    return this.state;
  }

  // Security Incidents
  public getSecurityIncidents(): SecurityIncident[] {
    this.state = this.load();
    return this.state.securityIncidents || [];
  }

  public addSecurityIncident(incident: SecurityIncident): SecurityIncident {
    this.state = this.load();
    if (!this.state.securityIncidents) this.state.securityIncidents = [];
    this.state.securityIncidents.unshift(incident);
    this.save(this.state);
    return incident;
  }

  public updateSecurityIncidentStatus(id: string, status: SecurityIncident['adminStatus']): boolean {
    this.state = this.load();
    const item = this.state.securityIncidents.find(i => i.id === id);
    if (item) {
      item.adminStatus = status;
      this.save(this.state);
      return true;
    }
    return false;
  }

  public deleteSecurityIncident(id: string): boolean {
    this.state = this.load();
    const initialLen = this.state.securityIncidents?.length || 0;
    this.state.securityIncidents = (this.state.securityIncidents || []).filter(i => i.id !== id);
    if (this.state.securityIncidents.length !== initialLen) {
      this.save(this.state);
      return true;
    }
    return false;
  }

  public clearSecurityIncidents(): number {
    this.state = this.load();
    const count = this.state.securityIncidents?.length || 0;
    this.state.securityIncidents = [];
    this.save(this.state);
    return count;
  }

  // Moderation Logs
  public getModerationLogs(): ModerationLog[] {
    this.state = this.load();
    return this.state.moderationLogs || [];
  }

  public addModerationLog(log: ModerationLog): ModerationLog {
    this.state = this.load();
    if (!this.state.moderationLogs) this.state.moderationLogs = [];
    this.state.moderationLogs.unshift(log);
    this.save(this.state);
    return log;
  }

  public updateModerationDecision(id: string, decision: ModerationLog['adminDecision'], reviewedBy: string): boolean {
    this.state = this.load();
    const item = this.state.moderationLogs.find(m => m.id === id);
    if (item) {
      item.adminDecision = decision;
      item.reviewedBy = reviewedBy;
      this.save(this.state);
      return true;
    }
    return false;
  }

  public deleteModerationLog(id: string): boolean {
    this.state = this.load();
    const initialLen = this.state.moderationLogs?.length || 0;
    this.state.moderationLogs = (this.state.moderationLogs || []).filter(m => m.id !== id);
    if (this.state.moderationLogs.length !== initialLen) {
      this.save(this.state);
      return true;
    }
    return false;
  }

  public clearModerationLogs(): number {
    this.state = this.load();
    const count = this.state.moderationLogs?.length || 0;
    this.state.moderationLogs = [];
    this.save(this.state);
    return count;
  }

  // Help Reports (Social Care)
  public getHelpReports(): HelpReport[] {
    this.state = this.load();
    return this.state.helpReports || [];
  }

  public addHelpReport(report: HelpReport): HelpReport {
    this.state = this.load();
    if (!this.state.helpReports) this.state.helpReports = [];
    this.state.helpReports.unshift(report);
    this.save(this.state);
    return report;
  }

  public updateHelpReport(id: string, status: HelpReport['status'], notes?: string, assignedAdmin?: string): boolean {
    this.state = this.load();
    const item = this.state.helpReports.find(h => h.id === id);
    if (item) {
      item.status = status;
      if (notes !== undefined) item.adminNotes = notes;
      if (assignedAdmin !== undefined) item.assignedAdmin = assignedAdmin;
      this.save(this.state);
      return true;
    }
    return false;
  }

  public deleteHelpReport(id: string): boolean {
    this.state = this.load();
    const initialLen = this.state.helpReports?.length || 0;
    this.state.helpReports = (this.state.helpReports || []).filter(h => h.id !== id);
    if (this.state.helpReports.length !== initialLen) {
      this.save(this.state);
      return true;
    }
    return false;
  }

  public clearHelpReports(): number {
    this.state = this.load();
    const count = this.state.helpReports?.length || 0;
    this.state.helpReports = [];
    this.save(this.state);
    return count;
  }

  // URL Scans
  public getUrlScans(): UrlScanResult[] {
    this.state = this.load();
    return this.state.urlScans || [];
  }

  public addUrlScan(scan: UrlScanResult): UrlScanResult {
    this.state = this.load();
    if (!this.state.urlScans) this.state.urlScans = [];
    this.state.urlScans.unshift(scan);
    this.save(this.state);
    return scan;
  }

  // WhatsApp Connection
  public getWhatsAppConnection(): WhatsAppConnection {
    this.state = this.load();
    return this.state.whatsappConnection;
  }

  public updateWhatsAppConnection(update: Partial<WhatsAppConnection>): WhatsAppConnection {
    this.state = this.load();
    this.state.whatsappConnection = {
      ...this.state.whatsappConnection,
      ...update,
      updatedAt: new Date().toISOString()
    };
    this.save(this.state);
    return this.state.whatsappConnection;
  }

  // Monitored Groups
  public getMonitoredGroups(): MonitoredGroup[] {
    this.state = this.load();
    return this.state.monitoredGroups || [];
  }

  public toggleGroupActive(groupId: string): boolean {
    this.state = this.load();
    const group = this.state.monitoredGroups.find(g => g.id === groupId);
    if (group) {
      group.isActive = !group.isActive;
      this.save(this.state);
      return true;
    }
    return false;
  }

  public setAllGroupsActive(isActive: boolean): number {
    this.state = this.load();
    if (!this.state.monitoredGroups) return 0;
    this.state.monitoredGroups.forEach(g => {
      g.isActive = isActive;
    });
    this.save(this.state);
    return this.state.monitoredGroups.length;
  }

  public addMonitoredGroup(group: MonitoredGroup): MonitoredGroup {
    this.state = this.load();
    if (!this.state.monitoredGroups) this.state.monitoredGroups = [];
    this.state.monitoredGroups.push(group);
    this.save(this.state);
    return group;
  }

  // Settings
  public getSettings(): SystemSettings {
    this.state = this.load();
    return this.state.settings;
  }

  public updateSettings(settings: Partial<SystemSettings>): SystemSettings {
    this.state = this.load();
    this.state.settings = { ...this.state.settings, ...settings };
    this.save(this.state);
    return this.state.settings;
  }

  // Announcements & Motivations
  public getAnnouncementConfig(): AnnouncementConfig {
    this.state = this.load();
    return {
      ...defaultAnnouncementConfig,
      ...(this.state.announcementConfig || {})
    };
  }

  public updateAnnouncementConfig(update: Partial<AnnouncementConfig>): AnnouncementConfig {
    this.state = this.load();
    const current = this.state.announcementConfig || { ...defaultAnnouncementConfig };
    this.state.announcementConfig = {
      ...current,
      ...update,
      updatedAt: new Date().toISOString()
    };
    this.save(this.state);
    return this.state.announcementConfig;
  }

  public getAnnouncementLogs(): AnnouncementLog[] {
    this.state = this.load();
    return this.state.announcementLogs || [];
  }

  public addAnnouncementLog(log: AnnouncementLog): AnnouncementLog {
    this.state = this.load();
    if (!Array.isArray(this.state.announcementLogs)) {
      this.state.announcementLogs = [];
    }
    this.state.announcementLogs.unshift(log);
    if (this.state.announcementLogs.length > 100) {
      this.state.announcementLogs = this.state.announcementLogs.slice(0, 100);
    }
    this.save(this.state);
    return log;
  }

  public clearAnnouncementLogs(): number {
    this.state = this.load();
    const count = this.state.announcementLogs?.length || 0;
    this.state.announcementLogs = [];
    this.save(this.state);
    return count;
  }

  // AI Office Employees & Real-Time Activity Telemetry
  public getAiEmployees(): AiEmployeeProfile[] {
    this.state = this.load();
    return this.state.aiEmployees || defaultAiEmployees.map(e => ({ ...e }));
  }

  public updateAiEmployee(
    id: AiEmployeeId,
    update: Partial<Pick<AiEmployeeProfile, 'name' | 'role' | 'roomTitle'>>
  ): AiEmployeeProfile | null {
    this.state = this.load();
    if (!Array.isArray(this.state.aiEmployees) || this.state.aiEmployees.length === 0) {
      this.state.aiEmployees = defaultAiEmployees.map(e => ({ ...e }));
    }
    const target = this.state.aiEmployees.find(e => e.id === id);
    if (!target) return null;
    if (typeof update.name === 'string' && update.name.trim()) target.name = update.name.trim();
    if (typeof update.role === 'string' && update.role.trim()) target.role = update.role.trim();
    if (typeof update.roomTitle === 'string' && update.roomTitle.trim()) target.roomTitle = update.roomTitle.trim();
    this.save(this.state);
    return target;
  }

  public getAiActivityEvents(): AiActivityEvent[] {
    this.state = this.load();
    return this.state.aiActivityEvents || [];
  }

  public addAiActivityEvent(event: AiActivityEvent): AiActivityEvent {
    this.state = this.load();
    if (!Array.isArray(this.state.aiActivityEvents)) {
      this.state.aiActivityEvents = [];
    }
    this.state.aiActivityEvents.unshift(event);
    if (this.state.aiActivityEvents.length > 100) {
      this.state.aiActivityEvents = this.state.aiActivityEvents.slice(0, 100);
    }
    this.save(this.state);
    return event;
  }
}

export const db = new DatabaseManager();
