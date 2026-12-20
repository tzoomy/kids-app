export type Tier = 'green' | 'yellow' | 'red';
export interface PrFile {
  filename: string;
  previous_filename?: string;
  status?: string;
}
export interface StatusPayload {
  context: 'risk-tier';
  state: 'success' | 'error';
  description: string;
  target_url?: string;
}
export declare const TIERS: readonly ['green', 'yellow', 'red'];
export declare const MAX_LISTED_FILES: number;
export declare function maxTier(a: Tier, b: Tier): Tier;
export declare function isRedPath(p: string): boolean;
export declare function isGreenPath(p: string): boolean;
export declare function classifyTier(files: Array<string | PrFile>): Tier;
export declare function classifyTier(files: Array<string | PrFile>, opts: { detail: true }): { tier: Tier; reasons: string[] };
export declare function classifyTier(files: Array<string | PrFile>, opts?: { detail?: boolean }): Tier | { tier: Tier; reasons: string[] };
export declare function formatStatusPayload(p: { tier: string; reasons?: string[]; targetUrl?: string }): StatusPayload;
export declare function checkHeadAndCount(p: {
  expectedHeadSha: string;
  currentHeadSha: string | undefined;
  listedCount: number;
  changedFiles: number;
}): { action: 'skip' | 'force-red' | 'ok'; reason?: string };
export declare function flattenPages(data: unknown): PrFile[];
export declare function main(argv: string[]): void;
