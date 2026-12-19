import { describe, expect, it } from 'vitest';
import { formatBytes, formatNumber, hasWorkspaceRole } from './format';

describe('format utilities', () => {
  it('formats integer and decimal numbers', () => {
    expect(formatNumber(154)).toBe('154');
    expect(formatNumber(33418.5)).toContain('33,418');
  });

  it('formats bytes into readable units', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
  });

  it('applies workspace role hierarchy', () => {
    expect(hasWorkspaceRole('OWNER', 'EDITOR')).toBe(true);
    expect(hasWorkspaceRole('VIEWER', 'EDITOR')).toBe(false);
  });
});
