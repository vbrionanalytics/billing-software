import { BRAND } from '../config/brand';

/** Where the guide/ site is published. Empty until it is hosted. */
const HOSTED_GUIDE_URL = (import.meta.env.VITE_GUIDE_URL ?? '').trim().replace(/\/+$/, '');

/**
 * A page of the user guide. Until VITE_GUIDE_URL is set there is no guide to
 * open, so every help link goes to the company site instead of a dead page.
 */
export function guidePage(path = '', hostedGuideUrl = HOSTED_GUIDE_URL): string {
  return hostedGuideUrl ? `${hostedGuideUrl}${path}` : BRAND.website;
}

/** The user guide, linked from the header, the setup frame and the sign-in pages. */
export const GUIDE_URL = guidePage();
