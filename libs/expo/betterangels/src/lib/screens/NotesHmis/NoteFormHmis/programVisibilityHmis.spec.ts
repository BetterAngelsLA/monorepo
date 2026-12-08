import { shouldHideProgramHmis } from './programVisibilityHmis';

const base = {
  programsLoading: false,
  programsError: null,
  totalPrograms: 0,
  refClientProgramValue: '',
};

describe('shouldHideProgramHmis', () => {
  it('hides only a successful empty enrollment read', () => {
    expect(shouldHideProgramHmis(base)).toBe(true);
  });

  it('keeps the card visible while loading', () => {
    expect(shouldHideProgramHmis({ ...base, programsLoading: true })).toBe(
      false,
    );
  });

  it('keeps the card visible when the read failed', () => {
    expect(
      shouldHideProgramHmis({ ...base, programsError: new Error('offline') }),
    ).toBe(false);
  });

  it('keeps the card visible when there are programs', () => {
    expect(shouldHideProgramHmis({ ...base, totalPrograms: 2 })).toBe(false);
  });

  it('keeps an existing edit value visible', () => {
    expect(
      shouldHideProgramHmis({ ...base, refClientProgramValue: '12' }),
    ).toBe(false);
  });
});
