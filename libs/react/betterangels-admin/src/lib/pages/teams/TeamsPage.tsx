import { useMutation, useQuery } from '@apollo/client/react';
import { formatTeamDisplayName, useActiveOrg } from '@monorepo/ba-platform';
import { TeamPermissions } from '@monorepo/ba-platform/permissions';
import { Ordering, TeamType } from '@monorepo/ba-platform/types';
import {
  SearchInput,
  Table,
  useAlert,
  useAppDrawer,
} from '@monorepo/react/components';
import { GroupsIcon, PlusIcon } from '@monorepo/react/icons';
import { mergeCss, toError } from '@monorepo/react/shared';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { JSX, useRef, useState } from 'react';
import { extractOperationInfoMessage } from '../../apollo/graphql/response/extractOperationInfoMessage';
import { useOutsideClick } from '../../hooks';
import {
  AdminTeamsDocument,
  DeleteTeamDocument,
  UpdateTeamDocument,
} from './__generated__/teams.generated';
import { TeamFormDrawer } from './TeamFormDrawer';
import { ThreeDotMenu } from './ThreeDotMenu';

type IProps = {
  className?: string;
};

type SortField = 'name' | 'createdAt';

// Search, sorting and the inactive toggle all run client-side, so the page has
// to hold every team for them to mean what they say.
const ALL_TEAMS_LIMIT = 10000;

const COLUMNS: {
  label: string;
  field: SortField;
  render: (t: TeamType) => string | JSX.Element;
}[] = [
  { label: 'Name', field: 'name', render: (t) => formatTeamDisplayName(t) },
  {
    label: 'Created',
    field: 'createdAt',
    render: (t) => (
      <span className="text-right w-full block">
        {t.createdAt
          ? formatDistanceToNow(parseISO(t.createdAt), { addSuffix: true })
          : '\u2014'}
      </span>
    ),
  },
];

export function TeamsPage(props: IProps) {
  const { className } = props;
  const { activeOrg, hasPermission } = useActiveOrg();
  const { showDrawer } = useAppDrawer();
  const { showAlert } = useAlert();
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [sort, setSort] = useState<{
    field: SortField;
    direction: Ordering;
  }>({ field: 'name', direction: Ordering.Asc });
  const [openMenuRowId, setOpenMenuRowId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Apollo's loading flag only disables the buttons after a render commits.
  // Guard the async handlers synchronously so a rapid double click cannot send
  // two mutations before that render.
  const actionInFlight = useRef(false);

  useOutsideClick(
    menuRef,
    () => setOpenMenuRowId(null),
    openMenuRowId !== null,
  );

  // The teams read is org-scoped: pass the active org as the ``organizationId``
  // filter so switching orgs re-runs the query for the new org.
  const canView = hasPermission(TeamPermissions.View);
  const canAdd = hasPermission(TeamPermissions.Add);
  const canEdit = hasPermission(TeamPermissions.Change);
  const canDelete = hasPermission(TeamPermissions.Delete);

  const { data, loading, previousData, refetch } = useQuery(
    AdminTeamsDocument,
    {
      variables: {
        pagination: { limit: ALL_TEAMS_LIMIT, offset: 0 },
        ...(activeOrg ? { filters: { organizationId: activeOrg.id } } : {}),
      },
      fetchPolicy: 'cache-and-network',
      // Without the view permission the server refuses; don't issue a doomed
      // request just to render the "no permission" notice.
      skip: !canView,
    },
  );

  const [deleteTeam, { loading: deleting }] = useMutation(DeleteTeamDocument);
  const [updateTeam, { loading: deactivating }] =
    useMutation(UpdateTeamDocument);
  const busy = deleting || deactivating;

  const activeData = data ?? previousData;
  const teams = activeData?.teams?.results ?? [];
  const isInitialLoad = loading && !activeData;

  const parentCss = [
    'flex-1',
    'min-h-0',
    'overflow-x-auto',
    loading && 'opacity-50 transition-opacity duration-200',
    className,
  ];

  const formatCreatedDate = (iso: string | null | undefined): string =>
    iso ? formatDistanceToNow(parseISO(iso), { addSuffix: true }) : '\u2014';

  const handleSearchChange = (value: string) => {
    setSearch(value);
  };

  const handleEdit = (team: TeamType) => {
    showDrawer({
      content: (
        <TeamFormDrawer
          team={team}
          onSuccess={() => {
            refetch();
          }}
        />
      ),
      contentClassName: 'p-0',
    });
  };

  const handleDelete = async (team: TeamType) => {
    if (actionInFlight.current || busy) return;
    if (!window.confirm('Are you sure you want to delete this team?')) return;
    actionInFlight.current = true;
    try {
      const response = await deleteTeam({
        variables: { data: { id: team.id } },
      });
      const refusal = extractOperationInfoMessage(response, 'deleteTeam');

      if (refusal) {
        showAlert({ type: 'error', content: refusal });

        return;
      }

      showAlert({
        type: 'success',
        content: `${team.name} successfully deleted.`,
      });
      refetch();
    } catch (err) {
      console.error(`[deleteTeam error]: ${toError(err).message}`);

      showAlert({
        type: 'error',
        content: 'Sorry, something went wrong. Please try again.',
      });
    } finally {
      actionInFlight.current = false;
      setOpenMenuRowId(null);
    }
  };

  const handleDeactivate = async (team: TeamType) => {
    if (actionInFlight.current || busy) return;
    actionInFlight.current = true;
    try {
      const response = await updateTeam({
        variables: { data: { id: team.id, isActive: false } },
      });
      const rejection = extractOperationInfoMessage(response, 'updateTeam');

      if (rejection) {
        showAlert({ type: 'error', content: rejection });

        return;
      }

      showAlert({
        type: 'success',
        content: `${team.name} deactivated. Its notes and tasks keep it.`,
      });
      refetch();
    } catch (err) {
      console.error(`[updateTeam error]: ${toError(err).message}`);

      showAlert({
        type: 'error',
        content: 'Sorry, something went wrong. Please try again.',
      });
    } finally {
      actionInFlight.current = false;
      setOpenMenuRowId(null);
    }
  };

  const handleSort = (field: SortField) => {
    setSort((prev) => ({
      field,
      direction:
        prev.field === field && prev.direction === Ordering.Asc
          ? Ordering.Desc
          : Ordering.Asc,
    }));
  };

  const headerButtons = COLUMNS.map((col) => (
    <button
      key={col.label}
      onClick={() => handleSort(col.field)}
      className={mergeCss([
        'flex items-center gap-1 hover:text-primary-60',
        col.field === 'createdAt' && 'justify-end w-full text-right',
      ])}
    >
      {col.label}
      {sort.field === col.field && (
        <span className="text-xs text-primary-20">
          {sort.direction === Ordering.Asc ? '\u25B2' : '\u25BC'}
        </span>
      )}
    </button>
  ));

  if (isInitialLoad)
    return <div className="flex justify-center py-20">Loading...</div>;

  // Filter/search client-side
  let displayTeams = teams;
  if (!showInactive) {
    displayTeams = displayTeams.filter((t) => t.isActive !== false);
  }
  if (search) {
    const lower = search.toLowerCase();
    displayTeams = displayTeams.filter((t) =>
      t.name.toLowerCase().includes(lower),
    );
  }
  // Sort client-side
  displayTeams = [...displayTeams].sort((a, b) => {
    let cmp = 0;
    if (sort.field === 'name') {
      cmp = a.name.localeCompare(b.name);
    } else if (sort.field === 'createdAt') {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      cmp = aTime - bTime;
    }
    return sort.direction === Ordering.Asc ? cmp : -cmp;
  });

  return (
    <div className="h-full flex flex-col">
      <div className="mb-10">
        <h1 className="mb-3 text-2xl font-bold">Manage Teams</h1>
        <p className="max-w-[800px]">
          Manage the teams available in your organization for outreach
          categorization.
        </p>
      </div>

      <div className="flex items-center justify-between gap-5 mb-6">
        <div className="flex items-center gap-4">
          <SearchInput debounceMs={300} onChange={handleSearchChange} />
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="w-4 h-4 cursor-pointer"
            />
            Show inactive teams
          </label>
        </div>
        {canAdd && (
          <button
            onClick={() =>
              showDrawer({
                content: (
                  <TeamFormDrawer
                    onSuccess={() => {
                      refetch();
                    }}
                  />
                ),
                contentClassName: 'p-0',
              })
            }
            className="btn btn-primary btn-lg gap-2 inline-flex items-center px-4"
          >
            <PlusIcon color="white" className="w-3 h-3" /> Add Team
          </button>
        )}
      </div>

      {!canView && (
        <div className="text-center py-10 text-neutral-60">
          You do not have permission to view teams.
        </div>
      )}

      {canView && displayTeams.length === 0 && (
        <div className="text-center py-10 text-neutral-60">
          {search
            ? 'No teams match your search.'
            : !showInactive
              ? 'No active teams in this organization.'
              : 'No teams in this organization.'}
        </div>
      )}

      {canView && displayTeams.length > 0 && (
        <>
          <>
            {/* ── Mobile: card layout (shown < lg, i.e. < 1024px) ── */}
            <div className="lg:hidden space-y-2 overflow-y-auto flex-1 min-h-0">
              {displayTeams.map((team) => (
                <div
                  key={team.id}
                  className="bg-white rounded-xl p-3 border border-gray-100 shadow-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary-95 flex items-center justify-center">
                      <GroupsIcon className="w-4 h-4 text-primary-40" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-gray-900 text-sm truncate">
                        {formatTeamDisplayName(team)}
                      </div>
                      <div className="text-xs text-gray-500">
                        Created {formatCreatedDate(team.createdAt)}
                      </div>
                    </div>
                    {(canEdit || canDelete) && (
                      <ThreeDotMenu
                        team={team}
                        openMenuRowId={openMenuRowId}
                        setOpenMenuRowId={setOpenMenuRowId}
                        menuRef={menuRef}
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                        onDeactivate={handleDeactivate}
                        busy={busy}
                        canEdit={canEdit}
                        canDelete={canDelete}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* ── Desktop: table layout (shown ≥ lg, i.e. ≥ 1024px) ── */}
            <div className={mergeCss(['hidden lg:flex', parentCss])}>
              <Table<TeamType>
                action={
                  canEdit || canDelete
                    ? (row) => (
                        <ThreeDotMenu
                          team={row}
                          openMenuRowId={openMenuRowId}
                          setOpenMenuRowId={setOpenMenuRowId}
                          menuRef={menuRef}
                          onEdit={handleEdit}
                          onDelete={handleDelete}
                          onDeactivate={handleDeactivate}
                          busy={busy}
                          canEdit={canEdit}
                          canDelete={canDelete}
                        />
                      )
                    : undefined
                }
                data={displayTeams}
                header={headerButtons}
                renderCell={(row, colIndex) => COLUMNS[colIndex].render(row)}
              />
            </div>
          </>
        </>
      )}
    </div>
  );
}
