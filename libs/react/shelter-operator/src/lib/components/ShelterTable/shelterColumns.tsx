import type { StatusChoices } from '@monorepo/ba-platform/types';
import {
  enumDisplayDemographics,
  enumDisplayReferralRequirementChoices,
  enumDisplayShelterProgramChoices,
  enumStatusChoices,
  formatCityCouncilDistrict,
} from '@monorepo/react/shelter';
import { format, parseISO } from 'date-fns';
import type { ReactNode } from 'react';
import type { Shelter } from '../../types/shelter';
import {
  StatusBadge,
  type StatusBadgeVariant,
} from '../base-ui/status-badge/StatusBadge';
import { CopyableId } from './CopyableId';
import { ShelterNameLink } from './ShelterNameLink';
import { splitAddress } from './splitAddress';

const EMPTY = '—';

const STATUS_VARIANTS: Partial<Record<StatusChoices, StatusBadgeVariant>> = {
  APPROVED: 'available',
  PENDING: 'reserved',
  DRAFT: 'unknown',
  INACTIVE: 'out-of-service',
};

type ColumnDefinition = {
  key: string;
  label: string;
  /** Minimum width in px; columns grow in proportion when there is room. */
  minWidth: number;
  cellClassName?: string;
  /** Hidden until the user turns it on in the Columns menu. */
  hiddenByDefault?: boolean;
  /** Always first and shown, and frozen while the other columns scroll. */
  frozen?: boolean;
  render: (shelter: Shelter) => ReactNode;
};

function renderList(items: string[], other?: string | null) {
  const text = items.join(', ');

  if (!text && !other) return EMPTY;

  return (
    <>
      {text && <div>{text}</div>}
      {other && <div className="text-[13px] text-neutral-40">{other}</div>}
    </>
  );
}

function renderAddress(address: string | null) {
  if (!address) {
    return <span className="text-neutral-40">No address listed</span>;
  }

  const { primary, secondary } = splitAddress(address);

  return (
    <>
      <div>{primary}</div>
      {secondary && (
        <div className="text-[13px] text-neutral-40">{secondary}</div>
      )}
    </>
  );
}

function renderCapacity({ available, total }: Shelter['bedCounts']) {
  if (total === 0) {
    return <div className="whitespace-nowrap">No availability data</div>;
  }

  const unavailable = total - available;

  return (
    <div className="flex items-center gap-3">
      <div className="h-4 w-[150px] overflow-hidden rounded-full border border-slate-300 bg-slate-200">
        <div
          className="h-full rounded-full bg-[#FFC5BF] transition-[width] duration-300"
          style={{ width: `${(unavailable / total) * 100}%` }}
        />
      </div>
      <span className="whitespace-nowrap leading-5 text-slate-700">
        {unavailable} / {total} beds
      </span>
    </div>
  );
}

const COLUMN_DEFINITIONS = [
  {
    key: 'name',
    label: 'Shelter',
    minWidth: 290,
    frozen: true,
    render: (shelter) => (
      <ShelterNameLink id={shelter.id} name={shelter.name ?? 'N/A'} />
    ),
  },
  {
    key: 'id',
    label: 'ID',
    minWidth: 96,
    // Positions the copy button's cell-sized click target.
    cellClassName: 'relative isolate',
    render: (shelter) => <CopyableId id={shelter.id} />,
  },
  {
    key: 'status',
    label: 'Status',
    minWidth: 120,
    render: (shelter) => (
      <StatusBadge
        label={enumStatusChoices[shelter.status]}
        variant={STATUS_VARIANTS[shelter.status]}
      />
    ),
  },
  {
    key: 'address',
    label: 'Address',
    minWidth: 220,
    render: (shelter) => renderAddress(shelter.address),
  },
  {
    key: 'organization',
    label: 'Organization',
    minWidth: 200,
    render: (shelter) => shelter.organization?.name ?? EMPTY,
  },
  {
    key: 'program',
    label: 'Program',
    minWidth: 200,
    render: (shelter) =>
      renderList(
        shelter.programs.map(
          (program) => enumDisplayShelterProgramChoices[program],
        ),
        shelter.programsOther,
      ),
  },
  {
    key: 'serves',
    label: 'Serves',
    minWidth: 240,
    render: (shelter) =>
      renderList(
        shelter.demographics.map(
          (demographic) => enumDisplayDemographics[demographic],
        ),
        shelter.demographicsOther,
      ),
  },
  {
    key: 'spa',
    label: 'SPA',
    minWidth: 180,
    render: (shelter) => shelter.spa ?? EMPTY,
  },
  {
    key: 'cityCouncilDistrict',
    label: 'Council district',
    minWidth: 165,
    render: (shelter) =>
      formatCityCouncilDistrict(shelter.cityCouncilDistrict) || EMPTY,
  },
  {
    key: 'referral',
    label: 'Referral',
    minWidth: 230,
    render: (shelter) =>
      renderList(
        shelter.referralRequirements.map(
          (referral) => enumDisplayReferralRequirementChoices[referral],
        ),
      ),
  },
  {
    key: 'updatedAt',
    label: 'Last updated',
    minWidth: 150,
    render: (shelter) => format(parseISO(shelter.updatedAt), 'MMM d, yyyy'),
  },
  {
    key: 'capacity',
    label: 'Capacity',
    minWidth: 300,
    // No shelter has bed records yet, so this would be empty on every row.
    hiddenByDefault: true,
    render: (shelter) => renderCapacity(shelter.bedCounts),
  },
] as const satisfies readonly ColumnDefinition[];

export type ShelterColumnKey = (typeof COLUMN_DEFINITIONS)[number]['key'];

export type ShelterColumn = ColumnDefinition & { key: ShelterColumnKey };

/** Every available column, in default order. */
export const SHELTER_COLUMNS: readonly ShelterColumn[] = COLUMN_DEFINITIONS;
