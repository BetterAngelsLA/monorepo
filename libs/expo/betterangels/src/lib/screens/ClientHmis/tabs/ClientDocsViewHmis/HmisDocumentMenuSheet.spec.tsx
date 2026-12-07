import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HmisDocumentMenuSheet } from './HmisDocumentMenuSheet';

const mocks = vi.hoisted(() => ({
  deleteClientFile: vi.fn(),
  invalidateQueries: vi.fn(),
  showSnackbar: vi.fn(),
  forceSignOut: vi.fn(),
  onClose: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text, Pressable } = await import('react-native');

  return {
    BottomSheetModalControlled: ({
      isOpen,
      children,
    }: {
      isOpen: boolean;
      children: React.ReactNode;
    }) => (isOpen ? React.createElement(React.Fragment, null, children) : null),
    DeleteModal: ({
      isVisible,
      onDelete,
      onCancel,
    }: {
      isVisible: boolean;
      onDelete: () => void;
      onCancel: () => void;
    }) =>
      isVisible
        ? React.createElement(
            React.Fragment,
            null,
            React.createElement(
              Pressable,
              {
                accessibilityLabel: 'confirm delete',
                onPress: onDelete,
              },
              React.createElement(Text, null, 'confirm'),
            ),
            React.createElement(
              Pressable,
              { accessibilityLabel: 'cancel delete', onPress: onCancel },
              React.createElement(Text, null, 'cancel'),
            ),
          )
        : null,
  };
});

vi.mock('../../../../ui-components/DocumentMenuSheet/DocumentMenu', async () => {
  const React = await import('react');
  const { Text, Pressable } = await import('react-native');

  return {
    DocumentMenu: ({
      onDelete,
      onView,
    }: {
      onDelete: () => void;
      onView: () => void;
    }) =>
      React.createElement(
        React.Fragment,
        null,
        React.createElement(
          Pressable,
          { accessibilityLabel: 'delete image', onPress: onDelete },
          React.createElement(Text, null, 'delete'),
        ),
        React.createElement(
          Pressable,
          { accessibilityLabel: 'view image', onPress: onView },
          React.createElement(Text, null, 'view'),
        ),
      ),
  };
});

vi.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mocks.navigate }),
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));

vi.mock('../../../../hooks', () => ({
  CLIENT_FILES_QUERY_KEY: ['hmis', 'clientFiles'],
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('../../../../hmisDirect/api', () => ({
  isAuthErrorHmisDirect: (error: { status?: number }) => error?.status === 401,
}));

vi.mock('../../../../hmisDirect/hooks', () => ({
  useHmisApiClient: () => ({
    apiClient: { deleteClientFile: mocks.deleteClientFile },
  }),
  useHmisSignOut: () => mocks.forceSignOut,
}));

const renderSheet = async () =>
  render(
    <HmisDocumentMenuSheet
      fileId={9}
      fileTypeLabel="image"
      hmisId="544878F70"
      label="Photo ID Card"
      createdAt="2026-12-06T00:00:00Z"
      onClose={mocks.onClose}
    />,
  );

describe('HmisDocumentMenuSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteClientFile.mockResolvedValue({ data: {}, debugInfo: {} });
  });

  it('deletes through the confirmation and refreshes the list', async () => {
    const view = await renderSheet();

    fireEvent.press(view.getByLabelText('delete image'));
    await waitFor(() => view.getByLabelText('confirm delete'));
    fireEvent.press(view.getByLabelText('confirm delete'));

    await waitFor(() =>
      expect(mocks.deleteClientFile).toHaveBeenCalledWith('544878F70', 9),
    );
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['hmis', 'clientFiles'],
    });
    expect(mocks.showSnackbar).toHaveBeenCalledWith({
      message: 'Document deleted.',
      type: 'success',
    });
    expect(mocks.onClose).toHaveBeenCalled();
  });

  it('navigates to the file view with the sheet params', async () => {
    const view = await renderSheet();

    fireEvent.press(view.getByLabelText('view image'));

    expect(mocks.navigate).toHaveBeenCalledWith({
      pathname: '/hmis-file/9',
      params: {
        label: 'Photo ID Card',
        createdAt: '2026-12-06T00:00:00Z',
        clientId: undefined,
      },
    });
  });

  it('returns to the menu when the confirmation is cancelled', async () => {
    const view = await renderSheet();

    fireEvent.press(view.getByLabelText('delete image'));
    await waitFor(() => view.getByLabelText('cancel delete'));
    fireEvent.press(view.getByLabelText('cancel delete'));

    await waitFor(() => view.getByLabelText('delete image'));
    expect(mocks.deleteClientFile).not.toHaveBeenCalled();
  });

  it('closes without a false failure when there is no client id', async () => {
    const view = await render(
      <HmisDocumentMenuSheet
        fileId={9}
        fileTypeLabel="image"
        label="Photo ID Card"
        createdAt="2026-12-06T00:00:00Z"
        onClose={mocks.onClose}
      />,
    );

    fireEvent.press(view.getByLabelText('delete image'));
    await waitFor(() => view.getByLabelText('confirm delete'));
    fireEvent.press(view.getByLabelText('confirm delete'));

    await waitFor(() => expect(mocks.onClose).toHaveBeenCalled());
    expect(mocks.showSnackbar).not.toHaveBeenCalled();
    expect(mocks.deleteClientFile).not.toHaveBeenCalled();
  });

  it('reports a non-auth delete failure without invalidating', async () => {
    mocks.deleteClientFile.mockRejectedValue(new Error('boom'));
    const view = await renderSheet();

    fireEvent.press(view.getByLabelText('delete image'));
    await waitFor(() => view.getByLabelText('confirm delete'));
    fireEvent.press(view.getByLabelText('confirm delete'));

    await waitFor(() =>
      expect(mocks.showSnackbar).toHaveBeenCalledWith({
        message: 'Sorry, this document could not be deleted.',
        type: 'error',
      }),
    );
    expect(mocks.invalidateQueries).not.toHaveBeenCalled();
    expect(mocks.onClose).toHaveBeenCalled();
  });

  it('signs out when the session dies instead of saying the delete failed', async () => {
    mocks.deleteClientFile.mockRejectedValue(
      Object.assign(new Error('unauthorized'), { status: 401 }),
    );
    const view = await renderSheet();

    fireEvent.press(view.getByLabelText('delete image'));
    await waitFor(() => view.getByLabelText('confirm delete'));
    fireEvent.press(view.getByLabelText('confirm delete'));

    await waitFor(() => expect(mocks.forceSignOut).toHaveBeenCalled());
    expect(mocks.showSnackbar).not.toHaveBeenCalled();
  });
});
