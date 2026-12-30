// Served instead of /resources/testharnessreport.js, which upstream leaves to each vendor.
(function() {
  function done(r) { if (!self.__bbResult) self.__bbResult = r; }
  try {
    // Half the usual ten seconds, and twenty for the files that ask for a minute.
    var long = document.querySelector('meta[name=timeout][content=long]');
    setup({output: false, timeout_multiplier: long ? 1 / 3 : 1 / 2});
    add_completion_callback(function(tests, status) {
      done({status: status.status, message: status.message, tests: tests.map(function(t) {
        return {name: t.name, status: t.status, message: t.message};
      })});
    });
  } catch (e) {
    done({status: 1, message: 'report script: ' + e, tests: []});
  }
})();
