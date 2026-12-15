import { HmisTransport } from './transportHmis';

const mocks = vi.hoisted(() => ({
  readCsrfToken: vi.fn(async () => 'token-1'),
  refreshCsrfToken: vi.fn(async () => 'token-2'),
}));

vi.mock('@monorepo/expo/shared/clients', () => ({
  ErrorHmis: class ErrorHmis extends Error {
    status: number;
    data?: unknown;
    constructor(message: string, status: number, data?: unknown) {
      super(message);
      this.status = status;
      this.data = data;
    }
  },
  getAuthHeadersHmis: async () => ({ Authorization: 'Bearer bearer-1' }),
  HEADER_NAMES: { USER_AGENT: 'User-Agent', CONTENT_TYPE: 'Content-Type' },
  HEADER_VALUES: { CONTENT_TYPE_JSON: 'application/json' },
  MODERN_BROWSER_USER_AGENT: 'browser',
}));

vi.mock('./csrfHmis', () => ({
  CSRF_HEADER_NAME: 'X-YII-XSRF-TOKEN',
  readCsrfToken: mocks.readCsrfToken,
  refreshCsrfToken: mocks.refreshCsrfToken,
}));

vi.mock('./utils/getHmisAuthDomainHost', () => ({
  getHmisAuthDomainHost: async () => 'clarity.test',
}));

vi.mock('./utils/parseHmisBody', () => ({
  parseHmisBody: (text: string) => JSON.parse(text),
}));

class FakeXHR {
  static instances: FakeXHR[] = [];

  upload: { onprogress?: (event: unknown) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  status = 0;
  statusText = '';
  responseText = '';
  withCredentials = false;
  body?: unknown;
  headers: Record<string, string> = {};
  open = vi.fn();
  send = vi.fn((body: unknown) => {
    this.body = body;
  });
  abort = vi.fn(() => this.onabort?.());
  setRequestHeader = vi.fn((key: string, value: string) => {
    this.headers[key] = value;
  });

  constructor() {
    FakeXHR.instances.push(this);
  }
}

describe('HmisTransport.upload', () => {
  beforeEach(() => {
    FakeXHR.instances = [];
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    mocks.readCsrfToken.mockResolvedValue('token-1');
    mocks.refreshCsrfToken.mockResolvedValue('token-2');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reports byte progress over XHR and resolves the parsed body', async () => {
    const transport = new HmisTransport('https://clarity.test');
    const onProgress = vi.fn();
    const onBodySent = vi.fn();
    const request = transport.upload(
      '/api1/x',
      { hello: 'world' },
      { onProgress, onBodySent },
    );

    await vi.waitFor(() => expect(FakeXHR.instances).toHaveLength(1));
    const xhr = FakeXHR.instances[0];
    await vi.waitFor(() => expect(xhr.send).toHaveBeenCalled());

    xhr.upload.onprogress?.({
      lengthComputable: true,
      loaded: 50,
      total: 100,
    });
    xhr.upload.onprogress?.({
      lengthComputable: true,
      loaded: 100,
      total: 100,
    });
    xhr.upload.onprogress?.({
      lengthComputable: true,
      loaded: 100,
      total: 100,
    });
    xhr.status = 200;
    xhr.responseText = '{"ok":true}';
    xhr.onload?.();

    await expect(request).resolves.toMatchObject({ data: { ok: true } });
    expect(onProgress).toHaveBeenCalledWith({
      bytesSent: 50,
      totalBytes: 100,
    });
    expect(onBodySent).toHaveBeenCalledTimes(1);
    expect(xhr.headers['X-YII-XSRF-TOKEN']).toBe('token-1');
    expect(xhr.headers.Authorization).toBe('Bearer bearer-1');
    expect(xhr.body).toBe('{"hello":"world"}');
  });

  it('sends multipart bodies without a JSON content type', async () => {
    const transport = new HmisTransport('https://clarity.test');
    const formData = new FormData();
    formData.append('FileForm[uploadedFile]', 'photo' as unknown as Blob);
    const request = transport.upload('/api1/clients/1/photo/upload', formData);

    await vi.waitFor(() => expect(FakeXHR.instances).toHaveLength(1));
    const xhr = FakeXHR.instances[0];
    await vi.waitFor(() => expect(xhr.send).toHaveBeenCalled());

    expect(xhr.body).toBe(formData);
    expect(xhr.headers['Content-Type']).toBeUndefined();

    xhr.status = 200;
    xhr.responseText = '{"ok":true}';
    xhr.onload?.();

    await expect(request).resolves.toMatchObject({ data: { ok: true } });
  });

  it('retries a CSRF mismatch once with a fresh token', async () => {
    const transport = new HmisTransport('https://clarity.test');
    const request = transport.upload('/api1/x', {});
    await vi.waitFor(() => expect(FakeXHR.instances).toHaveLength(1));

    const first = FakeXHR.instances[0];
    await vi.waitFor(() => expect(first.send).toHaveBeenCalled());
    first.status = 403;
    first.responseText = '{"message":"CSRF token mismatch."}';
    first.onload?.();

    await vi.waitFor(() => expect(FakeXHR.instances).toHaveLength(2));
    const second = FakeXHR.instances[1];
    await vi.waitFor(() => expect(second.send).toHaveBeenCalled());
    second.status = 200;
    second.responseText = '{"ok":true}';
    second.onload?.();

    await expect(request).resolves.toMatchObject({ data: { ok: true } });
    expect(second.headers['X-YII-XSRF-TOKEN']).toBe('token-2');
  });

  it('rejects immediately when the signal is already aborted', async () => {
    const transport = new HmisTransport('https://clarity.test');
    const controller = new AbortController();
    controller.abort();

    await expect(
      transport.upload('/api1/x', {}, { signal: controller.signal }),
    ).rejects.toMatchObject({ status: 0 });
  });

  it('aborts the XHR when the signal aborts', async () => {
    const transport = new HmisTransport('https://clarity.test');
    const controller = new AbortController();
    const request = transport.upload(
      '/api1/x',
      {},
      { signal: controller.signal },
    );

    await vi.waitFor(() => expect(FakeXHR.instances).toHaveLength(1));
    const xhr = FakeXHR.instances[0];
    await vi.waitFor(() => expect(xhr.send).toHaveBeenCalled());

    controller.abort();

    await expect(request).rejects.toMatchObject({ status: 0 });
    expect(xhr.abort).toHaveBeenCalled();
  });
});
