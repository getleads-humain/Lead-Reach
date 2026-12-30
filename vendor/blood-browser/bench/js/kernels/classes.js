(function() {
  class Point {
    constructor(x,y) { this.x=x; this.y=y }
    sum() { return this.x + this.y }
  }
  let s = 0;
  for (let i=0; i<40000; i++) s += new Point(i,2).sum();
  return s;
})()
