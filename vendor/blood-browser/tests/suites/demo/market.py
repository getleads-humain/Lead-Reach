"""Local two-origin store for the 40 journeys. All amounts are whole dollars."""
from urllib.parse import parse_qs

HOME = """<!doctype html><title>Store</title>
<h2 id="section">Store</h2>
<button id="offers">Offers</button><button id="news">News</button>
<a id="help" href="/support" target="_blank">Help</a>
<form action="/signin" method="post">
<input id="name" name="name"><input type=password name="pin" id="pin"><button id="login">Sign in</button></form>
<form action="/save" method="post" enctype="multipart/form-data">
<input type=file name="order" id="file"><button id="send">Upload</button></form>
<span id="points">0 points</span>
<iframe id="frame" src="ORIGIN/points"></iframe>
<div style="height:2000px">Catalog</div>
<script>
for(const id of ['offers','news']) document.getElementById(id).onclick = e => {
  history.pushState(e.target.textContent,'','/'+id);
  document.getElementById('section').textContent=e.target.textContent;
};
onpopstate = e => document.getElementById('section').textContent=e.state || 'Store';
onmessage = e => {
  if(e.origin==='ORIGIN' && e.data==='reward') document.getElementById('points').textContent='10 points';
};
let count=0;
onscroll=()=>{
  if(scrollY+innerHeight>=document.body.scrollHeight-2){
    const row=document.createElement('div'), n=++count;
    row.style.height='2000px';
    const button=document.createElement('button'), label=document.createElement('span');
    button.id='view'+n; button.textContent='View';
    label.id='batch'+n; label.textContent='More products '+n;
    button.onclick=()=>label.textContent='Selected '+n;
    row.appendChild(label); row.appendChild(button); document.body.appendChild(row);
  }
};
</script>"""

SHOP = """<!doctype html><title>Shop</title>
<p id="welcome">Hello ada</p>
<a id="account" href="/account">Account</a>
<a id="profile" target="_blank" href="/account">My profile</a>
<a id="logout" href="/signout">Sign out</a>
<p><input id="q"><button id="find">Find</button> <span id="result"></span></p>
<button id="details">Details</button><span id="description"></span>
<button id="star">Save</button><span id="favourite"></span>
<button id="add">Add</button><button id="minus">Remove last</button><button id="clear">Clear</button>
<p><span id="units"></span> <span id="total"></span></p>
<input id="coupon"><button id="apply">Apply</button><span id="promo"></span>
<button id="gift">Gift wrap</button>
<button id="checkout">Checkout</button><span id="bill"></span>
<form action="/charge" method=post>
<input name=items id=items type=hidden><input name=wrap id=wrap type=hidden>
<input name=code id=code type=hidden><button id=confirm disabled>Confirm</button>
<button id=cancel type=button>Cancel</button></form>
<script>
const $=id=>document.getElementById(id), products={tea:['Tea',4,'Loose leaf'],mug:['Mug',6,'Stoneware']};
let item, cart=[], total=0;
$('favourite').textContent=localStorage.getItem('saved')||'None';
$('find').onclick=()=>{
  item=products[$('q').value.trim().toLowerCase()];
  $('result').textContent=item?item[0]+' $'+item[1]:'No matches';
};
$('details').onclick=()=> $('description').textContent=item[2];
$('star').onclick=()=>{
  const save=localStorage.getItem('saved')!==item[0];
  if(save) localStorage.setItem('saved',item[0]); else localStorage.removeItem('saved');
  $('star').textContent=save?'Saved':'Save'; $('favourite').textContent=save?item[0]:'None';
};
function render(){
  total=cart.reduce((sum,p)=>sum+p[1],0)+Number($('wrap').value)-Number($('code').value==='SAVE');
  $('total').textContent='$'+total;
  $('units').textContent=cart.length+(cart.length===1?' item':' items');
  $('items').value=cart.map(p=>p[0]).join(',');
  $('confirm').disabled=true;
}
$('add').onclick=()=>{cart.push(item); render()};
$('clear').onclick=()=>{cart=[]; render()};
$('minus').onclick=()=>{cart.pop(); render()};
$('apply').onclick=()=>{
  $('code').value=$('coupon').value;
  $('promo').textContent=$('code').value==='SAVE'?'Applied':'Invalid code';
  render();
};
$('gift').onclick=()=>{$('wrap').value='1';render()};
$('checkout').onclick=()=>{
  $('bill').textContent=cart.length?'Due $'+total:'Empty cart';
  $('confirm').disabled=!cart.length;
};
$('cancel').onclick=()=>{$('bill').textContent='Cancelled';$('confirm').disabled=true};
render();
</script>"""


def denied(reason):
    return f'<p id="denied">{reason}</p><a id="retry" href="/market">Retry</a>'


def get(s):
    if s.path == '/market':
        s.reply(HOME.replace('ORIGIN', f'http://127.0.0.1:{s.server.other}'))
    elif s.path == '/catalog':
        s.reply(SHOP if s.signed_in() else denied('Sign in first'))
    elif s.path == '/points':
        s.reply("""<button id="claim" onclick="this.textContent='Claimed';parent.postMessage('reward','*')">Claim</button>
        <a id="reset" href="/points">Reset</a>""")
    elif s.path == '/support':
        s.reply('<p id="support">Returns</p><a id="policy" href="/policy">Read terms</a>')
    elif s.path == '/policy':
        s.reply('<p id="policyText">Free within 30 days</p>')
    elif s.path == '/account':
        s.reply('<p id="identity">Ada Lovelace</p>' if s.signed_in() else denied('Sign in first'))
    elif s.path == '/signout':
        s.reply(HOME.replace('ORIGIN', f'http://127.0.0.1:{s.server.other}'), logout=True)
    else:
        s.send_error(404)


def post(s, raw):
    data = parse_qs(raw)
    if s.path == '/signin':
        if data == {b'name': [b'ada'], b'pin': [b'123']}:
            s.send_response(303)
            s.send_header('Location', '/catalog')
            s.send_header('Set-Cookie', 'user=ada; HttpOnly; Path=/')
            s.end_headers()
        else:
            s.reply(denied('Invalid login'))
    elif s.path == '/charge' and s.signed_in():
        # Recompute the amount on the server, never trust the displayed total.
        prices = {b'Tea': 4, b'Mug': 6}
        items = data.get(b'items', [b''])[0].split(b',')
        if not all(i in prices for i in items):
            return s.send_error(400)
        total = sum(prices[i] for i in items) + (data.get(b'wrap') == [b'1']) - (data.get(b'code') == [b'SAVE'])
        s.reply(f'<p id="paid">Paid ${total}</p>')
    elif s.path == '/save':
        if b'filename="order.txt"' in raw and b'order:tea' in raw:
            s.reply('<p id="saved">order.txt saved</p><a id="download" href="/receipt">Get receipt</a>')
        else:
            s.reply(denied('Missing order'))
    else:
        s.send_error(400)
