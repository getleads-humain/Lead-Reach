(function() {
  let text = '';
  for (let i=0; i<100000; i++) text += 'abcdefgh';
  return text.charCodeAt(317) + ':' + text.length;
})()
