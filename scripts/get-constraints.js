const { Client } = require('pg');

(async () => {
  const c = new Client({
    connectionString: 'postgresql://postgres:Db%40MBTech3218@localhost:5432/TiendaOnline'
  });
  await c.connect();
  const r = await c.query(`
    SELECT conrelid::regclass::text AS t, conname, pg_get_constraintdef(oid) AS d
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
    ORDER BY 1, 2
  `);
  r.rows.forEach((x) => console.log(`${x.t} | ${x.conname} | ${x.d}`));
  await c.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
