import React from 'react';

interface FaysalLogoProps {
  /** 'on-light' sits directly on light/dark card surfaces; 'whiteboard' renders a clean white plaque for dark navy bars. */
  variant?: 'on-light' | 'whiteboard';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const FaysalLogo: React.FC<FaysalLogoProps> = ({
  variant = 'on-light',
  size = 'md',
  className = '',
}) => {
  const heightClass =
    size === 'sm' ? 'h-8' : size === 'lg' ? 'h-11' : 'h-9';

  const imgEl = (
    <img
      src="/assets/aistudio/faysal-bank-logo_13870c8e.png"
      alt="Faysal Bank"
      className={`${heightClass} w-auto object-contain select-none block`}
    />
  );

  if (variant === 'whiteboard') {
    return (
      <span
        className={`inline-flex items-center justify-center bg-white px-2.5 py-1 rounded-lg ${className}`}
      >
        {imgEl}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center dark:bg-white dark:px-2 dark:py-0.5 dark:rounded-lg ${className}`}
    >
      {imgEl}
    </span>
  );
};
