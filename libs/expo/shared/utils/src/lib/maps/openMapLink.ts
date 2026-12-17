import { Linking } from 'react-native';

type TMapProvider = 'apple' | 'google';
type TTravelType = 'drive' | 'walk' | 'public_transport';

interface IOpenMapLinkOptions {
  provider: TMapProvider;
  query?: string;
  /** Latitude and longitude, e.g. `"34.048655,-118.258815"`. */
  end?: string;
  travelType?: TTravelType;
}

const TRAVEL_MODES: Record<TTravelType, string> = {
  drive: 'driving',
  walk: 'walking',
  public_transport: 'transit',
};

const APPLE_TRAVEL_FLAGS: Record<TTravelType, string> = {
  drive: 'd',
  walk: 'w',
  public_transport: 'r',
};

/**
 * Opens Apple Maps or Google Maps with an address search or directions link.
 *
 * Kept tiny on purpose: the app only opens a destination, so it doesn't need a
 * maps-link dependency (and the query-string/decode-uri chain behind one).
 */
export function openMapLink({
  provider,
  query,
  end,
  travelType = 'drive',
}: IOpenMapLinkOptions): void {
  const params = new URLSearchParams();

  if (provider === 'apple') {
    if (end) params.set('daddr', end);
    if (query) params.set('q', query);
    params.set('dirflg', APPLE_TRAVEL_FLAGS[travelType]);
    void Linking.openURL(`https://maps.apple.com/?${params.toString()}`).catch(
      console.error,
    );
    return;
  }

  params.set('api', '1');
  if (end) params.set('destination', end);
  if (query) params.set('query', query);
  params.set('travelmode', TRAVEL_MODES[travelType]);

  const path = end ? 'dir' : 'search';
  void Linking.openURL(
    `https://www.google.com/maps/${path}/?${params.toString()}`,
  ).catch(console.error);
}
