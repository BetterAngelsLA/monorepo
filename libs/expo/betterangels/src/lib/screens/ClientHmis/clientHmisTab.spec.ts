import { ClientViewTabEnum } from '../Client/clientViewTab';
import {
  CLIENT_HMIS_TABS,
  CLIENT_HMIS_TAB_LABELS,
  ClientHmisTabEnum,
  isClientHmisTab,
} from './clientHmisTab';

describe('clientHmisTab', () => {
  it('renders the Clarity history and program tabs alongside the shared tabs', () => {
    // The two views existed only on the retired demo screen once; a route change
    // made them unreachable. This pins them to the screen workers actually open.
    expect(CLIENT_HMIS_TABS).toEqual([
      ClientViewTabEnum.Profile,
      ClientViewTabEnum.Docs,
      ClientViewTabEnum.Interactions,
      ClientViewTabEnum.Locations,
      ClientViewTabEnum.Tasks,
      ClientHmisTabEnum.Programs,
      ClientHmisTabEnum.History,
    ]);
  });

  it('labels the tabs the way the screen shows them', () => {
    expect(CLIENT_HMIS_TAB_LABELS).toMatchObject({
      [ClientViewTabEnum.Docs]: 'Files',
      [ClientViewTabEnum.Interactions]: 'Notes',
      [ClientViewTabEnum.Locations]: 'Locations',
      [ClientHmisTabEnum.History]: 'History',
      [ClientHmisTabEnum.Programs]: 'Programs',
    });
  });

  it('accepts only tabs the screen renders', () => {
    expect(isClientHmisTab('History')).toBe(true);
    expect(isClientHmisTab('Programs')).toBe(true);
    expect(isClientHmisTab('Profile')).toBe(true);
    // A BetterAngels-only tab has no renderer here.
    expect(isClientHmisTab('Referrals')).toBe(false);
    expect(isClientHmisTab('nope')).toBe(false);
    expect(isClientHmisTab(undefined)).toBe(false);
  });
});
