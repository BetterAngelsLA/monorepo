import { render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { NoteHmisLoadState } from './NoteHmisLoadState';

// The session-expiry predicate has its own tests; this spec is about the order
// the branches are tried in, so the predicate is a marker.
vi.mock('../../hmisDirect/api', () => ({
  isAuthErrorHmisDirect: (error: unknown) =>
    (error as { name?: string } | null)?.name === 'HmisSessionExpired',
}));

// The load state is a decision, not a layout: replace the containers with
// named stubs so each branch can be asserted without the native UI stack.
vi.mock('@monorepo/expo/shared/ui-components', () => ({
  LoadingView: () => <View testID="loading" />,
  TextBold: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
  TextButton: () => <View testID="text-button" />,
  TextRegular: ({ children }: { children: React.ReactNode }) => (
    <Text>{children}</Text>
  ),
}));

vi.mock('../../ui-components', () => ({
  MainScrollContainer: ({ children }: { children: React.ReactNode }) => (
    <View>{children}</View>
  ),
}));

const authError = () => {
  const error = new Error('Unauthorized - please log in again.');

  error.name = 'HmisSessionExpired';

  return error;
};

// @testing-library/react-native v14 renders asynchronously.
const renderState = (overrides: {
  error?: unknown;
  isLoading?: boolean;
  hasNote?: boolean;
  attachmentError?: boolean;
} = {}) =>
  render(
    <NoteHmisLoadState
      error={overrides.error ?? null}
      isLoading={overrides.isLoading ?? false}
      hasNote={overrides.hasNote ?? true}
      attachmentError={overrides.attachmentError}
      onRelink={() => undefined}
      onRetry={() => undefined}
    />,
  );

describe('NoteHmisLoadState', () => {
  it('renders nothing once the note is there', async () => {
    await renderState({ hasNote: true });

    expect(screen.toJSON()).toBeNull();
  });

  it('puts an expired session ahead of loading', async () => {
    await renderState({
      error: authError(),
      isLoading: true,
      hasNote: false,
    });

    expect(screen.getByText('Your HMIS session has expired.')).toBeTruthy();
    expect(screen.queryByTestId('loading')).toBeNull();
  });

  it('puts an expired session ahead of a note it already has', async () => {
    await renderState({
      error: authError(),
      hasNote: true,
    });

    expect(screen.getByText('Your HMIS session has expired.')).toBeTruthy();
    expect(screen.queryByText('We could not load this note.')).toBeNull();
  });

  it('shows the spinner while the note loads', async () => {
    await renderState({ isLoading: true, hasNote: false });

    expect(screen.getByTestId('loading')).toBeTruthy();
  });

  it('offers a retry when the load failed', async () => {
    await renderState({
      error: new Error('socket hang up'),
      hasNote: false,
    });

    expect(screen.getByText('We could not load this note.')).toBeTruthy();
    expect(screen.getByTestId('text-button')).toBeTruthy();
  });

  it('does not claim a loaded note was deleted when its attachments fail', async () => {
    await renderState({
      error: new Error('linkages failed'),
      hasNote: true,
      attachmentError: true,
    });

    expect(
      screen.getByText("We could not load this note's saved details."),
    ).toBeTruthy();
    expect(screen.queryByText('We could not load this note.')).toBeNull();
  });

  it('treats a note that is gone as a failed load', async () => {
    // Deleted in Clarity between the list and the tap: no error, no note.
    await renderState({ hasNote: false });

    expect(screen.getByText('We could not load this note.')).toBeTruthy();
  });
});
