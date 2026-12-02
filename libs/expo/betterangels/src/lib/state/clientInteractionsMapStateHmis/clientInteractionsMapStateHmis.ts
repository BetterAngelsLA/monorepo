import { atom } from 'jotai';
import { Region } from 'react-native-maps';
import { InteractionMapPointsHmisQuery } from '../../hooks/interactions/__generated__/interactionMapPointsHmis.generated';

export type TClientInteractionsMapStateHmis = {
  clientProfileId?: string | null;
  region: Region | null;
  selectedInteractions: InteractionMapPointsHmisQuery['hmisNotes']['results'];
};

export const nullStateHmis: TClientInteractionsMapStateHmis = {
  clientProfileId: undefined,
  region: null,
  selectedInteractions: [],
};

export const clientInteractionsMapStateHmis =
  atom<TClientInteractionsMapStateHmis>(nullStateHmis);
