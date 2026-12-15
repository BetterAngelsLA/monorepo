import {
  DemographicChoices,
  ReferralRequirementChoices,
  ShelterProgramChoices,
  StatusChoices,
} from '@monorepo/ba-platform/types';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Shelter } from '../../types/shelter';
import { ToastContainer } from '../base-ui/toast';
import { ShelterColumnsMenu } from './ShelterColumnsMenu';
import { ShelterTable } from './ShelterTable';
import { useShelterColumns } from './useShelterColumns';

const STORAGE_KEY = 'shelter-operator:shelter-columns:user-1';

const SHELTER: Shelter = {
  id: '12345',
  name: 'A Very Long Shelter Name That Used To Be Cut Off',
  address: '100 Example Street, Los Angeles, CA, USA 90000',
  cityCouncilDistrict: 9,
  demographics: [
    DemographicChoices.SingleMen,
    DemographicChoices.SingleWomen,
    DemographicChoices.Seniors,
    DemographicChoices.Couples,
  ],
  demographicsOther: null,
  organization: { id: '1', name: 'Org One' },
  programs: [ShelterProgramChoices.InterimHousing],
  programsOther: null,
  referralRequirements: [ReferralRequirementChoices.ReferralMatched],
  spa: '6 - South',
  status: StatusChoices.Approved,
  bedCounts: { available: 12, total: 42 },
  updatedAt: '2026-01-15T12:00:00+00:00',
};

const DEFAULT_HEADERS = [
  'Shelter',
  'ID',
  'Status',
  'Address',
  'Organization',
  'Program',
  'Serves',
  'SPA',
  'Council district',
  'Referral',
  'Last updated',
];

const onRowClick = vi.fn();
const onSortChange = vi.fn();

function Harness({
  userId = 'user-1',
  rows = [SHELTER],
}: {
  userId?: string;
  rows?: Shelter[];
}) {
  const { columns, visibleColumns, toggleColumn, moveColumn, resetColumns } =
    useShelterColumns(userId);

  return (
    <>
      <ShelterColumnsMenu
        columns={columns}
        visibleColumns={visibleColumns}
        onToggle={toggleColumn}
        onMove={moveColumn}
        onReset={resetColumns}
      />
      <ShelterTable
        rows={rows}
        columns={visibleColumns}
        onMoveColumn={moveColumn}
        onRowClick={onRowClick}
        onSortChange={onSortChange}
      />
    </>
  );
}

function headers() {
  return screen.getAllByRole('columnheader').map((h) => h.textContent);
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: /^Columns/ }));
}

/** jsdom has no layout, so give each menu row a 40px slot. */
function mockMenuLayout() {
  within(screen.getByRole('dialog'))
    .getAllByRole('checkbox')
    .forEach((checkbox) => {
      const row = checkbox.closest('div');
      if (!row) return;
      vi.spyOn(row, 'getBoundingClientRect').mockImplementation(() => {
        const index = [...(row.parentElement?.children ?? [])].indexOf(row);
        return new DOMRect(0, index * 40, 200, 40);
      });
    });
}

function movePointerTo(clientY: number, clientX = 0) {
  fireEvent(
    window,
    new MouseEvent('pointermove', { buttons: 1, clientX, clientY }),
  );
}

/** jsdom's synthetic pointer events carry no `button`. */
function pressPointer(element: Element, clientY: number, clientX = 0) {
  fireEvent(
    element,
    new MouseEvent('pointerdown', {
      bubbles: true,
      button: 0,
      clientX,
      clientY,
    }),
  );
}

describe('ShelterTable', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the default columns in order, without capacity', () => {
    render(<Harness />);

    expect(headers()).toEqual(DEFAULT_HEADERS);
    expect(screen.getByText('100 Example Street')).toBeTruthy();
    expect(screen.getByText('Los Angeles, CA 90000')).toBeTruthy();
    expect(
      screen.getByText('Single Men, Single Women, Seniors, Couples'),
    ).toBeTruthy();
  });

  it('shows the free-text Other values', () => {
    render(
      <Harness
        rows={[
          {
            ...SHELTER,
            programs: [ShelterProgramChoices.Other],
            programsOther: 'Hotel voucher program',
            demographics: [DemographicChoices.Other],
            demographicsOther: 'Transition-age youth',
          },
        ]}
      />,
    );

    expect(screen.getByText('Hotel voucher program')).toBeTruthy();
    expect(screen.getByText('Transition-age youth')).toBeTruthy();
  });

  it('sorts when a sortable header is clicked outside its label', () => {
    render(<Harness />);

    fireEvent.click(screen.getAllByRole('columnheader')[2]);

    expect(onSortChange).toHaveBeenCalledWith('status', 'asc');
  });

  it('keeps keyboard focus inside the columns dialog', () => {
    render(<Harness />);
    openMenu();

    const dialog = screen.getByRole('dialog');
    const reset = screen.getByRole('button', { name: 'Reset to default' });
    const firstEnabled = within(dialog)
      .getAllByRole('checkbox')
      .find((checkbox) => !checkbox.hasAttribute('disabled'));

    reset.focus();
    fireEvent.keyDown(reset, { key: 'Tab' });

    expect(document.activeElement).toBe(firstEnabled);
  });

  it('picks up column layout changes from another tab', () => {
    render(<Harness />);

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ order: [], hidden: ['spa'] }),
    );
    fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEY }));

    expect(headers()).not.toContain('SPA');
  });

  it('shows capacity from the bed records once turned on', () => {
    render(
      <Harness
        rows={[
          SHELTER,
          { ...SHELTER, id: '67890', bedCounts: { available: 0, total: 0 } },
        ]}
      />,
    );

    expect(headers()).not.toContain('Capacity');

    openMenu();
    fireEvent.click(screen.getByLabelText('Capacity'));
    expect(headers().at(-1)).toBe('Capacity');
    expect(screen.getByText('30 / 42 beds')).toBeTruthy();
    expect(screen.getByText('No availability data')).toBeTruthy();
  });

  it('handles a shelter with nothing filled in', () => {
    render(
      <Harness
        rows={[
          {
            ...SHELTER,
            address: null,
            cityCouncilDistrict: null,
            demographics: [],
            organization: null,
            programs: [],
            referralRequirements: [],
            spa: null,
            bedCounts: { available: 0, total: 0 },
          },
        ]}
      />,
    );

    expect(screen.getByText('No address listed')).toBeTruthy();
    expect(screen.getAllByText('—')).toHaveLength(6);
  });

  it('remembers hidden columns per user and can reset them', () => {
    const { unmount } = render(<Harness />);
    openMenu();
    fireEvent.click(screen.getByLabelText('SPA'));
    expect(headers()).not.toContain('SPA');
    unmount();

    const other = render(<Harness userId="user-2" />);
    expect(headers()).toContain('SPA');
    other.unmount();

    render(<Harness />);
    expect(headers()).not.toContain('SPA');

    openMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(headers()).toEqual(DEFAULT_HEADERS);
    expect(localStorage.length).toBe(0);
  });

  it('saves nothing until the user is known', () => {
    function UnknownUser({ userId }: { userId?: string }) {
      const { columns, toggleColumn, visibleColumns } =
        useShelterColumns(userId);
      return (
        <button onClick={() => toggleColumn(columns[1].key)}>
          {visibleColumns.length}
        </button>
      );
    }
    const { rerender } = render(<UnknownUser />);

    fireEvent.click(screen.getByRole('button', { name: '11' }));
    expect(localStorage.length).toBe(0);

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ order: [], hidden: ['spa', 'status'] }),
    );
    rerender(<UnknownUser userId="user-1" />);
    expect(screen.getByRole('button', { name: '10' })).toBeTruthy();
  });

  it('reorders columns with the arrow keys and remembers the order', () => {
    const moved = ['Shelter', 'ID', 'Address', 'Status'];
    const { unmount } = render(<Harness />);
    openMenu();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorder Status' }), {
      key: 'ArrowDown',
    });
    expect(headers().slice(0, 4)).toEqual(moved);
    expect(
      within(screen.getByRole('dialog')).getByRole('status').textContent,
    ).toBe('Status moved to position 3 of 11');
    unmount();

    render(<Harness />);
    expect(headers().slice(0, 4)).toEqual(moved);
  });

  it('reorders columns by dragging, keeping the shelter name first', () => {
    render(<Harness />);
    openMenu();
    mockMenuLayout();

    // Anywhere on the row starts a drag, not just the handle.
    pressPointer(screen.getByText('Last updated', { selector: 'label' }), 460);
    movePointerTo(50);
    expect(headers().slice(0, 3)).toEqual(['Shelter', 'Last updated', 'ID']);

    // Over the frozen column: the saved order must not change. The headers
    // alone cannot show this, because the frozen column always renders first.
    const savedOrder = localStorage.getItem(STORAGE_KEY);
    movePointerTo(10);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(savedOrder);
    expect(headers().slice(0, 3)).toEqual(['Shelter', 'Last updated', 'ID']);

    fireEvent(window, new MouseEvent('pointerup'));
    movePointerTo(300);
    expect(headers()[1]).toBe('Last updated');
  });

  it('reorders columns by dragging a table header, without sorting', () => {
    render(<Harness />);
    screen.getAllByRole('columnheader').forEach((_, index) => {
      // Headers are re-rendered in place, so position follows the index.
      vi.spyOn(
        screen.getAllByRole('columnheader')[index],
        'getBoundingClientRect',
      ).mockReturnValue(new DOMRect(index * 100, 0, 100, 40));
    });
    const header = screen.getByRole('button', { name: 'Organization' });

    pressPointer(header, 0, 450);
    movePointerTo(0, 120);
    fireEvent(window, new MouseEvent('pointerup'));
    fireEvent.click(header);

    expect(headers().slice(0, 3)).toEqual(['Shelter', 'Organization', 'ID']);
    expect(onSortChange).not.toHaveBeenCalled();
  });

  it('ends a drag whose release was missed', () => {
    render(<Harness />);
    openMenu();
    mockMenuLayout();

    pressPointer(screen.getByText('Last updated', { selector: 'label' }), 460);
    movePointerTo(370);
    const order = headers();

    // Back in the window with no button held, then pressed somewhere else.
    fireEvent(window, new MouseEvent('pointermove', { clientY: 50 }));
    movePointerTo(50);
    expect(headers()).toEqual(order);
  });

  it('swallows a late click after a drag, but not the next real one', async () => {
    render(<Harness />);
    const header = screen.getByRole('button', { name: 'Organization' });
    const drag = () => {
      pressPointer(header, 0, 450);
      movePointerTo(0, 400);
      fireEvent(window, new MouseEvent('pointerup'));
    };

    drag();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fireEvent.click(header);
    expect(onSortChange).not.toHaveBeenCalled();

    // This release fires no click, so the next press must still work.
    drag();
    pressPointer(header, 0, 450);
    fireEvent(window, new MouseEvent('pointerup'));
    fireEvent.click(header);
    expect(onSortChange).toHaveBeenCalledWith('organization', 'asc');
  });

  it('drops a header in the right place when columns between are hidden', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ order: [], hidden: ['status', 'address'] }),
    );
    render(<Harness />);
    screen.getAllByRole('columnheader').forEach((header) => {
      // Headers move in the DOM, so read the position each time.
      vi.spyOn(header, 'getBoundingClientRect').mockImplementation(() => {
        const index = screen.getAllByRole('columnheader').indexOf(header);
        return new DOMRect(index * 100, 0, 100, 40);
      });
    });
    const visible = () => headers().slice(0, 4);
    expect(visible()).toEqual(['Shelter', 'ID', 'Organization', 'Program']);

    // Right, past the two hidden columns, onto Organization.
    pressPointer(screen.getByText('ID'), 0, 150);
    movePointerTo(0, 280);
    fireEvent(window, new MouseEvent('pointerup'));
    expect(visible()).toEqual(['Shelter', 'Organization', 'ID', 'Program']);

    // And back to the left.
    pressPointer(screen.getByText('ID'), 0, 250);
    movePointerTo(0, 120);
    fireEvent(window, new MouseEvent('pointerup'));
    expect(visible()).toEqual(['Shelter', 'ID', 'Organization', 'Program']);
  });

  it('still sorts when a header is clicked without dragging', () => {
    render(<Harness />);
    const header = screen.getByRole('button', { name: 'Organization' });

    pressPointer(header, 0, 450);
    movePointerTo(0, 452);
    fireEvent(window, new MouseEvent('pointerup'));
    fireEvent.click(header);

    expect(onSortChange).toHaveBeenCalledWith('organization', 'asc');
    expect(headers()).toEqual(DEFAULT_HEADERS);
  });

  it('slots columns missing from a saved order beside their neighbors', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        order: ['capacity', 'id', 'organization', 'removed'],
        hidden: [],
      }),
    );
    render(<Harness />);

    expect(headers().slice(0, 6)).toEqual([
      'Shelter',
      'Capacity',
      'ID',
      'Status',
      'Address',
      'Organization',
    ]);
    expect(headers()).toHaveLength(12);
  });

  it.each(['{oops', '"text"', '{"order":5,"hidden":[1]}'])(
    'falls back to the defaults when saved choices are %s',
    (saved) => {
      localStorage.setItem(STORAGE_KEY, saved);
      render(<Harness />);

      expect(headers()).toEqual(DEFAULT_HEADERS);
    },
  );

  it('does not allow hiding or moving the shelter name', () => {
    render(<Harness />);
    openMenu();

    const checkbox = screen.getByLabelText<HTMLInputElement>(
      'Shelter (always first)',
    );
    expect(checkbox.disabled).toBe(true);
    expect(
      screen.queryByRole('button', { name: 'Reorder Shelter' }),
    ).toBeNull();
  });

  it('copies the ID without opening the shelter', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<Harness />);

    const button = screen.getByRole('button', { name: 'Copy ID 12345' });
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.click(button);

    expect(writeText).toHaveBeenCalledWith('12345');
    expect(onRowClick).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Copied ID 12345' }),
      ).toBeTruthy(),
    );
    expect(screen.getByRole('status').textContent).toBe(
      'Shelter ID 12345 copied',
    );
  });

  it('says so when the browser blocks copying', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(
      <>
        <Harness />
        <ToastContainer />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy ID 12345' }));

    expect(await screen.findByText('Copy failed')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Copied ID 12345' }),
    ).toBeNull();
  });

  it('opens the shelter when the row is clicked', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText(SHELTER.name ?? ''));

    expect(onRowClick).toHaveBeenCalledWith(SHELTER, 0);
  });

  it.each([
    ['ID', 'id'],
    ['Last updated', 'updatedAt'],
  ])('sorts by %s', (label, column) => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: label }));

    expect(onSortChange).toHaveBeenCalledWith(column, 'asc');
  });

  it('only offers sorting the backend supports', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Organization' }));
    expect(onSortChange).toHaveBeenCalledWith('organization', 'asc');

    expect(screen.queryByRole('button', { name: 'Address' })).toBeNull();
  });
});
