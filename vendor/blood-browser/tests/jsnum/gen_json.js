'use strict';
module.exports = ({groups, add, int, pick, num}) => {
  const hex = (s, enc = 'utf8') => Buffer.from(s,enc).toString('hex');
  const str = () => String.fromCharCode(...Array.from({length: int(35)}, () =>
    pick([int(32), int(128), int(256), int(65536), 0xd800 + int(2048), 34, 92])));
  function data(depth) {
    switch (int(depth ? 7 : 5)) {
      case 0: return null;
      case 1: return !!int(2);
      case 2: return num();
      case 3: case 4: return str();
      case 5: return Array.from({length:int(5)}, () => data(depth-1));
      default: return {[str()]:data(depth-1), a:data(depth-1)};
    }
  }
  groups.json = () => {
    switch (int(6)) {
      case 0: {
        const s = str();
        return add('jquote '+hex(s,'utf16le'), hex(JSON.stringify(s)));
      }
      case 1: {
        const s = Buffer.from(str(),'latin1').toString('latin1');
        return add('jlatin '+hex(s,'latin1'), hex(JSON.stringify(s)));
      }
      case 2: {
        const s = JSON.stringify(str()).replace(/[^\x00-\x7f]/g,c =>
          int(2) ? c : '\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
        const bytes = Buffer.from(s);
        return add('junquote '+bytes.toString('hex'), hex(JSON.stringify(JSON.parse(bytes.toString()))));
      }
      default: {
        let s = JSON.stringify(data(4),null,int(3));
        if (int(3)) {
          const pos = int(s.length+1);
          s = s.slice(0,pos)+pick(['','null','\\u','00','+','-','.',',',':','}','[',' ','\r','\0','"','\\','e'])+s.slice(pos+int(5));
        }
        let valid = 1;
        try { JSON.parse(s); } catch { valid = 0; }
        return add('jvalid '+hex(s), valid);
      }
    }
  };
};
