// |jit-test| exitstatus: 6

timeout(1, function() { return false; });

function forever() { for(;;); }
forever();
