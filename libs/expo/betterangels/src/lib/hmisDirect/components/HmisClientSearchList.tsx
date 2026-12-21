import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { SearchBar, TextRegular } from '@monorepo/expo/shared/ui-components';
import { ReactElement, ReactNode } from 'react';
import { pagePaddingHorizontal } from '../../static';
import { ClientCardHmis, HorizontalContainer } from '../../ui-components';
import { FocusedInfiniteList } from '../../ui-components/InfiniteList/FocusedInfiniteList';
import { isAuthErrorHmisDirect } from '../api';
import { useClientSearchResultsHmis, useHmisPhotoHeaders } from '../hooks';
import { DebugRow } from './DebugRow';

type TErrorRenderer = (args: {
  error: unknown;
  isAuthError: boolean;
}) => ReactElement | null;

interface IHmisClientSearchListProps {
  search: string;
  onSearchChange: (text: string) => void;
  onClear: () => void;
  onClientPress: (id: string) => void;
  placeholder: string;
  searchTestID: string;
  errorTitle: string;
  header?: ReactNode;
  showDebug?: boolean;
  emptyText?: string;
  renderError?: TErrorRenderer;
}

/**
 * The shared Clarity client search list.
 *
 * Both the HMIS clients screen and the note client picker use this: they differ
 * only in their header, search placeholder, and whether the auth-failure
 * action is shown.
 */
export function HmisClientSearchList(props: IHmisClientSearchListProps) {
  const {
    search,
    onSearchChange,
    onClear,
    onClientPress,
    placeholder,
    searchTestID,
    errorTitle,
    header,
    showDebug = false,
    emptyText = 'No clients found.',
    renderError,
  } = props;

  const {
    clients,
    total,
    hasMore,
    loadMore,
    debugInfo,
    error,
    isFetching,
    isFetchingNextPage,
    isError,
    isRefetching,
    refetch,
  } = useClientSearchResultsHmis(search);
  const photoHeaders = useHmisPhotoHeaders();
  const errorMessage = error instanceof Error ? error.message : undefined;
  const isAuthError = isAuthErrorHmisDirect(error);

  return (
    <>
      {header}

      <HorizontalContainer>
        <SearchBar
          value={search}
          placeholder={placeholder}
          testID={searchTestID}
          autoCapitalize="none"
          onChange={onSearchChange}
          onClear={onClear}
          style={{ marginBottom: Spacings.xs }}
        />
      </HorizontalContainer>

      {showDebug && (
        <DebugRow debugInfo={debugInfo} label="client search debug info" />
      )}

      <FocusedInfiniteList
        modelName="client"
        data={clients}
        keyExtractor={(client) => client.id}
        scrollResetKey={search.trim()}
        totalItems={total}
        renderItem={(client) => (
          <ClientCardHmis
            client={client}
            photoHeaders={photoHeaders}
            onPress={() => onClientPress(client.id)}
          />
        )}
        loading={isFetching && !isFetchingNextPage}
        loadingMore={isFetchingNextPage}
        error={isError}
        errorTitle={errorTitle}
        errorMessage={errorMessage}
        ErrorViewComponent={renderError?.({ error, isAuthError }) ?? undefined}
        refreshing={isRefetching}
        onRefresh={refetch}
        hasMore={hasMore}
        loadMore={loadMore}
        ListEmptyComponent={
          <TextRegular size="sm" color={Colors.NEUTRAL_DARK}>
            {emptyText}
          </TextRegular>
        }
        style={{ paddingHorizontal: pagePaddingHorizontal }}
      />
    </>
  );
}
