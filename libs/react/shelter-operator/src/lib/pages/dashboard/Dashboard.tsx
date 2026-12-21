import { useApolloClient, useQuery } from '@apollo/client/react';
import { useActiveOrg } from '@monorepo/ba-platform';
import {
  Ordering,
  type AccessibilityChoices,
  type DemographicChoices,
  type EntryRequirementChoices,
  type FunderChoices,
  type ParkingChoices,
  type PetChoices,
  type ReferralRequirementChoices,
  type RoomStyleChoices,
  type ShelterChoices,
  type ShelterProgramChoices,
  type SpecialSituationRestrictionChoices,
  type StatusChoices,
  type StorageChoices,
} from '@monorepo/ba-platform/types';
import { LoadingSpinner } from '@monorepo/react/components';
import { mergeCss, useDebounce } from '@monorepo/react/shared';
import { useUser } from '@monorepo/react/shelter';
import { useAtom, useAtomValue } from 'jotai';
import { useResetAtom } from 'jotai/utils';
import { Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { operatorShelterFiltersAtom } from '../../atoms/shelterFiltersAtom';
import {
  DEFAULT_SHELTER_SORT,
  operatorShelterSortAtom,
  type SortableColumn,
} from '../../atoms/shelterSortAtom';
import {
  isSortableColumn,
  SORT_FIELD_MAP,
} from '../../atoms/shelterSortConfig';
import { Pagination } from '../../components/base-ui/pagination';
import type { SortDirection } from '../../components/base-ui/table';
import { ShelterFilterPanel } from '../../components/ShelterFilterPanel/ShelterFilterPanel';
import {
  ShelterColumnsMenu,
  ShelterTable,
  useShelterColumns,
} from '../../components/ShelterTable';
import {
  OperatorSheltersDocument,
  OperatorSheltersQuery,
} from '../../graphql/__generated__/shelters.generated';
import { useShelterPermissions } from '../../hooks';
import { paths, profileRouteConfig, shelterProfileRoute } from '../../routing';
import type { Shelter } from '../../types/shelter';

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 20;
const PREFETCH_PAGE_OFFSETS = [-1, 1, 2] as const;

/** Drop nullable enum names from a lookup list. */
function toNames<T>(items: { name?: T | null }[]): T[] {
  return items.flatMap(({ name }) => name ?? []);
}

const loadingState = (
  <div
    role="status"
    className="flex items-center justify-center gap-2 px-6 py-8 text-sm text-gray-500"
  >
    <span aria-hidden="true">
      <LoadingSpinner size="small" />
    </span>
    Loading shelters…
  </div>
);

export function Dashboard() {
  const navigate = useNavigate();

  const { activeOrg, organizations } = useActiveOrg();
  const { canCreateShelter } = useShelterPermissions();
  const selectedOrganizationId = activeOrg?.id ?? '';

  const emptyState = canCreateShelter ? (
    <div className="px-6 py-8 text-center text-sm text-gray-500">
      No shelters yet.{' '}
      <Link to={paths.shelterCreate} className="text-blue-600 hover:underline">
        Create your first shelter
      </Link>
      .
    </div>
  ) : (
    <div className="px-6 py-8 text-center text-sm text-gray-500">
      No shelters yet.
    </div>
  );

  // ── Hooks (must be before any conditional return per React rules) ──────────
  const selectedFilters = useAtomValue(operatorShelterFiltersAtom);
  const resetFilters = useResetAtom(operatorShelterFiltersAtom);
  const [sort, setSort] = useAtom(operatorShelterSortAtom);
  const resetSort = useResetAtom(operatorShelterSortAtom);

  const { user } = useUser();
  const { columns, visibleColumns, toggleColumn, moveColumn, resetColumns } =
    useShelterColumns(user?.id);
  const visibleSortColumns = useMemo(
    () =>
      visibleColumns.flatMap((column) =>
        isSortableColumn(column.key) ? [column.key] : [],
      ),
    [visibleColumns],
  );

  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);

  // Reset to first page when filters, sort, or search change
  useEffect(() => {
    setPage(1);
  }, [selectedFilters, debouncedSearch, sort]);

  // A sort by a hidden column is invisible. Fall back to the default instead.
  useEffect(() => {
    if (!visibleSortColumns.includes(sort.column)) {
      setSort(DEFAULT_SHELTER_SORT);
    }
  }, [visibleSortColumns, sort.column, setSort]);

  // Reset filters/sort/search/page when the active org changes (skip initial mount)
  const previousOrgIdRef = useRef(selectedOrganizationId);
  useEffect(() => {
    if (previousOrgIdRef.current === selectedOrganizationId) {
      return;
    }
    previousOrgIdRef.current = selectedOrganizationId;
    resetFilters();
    resetSort();
    setSearchInput('');
    setPage(1);
  }, [selectedOrganizationId, resetFilters, resetSort]);

  const propertyFilters = useMemo(() => {
    const demographics = selectedFilters.demographics?.length
      ? (selectedFilters.demographics as DemographicChoices[])
      : undefined;
    const specialSituationRestrictions = selectedFilters
      .specialSituationRestrictions?.length
      ? (selectedFilters.specialSituationRestrictions as SpecialSituationRestrictionChoices[])
      : undefined;
    const shelterTypes = selectedFilters.shelterTypes?.length
      ? (selectedFilters.shelterTypes as ShelterChoices[])
      : undefined;
    const pets = selectedFilters.pets?.length
      ? (selectedFilters.pets as PetChoices[])
      : undefined;
    const entryRequirements = selectedFilters.entryRequirements?.length
      ? (selectedFilters.entryRequirements as EntryRequirementChoices[])
      : undefined;
    const referralRequirement = selectedFilters.referralRequirement?.length
      ? (selectedFilters.referralRequirement as ReferralRequirementChoices[])
      : undefined;
    const roomStyles = selectedFilters.roomStyles?.length
      ? (selectedFilters.roomStyles as RoomStyleChoices[])
      : undefined;
    const parking = selectedFilters.parking?.length
      ? (selectedFilters.parking as ParkingChoices[])
      : undefined;
    const funders = selectedFilters.funders?.length
      ? (selectedFilters.funders as FunderChoices[])
      : undefined;
    if (
      !demographics &&
      !specialSituationRestrictions &&
      !shelterTypes &&
      !pets &&
      !entryRequirements &&
      !referralRequirement &&
      !roomStyles &&
      !parking &&
      !funders
    ) {
      return undefined;
    }
    return {
      demographics,
      entryRequirements,
      funders,
      parking,
      pets,
      referralRequirement,
      roomStyles,
      shelterTypes,
      specialSituationRestrictions,
    };
  }, [selectedFilters]);

  const shelterFilters = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      properties: propertyFilters,
      accessibility: selectedFilters.accessibility.length
        ? (selectedFilters.accessibility as AccessibilityChoices[])
        : undefined,
      storage: selectedFilters.storage.length
        ? (selectedFilters.storage as StorageChoices[])
        : undefined,
      shelterPrograms: selectedFilters.shelterPrograms.length
        ? (selectedFilters.shelterPrograms as ShelterProgramChoices[])
        : undefined,
      // No default org scope: the backend bounds `operatorShelters` to the
      // viewer's shelter reach, and `filters.organizations` only narrows it.
      // Pass orgs only when the user selects them in the filter panel.
      organizations: selectedFilters.organizations.length
        ? selectedFilters.organizations
        : undefined,
      spa: selectedFilters.spa.length ? selectedFilters.spa : undefined,
      spasServed: selectedFilters.spasServed.length
        ? selectedFilters.spasServed
        : undefined,
      city: selectedFilters.city.length ? selectedFilters.city : undefined,
      citiesServed: selectedFilters.citiesServed.length
        ? selectedFilters.citiesServed
        : undefined,
      services: selectedFilters.services.length
        ? selectedFilters.services
        : undefined,
      onSiteSecurity: selectedFilters.onSiteSecurity.includes('true')
        ? true
        : selectedFilters.onSiteSecurity.includes('false')
          ? false
          : undefined,
      isPrivate: selectedFilters.isPrivate.includes('true')
        ? true
        : selectedFilters.isPrivate.includes('false')
          ? false
          : undefined,
      status: selectedFilters.status.length
        ? (selectedFilters.status as StatusChoices[])
        : undefined,
      overallRating: selectedFilters.overallRating.length
        ? selectedFilters.overallRating.map(Number)
        : undefined,
      cityCouncilDistrict: selectedFilters.cityCouncilDistrict.length
        ? selectedFilters.cityCouncilDistrict.map(Number)
        : undefined,
      supervisorialDistrict: selectedFilters.supervisorialDistrict.length
        ? selectedFilters.supervisorialDistrict.map(Number)
        : undefined,
      maxStay: (() => {
        const days = Number(selectedFilters.maxStayDays);
        return selectedFilters.maxStayDays && Number.isFinite(days) && days >= 1
          ? { days }
          : undefined;
      })(),
    }),
    [debouncedSearch, propertyFilters, selectedFilters],
  );

  const shelterOrdering = useMemo(
    () => [
      {
        // Keep shelters with no value last in both directions.
        [SORT_FIELD_MAP[sort.column]]:
          sort.direction === Ordering.Desc
            ? Ordering.DescNullsLast
            : Ordering.AscNullsLast,
      },
      // Ties need a stable order or rows repeat across pages.
      { id: Ordering.Asc },
    ],
    [sort.column, sort.direction],
  );

  const apolloClient = useApolloClient();
  const shelterQueryKey = useMemo(
    () =>
      JSON.stringify({ filters: shelterFilters, ordering: shelterOrdering }),
    [shelterFilters, shelterOrdering],
  );
  const prefetchedPagesInFlightRef = useRef(new Set<string>());

  const { data, loading, error, previousData } = useQuery(
    OperatorSheltersDocument,
    {
      variables: {
        filters: shelterFilters,
        pagination: {
          offset: (page - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        },
        ordering: shelterOrdering,
      },
      skip: !selectedOrganizationId,
      fetchPolicy: 'cache-and-network',
    },
  );

  // Use previous results while loading to prevent flicker
  const activeData = data ?? previousData;
  const hasCurrentData = Boolean(data);

  const shelters: Shelter[] = useMemo(() => {
    type ShelterResult = NonNullable<
      OperatorSheltersQuery['operatorShelters']['results'][number]
    >;
    return (
      activeData?.operatorShelters?.results
        ?.filter((s): s is ShelterResult => s != null)
        .map((s) => ({
          id: String(s.id),
          name: s.name ?? null,
          address: s.location?.place ?? null,
          bedCounts: {
            available: s.bedCounts.available,
            total: s.bedCounts.total,
          },
          updatedAt: s.updatedAt,
          cityCouncilDistrict: s.cityCouncilDistrict ?? null,
          spa: s.spa?.name ?? null,
          demographics: toNames(s.demographics),
          demographicsOther: s.demographicsOther ?? null,
          programs: toNames(s.shelterPrograms),
          programsOther: s.shelterProgramsOther ?? null,
          referralRequirements: toNames(s.referralRequirement),
          status: s.status,
          organization: s.organization
            ? { id: String(s.organization.id), name: s.organization.name }
            : null,
        })) ?? []
    );
  }, [activeData?.operatorShelters?.results]);

  const totalCount = activeData?.operatorShelters?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // Warm a small window around the current page into Apollo's cache after the
  // current page settles. Cache-first makes already-loaded pages free; clicks
  // beyond the prefetched window fall back to the normal loading state.
  useEffect(() => {
    if (
      !selectedOrganizationId ||
      error ||
      !hasCurrentData ||
      totalPages <= 1
    ) {
      return;
    }

    const pagesToPrefetch = PREFETCH_PAGE_OFFSETS.map(
      (offset) => page + offset,
    ).filter((neighborPage) => neighborPage >= 1 && neighborPage <= totalPages);

    for (const neighborPage of pagesToPrefetch) {
      const key = `${shelterQueryKey}:${neighborPage}`;
      if (prefetchedPagesInFlightRef.current.has(key)) continue;

      prefetchedPagesInFlightRef.current.add(key);
      void apolloClient
        .query({
          query: OperatorSheltersDocument,
          variables: {
            filters: shelterFilters,
            pagination: {
              offset: (neighborPage - 1) * PAGE_SIZE,
              limit: PAGE_SIZE,
            },
            ordering: shelterOrdering,
          },
          fetchPolicy: 'cache-first',
        })
        .catch(() => undefined)
        .finally(() => {
          prefetchedPagesInFlightRef.current.delete(key);
        });
    }
  }, [
    apolloClient,
    error,
    hasCurrentData,
    page,
    selectedOrganizationId,
    shelterFilters,
    shelterOrdering,
    shelterQueryKey,
    totalPages,
  ]);

  // Keep previous rows visible while a page/filter request is in flight so the
  // table does not collapse into the loading message on every pagination click.
  const awaitingCurrentData = loading && !hasCurrentData;
  const showTableLoading = awaitingCurrentData && shelters.length === 0;
  const isRefreshing = awaitingCurrentData && shelters.length > 0;

  const handleRowClick = useCallback(
    (shelter: Shelter) => {
      navigate(
        shelterProfileRoute(shelter.id, profileRouteConfig.children.basic),
      );
    },
    [navigate],
  );

  const handleSortChange = useCallback(
    (column: string | null, direction: SortDirection | null) => {
      if (!column || !direction || !(column in SORT_FIELD_MAP)) {
        setSort(DEFAULT_SHELTER_SORT);
        return;
      }
      setSort({
        column: column as SortableColumn,
        direction: direction === 'asc' ? Ordering.Asc : Ordering.Desc,
      });
    },
    [setSort],
  );
  // ── End hooks ──────────────────────────────────────────────────────────────

  // User has no organizations — redirect to create-org page (full-screen, no layout chrome)
  if (organizations.length === 0) {
    return <Navigate to={paths.createOrganization} replace />;
  }

  return (
    <div className="flex flex-col mx-4">
      {/* Search, filter, sort, and view controls */}
      <form
        onSubmit={(e) => e.preventDefault()}
        className="mt-1 mb-3 flex w-full flex-wrap items-center gap-3 bg-white px-3"
        style={{ fontFamily: 'Poppins, sans-serif' }}
      >
        <div className="flex w-full max-w-[380px] flex-col gap-1">
          <label className="flex h-11 w-full items-center gap-2 rounded-full border border-[#D3D9E3] bg-white px-2 mb-2">
            <span className="flex h-8 w-9 items-center justify-center rounded-full bg-[#FCF500] text-[#1E3342]">
              <Search size={20} />
            </span>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search shelters"
              className="h-full w-full rounded-full bg-transparent pr-3 text-base text-[#4A4F57] outline-none transition-colors placeholder:text-[#7A818A]"
            />
          </label>
          <div className="flex items-center gap-2 pl-2">
            <span className="text-base text-[#4A4F57]">
              {totalCount} results
            </span>
            {isRefreshing && (
              <span role="status" className="sr-only">
                Updating shelters…
              </span>
            )}
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ShelterColumnsMenu
            columns={columns}
            visibleColumns={visibleColumns}
            onToggle={toggleColumn}
            onMove={moveColumn}
            onReset={resetColumns}
          />
          <ShelterFilterPanel visibleSortColumns={visibleSortColumns} />
        </div>
      </form>

      {/* TABLE */}
      <ShelterTable
        rows={shelters}
        columns={visibleColumns}
        className={mergeCss([
          'transition-opacity duration-200',
          isRefreshing && 'opacity-50',
        ])}
        onMoveColumn={moveColumn}
        onRowClick={handleRowClick}
        loading={showTableLoading}
        busy={loading}
        loadingState={loadingState}
        emptyState={emptyState}
        sortColumn={sort.column}
        sortDirection={sort.direction === Ordering.Asc ? 'asc' : 'desc'}
        onSortChange={handleSortChange}
      />

      {/* PAGINATION */}
      {totalPages > 1 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          disabled={awaitingCurrentData}
        />
      )}

      {error && (
        <div className="mt-2 text-xs text-red-500">
          Failed to load shelters.
        </div>
      )}
    </div>
  );
}
