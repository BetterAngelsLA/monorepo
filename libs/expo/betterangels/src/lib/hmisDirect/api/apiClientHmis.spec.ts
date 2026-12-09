import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClientHmis } from './apiClientHmis';
import { ErrorHmisDirect, isAuthErrorHmisDirect } from './errors';

const mocks = vi.hoisted(() => {
  class MockErrorHmis extends Error {
    status: number;
    data?: unknown;

    constructor(message: string, status: number, data?: unknown) {
      super(message);
      this.name = 'ErrorHmis';
      this.status = status;
      this.data = data;
    }
  }

  return {
    ErrorHmis: MockErrorHmis,
    hmisToken: 'token-1' as string | null,
  };
});

// The clients barrel pulls in expo-modules-core, which vitest-native cannot
// strip; provide only the surface `ApiClient` uses.
vi.mock('@monorepo/expo/shared/clients', () => ({
  ErrorHmis: mocks.ErrorHmis,
  getAuthHeadersHmis: () =>
    Promise.resolve({
      Accept: 'application/json, text/plain, */*',
      'X-Requested-With': 'XMLHttpRequest',
      ...(mocks.hmisToken
        ? { Authorization: `Bearer ${mocks.hmisToken}` }
        : {}),
    }),
  HEADER_NAMES: {
    CONTENT_TYPE: 'Content-Type',
    USER_AGENT: 'User-Agent',
    ACCEPT: 'Accept',
    X_REQUESTED_WITH: 'X-Requested-With',
  },
  HEADER_VALUES: {
    CONTENT_TYPE_JSON: 'application/json',
    ACCEPT_JSON_ALL: 'application/json, text/plain, */*',
    X_REQUESTED_WITH_AJAX: 'XMLHttpRequest',
  },
  HMIS_AUTH_DOMAIN_STORAGE_KEY: 'hmis_auth_domain',
  MODERN_BROWSER_USER_AGENT: 'Mozilla/5.0 (test)',
}));

const BASE_URL = 'https://hmis.test.invalid';

const responseWith = (status: number, body = '') => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: String(status),
  text: () => Promise.resolve(body),
});

const fetchMock = vi.fn();

const setStoredToken = (token: string | null) => {
  mocks.hmisToken = token;
  vi.mocked(AsyncStorage.getItem).mockResolvedValue(BASE_URL);
};

describe('ApiClient.checkSession (session probe)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
  });

  it('probes /api1/current-user with the stored HMIS token', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"id":42}'));

    const client = createApiClientHmis(BASE_URL);

    await expect(client.checkSession()).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/api1/current-user?fields=id`);
    expect((init.headers as Headers).get('Authorization')).toBe(
      'Bearer token-1',
    );
  });

  it('forwards an AbortSignal to fetch so callers can bound the probe', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"id":42}'));
    const controller = new AbortController();

    const client = createApiClientHmis(BASE_URL);
    await client.checkSession({ signal: controller.signal });

    const [, init] = fetchMock.mock.calls[0];
    expect((init as RequestInit).signal).toBe(controller.signal);
  });

  it('classifies a 401 (expired token) as an auth error', async () => {
    setStoredToken('expired-token');
    fetchMock.mockResolvedValueOnce(responseWith(401, '{"status":401}'));

    const client = createApiClientHmis(BASE_URL);

    const error = await client.checkSession().catch((err) => err);

    expect(error).toBeInstanceOf(ErrorHmisDirect);
    expect(isAuthErrorHmisDirect(error)).toBe(true);
  });

  it('does not fast-fail without a token — the cookie session is the auth', async () => {
    setStoredToken(null);
    fetchMock.mockResolvedValueOnce(responseWith(401, '{"status":401}'));

    const client = createApiClientHmis(BASE_URL);

    const error = await client.checkSession().catch((err) => err);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(ErrorHmisDirect);
    expect(isAuthErrorHmisDirect(error)).toBe(true);
  });

  it('does not classify a 500 as an auth error', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(500, 'oops'));

    const client = createApiClientHmis(BASE_URL);

    const error = await client.checkSession().catch((err) => err);

    expect(error).toBeInstanceOf(ErrorHmisDirect);
    expect(isAuthErrorHmisDirect(error)).toBe(false);
  });

  it('does not classify a network failure as an auth error', async () => {
    setStoredToken('token-1');
    fetchMock.mockRejectedValueOnce(new Error('Network request failed'));

    const client = createApiClientHmis(BASE_URL);

    const error = await client.checkSession().catch((err) => err);

    expect(error).toBeInstanceOf(ErrorHmisDirect);
    expect(isAuthErrorHmisDirect(error)).toBe(false);
  });
});

describe('ApiClient.getClientHistory (client history)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
  });

  it('treats explicitly-undefined payload entries as absent, keeping the defaults', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientHistory('123', {
      deleted: undefined,
      page: undefined,
      per_page: undefined,
    });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE_URL}/api1/clients/123/history?deleted=0&page=1&per_page=50`,
    );
  });

  it('overlays defined payload entries on the defaults', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientHistory('123', { page: '2', per_page: undefined });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE_URL}/api1/clients/123/history?deleted=0&page=2&per_page=50`,
    );
  });
});

describe('ApiClient.getClientPrograms (client programs)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
  });

  it('requests the client-programs endpoint with the default query and fields', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientPrograms('123');

    const [url] = fetchMock.mock.calls[0];
    const [path, queryString] = url.split('?');
    const query = new URLSearchParams(queryString);

    expect(path).toBe(`${BASE_URL}/api1/clients/123/client-programs`);
    expect(query.get('deleted')).toBe('0');
    expect(query.get('sort')).toBe('-start_date');
    expect(query.get('page')).toBe('1');
    expect(query.get('per_page')).toBe('50');

    const fields = query.get('fields')?.split(',') ?? [];
    expect(fields).toContain('program.name');
    expect(fields).toContain('referralNotDeleted.status');
    // Household members are deliberately not requested yet.
    expect(
      fields.some((field) => field.startsWith('groupAllProgramMembers')),
    ).toBe(false);
  });

  it('treats explicitly-undefined payload entries as absent, keeping the defaults', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientPrograms('123', {
      deleted: undefined,
      sort: undefined,
      page: undefined,
      per_page: undefined,
    });

    const [url] = fetchMock.mock.calls[0];
    const query = new URLSearchParams(url.split('?')[1]);

    expect(query.get('deleted')).toBe('0');
    expect(query.get('sort')).toBe('-start_date');
    expect(query.get('page')).toBe('1');
    expect(query.get('per_page')).toBe('50');
  });

  it('overlays defined payload entries on the defaults', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientPrograms('123', { page: '2', per_page: undefined });

    const [url] = fetchMock.mock.calls[0];
    const query = new URLSearchParams(url.split('?')[1]);

    expect(query.get('page')).toBe('2');
    expect(query.get('per_page')).toBe('50');
  });

  it('joins the `fields` payload override into the query', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientPrograms('123', { fields: ['id', 'program.name'] });

    const [url] = fetchMock.mock.calls[0];
    const query = new URLSearchParams(url.split('?')[1]);

    expect(query.get('fields')).toBe('id,program.name');
  });
});

describe('ApiClient program enrollment (dynamic forms)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
  });

  it('fetches the client available programs with the template screen', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getAvailablePrograms('123');

    const [url] = fetchMock.mock.calls[0];
    const [path, queryString] = url.split('?');
    const query = new URLSearchParams(queryString);

    expect(path).toBe(`${BASE_URL}/api1/clients/123/available-programs`);
    expect(query.get('expand')).toBe('template');
    expect(query.get('per_page')).toBe('50');
    expect(query.get('fields')?.split(',')).toContain('template.enroll_screen');
  });

  it('fetches a screen with its fields, options and constraints', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"screenFields":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getScreen(266);

    const [url] = fetchMock.mock.calls[0];
    const [path, queryString] = url.split('?');
    const query = new URLSearchParams(queryString);
    const fields = query.get('fields')?.split(',') ?? [];

    expect(path).toBe(`${BASE_URL}/api1/screens/266`);
    expect(query.get('expand')).toBe('screenFields');
    expect(fields).toContain('screenFields.constraintConditions');
    expect(fields).toContain('screenFields.options.*');
    expect(fields).toContain('screenFields.field.name');
  });

  it('fetches the empty enrollment Clarity seeds the form with', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(
      responseWith(200, '{"screenValues":{"program_date":"2026-12-07"}}'),
    );

    const client = createApiClientHmis(BASE_URL);

    await client.getEmptyEnrolment('123', 11);

    const [url] = fetchMock.mock.calls[0];
    const [path, queryString] = url.split('?');
    const query = new URLSearchParams(queryString);

    expect(path).toBe(`${BASE_URL}/api1/clients/123/programs/11/enroll/empty`);
    expect(query.get('fields')).toBe('*,screenValues.*');
  });
});

describe('ApiClient.createNote (note create)', () => {
  const payload = {
    clientNote: { title: 'Title', note: 'Body', date: '2026-12-04' },
    fields: 'id',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
  });

  it('posts a plain client note when there is no program', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(201, '{"id":703}'));

    const client = createApiClientHmis(BASE_URL);

    await client.createNote('479', payload);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/api1/clients/479/client-notes`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(payload);
  });

  it('posts a program-scoped note when a program is selected', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(201, '{"id":704}'));

    const client = createApiClientHmis(BASE_URL);

    await client.createNote('479', payload, '42');

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE_URL}/api1/clients/479/client-programs/42/client-notes`,
    );
  });
});

describe('ApiClient file metadata', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
    setStoredToken('token-1');
  });

  it('lists file categories under /api1', async () => {
    fetchMock.mockResolvedValueOnce(
      responseWith(200, '{"items":[{"id":1,"name":"A","status":1}]}'),
    );

    const client = createApiClientHmis(BASE_URL);
    const { data } = await client.getFileCategories();

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE_URL}/api1/client-file-categories?page=1&per_page=50&sort=name`,
    );
    expect(data.items).toEqual([{ id: 1, name: 'A', status: 1 }]);
  });

  it('lists file names and one client files', async () => {
    fetchMock
      .mockResolvedValueOnce(responseWith(200, '{"items":[]}'))
      .mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);
    await client.getFileNames();
    await client.getClientFiles('c1', { page: '2', per_page: '50' });

    const [namesUrl] = fetchMock.mock.calls[0];
    const [filesUrl] = fetchMock.mock.calls[1];
    expect(namesUrl).toBe(
      `${BASE_URL}/api1/client-file-names?page=1&per_page=50&sort=name`,
    );
    expect(filesUrl).toBe(
      `${BASE_URL}/api1/clients/c1/client-files?page=2&per_page=50`,
    );
  });

  it('posts the base64 upload body', async () => {
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"id":9}'));

    const client = createApiClientHmis(BASE_URL);
    await client.uploadClientFile('c1', {
      clientFile: { ref_category: 1, ref_file_name: 2, private: false },
      base64_file_content: 'data:application/pdf;base64,abc',
      file_name: 'doc.pdf',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/api1/clients/c1/client-files`);
    expect((init as RequestInit).method).toBe('POST');
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      clientFile: { ref_category: 1, ref_file_name: 2, private: false },
      base64_file_content: 'data:application/pdf;base64,abc',
      file_name: 'doc.pdf',
    });
  });
});

describe('ApiClient file list defaults', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
    setStoredToken('token-1');
  });

  it('keeps the alphabetical sort when a caller overrides only the page', async () => {
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);
    await client.getFileCategories({ page: '3' });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE_URL}/api1/client-file-categories?page=3&per_page=50&sort=name`,
    );
  });
});

describe('ApiClient.deleteClientFile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
    setStoredToken('token-1');
  });

  it('deletes one client file', async () => {
    fetchMock.mockResolvedValueOnce(responseWith(200, '{}'));

    const client = createApiClientHmis(BASE_URL);
    await client.deleteClientFile('c1', 9);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/api1/clients/c1/client-files/9`);
    expect((init as RequestInit).method).toBe('DELETE');
  });
});

describe('ApiClient note author expansion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
  });

  it('asks the note read to expand the author and agency', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"id":709}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientNote('1', '709');

    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain('/api1/clients/1/client-notes/709?');
    expect(url).toContain('expand=user%2Cagency%2Cclient');
    expect(url).toContain('user.first_name');
    expect(url).toContain('user.last_name');
    expect(url).toContain('agency.name');
    expect(url).toContain('client.first_name');
  });

  it('asks the notes list for the same author fields', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.getClientNotes('1');

    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain('/api1/clients/1/client-notes?');
    expect(url).toContain('expand=user%2Cagency');
    expect(url).toContain('user.first_name');
  });
});

describe('ApiClient client landing list', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.hmisToken = 'token-1';
  });

  it('asks Clarity for recently searched clients when there is no search', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.searchClients({ search: '', recentlySearched: true });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/api1/clients/long?with_links=0`);

    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      page: 1,
      recently_searched: 1,
      total_count_limit: 1000,
    });
    expect(body.search).toBeUndefined();
  });

  it('keeps the normal search body for a typed term', async () => {
    setStoredToken('token-1');
    fetchMock.mockResolvedValueOnce(responseWith(200, '{"items":[]}'));

    const client = createApiClientHmis(BASE_URL);

    await client.searchClients({ search: 'qa' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/api1/clients/long`);

    const body = JSON.parse(init.body as string);
    expect(body.search).toBe('qa');
    expect(body.recently_searched).toBeUndefined();
  });
});
