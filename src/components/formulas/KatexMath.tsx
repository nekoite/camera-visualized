import React, { useMemo } from 'react';
import katex from 'katex';

interface KatexMathProps {
  math: string;
  block?: boolean;
  className?: string;
}

export const KatexMath: React.FC<KatexMathProps> = ({
  math,
  block = false,
  className = '',
}) => {
  const html = useMemo(() => {
    return katex.renderToString(math, {
      displayMode: block,
      throwOnError: false,
      strict: false,
    });
  }, [math, block]);

  return (
    <span
      className={`${block ? 'block overflow-x-auto py-1' : 'inline-block'} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
