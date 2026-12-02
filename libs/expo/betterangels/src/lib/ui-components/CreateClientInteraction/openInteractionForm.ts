import { router } from 'expo-router';
import {
  AnalyticsEvent,
  FormMode,
  InteractionCreationSource,
  InteractionOriginScreen,
  captureAnalytics,
  createFlowId,
  isFlowId,
} from '../../analytics';

export type TOpenInteractionForm = {
  clientProfileId: string;
  source: InteractionCreationSource;
  /** A journey already started by an earlier step, e.g. the blue-plus sheet. */
  flowId?: string;
  /** Only for the blue-plus journey. */
  originScreen?: InteractionOriginScreen;
  teamId?: string | null;
  arrivedFrom?: string;
  /** The summary sheet replaces itself; every other entry point pushes. */
  replace?: boolean;
  /** Runs after the event is recorded and before the navigation. */
  onSelect?: () => void;
};

/**
 * Opens the interaction form and records that it opened.
 *
 * One place for the route contract: the form gates `interaction_created` on
 * `interactionFlowId` and `interactionSource`, so a caller that built the
 * params differently would drop its completions silently.
 */
export function openInteractionForm(target: TOpenInteractionForm): void {
  // A route param can be hand-edited on web; only ever send an id this app
  // generated. The blue-plus path supplies one, the direct paths create it.
  const flowId = isFlowId(target.flowId) ? target.flowId : createFlowId();

  captureAnalytics(AnalyticsEvent.InteractionFormOpened, {
    source: target.source,
    flow_id: flowId,
    mode: FormMode.Create,
    ...(target.originScreen ? { origin_screen: target.originScreen } : {}),
  });

  const params: Record<string, string> = {
    clientProfileId: target.clientProfileId,
    interactionFlowId: flowId,
    interactionSource: target.source,
  };

  if (target.teamId) {
    params.teamId = target.teamId;
  }

  if (target.arrivedFrom) {
    params.arrivedFrom = target.arrivedFrom;
  }

  if (target.originScreen) {
    params.interactionOriginScreen = target.originScreen;
  }

  target.onSelect?.();

  const href = { pathname: '/note/create', params } as const;

  if (target.replace) {
    router.replace(href);
  } else {
    router.navigate(href);
  }
}
