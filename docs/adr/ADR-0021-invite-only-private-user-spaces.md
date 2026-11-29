# ADR-0021: Invite-only accounts use isolated personal data stores

**Status:** Implemented, 29 November 2026  
**Date:** 30 September 2026  
**Decision owner:** Product owner

## Context

The product was built around C1 in `docs/BLUEPRINT.md`: one person writes to
one database. `profile` enforces that invariant, and the auth identity
repository binds every provider subject to the same fixed profile. Personal
domain tables do not carry a profile or tenant key. Repository queries
therefore treat the rows in the application database as one person's record.

An invitation that merely creates another Supabase Auth user, adds their email
to `AUTH_ALLOWLIST`, or creates another `profile` row would not create private
data separation. The existing app would still read and write the same domain
rows. The records include health, mental health, financial, and other sensitive
information, so this would expose the existing owner's record to the invitee.

## Decision

Invite-only registration must give every human a separate personal data store.
It must not share domain rows between profiles. The existing database remains
the current owner's personal store. An invited account starts with an empty
store and an independent profile. An invitation is not redeemable until that
store has been provisioned and the application can route every read and write
to it.

The invite flow must collect and bind all three values: normalized email,
display name, and a single-use invitation token. Email alone is insufficient
to create a profile. The invitation is bound to the exact email and display
name the inviter entered; accepting it must not let a registrant select a
different identity or access another person's store.

## Required implementation properties

1. **Independent storage:** each account has its own database or an equally
   strong isolation boundary. The boundary covers every table, file, import,
   background job, export, AI context, and audit entry containing personal
   data.
2. **Explicit routing:** verified server identity resolves to exactly one
   provisioned store. Missing, ambiguous, or unavailable routing fails closed;
   it never falls back to the current owner's database.
3. **Private empty start:** a new account receives no copy of the existing
   owner's data, settings, files, AI history, or integration credentials.
4. **Atomic invitation lifecycle:** invitations expire, are single-use, are
   stored as token hashes, and are consumed only after email verification and
   successful store provisioning.
5. **Owner-only management:** only an authenticated owner may issue or revoke
   invitations. The owner can see pending, accepted, expired, and revoked
   states without seeing another person's personal content.
6. **Auditable operations:** issue, revoke, accept, provisioning failure, and
   routing changes are recorded without storing invitation secrets.
7. **No premature account access:** an Auth account without a provisioned
   private store is sent to a setup/pending page and cannot reach application
   data routes.

## Implementation sequence

1. Replace the fixed singleton profile model with a control-plane identity and
   invitation model while keeping the existing owner mapped to the current
   store.
2. Add a server-side store registry and a database router keyed by the verified
   identity. Remove process-wide assumptions that one `getDb()` handle serves
   every user. Require store context at every personal-data access path.
3. Provision a new empty store from the checked-in migrations. Verify its
   schema, extensions, partition setup, RLS posture, and connection role before
   marking it ready.
4. Add invite management UI and endpoints. The form requires email and display
   name. Sending is enabled only when provisioning and routing are available.
5. Add invite redemption to the auth callback. It creates the profile in the
   invitee's store and binds the provider subject there; it never calls the
   existing singleton-link path.
6. Audit and migrate every API route, server component, action, scheduled job,
   import, export, media operation, and AI path to use the verified store
   context. A missing context must reject access.
7. Verify with two accounts and seeded sentinel records that neither account
   can read, mutate, export, or infer the other's records, including through
   background and recovery paths.

## Consequences

- This supersedes the single-human assumption in C1 for account management.
- Existing owner data remains in its current store; it is not copied into a
  new account.
- Registration cannot safely be enabled by adding an email to the current
  allowlist. The invite email is not sent and no Auth account is created until
  provisioning, routing, and the complete personal-data access audit are in
  place.
- The current implementation has many direct `getDb()` consumers and
  migrations that assume the `public` schema. These are part of the migration
  scope, not reasons to weaken the isolation boundary.
- Until store routing is implemented, both environment validation and
  `createAllowlist` now reject more than one allowed email. This prevents an
  operator from accidentally granting an invitee access by appending their
  address to the old shared-store allowlist.

## Verification

- `packages/db/src/tenant/provision.test.ts` provisions a store and checks it
  starts empty, that writes stay on their own side in both directions, that it
  carries the reference data, its own sequences and the original index names,
  and that the fuzzy-match operator resolves inside it.
- The whole `@naitikos/db` suite also passes when run inside a provisioned
  store (`DATABASE_URL=…?search_path=tenant_…`), apart from two tests that
  inspect the owner store on purpose.
- Every routed handle proves `current_schema()` is its store before it is used
  (`assertRoutedToSchema`). A pooler that ignored the `search_path` startup
  parameter therefore fails closed instead of reaching the owner's tables.
- Provisioning and every store migration end with
  `assertStoreIsSelfContained`: no dependency, sequence default, or foreign key
  in a store may point outside it.
- Only the original owner (the `public` store) may issue invitations. Invitees
  hold the `owner` role inside their own store only.

## Current invite request

Requested invite email: `dhruvimehta3009@gmail.com`  
Display name: `Dhruvi`  
State: **not created or sent**
