const crypto = require('node:crypto');

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const TIME_ONLY_REGEX = /^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/;
const DATE_TIME_REGEX = /^(0[1-9]|[12]\d|3[01])-(0[1-9]|1[0-2])-(\d{4})-([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/;
const APPROVED_SOURCES = ['UTC(NPLI)', 'CSIR-NPL', 'NIC-NTP', 'SAMAY1', 'SAMAY2', 'NAVIC', 'IRNSS'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatIST(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    throw new Error('Invalid Date supplied to formatIST()');
  }
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const dd = pad2(ist.getUTCDate());
  const mm = pad2(ist.getUTCMonth() + 1);
  const yyyy = ist.getUTCFullYear();
  const hh = pad2(ist.getUTCHours());
  const min = pad2(ist.getUTCMinutes());
  const ss = pad2(ist.getUTCSeconds());

  return {
    dateTime: `${dd}-${mm}-${yyyy}-${hh}:${min}:${ss}`,
    timeOnly: `${hh}:${min}:${ss}`,
    isoIst: `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`,
    offset: '+05:30',
    referenceScale: 'UTC(NPLI)'
  };
}

function validateGsr761Timestamp(timestamp) {
  if (typeof timestamp !== 'string' || !timestamp.trim()) {
    return { valid: false, format: null, errors: ['Timestamp must be a non-empty string.'] };
  }
  const value = timestamp.trim();

  if (TIME_ONLY_REGEX.test(value)) {
    return { valid: true, format: 'HH:MM:SS', errors: [] };
  }

  const match = DATE_TIME_REGEX.exec(value);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    const realCalendarDate =
      probe.getUTCFullYear() === year &&
      probe.getUTCMonth() === month - 1 &&
      probe.getUTCDate() === day;

    if (!realCalendarDate) {
      return { valid: false, format: 'DD-MM-YYYY-HH:MM:SS', errors: [`Invalid calendar date in "${value}".`] };
    }
    return { valid: true, format: 'DD-MM-YYYY-HH:MM:SS', errors: [] };
  }

  return {
    valid: false,
    format: null,
    errors: [
      `Non-compliant IST format "${value}". Legal Metrology (IST) Rules, 2026 (G.S.R. 761(E)) require "HH:MM:SS" or "DD-MM-YYYY-HH:MM:SS".`
    ]
  };
}

function auditRecord({ timestamp, source = 'UTC(NPLI)' } = {}) {
  const formatResult = validateGsr761Timestamp(timestamp);
  const normalizedSource = String(source || '').trim().toUpperCase();
  const sourceRecognized = APPROVED_SOURCES.some((s) => normalizedSource.includes(s));
  const errors = [...formatResult.errors];

  if (!sourceRecognized) {
    errors.push(
      `Traceability source "${source}" is not mapped to an approved Indian reference (${APPROVED_SOURCES.join(', ')}).`
    );
  }

  const compliant = formatResult.valid && sourceRecognized;
  const payload = {
    compliant,
    standard: 'Legal Metrology (Indian Standard Time) Rules, 2026 — G.S.R. 761(E)',
    timestamp: timestamp || null,
    detectedFormat: formatResult.format,
    traceabilitySource: source || null,
    errors,
    author: 'Xavier Moorkattil',
    reference: 'https://sovereign-chronos.vercel.app/about'
  };

  const coherenceReceiptSha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');

  return { ...payload, coherenceReceiptSha256 };
}

const ntpLib = require('./lib/ntp');
const systemAuditLib = require('./lib/system-audit');
const reportLib = require('./lib/report');
const middlewareLib = require('./lib/middleware');

async function generateReport(options = {}) {
  const audit = options.audit || (await systemAuditLib.runSystemAudit(options));
  return reportLib.generateComplianceReport({ audit, formatIST, auditRecord, now: options.now || new Date() });
}

module.exports = {
  formatIST,
  validateGsr761Timestamp,
  auditRecord,
  APPROVED_SOURCES,
  AUTHOR_METADATA: {
    author: 'Xavier Moorkattil',
    project: 'Project SOVEREIGN-CHRONOS',
    reference: 'https://sovereign-chronos.vercel.app/about',
    homepage: 'https://xavier-moorkattil.github.io/'
  },
  NPL_HOST: ntpLib.NPL_HOST,
  classifyNtpPeer: ntpLib.classifyNtpPeer,
  classifyPeers: ntpLib.classifyPeers,
  buildNtpPacket: ntpLib.buildNtpPacket,
  parseNtpPacket: ntpLib.parseNtpPacket,
  computeOffsetMs: ntpLib.computeOffsetMs,
  measureOffsetAgainstNpl: ntpLib.measureOffsetAgainstNpl,
  probeNtpUdp: ntpLib.probeNtpUdp,
  probeHttpDate: ntpLib.probeHttpDate,
  remediationCommands: ntpLib.remediationCommands,
  parseW32tmStatus: systemAuditLib.parseW32tmStatus,
  parseW32tmPeers: systemAuditLib.parseW32tmPeers,
  parseChronycSources: systemAuditLib.parseChronycSources,
  parseNtpqPeers: systemAuditLib.parseNtpqPeers,
  parseTimedatectl: systemAuditLib.parseTimedatectl,
  runSystemAudit: systemAuditLib.runSystemAudit,
  generateComplianceReport: (opts) => {
    const r = reportLib.generateComplianceReport({ audit: opts && opts.audit, formatIST, auditRecord, now: opts && opts.now });
    return r;
  },
  generateReport,
  istAuditMiddleware: middlewareLib.istAuditMiddleware
};