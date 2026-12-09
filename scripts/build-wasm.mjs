import { readFile, writeFile } from 'node:fs/promises';
import wabtFactory from 'wabt';

const wat = `(module
  (func $fib (export "fib") (param $n i32) (result f64)
    (local $i i32) (local $a f64) (local $b f64) (local $t f64)
    local.get $n
    i32.const 0
    i32.eq
    if (result f64)
      f64.const 0
    else
      local.get $n
      i32.const 1
      i32.eq
      if (result f64)
        f64.const 1
      else
        f64.const 0
        local.set $a
        f64.const 1
        local.set $b
        i32.const 0
        local.set $i
        block $break
          loop $loop
            local.get $i
            local.get $n
            i32.const 1
            i32.sub
            i32.ge_u
            br_if $break
            local.get $a
            local.get $b
            f64.add
            local.set $t
            local.get $b
            local.set $a
            local.get $t
            local.set $b
            local.get $i
            i32.const 1
            i32.add
            local.set $i
            br $loop
          end
        end
        local.get $b
      end
    end
  )
  (func (export "sum") (param $n i32) (result f64)
    (local $i i32) (local $acc f64)
    block $break
      loop $loop
        local.get $i
        local.get $n
        i32.ge_u
        br_if $break
        local.get $acc
        local.get $i
        f64.convert_i32_u
        f64.add
        local.set $acc
        local.get $i
        i32.const 1
        i32.add
        local.set $i
        br $loop
      end
    end
    local.get $acc
  )
)`;

const wabt = await wabtFactory();
const parsed = wabt.parseWat('calc.wat', wat);
parsed.resolveNames();
parsed.validate();
const { buffer } = parsed.toBinary({ write_debug_names: false });
await writeFile('assets/wasm/calc.wasm', Buffer.from(buffer));
console.log(`wrote assets/wasm/calc.wasm (${buffer.byteLength} bytes)`);
