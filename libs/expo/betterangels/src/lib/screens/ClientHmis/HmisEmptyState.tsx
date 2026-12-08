import { ReactNode } from 'react';
import { EmptyStateCard } from '../../ui-components/EmptyStateCard';

type TProps = {
  body: string;
  icon: ReactNode;
  title: string;
};

/**
 * The empty state shared by the HMIS tabs, matching the BetterAngels empty
 * state's icon badge and centered copy.
 */
export function HmisEmptyState({ body, icon, title }: TProps) {
  return <EmptyStateCard icon={icon} title={title} body={body} />;
}
