import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import TextButton from '../TextButton';
import { FormButtons } from './FormButtons';

describe('FormButtons', () => {
  it('renders the default cancel button', async () => {
    const onLeftBtnClick = vi.fn();
    const { getByText } = await render(
      <FormButtons onSubmit={vi.fn()} onLeftBtnClick={onLeftBtnClick} />,
    );

    fireEvent.press(getByText('Cancel'));

    expect(onLeftBtnClick).toHaveBeenCalled();
  });

  it('passes disabled through to a caller-supplied cancel', async () => {
    const CustomCancel = ({ disabled }: { disabled?: boolean }) => (
      <Text>{disabled ? 'cancel disabled' : 'cancel enabled'}</Text>
    );
    const { getByText } = await render(
      <FormButtons onSubmit={vi.fn()} disabled cancel={<CustomCancel />} />,
    );

    expect(getByText('cancel disabled')).toBeTruthy();
  });

  it('lets the caller replace cancel with a discard control', async () => {
    const onDiscard = vi.fn();
    const { getByText, queryByText } = await render(
      <FormButtons
        onSubmit={vi.fn()}
        cancel={
          <TextButton title="Discard changes" onPress={onDiscard} />
        }
      />,
    );

    expect(queryByText('Cancel')).toBeNull();
    fireEvent.press(getByText('Discard changes'));

    expect(onDiscard).toHaveBeenCalled();
  });
});
