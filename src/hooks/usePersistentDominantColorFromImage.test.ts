import { beforeEach, expect, it, vi } from 'vitest';

import getDominantColorFromImage from '@/utils/getDominantColorFromImage';

import { calculateAndCacheDominantColor, getCachedImageColor, storage } from './usePersistentDominantColorFromImage';

vi.mock('@/handlers/imgix', () => ({ maybeSignUri: (url: string) => url }));
vi.mock('@/utils/getDominantColorFromImage', () => ({ default: vi.fn() }));

beforeEach(() => {
  storage.clearAll();
  vi.mocked(getDominantColorFromImage).mockReset();
});

it('persists image-derived colors by exact URL and reuses them without recalculating', async () => {
  const url = 'https://example.com/SolanaMint.png';
  vi.mocked(getDominantColorFromImage).mockResolvedValue('#123456');
  expect(await calculateAndCacheDominantColor(url)).toBe('#123456');
  expect(getCachedImageColor(url)).toBe('#123456');
  expect(await calculateAndCacheDominantColor(url)).toBe('#123456');
  expect(getDominantColorFromImage).toHaveBeenCalledTimes(1);
  expect(getCachedImageColor(url.toLowerCase())).toBeUndefined();
});
