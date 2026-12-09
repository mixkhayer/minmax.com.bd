import React from 'react';
import { LOGO_BRAND_ASSETS } from '../config/brand';

export interface BrandLogoProps {
  variant?: 'auto' | 'light' | 'dark' | 'mono-white' | 'mono-dark' | 'icon';
  lightSrc?: string;
  darkSrc?: string;
  iconSrc?: string;
  alt?: string;
  brandText?: string;
  showBrandText?: boolean;
  className?: string;
  imgClassName?: string;
  brandTextClassName?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'auto',
  lightSrc = LOGO_BRAND_ASSETS.lightFullSvg,
  darkSrc = LOGO_BRAND_ASSETS.darkFullSvg,
  iconSrc = LOGO_BRAND_ASSETS.faviconSvg,
  alt = 'MinMax Family – Home',
  brandText = 'MinMax Family',
  showBrandText = true,
  className = '',
  imgClassName = 'h-11 w-auto',
  brandTextClassName = '',
}) => {
  const resolveTextTone = () => {
    if (variant === 'mono-white' || variant === 'dark') return 'text-white';
    if (variant === 'mono-dark' || variant === 'light') return 'text-slate-900';
    return 'text-slate-900 dark:text-slate-50';
  };

  const wordmark = showBrandText ? (
    <span
      className={`font-display font-bold tracking-tight whitespace-nowrap truncate leading-none ${resolveTextTone()} ${
        brandTextClassName || 'text-sm sm:text-base'
      }`}
    >
      {brandText}
    </span>
  ) : null;

  if (variant === 'icon') {
    return (
      <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
        <img
          src={iconSrc}
          alt={alt}
          width={64}
          height={64}
          decoding="async"
          className={`aspect-square object-contain select-none shrink-0 ${imgClassName}`}
        />
        {wordmark}
      </span>
    );
  }

  if (variant === 'mono-white') {
    return (
      <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
        <img
          src={LOGO_BRAND_ASSETS.monoWhiteSvg}
          alt={alt}
          width={LOGO_BRAND_ASSETS.intrinsicWidth}
          height={LOGO_BRAND_ASSETS.intrinsicHeight}
          decoding="async"
          className={`aspect-[2/1] object-contain select-none shrink-0 ${imgClassName}`}
        />
        {wordmark}
      </span>
    );
  }

  if (variant === 'mono-dark') {
    return (
      <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
        <img
          src={LOGO_BRAND_ASSETS.monoDarkSvg}
          alt={alt}
          width={LOGO_BRAND_ASSETS.intrinsicWidth}
          height={LOGO_BRAND_ASSETS.intrinsicHeight}
          decoding="async"
          className={`aspect-[2/1] object-contain select-none shrink-0 ${imgClassName}`}
        />
        {wordmark}
      </span>
    );
  }

  const isOfficialLight = lightSrc === LOGO_BRAND_ASSETS.lightFullSvg;
  const isOfficialDark = darkSrc === LOGO_BRAND_ASSETS.darkFullSvg;

  const renderPicture = (src: string, isOfficial: boolean, extraClasses: string) => {
    if (!isOfficial) {
      return (
        <img
          src={src}
          alt={alt}
          width={LOGO_BRAND_ASSETS.intrinsicWidth}
          height={LOGO_BRAND_ASSETS.intrinsicHeight}
          decoding="async"
          className={`aspect-[2/1] object-contain select-none shrink-0 ${imgClassName} ${extraClasses}`}
        />
      );
    }

    return (
      <picture className={`items-center shrink-0 ${extraClasses}`}>
        <source srcSet={src} type="image/svg+xml" />
        <source
          srcSet={`${LOGO_BRAND_ASSETS.raster1xWebp} 1x, ${LOGO_BRAND_ASSETS.raster2xWebp} 2x, ${LOGO_BRAND_ASSETS.raster3xWebp} 3x`}
          type="image/webp"
        />
        <img
          src={LOGO_BRAND_ASSETS.raster2xPng}
          srcSet={`${LOGO_BRAND_ASSETS.raster1xPng} 1x, ${LOGO_BRAND_ASSETS.raster2xPng} 2x, ${LOGO_BRAND_ASSETS.raster3xPng} 3x`}
          alt={alt}
          width={LOGO_BRAND_ASSETS.intrinsicWidth}
          height={LOGO_BRAND_ASSETS.intrinsicHeight}
          decoding="async"
          className={`aspect-[2/1] object-contain select-none shrink-0 ${imgClassName}`}
        />
      </picture>
    );
  };

  if (variant === 'light') {
    return (
      <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
        {renderPicture(lightSrc, isOfficialLight, 'inline-flex')}
        {wordmark}
      </span>
    );
  }
  if (variant === 'dark') {
    return (
      <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
        {renderPicture(darkSrc, isOfficialDark, 'inline-flex')}
        {wordmark}
      </span>
    );
  }

  // Automatic light/dark surface variant without JS flicker
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {renderPicture(lightSrc, isOfficialLight, 'inline-flex dark:hidden')}
      {renderPicture(darkSrc, isOfficialDark, 'hidden dark:inline-flex')}
      {wordmark}
    </span>
  );
};
