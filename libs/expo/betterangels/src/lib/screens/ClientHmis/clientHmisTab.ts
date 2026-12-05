import { ClientViewTabEnum } from '../Client/clientViewTab';

/**
 * Tabs that exist only on the Clarity-backed client screen.
 *
 * They are not in `ClientViewTabEnum`: that enum drives the BetterAngels client
 * screen, whose tab map is exhaustive, and the two data sources here (Clarity
 * history and program enrollments) have no BetterAngels equivalent.
 */
export enum ClientHmisTabEnum {
  History = 'History',
  Programs = 'Programs',
}

export type TClientHmisTab = ClientViewTabEnum | ClientHmisTabEnum;

/** Order is what the tab bar renders. */
export const CLIENT_HMIS_TABS: TClientHmisTab[] = [
  ClientViewTabEnum.Profile,
  ClientViewTabEnum.Docs,
  ClientViewTabEnum.Interactions,
  ClientViewTabEnum.Locations,
  ClientViewTabEnum.Tasks,
  ClientHmisTabEnum.History,
  ClientHmisTabEnum.Programs,
];

export const CLIENT_HMIS_TAB_LABELS: Record<TClientHmisTab, string> = {
  [ClientViewTabEnum.Profile]: 'Profile',
  [ClientViewTabEnum.Docs]: 'Files',
  [ClientViewTabEnum.Interactions]: 'Notes',
  [ClientViewTabEnum.Locations]: 'Locations',
  [ClientViewTabEnum.Tasks]: 'Tasks',
  [ClientHmisTabEnum.History]: 'History',
  [ClientHmisTabEnum.Programs]: 'Programs',
  // Not rendered here; the record stays exhaustive over the shared enum.
  [ClientViewTabEnum.Referrals]: 'Referrals',
};

export function isClientHmisTab(value: unknown): value is TClientHmisTab {
  return (
    typeof value === 'string' &&
    (Object.values(CLIENT_HMIS_TABS) as string[]).includes(value)
  );
}
