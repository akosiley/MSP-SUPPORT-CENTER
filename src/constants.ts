import type {
  DirectoryEntry,
  PlaybookActionType,
  PlaybookItem,
  ShiftMode,
  ToolBookmark,
} from './types';

export const STORAGE_KEYS = {
  activeSession: 'msp_cmd_active_session_v1',
  timeLogs: 'msp_cmd_time_logs_v1',
  callNotes: 'msp_cmd_call_notes_v1',
  draftScratchpad: 'msp_cmd_scratchpad_draft_v1',
  playbooks: 'msp_cmd_playbooks_v1',
  directory: 'msp_cmd_directory_v1',
  bookmarks: 'msp_cmd_bookmarks_v1',
} as const;

export const SHIFT_MODES: ShiftMode[] = [
  'Queue Scan',
  'On Call',
  'Ticket Work',
  'Break',
  'Lunch',
];

export const MODE_META: Record<
  ShiftMode,
  {
    shortLabel: string;
    activeBg: string;
    activeBorder: string;
    activeText: string;
    dotColor: string;
    textAccent: string;
  }
> = {
  'Queue Scan': {
    shortLabel: 'Queue Scan',
    activeBg: 'bg-sky-500/15',
    activeBorder: 'border-sky-400/60',
    activeText: 'text-sky-200',
    dotColor: 'bg-sky-400',
    textAccent: 'text-sky-300',
  },
  'On Call': {
    shortLabel: 'On Call',
    activeBg: 'bg-emerald-500/15',
    activeBorder: 'border-emerald-400/60',
    activeText: 'text-emerald-200',
    dotColor: 'bg-emerald-400',
    textAccent: 'text-emerald-300',
  },
  'Ticket Work': {
    shortLabel: 'Ticket Work',
    activeBg: 'bg-blue-500/15',
    activeBorder: 'border-blue-400/60',
    activeText: 'text-blue-200',
    dotColor: 'bg-blue-400',
    textAccent: 'text-blue-300',
  },
  Break: {
    shortLabel: 'Break',
    activeBg: 'bg-amber-500/15',
    activeBorder: 'border-amber-400/60',
    activeText: 'text-amber-200',
    dotColor: 'bg-amber-400',
    textAccent: 'text-amber-300',
  },
  Lunch: {
    shortLabel: 'Lunch',
    activeBg: 'bg-orange-500/15',
    activeBorder: 'border-orange-400/60',
    activeText: 'text-orange-200',
    dotColor: 'bg-orange-400',
    textAccent: 'text-orange-300',
  },
};

export const ACTION_TYPE_META: Record<
  PlaybookActionType,
  { textClass: string; surfaceClass: string; borderClass: string }
> = {
  Resolve: {
    textClass: 'text-emerald-300',
    surfaceClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/30',
  },
  Escalate: {
    textClass: 'text-rose-300',
    surfaceClass: 'bg-rose-500/10',
    borderClass: 'border-rose-500/30',
  },
  'Loop In Person': {
    textClass: 'text-amber-300',
    surfaceClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/30',
  },
};

export const DEFAULT_BOOKMARKS: ToolBookmark[] = [
  {
    id: 'bm-halopsa-my-queue',
    title: 'HaloPSA - My Queue',
    url: 'https://servicedesk.telair.com.au/tickets?area=1&mainview=agent&viewid=2&selid=77&sellevel=1&selparentid=All%20Agents',
    isCore: true,
  },
  {
    id: 'bm-halopsa-unassigned',
    title: 'HaloPSA - Unassigned Queue',
    url: 'https://servicedesk.telair.com.au/tickets?area=1&mainview=agent&viewid=2&selid=1&sellevel=1&selparentid=All%20Agents',
    isCore: true,
  },
];

export const DEFAULT_PLAYBOOKS: PlaybookItem[] = [
  {
    id: 'pb-m365-mfa',
    issueKeywords: 'M365 password reset, MFA locked out, Authenticator, sign-in error, Conditional Access',
    toolSystem: 'Microsoft Entra ID / Partner Center',
    steps:
      '1. Verify caller identity using HaloPSA contact verification procedure (callback or secondary contact).\n2. Open Entra ID > Users > locate user > check Sign-in logs for exact failure code.\n3. Require re-register multifactor authentication if phone was replaced, or revoke active sessions if suspicious.\n4. Confirm user completes MFA setup and tests Outlook / Teams login.\n5. Document verification method and timestamp in HaloPSA internal note.',
    actionType: 'Resolve',
    updatedAt: '2026-12-22T08:00:00.000Z',
  },
  {
    id: 'pb-vpn-down',
    issueKeywords: 'VPN failing, FortiClient timeout, remote access down, cannot reach server, certificate expired',
    toolSystem: 'FortiClient / Firewall Console / RMM',
    steps:
      '1. Confirm user has working internet (test external site) and is not on captive portal Wi-Fi.\n2. Check RMM for any site-wide firewall alert or ISP outage at the target office.\n3. Restart FortiClient / VPN service and test connecting with user credentials + MFA prompt.\n4. Record exact percentage where connection stops (e.g., 40%, 80%, 98%).\n5. If multiple users affected or cert expired, attach error log and escalate to Network T2.',
    actionType: 'Escalate',
    updatedAt: '2026-12-22T08:00:00.000Z',
  },
  {
    id: 'pb-voip-audio',
    issueKeywords: 'Telanisys, VoIP one-way audio, phone offline, no dial tone, SIP registration, call drop',
    toolSystem: 'Telanisys Portal / SIP Monitor / Switch',
    steps:
      '1. Confirm scope: single handset vs. entire office site.\n2. Verify handset PoE power, Ethernet link, and reboot phone cleanly.\n3. Check Telanisys portal for extension registration status and recent call traces.\n4. Run packet loss / jitter test from site router if robotic audio or drops persist.\n5. Capture affected extension, calling/called number, and exact call time, then loop in Voice/Telco team.',
    actionType: 'Loop In Person',
    updatedAt: '2026-12-22T08:00:00.000Z',
  },
  {
    id: 'pb-exchange-quarantine',
    issueKeywords: 'missing email, quarantine release, Defender block, spam filter, NDR bounce, mail flow',
    toolSystem: 'Microsoft 365 Defender / Exchange Admin Center',
    steps:
      '1. Gather sender address, recipient, subject line, and approximate timestamp.\n2. Run Message Trace in Exchange Admin Center (check last 48 hours).\n3. Inspect Quarantine in M365 Defender for phishing/malware classification.\n4. If safe false positive, confirm with user before releasing; NEVER release credential-phishing links without T2 approval.\n5. If NDR bounce code is 5.x.x, copy full header and attach to ticket.',
    actionType: 'Resolve',
    updatedAt: '2026-12-22T08:00:00.000Z',
  },
  {
    id: 'pb-disk-alert',
    issueKeywords: 'low disk space, C: drive full, server storage alert, backup failed, RMM alert',
    toolSystem: 'RMM Agent / Storage Dashboard / Backup Console',
    steps:
      '1. Confirm whether endpoint is a workstation or production server.\n2. Check disk usage breakdown via RMM remote shell (avoid deleting user or DB files).\n3. Clear safe temp paths (Windows Temp, Recycle Bin) only if workstation.\n4. For production servers or SQL volumes, do NOT modify files—record free space, growth trend, and affected service.\n5. Escalate server alerts to Infrastructure / Systems T2 immediately.',
    actionType: 'Escalate',
    updatedAt: '2026-12-22T08:00:00.000Z',
  },
];

export const DEFAULT_DIRECTORY: DirectoryEntry[] = [
  {
    id: 'dir-reception',
    name: 'Main Reception',
    number: '100',
    department: 'Front Desk',
    notes: 'General switchboard',
  },
  {
    id: 'dir-servicedesk-t1',
    name: 'Service Desk Queue (T1)',
    number: '200',
    department: 'Support',
    notes: 'Standard IT helpdesk transfer',
  },
  {
    id: 'dir-escalations-t2',
    name: 'Senior Escalations (T2)',
    number: '220',
    department: 'Engineering',
    notes: 'Warm transfer with HaloPSA ticket ID',
  },
  {
    id: 'dir-voice-telco',
    name: 'Telanisys / Voice Ops',
    number: '240',
    department: 'Voice & Telco',
    notes: 'SIP, porting, handset provisioning',
  },
  {
    id: 'dir-provisioning',
    name: 'Order Provisioning',
    number: '310',
    department: 'Provisioning',
    notes: 'NBN, fibre, new service ETA',
  },
  {
    id: 'dir-billing',
    name: 'Accounts & Billing',
    number: '400',
    department: 'Finance',
    notes: 'Invoices, direct debit, credit enquiries',
  },
];
