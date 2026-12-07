import { render } from '@testing-library/react-native';
import type { THmisClientProfile } from '@monorepo/ba-platform/types';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { ClientHmisTabEnum } from '../../clientHmisTab';
import { renderTabComponent } from './renderTabComponent';

vi.mock('../ClientHistoryViewHmis', () => ({
  ClientHistoryViewHmis: ({ hmisClientId }: { hmisClientId: string }) => (
    <Text>history {hmisClientId}</Text>
  ),
}));

vi.mock('../ClientProgramsViewHmis', () => ({
  ClientProgramsViewHmis: ({ hmisClientId }: { hmisClientId: string }) => (
    <Text>programs {hmisClientId}</Text>
  ),
}));

vi.mock('../ClientDocsViewHmis', () => ({ ClientDocsViewHmis: () => null }));
vi.mock('../ClientInteractionsViewHmis', () => ({
  ClientInteractionsViewHmis: () => null,
}));
vi.mock('../ClientLocationsViewHmis', () => ({
  ClientLocationsViewHmis: () => null,
}));
vi.mock('../ClientProfileViewHmis', () => ({
  ClientProfileViewHmis: () => null,
}));
vi.mock('../ClientTasksViewHmis', () => ({ ClientTasksViewHmis: () => null }));

const client = { id: '1', hmisId: '544878F70' } as THmisClientProfile;

describe('renderTabComponent', () => {
  it('renders the Clarity history view for the History tab', async () => {
    const element = renderTabComponent(ClientHmisTabEnum.History, { client });

    const view = await render(<>{element}</>);

    expect(view.getByText('history 544878F70')).toBeTruthy();
  });

  it('renders the Clarity programs view for the Programs tab', async () => {
    const element = renderTabComponent(ClientHmisTabEnum.Programs, { client });

    const view = await render(<>{element}</>);

    expect(view.getByText('programs 544878F70')).toBeTruthy();
  });
});
