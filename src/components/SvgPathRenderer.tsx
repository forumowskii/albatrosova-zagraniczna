import React from 'react';

interface SvgPathRendererProps {
  svgPathOrCode?: string;
  className?: string;
  viewBox?: string;
  style?: React.CSSProperties;
}

export const SvgPathRenderer: React.FC<SvgPathRendererProps> = ({ 
  svgPathOrCode, 
  className = "w-5 h-5",
  viewBox,
  style
}) => {
  if (!svgPathOrCode || !svgPathOrCode.trim()) return null;
  const str = svgPathOrCode.trim();

  // Extract explicit viewBox if present in string (e.g. viewBox="0 0 512 512")
  let detectedViewBox = viewBox;
  if (!detectedViewBox) {
    const viewBoxMatch = str.match(/viewBox=["']([^"']+)["']/i);
    if (viewBoxMatch && viewBoxMatch[1]) {
      detectedViewBox = viewBoxMatch[1];
    }
  }

  // 1. If full <svg> tag is provided
  if (str.toLowerCase().startsWith('<svg')) {
    // Sanitize and ensure styling allows scaling and overflow
    const adjustedSvg = str.replace(/<svg\b([^>]*)>/i, (match, p1) => {
      let attrs = p1;
      if (!attrs.includes('viewBox') && attrs.includes('width') && attrs.includes('height')) {
        const wMatch = attrs.match(/width=["']([\d.]+)["']/i);
        const hMatch = attrs.match(/height=["']([\d.]+)["']/i);
        if (wMatch && hMatch) {
          attrs += ` viewBox="0 0 ${wMatch[1]} ${hMatch[1]}"`;
        }
      }
      return `<svg ${attrs} style="width:100%;height:100%;display:block;margin:auto;fill:currentColor;overflow:visible !important">`;
    });

    return (
      <div 
        className={`inline-flex items-center justify-center shrink-0 overflow-visible ${className}`} 
        style={{ overflow: 'visible', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...style }}
        dangerouslySetInnerHTML={{ __html: adjustedSvg }} 
      />
    );
  }

  // 2. If it contains XML tags like <path>, <g>, <circle>, <rect>, <polygon>, <polyline>, <ellipse>
  if (/<(path|g|circle|rect|polygon|polyline|ellipse)\b/i.test(str)) {
    // Try to detect coordinate scale from d="m218..." or M500... if no viewBox detected
    let vb = detectedViewBox;
    if (!vb) {
      // Check if coordinates in d look like large values (>100)
      const dMatches = str.match(/d=["']([^"']+)["']/gi);
      if (dMatches) {
        const allNums = dMatches.join(' ').match(/[\d.]+/g);
        if (allNums) {
          const maxNum = Math.max(...allNums.map(Number));
          if (maxNum > 1000) vb = "0 0 2000 2000";
          else if (maxNum > 300) vb = "0 0 512 512";
          else if (maxNum > 100) vb = "0 0 256 256";
          else if (maxNum > 50) vb = "0 0 100 100";
        }
      }
    }

    return (
      <svg 
        className={`${className} shrink-0 overflow-visible`} 
        viewBox={vb || "0 0 24 24"} 
        fill="currentColor"
        style={{ width: '100%', height: '100%', display: 'block', margin: 'auto', overflow: 'visible', ...style }}
      >
        <g dangerouslySetInnerHTML={{ __html: str }} />
      </svg>
    );
  }

  // 3. Extract d="..." if user pasted a snippet like d="M12 2..." or d="m218..."
  let dAttr = str;
  if (str.includes('d=')) {
    const match = str.match(/d=["']([^"']+)["']/i);
    if (match && match[1]) {
      dAttr = match[1];
    }
  }

  // Clean raw d string
  dAttr = dAttr.replace(/^["']|["']$/g, '').trim();

  // Check scale of numbers in dAttr
  let vb = detectedViewBox;
  if (!vb) {
    const nums = dAttr.match(/[\d.]+/g);
    if (nums) {
      const maxNum = Math.max(...nums.map(Number));
      if (maxNum > 1000) vb = "0 0 2000 2000";
      else if (maxNum > 300) vb = "0 0 512 512";
      else if (maxNum > 100) vb = "0 0 256 256";
      else if (maxNum > 50) vb = "0 0 100 100";
    }
  }

  return (
    <svg 
      className={`${className} shrink-0 overflow-visible`} 
      viewBox={vb || "0 0 24 24"} 
      fill="currentColor"
      style={{ width: '100%', height: '100%', display: 'block', margin: 'auto', overflow: 'visible', ...style }}
    >
      <path d={dAttr} />
    </svg>
  );
};
