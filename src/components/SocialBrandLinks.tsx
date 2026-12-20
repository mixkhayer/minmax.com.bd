import React from 'react';
import { Language } from '../core/types';

interface SocialBrandLinksProps {
  linkedinUrl?: string;
  youtubeUrl?: string;
  language?: Language;
  variant?: 'compact' | 'header' | 'footer';
  className?: string;
}

const DEFAULT_LINKEDIN = 'https://www.linkedin.com/company/minmax-family';
const DEFAULT_YOUTUBE = 'https://www.youtube.com/@minmaxfamily';

/**
 * Direct brand SVG marks for official MinMax Rack Industry Ltd.
 * LinkedIn and YouTube corporate channels.
 */
const LinkedInBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

const YouTubeBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

export const SocialBrandLinks: React.FC<SocialBrandLinksProps> = ({
  linkedinUrl,
  youtubeUrl,
  language = 'en',
  variant = 'header',
  className = '',
}) => {
  const isBn = language === 'bn';
  const safeLinkedin = (linkedinUrl || '').trim().startsWith('https://')
    ? linkedinUrl!.trim()
    : DEFAULT_LINKEDIN;
  const safeYoutube = (youtubeUrl || '').trim().startsWith('https://')
    ? youtubeUrl!.trim()
    : DEFAULT_YOUTUBE;

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2 ${className}`}>
        <a
          href={safeLinkedin}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="MinMax Rack on LinkedIn"
          title="MinMax Rack on LinkedIn"
          data-testid="social-link-linkedin"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[#0A66C2] dark:text-[#60A5FA] hover:border-[#0A66C2] hover:bg-[#0A66C2] hover:text-white transition-colors"
        >
          <LinkedInBrandIcon className="w-4 h-4" />
        </a>
        <a
          href={safeYoutube}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="MinMax Rack on YouTube"
          title="MinMax Rack on YouTube"
          data-testid="social-link-youtube"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[#FF0000] dark:text-[#F87171] hover:border-[#FF0000] hover:bg-[#FF0000] hover:text-white transition-colors"
        >
          <YouTubeBrandIcon className="w-4 h-4" />
        </a>
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-2.5 ${className}`}>
      <a
        href={safeLinkedin}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Official MinMax Rack LinkedIn"
        data-testid={`social-link-linkedin-${variant}`}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#0A66C2] hover:text-[#0A66C2] dark:hover:text-[#60A5FA] transition-colors whitespace-nowrap"
      >
        <LinkedInBrandIcon className="w-4 h-4 text-[#0A66C2] dark:text-[#60A5FA] shrink-0" />
        <span>{isBn ? 'LinkedIn' : 'LinkedIn'}</span>
      </a>
      <a
        href={safeYoutube}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Official MinMax Rack YouTube"
        data-testid={`social-link-youtube-${variant}`}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#FF0000] hover:text-[#FF0000] dark:hover:text-[#F87171] transition-colors whitespace-nowrap"
      >
        <YouTubeBrandIcon className="w-4 h-4 text-[#FF0000] dark:text-[#F87171] shrink-0" />
        <span>{isBn ? 'YouTube' : 'YouTube'}</span>
      </a>
    </div>
  );
};
