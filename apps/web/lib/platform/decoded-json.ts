/**
 * A {@link DecodedValue} in a shape `JSON.stringify` accepts.
 *
 * A `number` decodes to an exact `Decimal`, whose `unscaled` part is a
 * `BigInt`, and `NextResponse.json` throws on any BigInt ("Do not know how to
 * serialize a BigInt"). Every route that returned `decodeValue(...)` as-is
 * therefore answered 500 the moment a decimal metric had a row: body weight on
 * `/api/observations` (the Composition page never left its skeleton), a sleep
 * duration on `/api/close` (an already-answered Close could not be reopened).
 *
 * The decimal goes over the wire as its exact quantity string, the same digits
 * Postgres holds. No client reads the structured value — the Close form uses
 * the raw stored string — so this changes no rendering, only stops the throw.
 */

import type { DecodedValue } from '@naitikos/core';
import { toQuantityString } from '@naitikos/core';

export type DecodedJson =
  | { readonly kind: 'number'; readonly value: string; readonly unit: string }
  | Exclude<DecodedValue, { readonly kind: 'number' }>;

export function decodedToJson(decoded: DecodedValue | null): DecodedJson | null {
  if (decoded === null) return null;
  if (decoded.kind === 'number') return { kind: 'number', value: toQuantityString(decoded.value), unit: decoded.unit };
  return decoded;
}
