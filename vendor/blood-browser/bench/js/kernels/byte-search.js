(function() {
  const bytes = new Uint8Array(128 * 1024);
  bytes[bytes.length - 1] = 10;
  bytes[0] = 13;
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    sum += bytes.indexOf(10);
    sum += bytes.lastIndexOf(13);
    sum += bytes.includes(255);
  }
  return sum;
})()
