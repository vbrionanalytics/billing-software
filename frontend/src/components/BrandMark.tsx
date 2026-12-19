import { useId } from 'react';

interface BrandMarkProps {
  /** Rendered edge length in px. */
  size?: number;
  className?: string;
}

/**
 * The vbrion mark: the "VB" monogram traced from the official logo, on the
 * brand's navy tile. The tile is part of the mark, so it reads the same on the
 * light and dark themes. Keep in step with public/favicon.svg.
 */
export default function BrandMark({ size = 28, className }: BrandMarkProps) {
  // Several marks can be on one page, and gradient ids are document-wide.
  const gradientId = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradientId} x1="10" y1="105" x2="140" y2="10" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--brand-mark-start)" />
          <stop offset="1" stopColor="var(--brand-mark-end)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="var(--brand-tile)" />
      <path
        transform="translate(6.4 13.6) scale(.33)"
        fill={`url(#${gradientId})`}
        stroke={`url(#${gradientId})`}
        strokeWidth="2.4"
        fillRule="evenodd"
        d="M3.5 1.5H32.2L52.3 51.5 72.5 13.5C76.5 5.8 82 1.5 90.5 1.5H122C138 1.5 149.8 14 149.8 30C149.8 41 145 50 136.8 54.8C146 60 151.7 69.5 151.7 80.5C151.7 96 140 108.3 124.5 108.3H74.2V77.5L81.7 63.7V100.8H124.5C135.5 100.8 144.2 91.5 144.2 80C144.2 68.5 135 58.9 123.5 58.9H94.6L98 53.7C99.5 51.4 101 50.5 103.5 49.6L115.5 45C121 42.6 123.8 40 123.8 35.5C123.8 31 121 27.6 116.5 27.6H94.6L53.7 108.3H47ZM14.7 9.2H27.2L47.8 60.5C49.5 64.5 54.2 64.5 55.8 60.5L79 16C81.5 11.3 84.5 9.2 90 9.2H122.5C133.5 9.2 142.3 18.5 142.3 30.5C142.3 42 133.5 51.7 123 51.7H120.9C127 48 131.3 43 131.3 35.5C131.3 27 125 20 117 20H95C90.5 20 88 22 86 26L50.6 97Z"
      />
    </svg>
  );
}
