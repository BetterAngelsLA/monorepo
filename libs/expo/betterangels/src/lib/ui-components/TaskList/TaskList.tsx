import { useInfiniteScrollQuery } from '@monorepo/apollo';
import { Spacings } from '@monorepo/expo/shared/static';
import {
  TRenderListResultsHeader,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { FocusedInfiniteList } from '../InfiniteList/FocusedInfiniteList';
import { ReactElement, ReactNode, useCallback, useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { InputMaybe, TaskFilter, TaskOrder, TaskType } from '../../apollo';
import {
  TasksDocument,
  TasksQuery,
  TasksQueryVariables,
} from './__generated__/Tasks.generated';
import {
  DEFAULT_ITEM_GAP,
  DEFAULT_PAGINATION_LIMIT,
  DEFAULT_QUERY_ORDER,
} from './constants';

type TProps = {
  renderItem: (task: TaskType) => ReactElement | null;
  style?: StyleProp<ViewStyle>;
  itemGap?: number;
  filters?: InputMaybe<TaskFilter>;
  order?: TaskOrder | TaskOrder[] | null;
  paginationLimit?: number;
  headerStyle?: ViewStyle;
  renderHeader?: TRenderListResultsHeader;
  actionItem?: ReactNode;
  /** Lets a list-level hook resolve per-task clients without a read per card. */
  onItemsChange?: (items: TaskType[]) => void;
};

export function TaskList(props: TProps) {
  const {
    filters,
    order = DEFAULT_QUERY_ORDER,
    itemGap = DEFAULT_ITEM_GAP,
    paginationLimit = DEFAULT_PAGINATION_LIMIT,
    renderItem,
    renderHeader,
    style,
    onItemsChange,
  } = props;

  const {
    items,
    total,
    loading,
    loadMore,
    reload,
    reloading,
    hasMore,
    error,
    queryKey,
  } = useInfiniteScrollQuery<TaskType, TasksQuery, TasksQueryVariables>({
    document: TasksDocument,
    queryFieldName: 'tasks',
    variables: {
      filters,
      ordering: order || undefined,
    },
    pageSize: paginationLimit,
  });

  useEffect(() => {
    onItemsChange?.(items);
  }, [items, onItemsChange]);

  const renderItemFn = useCallback(
    (item: TaskType) => renderItem(item),
    [renderItem],
  );

  if (error) {
    console.error(error);

    return (
      <TextRegular>
        Sorry, there was an error loading the task list.
      </TextRegular>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <FocusedInfiniteList<TaskType>
        data={items}
        keyExtractor={(item) => item.id}
        totalItems={total}
        renderItem={renderItemFn}
        itemGap={itemGap}
        loading={loading}
        loadMore={loadMore}
        hasMore={hasMore}
        modelName="task"
        scrollResetKey={queryKey}
        renderResultsHeader={renderHeader}
        onRefresh={reload}
        refreshing={reloading}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    marginBottom: Spacings.xs,
  },
});
