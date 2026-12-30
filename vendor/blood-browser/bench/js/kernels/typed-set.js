(function() {
  const bytes = new Uint8Array(256 * 1024);
  const unread = bytes.subarray(1024);
  for (let i = 0; i < bytes.length; i += 1024) bytes[i] = i / 1024;
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    bytes.set(unread);
    sum += bytes[0];
  }
  return sum;
})()
