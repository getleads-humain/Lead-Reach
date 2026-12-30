'use strict';
// JSNUM_TZ=America/New_York tests/jsnum/run.sh 200000 1 zone
module.exports = ({groups, add, int, pick, hex, text, num}) => {
  const ms = () => int(17280000000000000) - 8640000000000000;
  const stamp = () => new Date(int(4102444800000));
  const two = n => String(n).padStart(2, '0');
  function parse(s) { add('dparse ' + text(s), hex(Date.parse(s))); }
  function args() { return [int(600000)-300000, int(60)-30, int(100)-50, int(100)-50,
      int(180)-90, int(180)-90, int(3000)-1500]; }
  groups.zone = () => {
    const d = stamp();
    switch(int(3)) {
      case 0: return add('dlocal ' + hex(+d), hex(+d - d.getTimezoneOffset()*60000));
      case 1: return parse(d.toISOString().slice(0, -1));
      default: {
        const a = args(); a[0] = 1970 + int(130);
        return add('dwall ' + a.map(hex).join(' '), hex(+new Date(...a)));
      }
    }
  };
  groups.date = () => {
    const d = new Date(ms());
    const y = pick([int(100), int(10000), int(1000)+1500]);
    const m = int(15), day = int(35);
    const h = int(27), min = int(65), sec = int(65);
    const year = String(y).padStart(4,'0');
    const date = year+'-'+two(m)+'-'+two(day);
    const time = two(h)+':'+two(min)+':'+two(sec);
    const zone = pick(['Z', 'z', '', '+0100', '-12:30', '-01:00', '+24:00', '+000']);
    switch(int(14)) {
      case 0: return add('diso ' + hex(+d), d.toISOString());
      case 1: return add('dutc ' + hex(+d), d.toUTCString());
      case 2: return add('dstr ' + hex(+d), d.toString());
      case 3: return parse(d.toISOString());
      case 4: return parse(stamp().toString());
      case 5: return parse(stamp().toUTCString());
      case 6: return parse(date+pick(['T','t'])+time+pick(['', '.0', '.'+int(1e8)])+zone);
      case 7: return parse(pick([year, year+'-'+two(m), date, date+'T'+time.slice(0,5)+zone]));
      case 8: return parse([m,day,y].join(pick(['-', '/', '.', ' ', ','])));
      case 9: return parse([day,pick(['May', 'Dec', 'Jan', 'April','oct']),y,time,pick(['GMT','EDT','+0530','PST','GMT-5'])].join(' '));
      case 10: return parse(date+' '+time+pick(['', ' pm', 'Z', ' GMT', '.123']));
      case 11: return parse(String(int(120)));
      default: {
        const a = args();
        if (int(2)) a[int(7)] = num();
        return add('dmake ' + a.map(hex).join(' '), hex(Date.UTC(...a)));
      }
    }
  };
};
