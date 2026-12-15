import { describe, expect, it } from 'vitest';
import { splitAddress } from './splitAddress';

describe('splitAddress', () => {
  it.each([
    [
      '1234 S Main St, Los Angeles, CA 90015, USA',
      '1234 S Main St',
      'Los Angeles, CA 90015',
    ],
    [
      '1234 S Main St, Los Angeles, CA, USA 90015',
      '1234 S Main St',
      'Los Angeles, CA 90015',
    ],
    [
      '1234 S Main St, Los Angeles, CA, USA',
      '1234 S Main St',
      'Los Angeles, CA',
    ],
    [
      '1234 S Main St, Los Angeles, CA 90015, United States',
      '1234 S Main St',
      'Los Angeles, CA 90015',
    ],
    [
      '1234 S Main St, Unit 5, Los Angeles, CA 90015',
      '1234 S Main St, Unit 5',
      'Los Angeles, CA 90015',
    ],
  ])('splits %s', (address, primary, secondary) => {
    expect(splitAddress(address)).toEqual({ primary, secondary });
  });

  it('keeps a city-only address on one line', () => {
    expect(splitAddress('Los Angeles, CA, USA')).toEqual({
      primary: 'Los Angeles, CA',
    });
  });

  it.each(['1234 S Main St', 'Somewhere, Nevada', 'CA, USA', ''])(
    'leaves %j as it is',
    (address) => {
      expect(splitAddress(address)).toEqual({ primary: address });
    },
  );
});
