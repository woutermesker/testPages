import { get, set } from 'idb-keyval';
import type { Poi } from '../data/pois';

// Photos are looked up live on Wikipedia and Wikimedia Commons, and only shown when Commons
// reports a free licence. Author, licence and source are displayed with every image.

export interface Photo {
  url: string;
  width: number;
  height: number;
  artist: string;
  license: string;
  licenseUrl?: string;
  source: string;
  article: string;
}

const memory = new Map<string, Photo | null>();
const strip = (s?: string) => (s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

async function api(host: string, params: Record<string, string>) {
  const url = `https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function lookup(title: string): Promise<Photo | null> {
  const pg = await api('en.wikipedia.org', { action: 'query', titles: title, redirects: '1', prop: 'pageimages|info', piprop: 'name', inprop: 'url' });
  const page = pg?.query?.pages?.[0];
  if (!page || page.missing || !page.pageimage || !/\.jpe?g$/i.test(page.pageimage)) return null;
  const ii = await api('commons.wikimedia.org', { action: 'query', titles: 'File:' + page.pageimage, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960' });
  const info = ii?.query?.pages?.[0]?.imageinfo?.[0];
  if (!info?.thumburl) return null;
  const license = strip(info.extmetadata?.LicenseShortName?.value);
  if (!/^(cc|public domain|pd|gfdl|fal|attribution|copyrighted free use)/i.test(license)) return null;
  return {
    url: info.thumburl,
    width: info.thumbwidth,
    height: info.thumbheight,
    artist: strip(info.extmetadata?.Artist?.value).slice(0, 80) || 'Unknown author',
    license,
    licenseUrl: strip(info.extmetadata?.LicenseUrl?.value) || undefined,
    source: info.descriptionurl,
    article: page.fullurl,
  };
}

export async function getPhoto(poi: Poi): Promise<Photo | null> {
  if (memory.has(poi.id)) return memory.get(poi.id)!;
  const key = 'photo-v1:' + poi.id;
  try {
    const cached = (await get(key)) as Photo | undefined;
    if (cached) {
      memory.set(poi.id, cached);
      return cached;
    }
  } catch {
    /* storage unavailable */
  }
  for (const title of poi.wiki) {
    try {
      const photo = await lookup(title);
      if (photo) {
        memory.set(poi.id, photo);
        set(key, photo).catch(() => {});
        return photo;
      }
    } catch {
      return null; // offline: try again next time
    }
  }
  memory.set(poi.id, null);
  return null;
}
