import CookieManager from '@preeternal/react-native-cookie-manager';
import { readClarityCookieHeaderHmis } from './readClarityCookieHeaderHmis';

vi.mock('@preeternal/react-native-cookie-manager', () => ({
  __esModule: true,
  default: { getCookieHeader: vi.fn(() => Promise.resolve('session=abc')) },
}));

describe('readClarityCookieHeaderHmis', () => {
  it('reads the WebKit store, where the sign-in session lives', () => {
    readClarityCookieHeaderHmis('https://hmis.example.com');

    expect(vi.mocked(CookieManager.getCookieHeader)).toHaveBeenCalledWith(
      'https://hmis.example.com',
      true,
    );
  });
});
