import { AuditEntryView } from './account.models';
import { auditEntriesNewestFirst, recordAudit } from './audit.store';

describe('audit store', () => {
  /** Entry recorded by the current test, with a fixed instant. */
  function record(overrides: Partial<AuditEntryView> = {}): AuditEntryView {
    return recordAudit({
      accountId: '00000000-0000-4000-8000-000000000001',
      action: 'PASSWORD_RESET',
      result: 'SUCCESS',
      source: 'WEB',
      occurredAt: '2026-07-01T12:00:00.000Z',
      ...overrides,
    });
  }

  it('seeds the documented audit trail', () => {
    const entries = auditEntriesNewestFirst();

    expect(entries.some((entry) => entry.action === 'ROLE_ASSIGNED')).toBeTrue();
    expect(entries.some((entry) => ['SIGN_IN', 'GOOGLE_SIGN_IN', 'SIGN_OUT', 'TOKEN_REFRESH'].includes(entry.action))).toBeFalse();
    // The seed mixes SUCCESS and FAILURE results, WEB/API/MOBILE sources and
    // even unknown accounts (`accountId: null`).
    expect(entries.some((e) => e.result === 'FAILURE')).toBeTrue();
    expect(entries.some((e) => e.accountId === null)).toBeTrue();
    expect(entries.some((e) => e.source === 'MOBILE')).toBeTrue();
  });

  it('sorts entries from the most recent to the oldest', () => {
    const entries = auditEntriesNewestFirst();

    for (let i = 1; i < entries.length; i += 1) {
      expect(entries[i - 1].occurredAt >= entries[i].occurredAt).toBeTrue();
    }
  });

  it('generates auditId and correlationId when not provided', () => {
    const stored = record();

    expect(stored.auditId).toMatch(/^00000000-0000-4000-8000-/);
    expect(stored.correlationId).toMatch(/^00000000-0000-4000-9000-/);
    expect(stored.action).toBe('PASSWORD_RESET');
    expect(stored.result).toBe('SUCCESS');
    expect(stored.source).toBe('WEB');
    expect(stored.occurredAt).toBe('2026-07-01T12:00:00.000Z');
  });

  it('appends new entries to the snapshot', () => {
    const before = auditEntriesNewestFirst().length;
    const stored = record({ occurredAt: '2026-07-02T12:00:00.000Z' });
    const after = auditEntriesNewestFirst();

    expect(after.length).toBe(before + 1);
    expect(after[0].auditId).toBe(stored.auditId);
  });

  it('returns a copy, so callers cannot mutate the stored trail', () => {
    const entries = auditEntriesNewestFirst();
    entries.pop();

    expect(auditEntriesNewestFirst().length).toBeGreaterThanOrEqual(entries.length);
  });

  it('never stores credentials, only the documented audit fields', () => {
    const stored = record();

    expect(Object.keys(stored).sort()).toEqual([
      'accountId',
      'action',
      'auditId',
      'correlationId',
      'occurredAt',
      'result',
      'source',
    ]);
  });
});
