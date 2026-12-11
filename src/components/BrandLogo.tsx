import React from 'react';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-5 h-5 rounded-md',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl shadow-sm',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden shrink-0 bg-blue-900 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/assets/aistudio/1795399723403_767fb1d7.jpg"
        alt="Logo Hadirku"
        className="w-full h-full object-cover object-center scale-[1.58] pointer-events-none"
        draggable={false}
      />
    </span>
  );
};
