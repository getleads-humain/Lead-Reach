(function() {
  function Point(x,y) { this.x=x; this.y=y }
  Point.prototype.sum = function() { return this.x + this.y };
  let s = 0, p = new Point(1,2);
  for (let i=0; i<100000; i++) s += p.sum();
  return s;
})()
