#!/usr/bin/env python3
"""字灵岛的本地启动器：自动选择空闲端口并打开默认浏览器。"""

import os
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def main():
    root = os.path.dirname(os.path.abspath(__file__))
    handler = partial(QuietHandler, directory=root)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    url = "http://127.0.0.1:%d/" % port

    print("")
    print("  字灵岛 · 二年级语文大冒险")
    print("  已启动：%s" % url)
    print("  关闭本窗口，或按 Ctrl+C，即可停止本地服务器。")
    print("")

    threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
