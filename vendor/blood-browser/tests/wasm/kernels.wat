(module
  (memory 4)
  (func (export "sum") (param $n i32) (result i32) (local $a i32)
    (loop $again
      local.get $a local.get $n i32.add local.set $a
      local.get $n i32.const 1 i32.sub local.tee $n
      i32.const 0 i32.gt_s br_if $again)
    local.get $a)
  (func (export "memory") (param $n i32) (result i32) (local $p i32) (local $total i32)
    (loop $again
      local.get $p local.get $n i32.store
      local.get $p i32.load local.get $total i32.xor local.set $total
      local.get $p i32.const 4 i32.add i32.const 262143 i32.and local.set $p
      local.get $n i32.const 1 i32.sub local.tee $n br_if $again)
    local.get $total)
  (func (export "dot") (param $n i32) (result f64) (local $total f64)
    (loop $again
      local.get $total local.get $n f64.convert_i32_s f64.const 0.125 f64.mul f64.add local.set $total
      local.get $n i32.const 1 i32.sub local.tee $n br_if $again)
    local.get $total))
