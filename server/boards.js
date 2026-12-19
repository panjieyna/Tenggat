export function createBoardStore(execute) {
  let schemaReady

  function initialize() {
    schemaReady ??= Promise.resolve().then(() => execute(`
      CREATE TABLE IF NOT EXISTS boards (
        id TEXT PRIMARY KEY,
        revision INTEGER NOT NULL,
        tasks TEXT NOT NULL
      );
    `)).catch((error) => {
      schemaReady = undefined
      throw error
    })
    return schemaReady
  }

  return {
    async load(id) {
      await initialize()
      const [board] = await execute('SELECT revision, tasks FROM boards WHERE id = ?', [id])
      return board
    },

    async save(id, revision, tasks) {
      await initialize()
      // Setiap penulisan memeriksa versi dalam satu pernyataan SQL.
      const [saved] = revision === 0
        ? await execute(`
            INSERT INTO boards (id, revision, tasks) VALUES (?, 1, ?)
            ON CONFLICT (id) DO NOTHING RETURNING revision
          `, [id, tasks])
        : await execute(`
            UPDATE boards SET revision = revision + 1, tasks = ?
            WHERE id = ? AND revision = ? RETURNING revision
          `, [tasks, id, revision])
      return saved?.revision ?? null
    },

    async check() {
      await initialize()
      await execute('SELECT 1 FROM boards LIMIT 1')
    },
  }
}

export function createSqliteBoardStore(db) {
  return createBoardStore((sql, args = []) => db.query(sql).all(...args))
}
