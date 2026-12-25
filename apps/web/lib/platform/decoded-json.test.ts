import { describe, expect, it } from 'vitest';
import { parseDecimal } from '@naitikos/core';

import { decodedToJson } from './decoded-json';

describe('decodedToJson', () => {
  it('turns a decimal into its exact quantity string, so the response can be serialised', () => {
    const value = parseDecimal('75.2');
    if (value === null) throw new Error('fixture');

    const json = decodedToJson({ kind: 'number', value, unit: 'kg' });

    expect(json).toEqual({ kind: 'number', value: '75.200000', unit: 'kg' });
    expect(() => JSON.stringify(json)).not.toThrow();
  });

  it('passes the other kinds through unchanged', () => {
    expect(decodedToJson({ kind: 'integer', value: 4 })).toEqual({ kind: 'integer', value: 4 });
    expect(decodedToJson({ kind: 'category', value: 'good', ordinal: 2 })).toEqual({ kind: 'category', value: 'good', ordinal: 2 });
    expect(decodedToJson(null)).toBeNull();
  });
});
