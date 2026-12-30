export const script = `(() => {
  for (const a of document.getAnimations()) { a.pause(); a.currentTime=0; }
  const links = Array.from(document.querySelectorAll('a[href]'), x=>[x.href,x.textContent]);
  const nodes = document.querySelectorAll('*'), boxes = [];
  for (let i=0;i<nodes.length;i+=Math.max(1,Math.ceil(nodes.length/64))) {
    const n=nodes[i], r=n.getBoundingClientRect(), v=getComputedStyle(n);
    boxes.push([r.x,r.y,r.width,r.height,v.display,v.position,v.color,v.fontSize,v.margin,v.padding]);
  }
  return [links,boxes]
})()`;
