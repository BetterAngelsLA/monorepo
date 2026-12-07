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

export type TClientHmisTab =
  | Exclude<ClientViewTabEnum, ClientViewTabEnum.Referrals>
  | ClientHmisTabEnum;

/**
 * The tab bar, in order, with the label each tab shows.
 *
 * `CLIENT_HMIS_TABS` and `CLIENT_HMIS_TAB_LABELS` derive from this, so a tab
 * cannot be rendered without a label or vice versa.
 */
const CLIENT_HMIS_TAB_CONFIG: readonly {
  tab: TClientHmisTab;
  label: string;
}[] = [
  { tab: ClientViewTabEnum.Profile, label: 'Profile' },
  { tab: ClientViewTabEnum.Docs, label: 'Files' },
  { tab: ClientViewTabEnum.Interactions, label: 'Notes' },
  { tab: ClientViewTabEnum.Locations, label: 'Locations' },
  { tab: ClientViewTabEnum.Tasks, label: 'Tasks' },
  { tab: ClientHmisTabEnum.History, label: 'History' },
  { tab: ClientHmisTabEnum.Programs, label: 'Programs' },
];

export const CLIENT_HMIS_TABS: TClientHmisTab[] = CLIENT_HMIS_TAB_CONFIG.map(
  ({ tab }) => tab,
);

export const CLIENT_HMIS_TAB_LABELS = CLIENT_HMIS_TAB_CONFIG.reduce(
  (labels, { tab, label }) => ({ ...labels, [tab]: label }),
  {} as Record<TClientHmisTab, string>,
);

export function isClientHmisTab(value: unknown): value is TClientHmisTab {
  return (
    typeof value === 'string' &&
    (CLIENT_HMIS_TABS as string[]).includes(value)
  );
}
