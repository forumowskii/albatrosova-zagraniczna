import React from 'react';

export const renderEmojiOrSvg = (
  val?: string | null,
  fallback: string = '',
  className: string = 'w-4 h-4 inline-block align-middle shrink-0'
): React.ReactNode => {
  const str = (val || fallback || '').trim();
  if (!str) return null;

  // 1. Full <svg> tag string
  if (str.startsWith('<svg')) {
    return (
      <span
        className={`${className} [&_svg]:w-full [&_svg]:h-full [&_svg]:stroke-[1.5] [&_path]:stroke-[1.5] [&_svg]:inline-block`}
        dangerouslySetInnerHTML={{ __html: str }}
      />
    );
  }

  // 2. <path> tag string
  if (str.startsWith('<path')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <g dangerouslySetInnerHTML={{ __html: str }} />
      </svg>
    );
  }

  // 3. Prefix path: or svg: or raw SVG path d attribute string (starting with M or m or containing L/C/Z commands)
  const isPrefix = str.startsWith('path:') || str.startsWith('svg:');
  const isRawD = !isPrefix && (
    (str.startsWith('M') || str.startsWith('m')) && 
    str.length > 5
  );

  if (isPrefix || isRawD) {
    let pathD = isPrefix ? str.replace(/^(path:|svg:)/i, '').trim() : str;
    const dMatch = pathD.match(/d=["']([^"']+)["']/);
    if (dMatch) {
      pathD = dMatch[1];
    }
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={pathD} />
      </svg>
    );
  }

  // 4. Fallback: Standard text emoji
  return <span className="inline-block">{str}</span>;
};
