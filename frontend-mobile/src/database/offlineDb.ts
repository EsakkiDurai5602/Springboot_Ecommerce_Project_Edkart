import * as SQLite from 'expo-sqlite';
import { CartResponse, Product } from '../types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('edkart_offline.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS cached_products (
          id INTEGER PRIMARY KEY NOT NULL,
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS kv_cache (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function cacheProducts(products: Product[]): Promise<void> {
  try {
    const db = await getDb();
    const now = Date.now();
    for (const product of products.slice(0, 120)) {
      if (!product?.id) continue;
      await db.runAsync(
        'INSERT OR REPLACE INTO cached_products (id, payload, updated_at) VALUES (?, ?, ?)',
        [product.id, JSON.stringify(product), now]
      );
    }
  } catch {
    // Non-fatal offline cache failure
  }
}

export async function getCachedProducts(): Promise<Product[]> {
  try {
    const db = await getDb();
    const rows = await db.getAllAsync<{ payload: string }>(
      'SELECT payload FROM cached_products ORDER BY updated_at DESC LIMIT 100'
    );
    return rows.map((r) => JSON.parse(r.payload) as Product);
  } catch {
    return [];
  }
}

export async function cacheCategories(categories: string[]): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO kv_cache (key, value, updated_at) VALUES (?, ?, ?)',
      ['categories', JSON.stringify(categories), Date.now()]
    );
  } catch {
    // Ignore
  }
}

export async function getCachedCategories(): Promise<string[]> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv_cache WHERE key = ?', ['categories']);
    return row ? (JSON.parse(row.value) as string[]) : [];
  } catch {
    return [];
  }
}

export async function cacheCartSnapshot(cart: CartResponse): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO kv_cache (key, value, updated_at) VALUES (?, ?, ?)',
      ['cart_snapshot', JSON.stringify(cart), Date.now()]
    );
  } catch {
    // Ignore
  }
}

export async function getCachedCartSnapshot(): Promise<CartResponse | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv_cache WHERE key = ?', ['cart_snapshot']);
    return row ? (JSON.parse(row.value) as CartResponse) : null;
  } catch {
    return null;
  }
}

export async function clearCartSnapshot(): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync('DELETE FROM kv_cache WHERE key = ?', ['cart_snapshot']);
  } catch {
    // Ignore
  }
}
