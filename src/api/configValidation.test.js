import { describe, expect, test } from 'vitest';
import { getSafeExternalUrl, getSafeIconClass } from './configValidation';

describe('getSafeIconClass', () => {
  test('accepts a single Flaticon class name', () => {
    expect(getSafeIconClass('fi-ts-tents')).toBe('fi-ts-tents');
  });

  test('safely extracts a class from the previous icon format', () => {
    expect(getSafeIconClass('<i class="fi fi-ts-tents"></i>')).toBe('fi-ts-tents');
  });

  test('rejects arbitrary HTML and invalid class names', () => {
    expect(getSafeIconClass('<i class="fi fi-ts-tents" onclick="alert(1)"></i>')).toBeNull();
    expect(getSafeIconClass('fi-ts-tents other-class')).toBeNull();
  });
});

describe('getSafeExternalUrl', () => {
  test.each(['https://example.com', 'http://example.com/path'])(
    'accepts HTTP(S) URL %s',
    (value) => {
      expect(getSafeExternalUrl(value)).toBe(new URL(value).href);
    },
  );

  test.each(['javascript:alert(1)', 'data:text/html,hi', 'not a URL'])(
    'rejects unsafe or invalid URL %s',
    (value) => {
      expect(getSafeExternalUrl(value)).toBeNull();
    },
  );
});
