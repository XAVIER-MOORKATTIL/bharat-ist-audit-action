export interface IstFormat { dateTime: string; timeOnly: string; isoIst: string; offset: string; referenceScale: string; }
export interface ValidateResult { valid: boolean; format: string | null; errors: string[]; }
export interface AuditReceipt { compliant: boolean; standard: string; timestamp: string | null; detectedFormat: string | null; traceabilitySource: string | null; errors: string[]; author: string; reference: string; coherenceReceiptSha256: string; }
export type NtpClassification = 'indian' | 'foreign' | 'unknown';
export interface ClassifiedPeer { host: string | null; peer?: string; classification: NtpClassification | string; label?: string; }
export interface PeerClassification { peers: ClassifiedPeer[]; hasForeign: boolean; hasIndian: boolean; verdict: string; summary: string; }
export interface NetworkOffset { host?: string; target?: string; protocol?: string; success: boolean; offsetMs: number | null; method?: string; serverTime?: string | null; stratum?: number; error?: string; roundTripMs?: number; }
export interface SystemAuditResult { platform: string; hostname: string; checkedAt: string; peers: ClassifiedPeer[]; classification: PeerClassification; verdict: string; summary: string; foreignSyncDetected: boolean; indianSyncDetected: boolean; networkOffset: NetworkOffset | null; offsetMs: number | null; remediation: string[]; serviceError?: string | null; status?: unknown; raw?: Record<string, string>; }
export interface ComplianceReportResult { html: string; sha256: string; receipt: Record<string, unknown>; ist: IstFormat; }
export interface IstMiddlewareOptions { source?: string; }
export type NextFunction = () => void;
export interface MiddlewareReq { [key: string]: unknown; istTimestamp?: string; istReceipt?: string; }
export interface MiddlewareRes { setHeader?: (name: string, value: string) => void; set?: (name: string, value: string) => void; headers?: { set: (name: string, value: string) => void }; }
export type IstMiddleware = (req: MiddlewareReq, res: MiddlewareRes, next?: NextFunction) => void;
export declare const APPROVED_SOURCES: string[];
export declare const NPL_HOST: string;
export interface AuthorMetadata { author: string; project: string; reference: string; homepage: string; }
export declare const AUTHOR_METADATA: AuthorMetadata;
export declare function formatIST(date?: Date | string | number): IstFormat;
export declare function validateGsr761Timestamp(timestamp: string): ValidateResult;
export declare function auditRecord(input?: { timestamp?: string; source?: string }): AuditReceipt;
export declare function classifyNtpPeer(host: string): { host: string; classification: NtpClassification; label?: string };
export declare function classifyPeers(peers: Array<string | ClassifiedPeer>): PeerClassification;
export declare function buildNtpPacket(): Buffer;
export declare function parseNtpPacket(buf: Buffer): { transmit: Date | null; originate: Date | null; receive: Date | null; stratum: number; mode: number };
export declare function computeOffsetMs(input: { t1: number; t2: number; t3: number; t4: number }): number;
export declare function measureOffsetAgainstNpl(options?: { host?: string; timeoutMs?: number }): Promise<NetworkOffset>;
export declare function probeNtpUdp(host?: string, timeoutMs?: number): Promise<NetworkOffset>;
export declare function probeHttpDate(host?: string, timeoutMs?: number, useHttps?: boolean): Promise<NetworkOffset>;
export declare function remediationCommands(platform?: string): string[];
export declare function runSystemAudit(options?: { platform?: string; measure?: boolean; timeoutMs?: number; executor?: unknown; now?: Date }): Promise<SystemAuditResult>;
export declare function generateComplianceReport(options?: { audit?: SystemAuditResult; now?: Date }): ComplianceReportResult;
export declare function generateReport(options?: { audit?: SystemAuditResult; now?: Date; measure?: boolean; timeoutMs?: number }): Promise<ComplianceReportResult>;
export declare function parseW32tmStatus(out: string): { raw: string; status: Record<string, string>; peers: unknown[] };
export declare function parseW32tmPeers(out: string): ClassifiedPeer[];
export declare function parseChronycSources(out: string): ClassifiedPeer[];
export declare function parseNtpqPeers(out: string): ClassifiedPeer[];
export declare function parseTimedatectl(out: string): { raw: string; fields: Record<string, string>; ntpSynchronized?: boolean };
export declare function istAuditMiddleware(options?: IstMiddlewareOptions): IstMiddleware;
export declare function istAuditMiddleware(req: MiddlewareReq, res: MiddlewareRes, next?: NextFunction): void;
