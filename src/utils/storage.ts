import type { IdentificationResult } from '../types.ts';

const STORAGE_KEY = 'cinetrace_library_v1';
const REGION_KEY = 'cinetrace_region_v1';
const MAX_HISTORY_ITEMS = 40;

export function loadLibrary(): IdentificationResult[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as IdentificationResult[];
  } catch {
    return [];
  }
}

function safePersist(items: IdentificationResult[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    // Trim heavy base64 frames on older entries first while preserving posters for recent cards
    try {
      const compact = items.map((item, idx) => ({
        ...item,
        posterDataUrl: idx < 12 ? item.posterDataUrl : undefined,
        analyzedFrames: idx < 4 ? item.analyzedFrames.slice(0, 1) : [],
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function upsertHistoryItem(item: IdentificationResult): IdentificationResult[] {
  const existing = loadLibrary();
  const filtered = existing.filter((entry) => entry.id !== item.id);
  const next = [{ ...item, analyzedFrames: item.analyzedFrames.slice(0, 2) }, ...filtered].slice(
    0,
    MAX_HISTORY_ITEMS
  );
  safePersist(next);
  return next;
}

export function toggleSaveItem(id: string): IdentificationResult[] {
  const existing = loadLibrary();
  const next = existing.map((entry) =>
    entry.id === id ? { ...entry, saved: !entry.saved } : entry
  );
  safePersist(next);
  return next;
}

export function deleteLibraryItem(id: string): IdentificationResult[] {
  const next = loadLibrary().filter((entry) => entry.id !== id);
  safePersist(next);
  return next;
}

export function clearLibrary(savedOnly = false): IdentificationResult[] {
  const next = savedOnly ? loadLibrary().filter((entry) => entry.saved) : [];
  safePersist(next);
  return next;
}

export function loadRegion(): string {
  try {
    return localStorage.getItem(REGION_KEY) || 'India';
  } catch {
    return 'India';
  }
}

export function saveRegion(region: string): void {
  try {
    localStorage.setItem(REGION_KEY, region);
  } catch {
    // ignore storage errors
  }
}
