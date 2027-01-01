#!/usr/bin/env python3
"""Italy Quest: tiny offline LAN server, Python 3 standard library only."""
import argparse, ipaddress, json, mimetypes, secrets, socket, threading, time, webbrowser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
ROOT = Path(__file__).resolve().parent
ROOMS = {}
LOCK = threading.RLock()
STATIC = {'/': 'index.html', '/index.html': 'index.html', '/style.css': 'style.css', '/game.js': 'game.js', '/qr.js': 'qr.js', '/relay.js': 'relay.js'}
def lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1', 9))
            ip = s.getsockname()[0]
            if not ip.startswith('127.'):
                return ip
    except OSError:
        pass
    try:
        return socket.gethostbyname(socket.gethostname())
    except OSError:
        return '127.0.0.1'
def is_loopback(ip):
    return ipaddress.ip_address(ip).is_loopback
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args): pass
    def reply(self, obj, status=200):
        data = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        try: self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError): pass
    def get_room(self, code):
        r = ROOMS.get(code)
        if r and time.time()-r['touched'] < 12*60*60: return r
        return None
    def do_GET(self):
        url = urlsplit(self.path); args = parse_qs(url.query); path = url.path
        if path in STATIC:
            file = ROOT / STATIC[path]
            data = file.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', mimetypes.guess_type(file)[0] or 'application/octet-stream')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-cache')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            try: self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError): pass
            return
        if path == '/api/info':
            return self.reply({'lan':True,'base':self.server.base,'local':is_loopback(self.client_address[0])})
        if path not in ('/api/host','/api/view'):
            return self.reply({'error':'Not found'},404)
        with LOCK:
            room=self.get_room(args.get('room',[''])[0])
            if not room: return self.reply({'error':'Room ended or not found'},404)
            if path == '/api/view': return self.reply({'state':room['state']})
            if not is_loopback(self.client_address[0]) or not secrets.compare_digest(room['secret'],args.get('secret',[''])[0]):
                return self.reply({'error':'Host only'},403)
            messages=room['messages']; room['messages']=[]; room['touched']=time.time()
            return self.reply({'messages':messages})
    def do_POST(self):
        path=urlsplit(self.path).path
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=500_000: raise ValueError
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict): raise ValueError
        except (ValueError,UnicodeError):
            return self.reply({'error':'Invalid request'},400)
        code=data.get('room')
        if not isinstance(code,str) or len(code)!=6 or not code.isalnum():
            return self.reply({'error':'Invalid room code'},400)
        with LOCK:
            room=self.get_room(code)
            if path=='/api/create':
                if not is_loopback(self.client_address[0]): return self.reply({'error':'Create rooms on the Mac host screen'},403)
                secret=data.get('secret')
                if room or not isinstance(secret,str) or len(secret)!=24: return self.reply({'error':'Room could not be created. Try again.'},400)
                for k in list(ROOMS):
                    if not self.get_room(k): del ROOMS[k]
                ROOMS[code]={'secret':secret,'state':None,'messages':[],'touched':time.time()}
                return self.reply({'ok':True})
            if not room: return self.reply({'error':'Room ended or not found'},404)
            if path=='/api/message':
                m=data.get('message')
                if not isinstance(m,dict) or m.get('type') not in ('join','answer','vote') or len(json.dumps(m))>1200:
                    return self.reply({'error':'Invalid message'},400)
                if len(room['messages'])>=500: return self.reply({'error':'Room busy. Try again.'},429)
                room['messages'].append(m)
                return self.reply({'ok':True})
            if path in ('/api/state','/api/end'):
                sec=data.get('secret')
                if not is_loopback(self.client_address[0]) or not isinstance(sec,str) or not secrets.compare_digest(room['secret'],sec):
                    return self.reply({'error':'Host only'},403)
                if path=='/api/end':
                    del ROOMS[code]
                else:
                    state=data.get('state')
                    if not isinstance(state,dict): return self.reply({'error':'Invalid state'},400)
                    room['state']=state;room['touched']=time.time()
                return self.reply({'ok':True})
            return self.reply({'error':'Not found'},404)
def main():
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=8765);p.add_argument('--ip',help='Override Wi-Fi IP shown to players');p.add_argument('--no-browser',action='store_true');args=p.parse_args()
    server=ThreadingHTTPServer(('0.0.0.0',args.port),Handler)
    server.daemon_threads=True
    server.base=f'http://{args.ip or lan_ip()}:{args.port}'
    print(f'Italy Quest is ready!\nHost: http://127.0.0.1:{args.port}\nPhone address: {server.base}\nKeep this window open. Press Control-C to stop.',flush=True)
    if not args.no_browser: threading.Timer(.5,lambda:webbrowser.open(f'http://127.0.0.1:{args.port}')).start()
    try:server.serve_forever()
    except KeyboardInterrupt:print('\nGame stopped.')
    finally:server.server_close()
if __name__=='__main__':main()

