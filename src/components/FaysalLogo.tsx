import React from 'react';

interface FaysalLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  variant?: string; // 'on-light' | 'whiteboard' | 'auto'
}

export const FaysalLogo: React.FC<FaysalLogoProps> = ({
  size = 'md',
  className = '',
  variant = 'auto',
}) => {
  const heightClass =
    size === 'sm' ? 'h-10' : size === 'lg' ? 'h-12' : 'h-11';

  const surfaceClass =
    variant === 'whiteboard'
      ? 'bg-white px-2.5 py-1 rounded-xl shadow-xs'
      : variant === 'on-light'
      ? 'rounded-lg'
      : 'dark:bg-white dark:px-2.5 dark:py-1 dark:rounded-xl rounded-lg';

  return (
    <span className={`inline-flex items-center shrink-0 transition-colors ${surfaceClass} ${className}`}>
      <img
        src="/assets/aistudio/faisal-logo__1__24c29f5d.jpg"
        alt="Faysal Bank"
        className={`${heightClass} w-auto object-contain select-none block rounded-sm`}
      />
    </span>
  );
};
