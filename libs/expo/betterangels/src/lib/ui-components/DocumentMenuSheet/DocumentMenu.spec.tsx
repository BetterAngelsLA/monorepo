import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DocumentMenu } from './DocumentMenu';

vi.mock('@monorepo/expo/shared/icons', () => ({
  DeleteIcon: () => null,
  DownloadIcon: () => null,
  ViewIcon: () => null,
  WFEdit: () => null,
}));

vi.mock('../MainModal', async () => {
  const React = await import('react');
  const { Pressable, Text } = await import('react-native');

  return {
    MainModalActionBtn: ({
      title,
      testId,
      onPress,
    }: {
      title: string;
      testId?: string;
      onPress: () => void;
    }) =>
      React.createElement(
        Pressable,
        { testID: testId, onPress },
        React.createElement(Text, null, title),
      ),
  };
});

describe('DocumentMenu', () => {
  it('renders every action only when its callback is supplied', async () => {
    const onView = vi.fn();
    const onEdit = vi.fn();
    const onDownload = vi.fn();
    const onDelete = vi.fn();
    const view = await render(
      <DocumentMenu
        fileTypeLabel="image"
        onView={onView}
        onEdit={onEdit}
        onDownload={onDownload}
        onDelete={onDelete}
      />,
    );

    fireEvent.press(view.getByTestId('view-file-btn'));
    fireEvent.press(view.getByTestId('edit-file-btn'));
    fireEvent.press(view.getByTestId('download-file-btn'));
    fireEvent.press(view.getByTestId('delete-file-btn'));

    expect(onView).toHaveBeenCalledOnce();
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onDownload).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('omits optional actions that the caller does not support', async () => {
    const view = await render(
      <DocumentMenu fileTypeLabel="image" onView={vi.fn()} />,
    );

    expect(view.getByTestId('view-file-btn')).toBeTruthy();
    expect(view.queryByTestId('edit-file-btn')).toBeNull();
    expect(view.queryByTestId('download-file-btn')).toBeNull();
    expect(view.queryByTestId('delete-file-btn')).toBeNull();
  });

  it('keeps delete hidden when only view is supported', async () => {
    const view = await render(
      <DocumentMenu fileTypeLabel="file" onView={vi.fn()} onEdit={vi.fn()} />,
    );

    expect(view.getByTestId('edit-file-btn')).toBeTruthy();
    expect(view.queryByTestId('delete-file-btn')).toBeNull();
  });
});
