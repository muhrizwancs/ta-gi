import React from 'react';

interface FaysalLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  variant?: string; // Kept for backwards compatibility
}

export const FaysalLogo: React.FC<FaysalLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const heightClass =
    size === 'sm' ? 'h-8' : size === 'lg' ? 'h-11' : 'h-9';

  return (
    <img
      src="/assets/aistudio/faysal-bank-logo_13870c8e.png"
      alt="Faysal Bank"
      className={`${heightClass} w-auto object-contain select-none block ${className}`}
    />
  );
};
