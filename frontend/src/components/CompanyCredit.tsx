import { BRAND } from '../config/brand';

/** The company line at the foot of the sign-in card. */
export default function CompanyCredit() {
  return (
    <div className="company-credit">
      <p>
        A product of{' '}
        <a href={BRAND.website} target="_blank" rel="noopener noreferrer">
          {BRAND.company}
        </a>
      </p>
      <p>
        <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
        {' · '}
        <a href={BRAND.phoneHref}>{BRAND.phone}</a>
      </p>
    </div>
  );
}
