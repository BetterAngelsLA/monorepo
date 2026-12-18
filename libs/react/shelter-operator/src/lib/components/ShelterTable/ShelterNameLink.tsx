import { mergeCss } from '@monorepo/react/shared';
import type { SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { profileRouteConfig, shelterProfileRoute } from '../../routing';

type TProps = {
  id: string;
  name: string;
  className?: string;
};

/** The row also opens the shelter, so keep it from handling link events too. */
function stopPropagation(event: SyntheticEvent) {
  event.stopPropagation();
}

/**
 * Shelter name as a real link, so the browser's own "open in new tab" works.
 *
 * The `before` layer fills the nearest positioned ancestor, so the whole name
 * cell is the link's target.
 */
export function ShelterNameLink(props: TProps) {
  const { id, name, className } = props;

  return (
    <Link
      to={shelterProfileRoute(id, profileRouteConfig.children.basic)}
      onClick={stopPropagation}
      onKeyDown={stopPropagation}
      className={mergeCss([
        'before:absolute before:inset-0 before:-z-10 hover:underline',
        className,
      ])}
    >
      {name}
    </Link>
  );
}
