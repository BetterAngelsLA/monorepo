import { mergeCss } from '@monorepo/react/shared';
import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '../base-ui/toast';

const COPIED_MS = 1500;

type TProps = {
  id: string;
  className?: string;
};

/**
 * Shelter ID that copies itself on click without triggering the row.
 *
 * The `before` layer fills the nearest positioned ancestor, so in a `relative`
 * cell the whole cell is the click target.
 */
export function CopyableId(props: TProps) {
  const { id, className } = props;

  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;

    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
    } catch (err) {
      console.error('copy_shelter_id_failed', {
        name: err instanceof Error ? err.name : 'unknown',
      });
      showToast({
        status: 'error',
        title: 'Copy failed',
        description: `Your browser blocked copying. The shelter ID is ${id}.`,
      });
    }
  }

  const Icon = copied ? Check : Copy;

  return (
    <>
      <button
        type="button"
        aria-label={copied ? `Copied ID ${id}` : `Copy ID ${id}`}
        title={copied ? 'Copied' : 'Copy ID'}
        onClick={(e) => {
          e.stopPropagation();
          void handleCopy();
        }}
        // The row opens the shelter on Enter/Space.
        onKeyDown={(e) => e.stopPropagation()}
        className={mergeCss([
          'inline-flex cursor-copy items-center gap-1.5 text-neutral-40 hover:text-neutral-20',
          'before:absolute before:inset-0 before:-z-10 hover:before:bg-neutral-98',
          className,
        ])}
      >
        {id}
        <Icon size={14} aria-hidden="true" />
      </button>
      <span role="status" className="sr-only">
        {copied ? `Shelter ID ${id} copied` : ''}
      </span>
    </>
  );
}
