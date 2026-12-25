import React from 'react';

export interface NateroLogoMarkProps {
  size?: number;
  variant?: 'color' | 'mono' | 'app-icon';
  className?: string;
}

/**
 * Natero v2.0.0 Signature Mark — "The Convergence Aperture"
 * Zero generic 'N' monogram · Zero gradients · 48x48u optical grid
 * Three 120-deg converging relay blades around one Operator Signal Pivot.
 */
export function NateroLogoMark({ size = 24, variant = 'color', className = '' }: NateroLogoMarkProps) {
  if (variant === 'app-icon') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        width={size}
        height={size}
        className={className}
        role="img"
        aria-label="Natero"
      >
        <rect x="1.5" y="1.5" width="45" height="45" rx="10.5" fill="#0B0C0E" stroke="#262B34" strokeWidth="1.2" />
        <g transform="translate(4.8, 4.8) scale(0.8)">
          <path d="M12.5 8.5 H26.5 L21.2 17.6 H15.8 L11.4 25.2 L6.1 16.0 Z" fill="#F2F3F5" />
          <path d="M35.5 8.5 L41.9 19.6 L36.6 28.8 L31.2 19.6 H23.9 L29.2 10.5 Z" fill="#F2F3F5" />
          <path d="M12.5 39.5 L6.1 28.4 L11.4 19.2 L16.8 28.4 H24.1 L18.8 37.5 Z" fill="#F2F3F5" />
          <circle cx="24" cy="24" r="4.6" fill="#FF5733" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Natero"
    >
      <path d="M12.5 8.5 H26.5 L21.2 17.6 H15.8 L11.4 25.2 L6.1 16.0 Z" fill="currentColor" />
      <path d="M35.5 8.5 L41.9 19.6 L36.6 28.8 L31.2 19.6 H23.9 L29.2 10.5 Z" fill="currentColor" />
      <path d="M12.5 39.5 L6.1 28.4 L11.4 19.2 L16.8 28.4 H24.1 L18.8 37.5 Z" fill="currentColor" />
      <circle cx="24" cy="24" r="4.6" fill={variant === 'mono' ? 'currentColor' : 'var(--accent-signal, #D9411E)'} />
    </svg>
  );
}
