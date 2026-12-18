import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

const SITE = 'https://ravoraapps.tech';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE}/`, lastModified: new Date(), changeFrequency: 'yearly', priority: 1 }];
}
