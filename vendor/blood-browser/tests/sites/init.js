(() => {
  const D = Date, epoch = 1798070400000;
  function Fixed(...args) {
    if (!new.target) return new D(epoch).toString();
    return args.length ? new D(...args) : new D(epoch);
  }
  Fixed.prototype = D.prototype;
  Fixed.parse = D.parse;
  Fixed.UTC = D.UTC;
  Fixed.now = () => epoch;
  D.prototype.constructor = Fixed;
  globalThis.Date = Fixed;
  let state = 42;
  Math.random = () => (state = (1664525 * state + 1013904223) >>> 0) / 4294967296;
})();
// Test contexts only. Keep the scheduling clocks real; advance the high
// resolution JS clock by a fixed step so a spin on performance.now can end.
(() => {
  if(globalThis.performance && typeof performance.now === 'function') {
    let ticks=0;
    Object.defineProperty(performance,'timeOrigin',{value:Date.now(),configurable:true});
    Object.defineProperty(performance,'now',{value:()=>++ticks/10,configurable:true,writable:true});
  }
  // Do not polyfill missing platform APIs. Validate via the real implementation
  // before replacing just its entropy in this isolated test realm.
  if(globalThis.crypto && typeof crypto.getRandomValues === 'function') {
    let state=17;
    const randomBytes=bytes=>{
      for(let i=0;i<bytes.length;i++) {
        state=(1664525*state+1013904223)>>>0;
        bytes[i]=state>>>24;
      }
    };
    const get=crypto.getRandomValues;
    crypto.getRandomValues=function(array) {
      get.call(this,array);
      randomBytes(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
      return array;
    };
    if(typeof crypto.randomUUID === 'function') {
      crypto.randomUUID=function() {
        const a=new Uint8Array(16);
        randomBytes(a);
        a[6]=64|(a[6]&15);
        a[8]=128|(a[8]&63);
        return Array.from(a,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('');
      };
    }
  }
})();
