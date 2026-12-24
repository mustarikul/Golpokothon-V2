import React, { useEffect, useState } from 'react';
import { Headphones } from 'lucide-react';
import { thumbProxyUrl } from '../data/api';

interface ThumbProps {
  src: string | null | undefined;
  alt?: string;
  className?: string;
  roundedClass?: string;
  localObjectUrl?: string | null;
}

export const Thumb: React.FC<ThumbProps> = ({
  src,
  alt = '',
  className = '',
  roundedClass = 'rounded-2xl',
  localObjectUrl = null,
}) => {
  const [failed, setFailed] = useState(false);
  const resolved = localObjectUrl || thumbProxyUrl(src) || null;

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  return (
    <div
      className={`relative overflow-hidden shrink-0 flex items-center justify-center ${roundedClass} ${className}`}
      style={{
        background:
          'linear-gradient(135deg, var(--md-surface-container-high), var(--md-primary-container))',
        color: 'var(--md-on-surface-variant)',
      }}
    >
      {resolved && !failed ? (
        <img
          src={resolved}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Headphones className="w-5 h-5 opacity-60" aria-hidden="true" />
      )}
    </div>
  );
};
