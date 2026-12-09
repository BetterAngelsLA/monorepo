import { render } from '@testing-library/react-native';
import { describe, expect, it, vi } from 'vitest';
import {
  HmisDobQualityEnum,
  HmisSsnQualityEnum,
  HmisVeteranStatusEnum,
} from '../../../../../apollo';
import { PersonalInfoCardHmis } from './PersonalInfoCard';

vi.mock('../../../../../ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');

  return {
    ClientProfileCardContainer: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    ClientProfileCard: ({
      items,
    }: {
      items: { header?: string[]; rows: string[][] }[];
    }) =>
      React.createElement(
        Text,
        { testID: 'card' },
        items
          .map((item) => `${item.header?.[0] ?? ''}:${item.rows[0]?.[0] ?? ''}`)
          .join('|'),
      ),
  };
});

describe('PersonalInfoCardHmis', () => {
  it('renders age, SSN, and SSN quality with DOB and veteran status', async () => {
    const view = await render(
      <PersonalInfoCardHmis
        client={
          {
            birthDate: '2001-01-01',
            age: 24,
            dobQuality: HmisDobQualityEnum.Full,
            ssn: '***-**-****',
            ssnQuality: HmisSsnQualityEnum.Full,
            veteran: HmisVeteranStatusEnum.Yes,
          } as never
        }
      />,
    );

    const text = view.getByTestId('card').props.children;
    expect(text).toContain('Date of Birth:01/01/2001');
    expect(text).toContain('Quality of DOB:Full DOB reported');
    expect(text).toContain('Age:24');
    expect(text).toContain('Social Security Number:***-**-****');
    expect(text).toContain('Quality of SSN:Full SSN reported');
    expect(text).toContain('Veteran Status:Yes');
  });

  it('renders the empty value when SSN is absent', async () => {
    const view = await render(
      <PersonalInfoCardHmis
        client={{ ssn: null, ssnQuality: null } as never}
      />,
    );

    const text = view.getByTestId('card').props.children;
    expect(text).toContain('Social Security Number:');
    expect(text).not.toContain('***');
  });
});
