(function() {
  let re = /^[a-z]+-[0-9]+$/i, s = 0;
  for (let i=0; i<30000; i++) if (re.test(i%3 ? 'Item-123' : 'Item-60b')) s++;
  return s;
})()
