import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  // If already initialized, return it
  if (db) return db;

  // If initialization is in progress, wait for it
  if (initPromise) return initPromise;

  // Start initialization and cache the promise
  initPromise = (async () => {
    try {
      const database = await SQLite.openDatabaseAsync('dttmatch.db');
      await database.execAsync('PRAGMA journal_mode = WAL;');
      await initSchema(database);
      db = database;
      return database;
    } catch (error) {
      console.warn('Failed to initialize local database:', error);
      initPromise = null;
      throw error;
    }
  })();

  return initPromise;
}

async function initSchema(database: SQLite.SQLiteDatabase) {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      clinic_id TEXT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      avatar_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS datasets (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      clinic_id TEXT,
      name TEXT NOT NULL,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY,
      dataset_id TEXT NOT NULL,
      label TEXT NOT NULL,
      image_path TEXT,
      emoji TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS game_sessions (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL,
      dataset_id TEXT,
      game_mode TEXT NOT NULL DEFAULT 'standard',
      num_pairs INTEGER NOT NULL,
      messy INTEGER NOT NULL DEFAULT 0,
      fade_percentage INTEGER NOT NULL DEFAULT 50,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      total_correct INTEGER NOT NULL DEFAULT 0,
      total_incorrect INTEGER NOT NULL DEFAULT 0,
      correct_first_try INTEGER NOT NULL DEFAULT 0,
      longest_streak INTEGER NOT NULL DEFAULT 0,
      effective_deck_size INTEGER NOT NULL DEFAULT 0,
      synced INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS session_events (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      card_id TEXT,
      response_time_ms INTEGER,
      streak_count INTEGER NOT NULL DEFAULT 0,
      timestamp_ms INTEGER NOT NULL,
      card_label TEXT,
      synced INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pending_finalizes (
      session_id TEXT PRIMARY KEY,
      total_correct INTEGER NOT NULL DEFAULT 0,
      total_incorrect INTEGER NOT NULL DEFAULT 0,
      correct_first_try INTEGER NOT NULL DEFAULT 0,
      longest_streak INTEGER NOT NULL DEFAULT 0,
      effective_deck_size INTEGER NOT NULL DEFAULT 0,
      avg_correct_ms INTEGER,
      avg_incorrect_ms INTEGER,
      synced INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS profile_settings (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL DEFAULT '{}',
      locked_by_clinic INTEGER NOT NULL DEFAULT 0,
      synced INTEGER NOT NULL DEFAULT 1,
      UNIQUE(profile_id, key)
    );

    CREATE INDEX IF NOT EXISTS idx_local_sessions_profile ON game_sessions(profile_id);
    CREATE INDEX IF NOT EXISTS idx_local_events_session ON session_events(session_id);
    CREATE INDEX IF NOT EXISTS idx_local_cards_dataset ON cards(dataset_id);
    CREATE INDEX IF NOT EXISTS idx_local_sessions_synced ON game_sessions(synced);
    CREATE INDEX IF NOT EXISTS idx_local_events_synced ON session_events(synced);
    CREATE INDEX IF NOT EXISTS idx_pending_finalizes_synced ON pending_finalizes(synced);
  `);

  // Older installs may lack card_label / pending_finalizes — add safely.
  try {
    await database.execAsync(`ALTER TABLE session_events ADD COLUMN card_label TEXT`);
  } catch {
    /* column already exists */
  }
}

export async function closeDatabase() {
  if (db) {
    try {
      await db.closeAsync();
    } catch (error) {
      console.warn('Failed to close database:', error);
    } finally {
      db = null;
      initPromise = null;
    }
  }
}
