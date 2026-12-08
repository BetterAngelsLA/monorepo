import { fireEvent, render, waitFor } from '@testing-library/react-native';
import TextButton from '../TextButton';
import DiscardModal from './index';

vi.mock('expo-file-system/legacy', () => ({}));

const renderDiscard = (props: {
  when?: boolean;
  disabled?: boolean;
  onDiscard: () => void;
}) => {
  const { onDiscard, ...rest } = props;

  return render(
    <DiscardModal
      title="Discard changes?"
      body="Any unsaved changes will be lost."
      onDiscard={onDiscard}
      button={<TextButton title="Cancel" />}
      {...rest}
    />,
  );
};

describe('DiscardModal', () => {
  it('asks before discarding, then confirms', async () => {
    const onDiscard = vi.fn();
    const view = await renderDiscard({ onDiscard });

    fireEvent.press(view.getByText('Cancel'));
    await waitFor(() => view.getByText('Keep Editing'));
    fireEvent.press(view.getByText('Discard'));

    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it('keeps editing when the user dismisses the prompt', async () => {
    const onDiscard = vi.fn();
    const view = await renderDiscard({ onDiscard });

    fireEvent.press(view.getByText('Cancel'));
    await waitFor(() => view.getByText('Keep Editing'));
    fireEvent.press(view.getByText('Keep Editing'));

    await waitFor(() => expect(view.queryByText('Keep Editing')).toBeNull());
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it('discards immediately when there is nothing to confirm', async () => {
    const onDiscard = vi.fn();
    const view = await renderDiscard({ onDiscard, when: false });

    fireEvent.press(view.getByText('Cancel'));

    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(view.queryByText('Keep Editing')).toBeNull();
  });

  it('keeps an open prompt when the form becomes clean', async () => {
    const onDiscard = vi.fn();
    const view = await renderDiscard({ onDiscard });

    fireEvent.press(view.getByText('Cancel'));
    await waitFor(() => view.getByText('Keep Editing'));

    await view.rerender(
      <DiscardModal
        title="Discard changes?"
        body="Any unsaved changes will be lost."
        onDiscard={onDiscard}
        button={<TextButton title="Cancel" />}
        when={false}
      />,
    );

    expect(view.getByText('Keep Editing')).toBeTruthy();
  });

  it('does nothing while the trigger is disabled', async () => {
    const onDiscard = vi.fn();
    const view = await renderDiscard({
      onDiscard,
      disabled: true,
      when: true,
    });

    fireEvent.press(view.getByText('Cancel'));

    expect(onDiscard).not.toHaveBeenCalled();
    expect(view.queryByText('Keep Editing')).toBeNull();
  });

  it('can be driven by an external visibility owner', async () => {
    const onDiscard = vi.fn();
    const onClose = vi.fn();
    const view = await render(
      <DiscardModal
        title="Discard interaction?"
        body="All data in this interaction will be lost."
        visible
        onClose={onClose}
        onDiscard={onDiscard}
      />,
    );

    fireEvent.press(view.getByText('Discard'));

    expect(onDiscard).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('still runs a trigger handler on the immediate-discard path', async () => {
    const onDiscard = vi.fn();
    const onPress = vi.fn();
    const view = await render(
      <DiscardModal
        title="Discard changes?"
        body="Any unsaved changes will be lost."
        onDiscard={onDiscard}
        when={false}
        button={<TextButton title="Cancel" onPress={onPress} />}
      />,
    );

    fireEvent.press(view.getByText('Cancel'));

    expect(onPress).toHaveBeenCalled();
    expect(onDiscard).toHaveBeenCalled();
  });
});
