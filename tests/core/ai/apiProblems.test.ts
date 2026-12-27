import { describe, expect, it } from 'vitest';
import { problemKind, problemText } from '../../../src/core/ai/apiProblems';

describe('problems with Claude', () => {
  it('tells problems apart by status, type and code', () => {
    expect(problemKind({ offline: true })).toBe('offline');
    expect(problemKind({ status: 401, type: 'authentication_error' })).toBe('key');
    expect(problemKind({ status: 402, type: 'billing_error' })).toBe('credit');
    expect(problemKind({ status: 403 })).toBe('forbidden');
    expect(problemKind({ status: 429, type: 'rate_limit_error', code: 'enforced_spend_limit_reached' })).toBe('spendLimit');
    expect(problemKind({ status: 429, type: 'rate_limit_error' })).toBe('tooMany');
    expect(problemKind({ status: 529, type: 'overloaded_error' })).toBe('busy');
    expect(problemKind({ status: 404, type: 'not_found_error' })).toBe('model');
    expect(problemKind({ status: 500, type: 'api_error' })).toBe('other');
  });
  it('says each in plain words', () => {
    expect(problemText({ status: 402 })).toMatch(/no credit left/);
    expect(problemText({ status: 401 })).toMatch(/does not accept this key/);
  });
});
