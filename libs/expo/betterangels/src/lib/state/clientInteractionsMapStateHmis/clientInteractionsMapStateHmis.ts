import { atom } from 'jotai';
import { Region } from 'react-native-maps';

/**
 * One located note, as the map keeps it.
 *
 * The note is Clarity's; this is our location row joined with the note's date,
 * so it carries no note content.
 */
export type THmisMapInteraction = {
  id: string;
  date: string | null;
  location: {
    point: [number, number];
    address?: { street?: string | null } | null;
  } | null;
};

export type TClientInteractionsMapStateHmis = {
  clientHmisId?: string | null;
  region: Region | null;
  selectedInteractions: THmisMapInteraction[];
};

export const nullStateHmis: TClientInteractionsMapStateHmis = {
  clientHmisId: undefined,
  region: null,
  selectedInteractions: [],
};

export const clientInteractionsMapStateHmis =
  atom<TClientInteractionsMapStateHmis>(nullStateHmis);
