(function() {
  let s = '';
  for (let i=0; i<12000; i++) s += '<li>'+i+'</li>';
  return s.length + ':' + s.slice(-18);
})()
