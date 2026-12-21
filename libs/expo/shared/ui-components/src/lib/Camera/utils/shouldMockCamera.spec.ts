import { describe, expect, it } from 'vitest';
import { shouldMockCameraFor } from './shouldMockCamera';

describe('shouldMockCameraFor', () => {
  const simulator = {
    isIos: true,
    isSimulator: true,
    isEasE2eMode: false,
    mockCameraRequestedLocally: false,
  };

  it('mocks the camera on an iOS simulator when requested', () => {
    expect(shouldMockCameraFor({ ...simulator, isEasE2eMode: true })).toBe(
      true,
    );
    expect(
      shouldMockCameraFor({ ...simulator, mockCameraRequestedLocally: true }),
    ).toBe(true);
  });

  it('never mocks a physical device', () => {
    expect(
      shouldMockCameraFor({
        ...simulator,
        isSimulator: false,
        isEasE2eMode: true,
        mockCameraRequestedLocally: true,
      }),
    ).toBe(false);
  });

  it('does not mock Android, even in E2E mode', () => {
    expect(
      shouldMockCameraFor({
        ...simulator,
        isIos: false,
        isEasE2eMode: true,
      }),
    ).toBe(false);
  });
});
