/**
 * Provision an empty personal-data schema from the current application schema.
 *
 * The copy is DDL-only: no profile, journal, finance, health, AI, import, or
 * audit rows are copied. Identifiers are generated here and checked against a
 * narrow grammar before interpolation. The caller must keep the generated
 * schema name in the identity registry and must not route a session to it until
 * this transaction commits.
 */

import type postgres from 'postgres';

import type { Database } from '../client';

const TENANT_SCHEMA_PATTERN = /^tenant_[a-f0-9]{32}$/;

export function tenantSchemaName(id: string): string {
  const compact = id.replaceAll('-', '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(compact)) {
    throw new Error('Tenant schema names must be derived from a UUID.');
  }
  return `tenant_${compact}`;
}

/** Create the schema and copy table structure only. The returned name is safe for search_path. */
export async function provisionTenantSchema(db: Database, schemaName: string): Promise<void> {
  if (!TENANT_SCHEMA_PATTERN.test(schemaName)) {
    throw new Error('Invalid tenant schema name.');
  }

  await db.$client.begin(async (tx) => {
    await tx.unsafe(`CREATE SCHEMA "${schemaName}"`);
    await tx.unsafe(`SET LOCAL search_path TO "${schemaName}", public`);

    const tables = await tx<{ table_name: string; partition_key: string | null }[]>`
      SELECT c.relname AS table_name,
             CASE WHEN c.relkind = 'p' THEN pg_get_partkeydef(c.oid) ELSE NULL END AS partition_key
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relkind IN ('r', 'p')
         AND NOT c.relispartition
         AND c.relname <> '__drizzle_migrations'
       ORDER BY c.relname`;

    if (tables.length === 0) {
      throw new Error('The public application schema has no tables to provision.');
    }

    for (const table of tables) {
      const tableName = quoteIdentifier(table.table_name);
      const partitionClause = table.partition_key === null ? '' : ` PARTITION BY ${table.partition_key}`;
      // Not INCLUDING ALL: LIKE renames every copied index and constraint, and
      // the repositories translate violations of named constraints into domain
      // errors. Indexes and keys are rebuilt below under their original names.
      await tx.unsafe(
        `CREATE TABLE "${schemaName}".${tableName} (LIKE public.${tableName} ` +
          'INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING GENERATED INCLUDING IDENTITY ' +
          `INCLUDING STORAGE INCLUDING COMMENTS INCLUDING COMPRESSION)${partitionClause}`,
      );
    }

    // Serial-style defaults copied by LIKE still point at the owner's
    // sequences. Give the store its own, under the same names.
    const sequences = await tx<
      {
        sequence_name: string;
        table_name: string;
        column_name: string;
        data_type: string;
        increment: string;
        min_value: string;
        max_value: string;
        start_value: string;
        cycle: boolean;
      }[]
    >`
      SELECT seq.relname AS sequence_name,
             owner_table.relname AS table_name,
             owner_column.attname AS column_name,
             format_type(seq_row.seqtypid, NULL) AS data_type,
             seq_row.seqincrement::text AS increment,
             seq_row.seqmin::text AS min_value,
             seq_row.seqmax::text AS max_value,
             seq_row.seqstart::text AS start_value,
             seq_row.seqcycle AS cycle
        FROM pg_class seq
        JOIN pg_namespace seq_schema ON seq_schema.oid = seq.relnamespace
        JOIN pg_sequence seq_row ON seq_row.seqrelid = seq.oid
        JOIN pg_depend dependency ON dependency.objid = seq.oid
                                 AND dependency.classid = 'pg_class'::regclass
                                 AND dependency.deptype = 'a'
        JOIN pg_class owner_table ON owner_table.oid = dependency.refobjid
        JOIN pg_attribute owner_column ON owner_column.attrelid = owner_table.oid
                                      AND owner_column.attnum = dependency.refobjsubid
       WHERE seq.relkind = 'S'
         AND seq_schema.nspname = 'public'
         AND owner_table.relname <> '__drizzle_migrations'
       ORDER BY seq.relname`;

    for (const sequence of sequences) {
      if (!/^[a-z]+$/.test(sequence.data_type.replaceAll(' ', ''))) {
        throw new Error('Unexpected sequence type.');
      }
      const localSequence = `"${schemaName}".${quoteIdentifier(sequence.sequence_name)}`;
      const owner = `"${schemaName}".${quoteIdentifier(sequence.table_name)}`;
      const column = quoteIdentifier(sequence.column_name);
      await tx.unsafe(
        `CREATE SEQUENCE ${localSequence} AS ${sequence.data_type} ` +
          `INCREMENT BY ${BigInt(sequence.increment).toString()} ` +
          `MINVALUE ${BigInt(sequence.min_value).toString()} MAXVALUE ${BigInt(sequence.max_value).toString()} ` +
          `START WITH ${BigInt(sequence.start_value).toString()}${sequence.cycle ? ' CYCLE' : ''}`,
      );
      await tx.unsafe(
        `ALTER TABLE ${owner} ALTER COLUMN ${column} ` +
          `SET DEFAULT nextval('${localSequence.replaceAll("'", "''")}'::regclass)`,
      );
      await tx.unsafe(`ALTER SEQUENCE ${localSequence} OWNED BY ${owner}.${column}`);
    }

    // Primary keys and exclusion constraints, under their original names.
    const keys = await tx<{ table_name: string; constraint_name: string; definition: string }[]>`
      SELECT source.relname AS table_name,
             constraint_row.conname AS constraint_name,
             pg_get_constraintdef(constraint_row.oid) AS definition
        FROM pg_constraint constraint_row
        JOIN pg_class source ON source.oid = constraint_row.conrelid
        JOIN pg_namespace source_schema ON source_schema.oid = source.relnamespace
       WHERE source_schema.nspname = 'public'
         AND constraint_row.contype IN ('p', 'u', 'x')
         AND NOT source.relispartition
         AND source.relname <> '__drizzle_migrations'
       ORDER BY source.relname, constraint_row.conname`;

    for (const key of keys) {
      await tx.unsafe(
        `ALTER TABLE "${schemaName}".${quoteIdentifier(key.table_name)} ` +
          `ADD CONSTRAINT ${quoteIdentifier(key.constraint_name)} ${key.definition}`,
      );
    }

    // Every other index, including the unique indexes that name domain errors.
    const indexes = await tx<{ table_name: string; definition: string }[]>`
      SELECT source.relname AS table_name,
             pg_get_indexdef(index_row.indexrelid) AS definition
        FROM pg_index index_row
        JOIN pg_class source ON source.oid = index_row.indrelid
        JOIN pg_namespace source_schema ON source_schema.oid = source.relnamespace
       WHERE source_schema.nspname = 'public'
         AND source.relkind IN ('r', 'p')
         AND NOT source.relispartition
         AND source.relname <> '__drizzle_migrations'
         AND NOT EXISTS (
           SELECT 1 FROM pg_constraint owned WHERE owned.conindid = index_row.indexrelid
         )
       ORDER BY source.relname, index_row.indexrelid`;

    for (const index of indexes) {
      const target = ` ON "${schemaName}".${quoteIdentifier(index.table_name)} `;
      const localDefinition = index.definition
        .replace(` ON ONLY public.${index.table_name} `, target)
        .replace(` ON public.${index.table_name} `, target)
        .replace(` ON ONLY public.${quoteIdentifier(index.table_name)} `, target)
        .replace(` ON public.${quoteIdentifier(index.table_name)} `, target);
      if (!localDefinition.includes(target)) {
        throw new Error(`Could not localise an index on ${index.table_name}.`);
      }
      await tx.unsafe(localDefinition);
    }

    // The tenant starts at exactly the schema revision used to clone it.
    // Copying only Drizzle's migration ledger keeps the next deployment from
    // replaying historical CREATE TABLE statements against the new schema.
    await tx.unsafe(
      `CREATE TABLE "${schemaName}"."__drizzle_migrations" (` +
        'id serial PRIMARY KEY, hash text NOT NULL, created_at bigint)',
    );
    await tx.unsafe(
      `INSERT INTO "${schemaName}"."__drizzle_migrations" ` +
        '(hash, created_at) SELECT hash, created_at FROM drizzle."__drizzle_migrations"',
    );

    // LIKE never copies foreign keys. Rebuild them with
    // tenant-local references while this transaction's search_path prefers the
    // new schema. This keeps an invitee's relationships inside their own store.
    const foreignKeys = await tx<{ table_name: string; constraint_name: string; definition: string }[]>`
      SELECT source.relname AS table_name,
             constraint_row.conname AS constraint_name,
             pg_get_constraintdef(constraint_row.oid) AS definition
        FROM pg_constraint constraint_row
        JOIN pg_class source ON source.oid = constraint_row.conrelid
        JOIN pg_namespace source_schema ON source_schema.oid = source.relnamespace
       WHERE source_schema.nspname = 'public'
         AND constraint_row.contype = 'f'
         AND NOT source.relispartition
       ORDER BY source.relname, constraint_row.conname`;

    for (const foreignKey of foreignKeys) {
      const localDefinition = foreignKey.definition
        .replaceAll('"public".', `"${schemaName}".`)
        .replaceAll('public.', `"${schemaName}".`);
      await tx.unsafe(
        `ALTER TABLE "${schemaName}".${quoteIdentifier(foreignKey.table_name)} ` +
          `ADD CONSTRAINT ${quoteIdentifier(foreignKey.constraint_name)} ${localDefinition}`,
      );
    }

    const triggers = await tx<{ table_name: string; definition: string }[]>`
      SELECT table_row.relname AS table_name,
             pg_get_triggerdef(trigger_row.oid) AS definition
        FROM pg_trigger trigger_row
        JOIN pg_class table_row ON table_row.oid = trigger_row.tgrelid
        JOIN pg_namespace table_schema ON table_schema.oid = table_row.relnamespace
       WHERE table_schema.nspname = 'public'
         AND NOT trigger_row.tgisinternal
       ORDER BY table_row.relname, trigger_row.tgname`;

    for (const trigger of triggers) {
      const localDefinition = trigger.definition
        .replaceAll(
          ` ON public.${trigger.table_name}`,
          ` ON "${schemaName}".${quoteIdentifier(trigger.table_name)}`,
        )
        .replaceAll(
          ` ON "public"."${trigger.table_name}"`,
          ` ON "${schemaName}".${quoteIdentifier(trigger.table_name)}`,
        );
      await tx.unsafe(localDefinition);
    }

    // The partition-maintenance helper is the only application function that
    // data repositories call directly. Clone it into the tenant schema and
    // rewrite its explicit public references so it can only partition the
    // tenant's own sample table.
    const partitionHelper = await tx<{ definition: string }[]>`
      SELECT pg_get_functiondef(proc.oid) AS definition
        FROM pg_proc proc
        JOIN pg_namespace function_schema ON function_schema.oid = proc.pronamespace
       WHERE function_schema.nspname = 'public'
         AND proc.proname = 'ensure_sample_partition'
         AND proc.prokind = 'f'
       LIMIT 1`;
    const helperDefinition = partitionHelper[0]?.definition;
    if (helperDefinition !== undefined) {
      await tx.unsafe(helperDefinition.replaceAll('public.', `"${schemaName}".`));
    }

    const partitionedTables = tables.filter((table) => table.partition_key !== null);
    for (const table of partitionedTables) {
      // A default partition safely accepts imports before that tenant's first
      // nightly partition-maintenance run. More specific monthly partitions
      // are created by the tenant-routed maintenance job.
      await tx.unsafe(
        `CREATE TABLE "${schemaName}".${quoteIdentifier(`${table.table_name}_default`)} ` +
          `PARTITION OF "${schemaName}".${quoteIdentifier(table.table_name)} DEFAULT`,
      );
      const defaultPartition = `"${schemaName}".${quoteIdentifier(`${table.table_name}_default`)}`;
      await tx.unsafe(`ALTER TABLE ${defaultPartition} ENABLE ROW LEVEL SECURITY`);
      await tx.unsafe(`ALTER TABLE ${defaultPartition} FORCE ROW LEVEL SECURITY`);
    }

    for (const table of tables) {
      const relation = `"${schemaName}".${quoteIdentifier(table.table_name)}`;
      await tx.unsafe(`ALTER TABLE ${relation} ENABLE ROW LEVEL SECURITY`);
      await tx.unsafe(`ALTER TABLE ${relation} FORCE ROW LEVEL SECURITY`);
    }

    // The store's search path holds only the store, so extension operators
    // used by queries need a local name. pg_trgm backs fuzzy exercise lookup.
    const trigram = await tx<{ schema: string }[]>`
      SELECT extension_schema.nspname AS schema
        FROM pg_extension extension_row
        JOIN pg_namespace extension_schema ON extension_schema.oid = extension_row.extnamespace
       WHERE extension_row.extname = 'pg_trgm'`;
    const trigramSchema = trigram[0]?.schema;
    if (trigramSchema !== undefined) {
      const ext = quoteIdentifier(trigramSchema);
      await tx.unsafe(
        `CREATE FUNCTION "${schemaName}".similarity(text, text) RETURNS real ` +
          `LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS 'SELECT ${ext}.similarity($1, $2)'`,
      );
      await tx.unsafe(
        `CREATE OPERATOR "${schemaName}".% (LEFTARG = text, RIGHTARG = text, ` +
          `FUNCTION = ${ext}.similarity_op, COMMUTATOR = OPERATOR("${schemaName}".%), ` +
          'RESTRICT = contsel, JOIN = contjoinsel)',
      );
    }

    await assertStoreIsSelfContained(tx, schemaName);

    await tx.unsafe(`REVOKE ALL ON SCHEMA "${schemaName}" FROM PUBLIC`);
    await tx.unsafe(
      `COMMENT ON SCHEMA "${schemaName}" IS 'Empty private data store for one invited account.'`,
    );
  });
}

/**
 * Fail if anything in a private store still references the owner's relations:
 * a dependency, a sequence-backed default, or a foreign key. Run after
 * provisioning and after every migration of a store.
 */
export async function assertStoreIsSelfContained<T extends Record<string, unknown>>(
  sql: postgres.TransactionSql<T>,
  schemaName: string,
): Promise<void> {
  if (!TENANT_SCHEMA_PATTERN.test(schemaName)) {
    throw new Error('Invalid tenant schema name.');
  }
    const leaks = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count
        FROM pg_depend dependency
        JOIN pg_class dependent ON dependent.oid = dependency.objid
        JOIN pg_namespace dependent_schema ON dependent_schema.oid = dependent.relnamespace
        JOIN pg_class referenced ON referenced.oid = dependency.refobjid
        JOIN pg_namespace referenced_schema ON referenced_schema.oid = referenced.relnamespace
       WHERE dependency.classid = 'pg_class'::regclass
         AND dependency.refclassid = 'pg_class'::regclass
         AND dependent_schema.nspname = ${schemaName}
         AND referenced_schema.nspname = 'public'`;
    const defaultLeaks = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count
        FROM pg_attrdef column_default
        JOIN pg_class owner_table ON owner_table.oid = column_default.adrelid
        JOIN pg_namespace owner_schema ON owner_schema.oid = owner_table.relnamespace
        JOIN pg_depend dependency ON dependency.classid = 'pg_attrdef'::regclass
                                 AND dependency.objid = column_default.oid
        JOIN pg_class referenced ON referenced.oid = dependency.refobjid
        JOIN pg_namespace referenced_schema ON referenced_schema.oid = referenced.relnamespace
       WHERE owner_schema.nspname = ${schemaName}
         AND referenced_schema.nspname = 'public'
         AND referenced.relkind = 'S'`;
    const foreignKeyLeaks = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count
        FROM pg_constraint constraint_row
        JOIN pg_namespace constraint_schema ON constraint_schema.oid = constraint_row.connamespace
        JOIN pg_class referenced ON referenced.oid = constraint_row.confrelid
        JOIN pg_namespace referenced_schema ON referenced_schema.oid = referenced.relnamespace
       WHERE constraint_row.contype = 'f'
         AND constraint_schema.nspname = ${schemaName}
         AND referenced_schema.nspname <> ${schemaName}`;
    if (
      (leaks[0]?.count ?? 0) > 0 ||
      (defaultLeaks[0]?.count ?? 0) > 0 ||
      (foreignKeyLeaks[0]?.count ?? 0) > 0
    ) {
      throw new Error(`Private store ${schemaName} still references the owner store.`);
    }
}

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/**
 * Prove a routed handle really resolves unqualified names to its private store.
 *
 * The tenant boundary is a `search_path` startup parameter. A connection pooler
 * that drops or shares startup parameters would silently send an invitee's
 * queries to the owner's `public` tables, so this is checked against the live
 * connection rather than trusted. Several probes run concurrently so that a
 * pool with more than one server connection is sampled more than once.
 */
export async function assertRoutedToSchema(db: Database, schemaName: string): Promise<void> {
  if (!TENANT_SCHEMA_PATTERN.test(schemaName)) {
    throw new Error('Invalid tenant schema name.');
  }
  const probes = await Promise.all(
    Array.from({ length: 3 }, () => db.$client<{ schema: string | null }[]>`SELECT current_schema() AS schema`),
  );
  for (const rows of probes) {
    if (rows[0]?.schema !== schemaName) {
      throw new Error('The database connection is not routed to the expected private data store.');
    }
  }
}
