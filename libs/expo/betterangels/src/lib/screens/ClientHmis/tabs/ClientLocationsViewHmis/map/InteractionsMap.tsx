import { Spacings } from '@monorepo/expo/shared/static';
import {
  IMapClusterManager,
  LoadingView,
  LocationMarker,
  MapClusterMarker,
  MapClusters,
  MapViewport,
  TClusterPoint,
  TMapView,
  panMap,
  regionDeltaMap,
  useClusters,
} from '@monorepo/expo/shared/ui-components';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Region } from 'react-native-maps';
import { useSnackbar } from '../../../../../hooks';
import { useClientInteractionsMapStateHmis } from '../../../../../state';
import { EmptyState } from '../EmptyState';
import { LocationsDatesIncompleteNotice } from './LocationsDatesIncompleteNotice';
import { LocationsTruncatedNotice } from './LocationsTruncatedNotice';
import { useInteractionPointFeatures } from './hooks/useInteractionPointFeatures';
import { useInteractionsMapRegion } from './hooks/useInteractionsMapRegion';
import { TClusterInteraction } from './types';

const interactionsClusterOptions: IMapClusterManager = {
  radius: 50,
  edgePadding: [
    { max: 4, padding: { top: 80, bottom: 80, left: 100, right: 100 } },
    {
      max: Infinity,
      padding: { top: 50, bottom: 50, left: 50, right: 50 },
    },
  ],
  map: (feature) => ({
    mostRecent: feature['mostRecent'],
  }),
  reduce: (acc, props) => {
    acc['mostRecent'] = acc['mostRecent'] || props['mostRecent'];
  },
};

type TProps = {
  clientHmisId: string;
};

export function InteractionsMap(props: TProps) {
  const { clientHmisId } = props;

  const mapRef = useRef<TMapView | null>(null);
  const { showSnackbar } = useSnackbar();
  const [_mapState, setMapState] = useClientInteractionsMapStateHmis();

  // 1. Pull data
  const {
    pointFeatures,
    loading,
    error,
    interactions,
    truncated,
    datesIncomplete,
  } = useInteractionPointFeatures(clientHmisId);

  // 2. Derive clusters
  const {
    clusters,
    updateClustersForRegion,
    zoomToCluster,
    canExpandFurther,
    getClusterLeaves,
  } = useClusters<TClusterInteraction>({
    pointFeatures,
    opts: interactionsClusterOptions,
  });

  const mapRegion = useInteractionsMapRegion({
    interaction: interactions?.[0],
    delta: regionDeltaMap.M,
  });

  function onRegionChangeComplete(region: Region) {
    updateClustersForRegion(region);

    setMapState((prev) => ({ ...prev, region }));
  }

  const renderClusterIconFn = useMemo(
    () => (cluster: TClusterPoint) => (
      <MapClusterMarker
        label={cluster.properties['mostRecent'] ? 'Last Seen' : undefined}
        itemCount={cluster.properties.point_count}
      />
    ),

    [],
  );

  const renderPointWithLabel = useCallback(
    (point: { properties: { mostRecent: boolean } }) => (
      <LocationMarker
        label={point.properties.mostRecent ? 'Last Seen' : undefined}
      />
    ),
    [],
  );

  useEffect(() => {
    if (!error) return;

    showSnackbar({
      message: 'Sorry, we could not load the interactions. Please try again.',
      type: 'error',
    });
  }, [error, showSnackbar]);

  if (loading) {
    return <LoadingView />;
  }

  if (error) {
    return null;
  }

  // unless loading, render nothing until interactions are defined
  if (interactions === undefined) {
    return null;
  }

  if (!interactions?.length) {
    return <EmptyState />;
  }

  if (!mapRegion) {
    return null;
  }

  async function onMarkerPress(interactionId: string) {
    const interaction = interactions?.find((i) => i.id === interactionId);

    // use array to allow rendering multiple cards
    const selected = interaction ? [interaction] : [];

    setMapState((prev) => ({
      ...prev,
      selectedInteractions: selected,
    }));

    const centerPoint = selected[0].location?.point;

    if (!centerPoint) {
      return;
    }

    panMap({
      mapRef,
      center: {
        longitude: centerPoint[0],
        latitude: centerPoint[1],
      },
    });
  }

  async function onClusterPress(cluster: TClusterPoint) {
    const { maxZoomLeaves } = cluster.properties;

    // Ask the map where it is, rather than `mapState.region`: that is only filled
    // by `onRegionChangeComplete`, and web does not fire it for a programmatic fit,
    // so it can be absent or stale by the time a cluster is clicked.
    const camera = await mapRef.current?.getCamera?.();

    // List what is inside when the cluster cannot be split at all, or when
    // zooming would not separate it: fitting points that are already on screen
    // moves nothing, and a click that only re-fits reads as having done nothing.
    if (!maxZoomLeaves?.length && canExpandFurther(cluster, camera?.zoom)) {
      void zoomToCluster(cluster, mapRef);

      setMapState((prev) => ({
        ...prev,
        selectedInteractions: [],
      }));

      return;
    }

    // Either it is already too dense to break up (`maxZoomLeaves`) or this click
    // could not split it further; both mean "show the points it holds".
    const leaves = maxZoomLeaves?.length
      ? maxZoomLeaves
      : getClusterLeaves(cluster);

    const selectedIntIds: string[] = leaves.map((leaf) =>
      String(leaf.properties.id),
    );

    const selectedInteractions =
      interactions?.filter((i) => selectedIntIds.includes(i.id)) || [];

    setMapState((prev) => ({
      ...prev,
      selectedInteractions,
    }));
  }

  return (
    <View style={styles.container}>
      {truncated && <LocationsTruncatedNotice />}
      {datesIncomplete && <LocationsDatesIncompleteNotice />}
      <MapViewport
        ref={mapRef}
        enableUserLocation={true}
        style={styles.map}
        provider="google"
        initialRegion={mapRegion}
        onRegionChangeComplete={onRegionChangeComplete}
        onMapReady={() => {
          updateClustersForRegion(mapRegion);
        }}
      >
        <MapClusters
          mapRef={mapRef}
          clusters={clusters}
          clusterRenderer={renderClusterIconFn}
          pointRenderer={renderPointWithLabel}
          onClusterPress={onClusterPress}
          onPointPress={(p) => {
            onMarkerPress(p.properties.id);
          }}
        />
      </MapViewport>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  notice: {
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.xxs,
  },
});
