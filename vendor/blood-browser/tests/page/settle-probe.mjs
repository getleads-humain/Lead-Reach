// Read-only after capture. No clock or network access.
export const script=`Array.from(document.querySelectorAll("*"),e=>{
  const r=e.getBoundingClientRect(),s=getComputedStyle(e);
  return [[r.x,r.y,r.width,r.height],[s.display,s.position,s.visibility,s.opacity,s.color,
    s.backgroundColor,s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,s.whiteSpace,
    s.width,s.height,s.margin,s.padding,s.border,s.transform,s.overflow,s.zIndex]]
})`;
