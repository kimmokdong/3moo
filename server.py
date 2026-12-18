"""Start the local authoring workspace. No model calls or external services."""
import argparse
import hashlib
import http.client
import json
import os
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import store

HOST = '127.0.0.1'
ID = hashlib.sha256(os.path.normcase(str(store.ROOT)).encode()).hexdigest()[:24]
FILES = {'/':'studio.html', '/studio.html':'studio.html', '/styles.css':'styles.css',
         '/app.js':'app.js', '/feedback.js':'feedback.js', '/library.js':'library.js'}
MIMES = {'html':'text/html', 'js':'text/javascript', 'css':'text/css'}


def payload(data):
    return dict(projectId=ID, data=data, version=store.version(data))


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(20)

    def log_message(self, *args):
        pass

    def send(self, status, content, mime='application/json'):
        if not isinstance(content, bytes):
            content = json.dumps(content, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', mime+'; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Referrer-Policy', 'same-origin')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(content)

    def dispatch(self):
        host = f'{HOST}:{self.server.server_port}'
        origin = self.headers.get('Origin')
        write = self.command == 'POST'
        if (self.headers.get('Host') != host or
            ((write or origin) and origin != 'http://'+host) or
            self.headers.get('Sec-Fetch-Site') in ('same-site','cross-site')):
            return self.send(403, {'error':'집필실 열기로 연 로컬 창에서 다시 시도해 주세요.'})
        route = urlsplit(self.path).path
        if not write:
            if route in FILES:
                filename = FILES[route]
                path = store.ROOT / filename
                if path.is_file() and path.resolve() == path:
                    return self.send(200, path.read_bytes(), MIMES[filename.split('.')[-1]])
            if route == '/favicon.ico':
                return self.send(204, b'')
            if route == '/api/version':
                return self.send(200, dict(projectId=ID, version=store.version(store.read())))
            if route == '/api/project':
                return self.send(200, payload(store.read()))
            if route == '/api/backups':
                return self.send(200, dict(items=store.backups()))
        elif route in ('/api/save','/api/restore'):
            if self.headers.get_content_type() != 'application/json':
                return self.send(415, {'error':'JSON 요청만 처리할 수 있습니다.'})
            n = int(self.headers.get('Content-Length','0'))
            if n <= 0 or n > 128 * 1024 * 1024:
                return self.send(413, {'error':'저장 요청 크기를 확인해 주세요.'})
            packet = json.loads(self.rfile.read(n).decode('utf-8'))
            if not isinstance(packet,dict):
                raise ValueError('저장 양식을 확인하세요.')
            if packet.get('projectId',ID) != ID:
                return self.send(409, dict(payload(store.read()), error='다른 프로젝트가 열려 있습니다. 집필실을 다시 실행하세요.', conflicts=['프로젝트 위치']))
            if route == '/api/save':
                data = store.save(packet.get('base'), packet.get('data'), packet.get('backup') is True)
            else:
                data = store.restore(packet.get('name'),packet.get('version'))
            return self.send(200, payload(data))
        return self.send(404, {'error':'요청한 경로가 없습니다.'})

    def do_GET(self):
        try:
            self.dispatch()
        except store.Conflict as e:
            self.send(409, dict(payload(e.data), error=str(e), conflicts=e.conflicts))
        except (ValueError, TypeError, RecursionError) as e:
            self.send(400, {'error':str(e)[:250]})
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            return
        except OSError:
            self.send(500, {'error':'프로젝트 폴더의 저장 권한과 남은 공간을 확인하고 다시 시도하세요.'})

    do_POST = do_GET


def running(port):
    conn = http.client.HTTPConnection(HOST, port, timeout=0.6)
    try:
        conn.request('GET', '/api/version')
        r = conn.getresponse()
        if r.status == 200:
            d = json.loads(r.read(1024))
            return isinstance(d, dict) and d.get('projectId') == ID
    except (ValueError, OSError, http.client.HTTPException):
        pass
    finally:
        conn.close()
    return False


class StudioServer(ThreadingHTTPServer):
    # Windows must not let two instances listen on an identical address.
    allow_reuse_address = os.name != 'nt'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8765)
    parser.add_argument('--no-browser',action='store_true')
    args = parser.parse_args()
    store.read()
    server = None
    slots = [0] if args.port == 0 else range(args.port, min(65536,args.port+50))
    port_file = store.ROOT / '.studio.port'
    if args.port == 8765 and port_file.is_file() and not port_file.is_symlink():
        try:
            last_port = int(port_file.read_text(encoding='ascii'))
            if last_port in slots:
                slots = [last_port] + [port for port in slots if port != last_port]
        except (ValueError, OSError):
            pass
    for port in slots:
        try:
            server = StudioServer((HOST,port), Handler)
            port = server.server_port
            break
        except OSError:
            if running(port):
                break
    else:
        raise SystemExit('빈 로컬 포트를 찾을 수 없습니다. 열어 둔 집필실 창을 확인하세요.')
    if args.port == 8765 and not port_file.is_symlink():
        try:
            port_file.write_text(str(port), encoding='ascii')
        except OSError:
            pass
    url = f'http://{HOST}:{port}/'
    print(url, flush=True)
    if not args.no_browser:
        webbrowser.open_new_tab(url)
    if server is None:
        return
    print('집필실 사용 중에는 이 창을 열어 두세요. 종료하려면 Ctrl+C를 누르세요.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
