import { describe, expect, it } from 'vitest';
import { resolveTaskOrganizations } from './resolveTaskOrganizations';

describe('resolveTaskOrganizations', () => {
  it('keeps the organization selection from the filter', () => {
    expect(resolveTaskOrganizations(['org-2'], 'org-1')).toEqual(['org-2']);
  });

  it('falls back to the active organization when the filter is empty', () => {
    expect(resolveTaskOrganizations(undefined, 'org-1')).toEqual(['org-1']);
    expect(resolveTaskOrganizations([], 'org-1')).toEqual(['org-1']);
  });

  it('does not invent an organization when neither is available', () => {
    expect(resolveTaskOrganizations(undefined, null)).toBeUndefined();
  });
});
