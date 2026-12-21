import { render } from '@testing-library/react-native';
import { describe, expect, it, vi } from 'vitest';
import { NoteViewHmis } from './NoteViewHmis';

const mocks = vi.hoisted(() => ({
  note: {
    id: '709',
    title: 'E2E partial',
    date: '2026-12-07',
    note: 'E2E partial note body',
    ref_user: 32,
    client: { first_name: 'Johnzo', last_name: 'Smith' },
    user: { first_name: 'Paul', last_name: 'Vecchio' },
    agency: { name: 'System' },
  },
  location: {
    point: [-118.25, 34.05],
    address: { street: '727 West 7th Street' },
  } as { point?: number[]; address: { street: string } },
}));

vi.mock('expo-router', () => ({
  useNavigation: () => ({ setOptions: vi.fn() }),
  useRouter: () => ({ navigate: vi.fn() }),
  useFocusEffect: vi.fn(),
}));

vi.mock('@monorepo/ba-platform', () => ({
  useApiConfig: () => ({ apiUrl: 'https://api.dev.betterangels.la' }),
}));

vi.mock('@monorepo/expo/shared/ui-components', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    TextBold: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
    TextRegular: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
    TextButton: () => null,
  };
});

vi.mock('../../../hmisDirect/hooks', () => ({
  useClientNoteHmis: () => ({
    data: mocks.note,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useHmisRelink: () => ({ relink: vi.fn() }),
}));

vi.mock('../../../hooks', () => ({
  useSnackbar: () => ({ showSnackbar: vi.fn() }),
}));

vi.mock('../utils/useApplyNoteLinksHmis', () => ({
  useApplyNoteLinksHmis: () => ({
    applyLocation: vi.fn(),
    applyServices: vi.fn(),
    applyTasks: vi.fn(),
  }),
}));

vi.mock('../pendingAttachHmis', () => ({
  getPendingAttachHmis: () => Promise.resolve(null),
  storePendingAttachHmis: vi.fn(),
  clearPendingAttachHmis: vi.fn(),
  retryPendingAttachStepsHmis: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({
  useQuery: () => ({
    data: {
      hmisNoteLinkages: {
        location: mocks.location,
        providedServices: [{ service: { label: 'est' } }],
        requestedServices: [{ service: { label: 'ddd' } }],
        tasks: [],
      },
    },
    refetch: vi.fn(),
  }),
}));

vi.mock('../../Note/NoteTitle', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    default: ({ note }: { note: { purpose: string; interactedAt: string } }) =>
      React.createElement(Text, { testID: 'title' }, note.purpose),
  };
});

vi.mock('../../Note/NoteClient', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    default: ({
      clientProfile,
    }: {
      clientProfile: { firstName: string; lastName: string };
    }) =>
      React.createElement(
        Text,
        { testID: 'client' },
        `${clientProfile.firstName} ${clientProfile.lastName}`,
      ),
  };
});

vi.mock('../../Note/NoteByline', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    default: ({
      createdBy,
      organization,
    }: {
      createdBy: { firstName: string; lastName: string };
      organization: { name: string } | null;
    }) =>
      React.createElement(
        Text,
        { testID: 'byline' },
        `${createdBy.firstName} ${createdBy.lastName} / ${organization?.name}`,
      ),
  };
});

vi.mock('../../Note/NoteLocation', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    default: ({
      note,
    }: {
      note: { location: { address: { street: string } } };
    }) =>
      React.createElement(
        Text,
        { testID: 'location' },
        note.location.address.street,
      ),
  };
});

vi.mock('../../Note/NoteServices', async () => {
  const React = await import('react');
  const { Text } = await import('react-native');
  return {
    default: ({
      note,
    }: {
      note: {
        providedServices: { service: { label: string } }[];
        requestedServices: { service: { label: string } }[];
      };
    }) =>
      React.createElement(
        Text,
        { testID: 'services' },
        [
          ...note.requestedServices.map((item) => item.service.label),
          ...note.providedServices.map((item) => item.service.label),
        ].join(','),
      ),
  };
});

vi.mock('../../../ui-components', () => ({
  MainScrollContainer: ({ children }: { children: React.ReactNode }) =>
    children,
}));

vi.mock('../../../navigation', () => ({
  HeaderSlot: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('./ClarityNoteBodyHmis', () => ({
  ClarityNoteBodyHmis: () => null,
  getClarityNoteBodyHmis: () => ({ hasContent: true, safeHtml: '' }),
}));

describe('NoteViewHmis summary mapping', () => {
  it('maps Clarity note, author, client, location and services', async () => {
    const view = await render(
      <NoteViewHmis clientHmisId="1" noteHmisId="709" />,
    );

    expect(view.getByTestId('title').props.children).toBe('E2E partial');
    expect(view.getByTestId('client').props.children).toBe('Johnzo Smith');
    expect(view.getByTestId('byline').props.children).toBe(
      'Paul Vecchio / System',
    );
    expect(view.getByTestId('location').props.children).toBe(
      '727 West 7th Street',
    );
    expect(view.getByTestId('services').props.children).toBe('ddd,est');
  });

  it('does not render the map for a street-only location', async () => {
    mocks.location = { address: { street: '727 West 7th Street' } };

    const view = await render(
      <NoteViewHmis clientHmisId="1" noteHmisId="709" />,
    );

    expect(view.queryByTestId('location')).toBeNull();
  });
});
