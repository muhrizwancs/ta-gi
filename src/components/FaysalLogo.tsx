import React from 'react';

interface FaysalLogoProps {
  /** 'on-light' sits directly on white backgrounds; 'whiteboard' renders a clean borderless white plaque for dark navy headers. */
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
    size === 'sm' ? 'h-6' : size === 'lg' ? 'h-9' : 'h-7';

  const imgEl = (
    <span className="inline-flex items-center overflow-hidden">
      <img
        src="/assets/aistudio/image_a45f762b.png"
        alt="Faysal Bank"
        className={`${heightClass} w-auto object-contain select-none block`}
        style={{
          clipPath: 'inset(2px 2px 10.5% 2px)',
          marginBottom: '-5%',
        }}
      />
    </span>
  );

  if (variant === 'whiteboard') {
    return (
      <span
        className={`inline-flex items-center bg-white px-2.5 py-1 rounded-md ${className}`}
      >
        {imgEl}
      </span>
    );
  }

  return <span className={`inline-flex items-center ${className}`}>{imgEl}</span>;
};
