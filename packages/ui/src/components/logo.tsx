import * as React from 'react';
import { cn } from '../utils';

/**
 * GexGrow logo. The SVG files live in `packages/ui/assets/logo/` and are copied to each app's
 * `public/logo/` folder, so they are served from `/logo/*.svg` on every domain.
 *
 * - variant "full": G icon + "GexGrow" wordmark. "icon": the G mark only.
 * - tone "auto": midnight on light theme, white on dark theme. "white": always white (navy sidebar).
 */
export interface LogoProps {
  variant?: 'full' | 'icon';
  tone?: 'auto' | 'white' | 'dark';
  className?: string;
  /** Height in px (width follows the aspect ratio). */
  height?: number;
  alt?: string;
}

export const Logo: React.FC<LogoProps> = ({
  variant = 'full',
  tone = 'auto',
  className,
  height = 32,
  alt = 'GexGrow',
}) => {
  const dark = variant === 'full' ? '/logo/full-dark.svg' : '/logo/icon.svg';
  const white = variant === 'full' ? '/logo/full-white.svg' : '/logo/icon-white.svg';
  const style = { height };

  if (tone === 'white') {
    return <img src={white} alt={alt} style={style} className={cn('w-auto select-none', className)} draggable={false} />;
  }
  if (tone === 'dark') {
    return <img src={dark} alt={alt} style={style} className={cn('w-auto select-none', className)} draggable={false} />;
  }
  return (
    <span className={cn('inline-flex items-center', className)}>
      <img src={dark} alt={alt} style={style} className="w-auto select-none dark:hidden" draggable={false} />
      <img src={white} alt={alt} style={style} className="hidden w-auto select-none dark:block" draggable={false} />
    </span>
  );
};
