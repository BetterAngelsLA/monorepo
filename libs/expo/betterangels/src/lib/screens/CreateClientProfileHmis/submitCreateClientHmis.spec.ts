import { fullNameFormEmptyState } from '../ClientEditHmis/basicForms/FullName/formSchema';
import { submitCreateClientHmis } from './submitCreateClientHmis';

const formData = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  alias: '',
  nameMiddle: 'B',
  nameQuality: undefined,
  nameSuffix: undefined,
};

const createApi = () => ({
  createClient: vi.fn(),
  createClientProgram: vi.fn(),
});

describe('submitCreateClientHmis', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates the client and enrols it in the default program', async () => {
    const apiClient = createApi();

    apiClient.createClient.mockResolvedValue({
      data: { id: 77 },
      debugInfo: {},
    });
    apiClient.createClientProgram.mockResolvedValue({ data: {}, debugInfo: {} });

    await expect(
      submitCreateClientHmis({ formData, apiClient }),
    ).resolves.toEqual({ status: 'created', clientId: '77' });

    expect(apiClient.createClient).toHaveBeenCalledWith(
      expect.objectContaining({
        client: expect.objectContaining({
          first_name: 'Ada',
          last_name: 'Lovelace',
          name_quality: 2,
        }),
      }),
    );
    expect(apiClient.createClientProgram).toHaveBeenCalledWith(
      '77',
      expect.objectContaining({ programId: 2 }),
    );
  });

  it('keeps a created client when the enrolment fails', async () => {
    const apiClient = createApi();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    apiClient.createClient.mockResolvedValue({
      data: { id: 77 },
      debugInfo: {},
    });
    apiClient.createClientProgram.mockRejectedValue(new Error('nope'));

    await expect(
      submitCreateClientHmis({ formData, apiClient }),
    ).resolves.toEqual({
      status: 'createdWithEnrolmentFailure',
      clientId: '77',
    });
    expect(errorSpy).toHaveBeenCalledWith(
      '[createClientProgram] enrolment failed',
      { name: 'Error' },
    );
  });

  it('does not enrol when the create fails, and logs the name only', async () => {
    const apiClient = createApi();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = Object.assign(new Error('leaky payload'), {
      message: 'leaky payload',
    });

    apiClient.createClient.mockRejectedValue(failure);

    const result = await submitCreateClientHmis({ formData, apiClient });

    expect(result.status).toBe('failed');
    expect(apiClient.createClientProgram).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      '[createClientProfileHmis] create failed',
      { name: 'Error' },
    );
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('leaky payload');
  });

  it('falls back to valid name ordinals', async () => {
    const apiClient = createApi();

    apiClient.createClient.mockResolvedValue({
      data: { id: 1 },
      debugInfo: {},
    });
    apiClient.createClientProgram.mockResolvedValue({ data: {}, debugInfo: {} });

    await submitCreateClientHmis({
      formData: { ...fullNameFormEmptyState, firstName: 'A', lastName: 'B' },
      apiClient,
    });

    expect(apiClient.createClient).toHaveBeenCalledWith(
      expect.objectContaining({
        client: expect.objectContaining({
          name_quality: 2,
        }),
        screenValues: expect.objectContaining({ name_suffix: 9 }),
      }),
    );
  });
});
