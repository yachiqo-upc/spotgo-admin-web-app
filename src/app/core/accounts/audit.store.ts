import { AuditEntryView } from './account.models';

/**
 * In-memory audit trail of the mock API (`GET /audit-entries`).
 *
 * Lives in its own file so both the IAM mock (`auth.mock.ts`) and the account
 * administration mock (`accounts.mock.ts`) can record entries without importing
 * each other. Like the real backend, entries never contain passwords or tokens.
 */
const ENTRIES: AuditEntryView[] = [];

/** Nanoid-free fixture UUID, same convention as the rest of the mock data. */
function auditId(index: number): string {
  return `00000000-0000-4000-8000-${(900000000000 + index).toString()}`;
}

let counter = 0;

/** Appends an entry; `occurredAt` defaults to now. Returns the stored entry. */
export function recordAudit(
  entry: Omit<AuditEntryView, 'auditId' | 'occurredAt' | 'correlationId'> &
    Partial<Pick<AuditEntryView, 'occurredAt' | 'correlationId'>>,
): AuditEntryView {
  counter += 1;
  const stored: AuditEntryView = {
    auditId: auditId(counter),
    occurredAt: entry.occurredAt ?? new Date().toISOString(),
    correlationId:
      entry.correlationId ?? `00000000-0000-4000-9000-${(100000000000 + counter).toString()}`,
    accountId: entry.accountId,
    action: entry.action,
    result: entry.result,
    source: entry.source,
  };
  ENTRIES.push(stored);
  return stored;
}

/** Snapshot sorted from the most recent to the oldest entry. */
export function auditEntriesNewestFirst(): AuditEntryView[] {
  return [...ENTRIES].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

/* ------------------------------------------------------------------------- */
/* Seed                                                                      */
/* ------------------------------------------------------------------------- */

const SUPER = '00000000-0000-4000-8000-000000000001';
const OPS = '00000000-0000-4000-8000-000000000002';
const ANA = '00000000-0000-4000-8000-000000000011';
const CARLOS = '00000000-0000-4000-8000-000000000012';
const JUAN = '00000000-0000-4000-8000-000000000021';
const MARIA = '00000000-0000-4000-8000-000000000022';

/** [accountId, action, result, source, ISO instant] */
type SeedRow = readonly [string | null, string, string, string, string];

const SEED: readonly SeedRow[] = [
  [SUPER, 'SIGN_IN', 'SUCCESS', 'WEB', '2026-06-02T14:30:00.000Z'],
  [OPS, 'SIGN_IN', 'SUCCESS', 'WEB', '2026-05-18T08:05:00.000Z'],
  [ANA, 'ACCOUNT_CREATED', 'SUCCESS', 'API', '2026-03-04T16:20:00.000Z'],
  [ANA, 'ROLE_ASSIGNED', 'SUCCESS', 'WEB', '2026-03-04T16:21:00.000Z'],
  [ANA, 'ACCOUNT_STATUS_CHANGED', 'SUCCESS', 'WEB', '2026-03-05T09:00:00.000Z'],
  [ANA, 'SIGN_IN', 'SUCCESS', 'MOBILE', '2026-06-10T10:12:00.000Z'],
  [ANA, 'PASSWORD_UPDATED', 'SUCCESS', 'MOBILE', '2026-04-02T18:44:00.000Z'],
  [CARLOS, 'ACCOUNT_CREATED', 'SUCCESS', 'API', '2026-06-14T13:05:00.000Z'],
  [CARLOS, 'ROLE_ASSIGNED', 'SUCCESS', 'WEB', '2026-06-14T13:05:30.000Z'],
  [CARLOS, 'PARKING_ADMIN_PROVISIONED', 'SUCCESS', 'WEB', '2026-06-14T13:06:00.000Z'],
  [JUAN, 'ACCOUNT_CREATED', 'SUCCESS', 'MOBILE', '2026-04-21T18:45:00.000Z'],
  [JUAN, 'SIGN_IN', 'SUCCESS', 'MOBILE', '2026-06-01T19:22:00.000Z'],
  [JUAN, 'SIGN_IN', 'FAILURE', 'MOBILE', '2026-05-30T07:10:00.000Z'],
  [MARIA, 'ACCOUNT_CREATED', 'SUCCESS', 'MOBILE', '2026-04-25T12:00:00.000Z'],
  [MARIA, 'SIGN_IN', 'FAILURE', 'MOBILE', '2026-06-04T21:03:00.000Z'],
  [MARIA, 'SIGN_IN', 'FAILURE', 'MOBILE', '2026-06-04T21:04:00.000Z'],
  [MARIA, 'ACCOUNT_STATUS_CHANGED', 'SUCCESS', 'WEB', '2026-06-05T07:30:00.000Z'],
  [null, 'SIGN_IN', 'FAILURE', 'WEB', '2026-06-06T03:12:00.000Z'],
  [null, 'SIGN_IN', 'FAILURE', 'API', '2026-06-07T22:48:00.000Z'],
  [SUPER, 'ACCOUNT_STATUS_CHANGED', 'SUCCESS', 'WEB', '2026-06-05T07:29:00.000Z'],
  [SUPER, 'TOKEN_REFRESH', 'SUCCESS', 'WEB', '2026-06-02T14:45:00.000Z'],
  [OPS, 'TOKEN_REFRESH', 'SUCCESS', 'WEB', '2026-05-18T08:20:00.000Z'],
  [OPS, 'SIGN_OUT', 'SUCCESS', 'WEB', '2026-05-18T09:00:00.000Z'],
];

for (const [accountId, action, result, source, occurredAt] of SEED) {
  recordAudit({ accountId, action, result, source, occurredAt });
}
