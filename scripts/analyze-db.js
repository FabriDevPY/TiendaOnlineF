const { Client } = require('pg');

async function analyze(name, connectionString) {
  const client = new Client({ connectionString, ssl: connectionString.includes('neon.tech') ? { rejectUnauthorized: false } : false });
  console.log(`\n========== ${name} ==========`);
  try {
    await client.connect();
    const db = await client.query('SELECT current_database(), current_user, version()');
    console.log('DB:', db.rows[0]);

    const tables = await client.query(`
      SELECT table_schema, table_name
      FROM information_schema.tables
      WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
        AND table_type = 'BASE TABLE'
      ORDER BY table_schema, table_name
    `);
    console.log('\nTables:', tables.rows);

    for (const t of tables.rows) {
      const cols = await client.query(`
        SELECT column_name, data_type, udt_name, character_maximum_length,
               is_nullable, column_default, numeric_precision, numeric_scale
        FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = $2
        ORDER BY ordinal_position
      `, [t.table_schema, t.table_name]);
      console.log(`\n-- ${t.table_schema}.${t.table_name} columns --`);
      console.table(cols.rows);

      const pks = await client.query(`
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
        WHERE tc.constraint_type = 'PRIMARY KEY'
          AND tc.table_schema = $1 AND tc.table_name = $2
        ORDER BY kcu.ordinal_position
      `, [t.table_schema, t.table_name]);
      console.log('PK:', pks.rows.map(r => r.column_name));

      const fks = await client.query(`
        SELECT
          kcu.column_name,
          ccu.table_schema AS foreign_table_schema,
          ccu.table_name AS foreign_table_name,
          ccu.column_name AS foreign_column_name,
          tc.constraint_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
         AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu
          ON ccu.constraint_name = tc.constraint_name
         AND ccu.table_schema = tc.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY'
          AND tc.table_schema = $1 AND tc.table_name = $2
      `, [t.table_schema, t.table_name]);
      console.log('FKs:', fks.rows);

      const count = await client.query(`SELECT COUNT(*)::int AS n FROM "${t.table_schema}"."${t.table_name}"`);
      console.log('Row count:', count.rows[0].n);
      if (count.rows[0].n > 0 && count.rows[0].n <= 50) {
        const sample = await client.query(`SELECT * FROM "${t.table_schema}"."${t.table_name}" LIMIT 20`);
        console.log('Sample:', JSON.stringify(sample.rows, null, 2));
      } else if (count.rows[0].n > 50) {
        const sample = await client.query(`SELECT * FROM "${t.table_schema}"."${t.table_name}" LIMIT 5`);
        console.log('Sample (5):', JSON.stringify(sample.rows, null, 2));
      }
    }
  } catch (err) {
    console.error('ERROR:', err.message);
  } finally {
    await client.end().catch(() => {});
  }
}

(async () => {
  await analyze('LOCAL PostgreSQL 14', 'postgresql://postgres:Db%40MBTech3218@localhost:5432/TiendaOnline');
  await analyze('NEON', 'postgresql://neondb_owner:npg_BwavkZsx1fM7@ep-silent-mode-b6m4uy3r-pooler.c-2.sa-east-1.aws.neon.tech/TiendaOnline?sslmode=require');
})();
