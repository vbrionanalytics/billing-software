import { describe, expect, it } from 'vitest';
import { guidePage } from './guideUrl';

describe('guidePage', () => {
  it('opens the page on the hosted guide', () => {
    expect(guidePage('/help/faq', 'https://guide.example.com')).toBe('https://guide.example.com/help/faq');
  });

  it('falls back to the company site while no guide is hosted', () => {
    expect(guidePage('/help/faq', '')).toBe('https://vbrion.com');
  });
});
