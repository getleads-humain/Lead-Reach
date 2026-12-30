"""Loopback-only store. No external accounts, files, assets or payment."""
from . import market
from contextlib import contextmanager, ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
from urllib.parse import parse_qs

INDEX = """<!doctype html><title>Store</title>
<form action="/login" method="post">
<input id="name" name="name"><input type=password name="pin" id="pin"><button id="login">Sign in</button></form>
<form action="/upload" method="post" enctype="multipart/form-data">
<input type=file name="order" id="file"><button id="send">Upload</button></form>
<button id="next" onclick="history.pushState({}, '', '/offers'); document.title='Offers'">Offers</button>
<a id="help" href="/help" target="_blank">Help</a>
<iframe id="frame" name="reward" src="http://127.0.0.1:PORT/reward"></iframe>
<div id="items" style="height:2000px">Catalog</div>
<script>
onpopstate = () => document.title = 'Store';
let count = 0;
onscroll = () => {
  if (scrollY + innerHeight >= document.body.scrollHeight - 2) {
    const row = document.createElement('div');
    row.id = 'batch' + (++count); row.style.height = '2000px';
    row.textContent = 'More products'; document.body.appendChild(row);
  }
};
</script>"""


class Store(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, login=False, download=False, logout=False):
        self.send_response(200)
        if logout:
            self.send_header("Set-Cookie", "user=; Max-Age=0; Path=/")
        if login:
            self.send_header('Set-Cookie', 'user=ada; HttpOnly; Path=/')
        if download:
            self.send_header('Content-Disposition', 'attachment; filename="receipt.txt"')
        self.send_header('Content-Type', 'text/plain' if download else 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        if self.path == '/':
            self.reply(INDEX.replace('PORT', str(self.server.other)))
        elif self.path == '/reward':
            self.reply("""<button id="claim" onclick="this.textContent='Claimed'">Claim</button>""")
        elif self.path == '/help':
            self.reply('<title>Support</title><p id="support">Returns</p>')
        elif self.path == '/search?q=tea' and self.signed_in():
            self.reply("""<form method=post action="/checkout">
                <button id="add" type=button onclick="this.form.qty.value='1';this.form.pay.disabled=false">Tea $4</button>
                <input name=qty value=0 readonly><button id="pay" name=pay disabled>Pay</button></form>""")
        elif self.path == '/receipt':
            self.reply('Tea: $4', download=True)
        else:
            market.get(self)

    def signed_in(self):
        return 'user=ada' in self.headers.get('Cookie', '')

    def do_POST(self):
        raw = self.rfile.read(min(int(self.headers['Content-Length']), 4096))
        data = parse_qs(raw)
        if self.path == '/login' and data == {b'name': [b'ada'], b'pin': [b'123']}:
            self.reply('<form action="/search"><input id="q" name=q><button id="find">Find</button></form>', login=True)
        elif self.path == '/checkout' and data.get(b'qty') == [b'1'] and self.signed_in():
            self.reply('<p id="paid">Paid $4</p>')
        elif self.path == '/upload' and b'filename="order.txt"' in raw and b'order:tea' in raw:
            self.reply('<a id="download" href="/receipt">Download</a>')
        else:
            market.post(self, raw)


@contextmanager
def site():
    with ExitStack() as stack:
        servers = [stack.enter_context(ThreadingHTTPServer(('127.0.0.1', 0), Store)) for _ in range(2)]
        for server, other in zip(servers, reversed(servers)):
            server.other = other.server_port
            threading.Thread(target=server.serve_forever, args=(.05,), daemon=True).start()
            stack.callback(server.shutdown)
        yield f'http://127.0.0.1:{servers[0].server_port}/'
