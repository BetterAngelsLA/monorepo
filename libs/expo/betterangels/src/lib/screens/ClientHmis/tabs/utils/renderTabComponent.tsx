import type { ReactElement } from 'react';
import { THmisClientProfile } from '../../../../apollo';
import { ClientProfileSectionEnum } from '../../../../screenRouting';
import { ClientHmisTabEnum, TClientHmisTab } from '../../clientHmisTab';
import { ClientViewTabEnum } from '../../../Client/clientViewTab';
import { ClientHistoryViewHmis } from '../../../../hmisDirect/HmisClient/tabs/ClientHistoryViewHmis';
import { ClientProgramsViewHmis } from '../../../../hmisDirect/HmisClient/tabs/ClientProgramsViewHmis';
import { ClientDocsViewHmis } from '../ClientDocsViewHmis';
import { ClientInteractionsViewHmis } from '../ClientInteractionsViewHmis';
import { ClientLocationsViewHmis } from '../ClientLocationsViewHmis';
import { ClientProfileViewHmis } from '../ClientProfileViewHmis';
import { ClientTasksViewHmis } from '../ClientTasksViewHmis';

type RenderArgs = {
  client?: THmisClientProfile;
  openCard?: ClientProfileSectionEnum | null;
};

const tabRendererMap: Partial<
  Record<TClientHmisTab, (args: RenderArgs) => ReactElement | null>
> = {
  [ClientViewTabEnum.Profile]: ({ client, openCard }) => (
    <ClientProfileViewHmis client={client} openCard={openCard} />
  ),
  [ClientViewTabEnum.Docs]: ({ client }) => (
    <ClientDocsViewHmis client={client} />
  ),
  [ClientViewTabEnum.Interactions]: ({ client }) => (
    <ClientInteractionsViewHmis client={client} />
  ),
  [ClientViewTabEnum.Locations]: ({ client }) => (
    <ClientLocationsViewHmis clientHmisId={client?.hmisId ?? undefined} />
  ),
  [ClientViewTabEnum.Tasks]: ({ client }) => (
    <ClientTasksViewHmis client={client} />
  ),
  [ClientHmisTabEnum.History]: ({ client }) => (
    <ClientHistoryViewHmis hmisClientId={client?.hmisId ?? ''} />
  ),
  [ClientHmisTabEnum.Programs]: ({ client }) => (
    <ClientProgramsViewHmis hmisClientId={client?.hmisId ?? ''} />
  ),
};

export function renderTabComponent(
  tabKey: TClientHmisTab,
  args: RenderArgs,
): ReactElement | null {
  const Component = tabRendererMap[tabKey];

  if (!Component) {
    return null;
  }

  return Component(args);
}
