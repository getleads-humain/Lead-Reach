(function(x) {
  for (let i=0; i<250000; i++) x = 3.75*x*(1-x);
  return x;
})(0.25)
