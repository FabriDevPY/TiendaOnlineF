const { Client } = require('pg');

async function main() {
  const client = new Client({
    connectionString: 'postgresql://postgres:Db%40MBTech3218@localhost:5432/TiendaOnline'
  });
  await client.connect();

  // Constraints / unique / checks
  const constraints = await client.query(`
    SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
    ORDER BY conrelid::regclass::text, contype
  `);
  console.log('\n=== CONSTRAINTS ===');
  for (const r of constraints.rows) console.log(`${r.table_name} | ${r.conname} | ${r.def}`);

  // Indexes
  const indexes = await client.query(`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
    ORDER BY tablename, indexname
  `);
  console.log('\n=== INDEXES ===');
  for (const r of indexes.rows) console.log(r.indexdef + ';');

  // Sequences
  const seqs = await client.query(`
    SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public'
  `);
  console.log('\n=== SEQUENCES ===', seqs.rows.map(r => r.sequence_name));

  // Unique constraints detail
  const uniques = await client.query(`
    SELECT tc.table_name, tc.constraint_name, kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    WHERE tc.table_schema = 'public' AND tc.constraint_type IN ('UNIQUE')
    ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position
  `);
  console.log('\n=== UNIQUES ===');
  console.table(uniques.rows);

  // Full column dump for all tables for CREATE TABLE generation
  const cols = await client.query(`
    SELECT c.table_name, c.column_name, c.data_type, c.udt_name,
           c.character_maximum_length, c.numeric_precision, c.numeric_scale,
           c.is_nullable, c.column_default, c.ordinal_position
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
    ORDER BY c.table_name, c.ordinal_position
  `);

  const byTable = {};
  for (const col of cols.rows) {
    (byTable[col.table_name] ||= []).push(col);
  }

  function colType(col) {
    if (col.udt_name === 'varchar' || col.data_type === 'character varying') {
      return col.character_maximum_length ? `VARCHAR(${col.character_maximum_length})` : 'VARCHAR';
    }
    if (col.data_type === 'numeric' || col.udt_name === 'numeric') {
      if (col.numeric_precision != null) {
        return `NUMERIC(${col.numeric_precision},${col.numeric_scale || 0})`;
      }
      return 'NUMERIC';
    }
    if (col.udt_name === 'int4') return 'INTEGER';
    if (col.udt_name === 'int8') return 'BIGINT';
    if (col.udt_name === 'bool') return 'BOOLEAN';
    if (col.udt_name === 'text') return 'TEXT';
    if (col.udt_name === 'date') return 'DATE';
    if (col.udt_name === 'timestamp') return 'TIMESTAMP';
    if (col.udt_name === 'timestamptz') return 'TIMESTAMPTZ';
    return col.data_type.toUpperCase();
  }

  console.log('\n=== CREATE TABLES ===');
  for (const [table, columns] of Object.entries(byTable)) {
    const lines = columns.map(c => {
      let line = `  ${c.column_name} ${colType(c)}`;
      if (c.is_nullable === 'NO') line += ' NOT NULL';
      if (c.column_default) line += ` DEFAULT ${c.column_default}`;
      return line;
    });
    console.log(`CREATE TABLE IF NOT EXISTS ${table} (\n${lines.join(',\n')}\n);`);
  }

  // Export data as JSON for migration
  const tables = Object.keys(byTable);
  const data = {};
  for (const t of tables) {
    const res = await client.query(`SELECT * FROM "${t}" ORDER BY 1`);
    data[t] = res.rows;
  }
  require('fs').writeFileSync(
    require('path').join(__dirname, 'local-data.json'),
    JSON.stringify(data, null, 2)
  );
  console.log('\nData exported to scripts/local-data.json');
  console.log('Counts:', Object.fromEntries(Object.entries(data).map(([k,v]) => [k, v.length])));

  await client.end();
}

main().catch(e => { console.error(e); process.exit(1); });
