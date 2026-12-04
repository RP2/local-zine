import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import type { ZineManifest } from '../core/schema';

export interface StoredZine {
  manifest: ZineManifest;
  media: Record<string, Blob>;
}

const DB_NAME = 'local-zine';
const STORE = 'current';
const KEY = 'zine';

let database: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  database ??= openDB(DB_NAME, 1, {
    upgrade(opened) {
      if (!opened.objectStoreNames.contains(STORE)) {
        opened.createObjectStore(STORE);
      }
    },
  });
  return database;
}

export async function saveZine(
  manifest: ZineManifest,
  media: Record<string, Blob>,
): Promise<void> {
  const opened = await db();
  await opened.put(STORE, { manifest, media }, KEY);
}

export async function loadZine(): Promise<StoredZine | undefined> {
  const opened = await db();
  return (await opened.get(STORE, KEY)) as StoredZine | undefined;
}

export async function clearZine(): Promise<void> {
  const opened = await db();
  await opened.delete(STORE, KEY);
}
