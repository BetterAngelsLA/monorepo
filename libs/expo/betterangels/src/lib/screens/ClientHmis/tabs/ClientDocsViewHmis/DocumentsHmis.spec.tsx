import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import DocumentsHmis from './DocumentsHmis';

const mocks = vi.hoisted(() => ({
  sheets: {} as Record<
    number,
    {
      onClose: () => void;
      onDeletingChange?: (deleting: boolean) => void;
    }
  >,
}));

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { View } = await import('react-native');

  return {
    Accordion: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
  };
});

vi.mock('../../../../hmisDirect/hooks', () => ({
  useHmisFileHeadersHmis: () => ({
    headers: {},
    baseUrl: 'https://clarity.test',
  }),
}));

vi.mock('./DocumentItemHmis', async () => {
  const React = await import('react');
  const { Pressable, Text } = await import('react-native');

  return {
    DocumentItemHmis: ({
      file,
      disabled,
      testId,
      onPress,
    }: {
      file: { id: number };
      disabled?: boolean;
      testId?: string;
      onPress: (
        id: number,
        params: {
          label: string;
          createdAt: string;
          fileTypeLabel: string;
        },
      ) => void;
    }) =>
      React.createElement(
        Pressable,
        {
          testID: testId,
          disabled,
          accessibilityState: disabled ? { disabled: true } : undefined,
          onPress: () =>
            onPress(file.id, {
              label: `file-${file.id}`,
              createdAt: '',
              fileTypeLabel: 'file',
            }),
        },
        React.createElement(Text, null, `file-${file.id}`),
      ),
  };
});

vi.mock('./HmisDocumentMenuSheet', async () => {
  const React = await import('react');
  const { Pressable, Text, View } = await import('react-native');

  return {
    HmisDocumentMenuSheet: (props: {
      fileId: number;
      onClose: () => void;
      onDeletingChange?: (deleting: boolean) => void;
    }) => {
      mocks.sheets[props.fileId] = props;

      return React.createElement(
        View,
        null,
        React.createElement(Text, null, `sheet-${props.fileId}`),
        React.createElement(Pressable, {
          accessibilityLabel: `start-delete-${props.fileId}`,
          onPress: () => props.onDeletingChange?.(true),
        }),
        React.createElement(Pressable, {
          accessibilityLabel: `end-delete-${props.fileId}`,
          onPress: () => props.onDeletingChange?.(false),
        }),
        React.createElement(Pressable, {
          accessibilityLabel: `close-sheet-${props.fileId}`,
          onPress: props.onClose,
        }),
      );
    },
  };
});

const files = [
  { id: 1, name: 'one.jpg' },
  { id: 2, name: 'two.jpg' },
] as never;

const renderDocuments = async () =>
  render(
    <DocumentsHmis
      accordionKey="forms"
      title="Forms"
      expanded="forms"
      setExpanded={vi.fn()}
      data={files}
      fileNames={[]}
      clientId="client-1"
      hmisId="hmis-client-1"
    />,
  );

describe('DocumentsHmis HMIS action sheet wiring', () => {
  it('disables the row while its sheet reports a delete', async () => {
    const view = await renderDocuments();

    fireEvent.press(view.getByTestId('hmis-document-1'));
    expect(view.getByText('sheet-1')).toBeTruthy();

    act(() => mocks.sheets[1].onDeletingChange?.(true));
    expect(
      view.getByTestId('hmis-document-1').props.accessibilityState,
    ).toEqual({ disabled: true });

    act(() => mocks.sheets[1].onDeletingChange?.(false));
    expect(
      view.getByTestId('hmis-document-1').props.accessibilityState,
    ).toBeUndefined();
  });

  it('prunes a disabled id once the refreshed list no longer contains it', async () => {
    const view = await renderDocuments();

    fireEvent.press(view.getByTestId('hmis-document-1'));
    act(() => mocks.sheets[1].onDeletingChange?.(true));

    await view.rerender(
      <DocumentsHmis
        accordionKey="forms"
        title="Forms"
        expanded="forms"
        setExpanded={vi.fn()}
        data={[files[1]] as never}
        fileNames={[]}
        clientId="client-1"
        hmisId="hmis-client-1"
      />,
    );
    expect(view.queryByTestId('hmis-document-1')).toBeNull();

    await view.rerender(
      <DocumentsHmis
        accordionKey="forms"
        title="Forms"
        expanded="forms"
        setExpanded={vi.fn()}
        data={files}
        fileNames={[]}
        clientId="client-1"
        hmisId="hmis-client-1"
      />,
    );
    expect(
      view.getByTestId('hmis-document-1').props.accessibilityState,
    ).toBeUndefined();
  });

  it('closes the sheet when a refresh removes the selected file', async () => {
    const view = await renderDocuments();

    fireEvent.press(view.getByTestId('hmis-document-1'));
    expect(view.getByText('sheet-1')).toBeTruthy();

    await view.rerender(
      <DocumentsHmis
        accordionKey="forms"
        title="Forms"
        expanded="forms"
        setExpanded={vi.fn()}
        data={[files[1]] as never}
        fileNames={[]}
        clientId="client-1"
        hmisId="hmis-client-1"
      />,
    );

    expect(view.queryByText('sheet-1')).toBeNull();
  });

  it('keeps the newly selected file open when the previous sheet closes', async () => {
    const view = await renderDocuments();

    fireEvent.press(view.getByTestId('hmis-document-1'));
    const firstSheet = mocks.sheets[1];

    fireEvent.press(view.getByTestId('hmis-document-2'));
    expect(view.getByText('sheet-2')).toBeTruthy();
    expect(view.queryByText('sheet-1')).toBeNull();

    act(() => firstSheet.onClose());
    expect(view.getByText('sheet-2')).toBeTruthy();
  });

  it('applies the old sheet deletion state to its own row, not the new one', async () => {
    const view = await renderDocuments();

    fireEvent.press(view.getByTestId('hmis-document-1'));
    const firstSheet = mocks.sheets[1];

    fireEvent.press(view.getByTestId('hmis-document-2'));
    act(() => firstSheet.onDeletingChange?.(true));

    expect(
      view.getByTestId('hmis-document-1').props.accessibilityState,
    ).toEqual({ disabled: true });
    expect(
      view.getByTestId('hmis-document-2').props.accessibilityState,
    ).toBeUndefined();
  });

  it('does not reopen a deleting row', async () => {
    const view = await renderDocuments();

    fireEvent.press(view.getByTestId('hmis-document-1'));
    act(() => mocks.sheets[1].onDeletingChange?.(true));
    act(() => mocks.sheets[1].onClose());

    fireEvent.press(view.getByTestId('hmis-document-1'));
    expect(view.queryByText('sheet-1')).toBeNull();
  });
});
