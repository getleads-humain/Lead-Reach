(function() {
  let a = [];
  for (let i=0; i<3000; i++) a.push({id:i,name:"item"+i,active:i%2===0});
  let s = JSON.stringify(a);
  return s.length + ':' + JSON.parse(s)[2001].name;
})()
