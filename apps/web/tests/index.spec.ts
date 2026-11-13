import { describe, expect, it } from 'vitest';
import { MODULE_PAGES } from '../src/lib/module-pages';

describe('GexGrow website SEO pages', () => {
  it('every module page has a unique slug, a title under 70 chars and a description under 170 chars', () => {
    const slugs = new Set(MODULE_PAGES.map((m) => m.slug));
    expect(slugs.size).toBe(MODULE_PAGES.length);
    for (const m of MODULE_PAGES) {
      expect(m.slug).toMatch(/^[a-z0-9-]+$/);
      expect(m.title.length).toBeLessThanOrEqual(70);
      expect(m.description.length).toBeLessThanOrEqual(170);
      expect(m.features.length).toBeGreaterThanOrEqual(3);
      expect(m.faqs.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('no module page mentions the dropped Online Store or a competitor brand', () => {
    const text = JSON.stringify(MODULE_PAGES).toLowerCase();
    for (const banned of ['online store', 'petpooja', 'vyapar', 'swipe', 'zoho']) expect(text).not.toContain(banned);
  });
});
