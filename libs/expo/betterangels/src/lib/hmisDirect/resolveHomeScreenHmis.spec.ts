import { resolveHomeScreenHmis } from './resolveHomeScreenHmis';

describe('resolveHomeScreenHmis', () => {
  it('sends an HMIS session to the Clarity client search', () => {
    // No feature flag in front of this: the local client table holds links
    // only, so it cannot answer a search.
    expect(
      resolveHomeScreenHmis({ hasCreateInteraction: false, isHmisUser: true })
    ).toBe('hmisClients');
  });

  it('sends a BetterAngels session to the local client list', () => {
    expect(
      resolveHomeScreenHmis({ hasCreateInteraction: false, isHmisUser: false })
    ).toBe('clients');
  });

  it('opens the Clarity-backed picker for an HMIS session adding a note', () => {
    // The picker has to win over the search screen, so this branch comes first.
    expect(
      resolveHomeScreenHmis({ hasCreateInteraction: true, isHmisUser: true })
    ).toBe('hmisNoteClientPicker');
  });

  it('keeps the BetterAngels interaction flow for a BetterAngels session', () => {
    expect(
      resolveHomeScreenHmis({ hasCreateInteraction: true, isHmisUser: false })
    ).toBe('interactionFlow');
  });
});
