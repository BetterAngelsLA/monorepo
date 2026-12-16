import { TeamType } from '@monorepo/ba-platform/types';
import { ThreeDotIcon } from '@monorepo/react/icons';

interface ThreeDotMenuProps {
  team: TeamType;
  openMenuRowId: string | null;
  setOpenMenuRowId: (updater: (prev: string | null) => string | null) => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onEdit: (team: TeamType) => void;
  onDelete: (team: TeamType) => Promise<void>;
  onDeactivate: (team: TeamType) => Promise<void>;
  busy: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export function ThreeDotMenu({
  team,
  openMenuRowId,
  setOpenMenuRowId,
  menuRef,
  onEdit,
  onDelete,
  onDeactivate,
  busy,
  canEdit,
  canDelete,
}: ThreeDotMenuProps) {
  const isOpen = openMenuRowId === team.id;
  const inUse = Boolean(team.isInUse);
  const canDeactivate = inUse && team.isActive !== false && canEdit;
  // An in-use row normally offers Deactivate instead of Delete. A delete-only
  // holder has no Deactivate path, so keep Delete reachable for them and let
  // the server's delete refusal explain why it cannot proceed.
  const canDeleteNow = canDelete && (!inUse || !canEdit);

  if (!canEdit && !canDeactivate && !canDeleteNow) return null;

  return (
    <div className="relative">
      <button
        aria-label={`Actions for ${team.name}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpenMenuRowId((prev) => (prev === team.id ? null : team.id));
        }}
        className="flex items-center justify-center h-8 w-8 rounded-[8px] bg-neutral-99 relative z-0"
      >
        <ThreeDotIcon className="w-6" fill="#052b73" />
      </button>
      {isOpen && (
        <div
          ref={menuRef}
          className="absolute flex flex-col items-start top-full right-0 shadow-md bg-white z-10 p-2 rounded-lg"
        >
          {canEdit && (
            <button
              className="py-2 px-4 hover:bg-neutral-98 rounded-lg w-full text-left"
              onClick={() => {
                setOpenMenuRowId(() => null);
                onEdit(team);
              }}
            >
              Edit
            </button>
          )}
          {canDeactivate && (
            <button
              className="py-2 px-4 hover:bg-neutral-98 rounded-lg w-full text-left whitespace-nowrap"
              onClick={() => void onDeactivate(team)}
              disabled={busy}
            >
              Deactivate
            </button>
          )}
          {canDeleteNow && (
            <button
              className="py-2 px-4 hover:bg-neutral-98 rounded-lg w-full text-left text-alert-60"
              onClick={() => void onDelete(team)}
              disabled={busy}
            >
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}
