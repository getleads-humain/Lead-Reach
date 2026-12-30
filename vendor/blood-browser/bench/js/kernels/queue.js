// Arrays as queues, lists and sets: the calls page code makes on them besides reading and pushing.
(function () {
  var sum = 0, q = [], names = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta'];
  for (var i = 0; i < 60; i++) q.push(i);
  for (var r = 0; r < 3000; r++) {
    q.push(q.shift() + 1);
    if (r % 7 === 0) q.unshift(q.pop());
    if (r % 5 === 0) { var out = q.splice(r % 40, 2); q.splice(3, 0, out[0], out[1]); }
    sum += q.indexOf(r) + (q.includes(17) ? 1 : 0) + names.indexOf('theta') + names.lastIndexOf('beta');
    if (r % 50 === 0) { q.reverse(); sum += q.join('-').length + q.slice().sort(function (a, b) { return a - b; })[5]; }
  }
  function f() { return Math.max.apply(null, arguments) + arguments.length; }
  for (r = 0; r < 4000; r++) sum += f(r, 2, 3);
  return sum;
})();
