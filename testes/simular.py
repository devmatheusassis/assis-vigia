"""Roda o Assis Vigia sem Home Assistant nem câmeras: casa fictícia, detecções inventadas e a tela em http://localhost:8099/painel?tema=escuro

Precisa de: pip install numpy pillow websocket-client. A IA é substituída por respostas prontas (ver cenas/cenas.json).
"""
import io, json, os, random, shutil, sys, tempfile, threading, time, types, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
VIGIA = os.path.join(AQUI, "..", "assis_vigia")
PORTA, PORTA_HA = int(os.environ.get("PORTA", 8099)), int(os.environ.get("PORTA_HA", 8123))
PASTA = tempfile.mkdtemp(prefix="assis-vigia-")
for d in ("data/snaps", "ha/www", "media/assis_vigia"): os.makedirs(f"{PASTA}/{d}")
INGLES = os.environ.get("IDIOMA") == "en"
def n(pt, en): return en if INGLES else pt  # nomes da casa fictícia
CAMS = {"camera.entrada": n("Entrada", "Front door"), "camera.rua": n("Rua", "Street"), "camera.quintal": n("Quintal", "Backyard"), "camera.garagem": n("Garagem", "Garage")}
CELULAR = n("mobile_app_celular_ana", "mobile_app_ana_phone")
CENAS = json.load(open(f"{AQUI}/cenas/cenas.json"))
enviados, sorteio = [], random.Random(7)

def cena(cam, i, t):
    noite = not 6 <= time.localtime(t).tm_hour < 18
    nome = f"{cam.split('.')[1]}-{'noite' if noite else 'dia'}-{i}"
    im = Image.open(f"{AQUI}/cenas/{nome}.jpg").convert("RGB")
    ImageDraw.Draw(im).text((22, 16), time.strftime(n("%d/%m/%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S"), time.localtime(t)), fill="white", font=ImageFont.load_default(24), stroke_width=2, stroke_fill="black")
    return im, CENAS[nome]

class HA(BaseHTTPRequestHandler):
    """O mínimo do Home Assistant que o Assis Vigia usa."""
    E = {**{c: ("idle", v) for c, v in CAMS.items()}, "light.entrada": ("off", n("Luz da entrada", "Porch light")), "switch.sirene": ("off", n("Sirene", "Siren")), "scene.chegada": ("unknown", n("Chegada", "Arrival")),
         "alarm_control_panel.alarmo": ("disarmed", n("Alarme", "Alarm")), "person.ana": ("home", "Ana"), "binary_sensor.porta": ("off", n("Porta da sala", "Living room door")), "sun.sun": ("above_horizon", n("Sol", "Sun"))}
    def log_message(self, *a): pass
    def out(self, b, k="application/json", c=200):
        self.send_response(c); self.send_header("Content-Type", k); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        p = self.path[5:]
        if p == "config": return self.out(json.dumps({"time_zone": os.environ.get("FUSO", "America/Sao_Paulo")}).encode())
        if p == "states": return self.out(json.dumps([{"entity_id": k, "state": v[0], "attributes": {"friendly_name": v[1]}} for k, v in self.E.items()]).encode())
        if p == "services": return self.out(json.dumps([{"domain": "notify", "services": {CELULAR: {}, "mobile_app_celular_joao": {}}}]).encode())
        if p.startswith("states/") and p[7:] in self.E: return self.out(json.dumps({"state": self.E[p[7:]][0], "attributes": {}}).encode())
        if p.startswith("camera_proxy/") and p[13:] in CAMS:
            b = io.BytesIO(); cena(p[13:], 0 if p[13:] != "camera.garagem" else 1, time.time())[0].save(b, "JPEG"); return self.out(b.getvalue(), "image/jpeg")
        self.out(b"{}", c=404)
    def do_POST(self):
        enviados.append((self.path, json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
        self.out(b"{}")

def historico():
    """Sete dias de detecções inventadas."""
    os.environ["TZ"] = os.environ.get("FUSO", "America/Sao_Paulo"); time.tzset()
    agora, evs, dias = time.time(), [], {}
    roteiro = [("camera.entrada", 1, n("na porta", "at the door"), n("Entregador", "Delivery")), ("camera.rua", 1, "", ""), ("camera.quintal", 1, "", ""), ("camera.garagem", 2, "", n("Morador", "Resident")), ("camera.rua", 2, "", ""), ("camera.entrada", 2, n("na porta", "at the door"), ""), ("camera.entrada", 3, "", ""), ("camera.rua", 3, "", ""), ("camera.quintal", 2, "", "")]
    for i in range(90):
        t = agora - 240 - i * 5400 - sorteio.random() * 3000
        cam, cenario, lugar, etiqueta = roteiro[i % len(roteiro)]
        im, obj = cena(cam, cenario, t); k, b = obj[0]["t"], obj[0]["b"]; pt = Image.Image.copy(im); d = ImageDraw.Draw(pt)
        nota, ident = sorteio.randint(68, 94), uuid.uuid4().hex
        d.rectangle(b, outline="#ffbe00", width=4)
        nome = {"person": n("Pessoa", "Person"), "car": n("Carro", "Car"), "dog": n("Cachorro", "Dog")}[k] + (" " + lugar if lugar else "")
        f = ImageFont.load_default(24); d.rectangle(d.textbbox((b[0], b[1] - 32), f"{nome} {nota}%", font=f), fill="#ffbe00"); d.text((b[0], b[1] - 32), f"{nome} {nota}%", fill="black", font=f)
        pt.save(f"{PASTA}/data/snaps/{ident}.jpg", quality=88)
        im.crop((max(0, b[0] - 40), max(0, b[1] - 40), b[2] + 40, min(720, b[3] + 40))).save(f"{PASTA}/data/snaps/{ident}_z.jpg", quality=88)
        if i < 40: shutil.copy(f"{PASTA}/data/snaps/{ident}.jpg", f"{PASTA}/media/assis_vigia/{ident}.jpg")
        h = time.localtime(t); noite = h.tm_hour < 5 and k == "person"
        evs.append({"id": ident, "time": t, "class": k, "camera": cam, "score": nota, "zoom": True, "night": noite, "why": "horário" if noite else "", "pos": [(b[0] + b[2]) / 2560, min(1, b[3] / 720)], "sent": k == "person", "place": lugar,
                    **({"tag": etiqueta} if etiqueta and i < 40 else {}), **({"pin": True} if i == 5 else {})})
        D = dias.setdefault(time.strftime("%Y-%m-%d", h), {"total": 0, "class": {}, "c": {}, "h": {}})
        D["total"] += 1; D["class"][k] = D["class"].get(k, 0) + 1
        for campo, chave in (("c", f"{cam}|{k}|{h.tm_hour}"), ("h", f"{cam}|{k}|{int((b[0] + b[2]) / 2560 * 16)},{min(8, int(b[3] / 720 * 9))}")): D[campo][chave] = D[campo].get(chave, 0) + 1
    grava = lambda nome, v: json.dump(v, open(f"{PASTA}/data/{nome}.json", "w"))
    grava("events", evs); grava("daily", dias)
    grava("changes", [])
    grava("config", {"lang": os.environ.get("IDIOMA", "pt"), "enabled": True, "cameras": list(CAMS), "targets": [CELULAR], "detect": ["person", "car", "dog"], "notify_on": ["person"], "alarmo_on": True, "names": CAMS,
        "places": {"camera.entrada": [{"name": n("Porta", "Door"), "phrase": n("na porta", "at the door"), "poly": [[50, 60], [70, 60], [74, 92], [44, 92]]}]},
        "rules": [{"name": n("Luz da entrada à noite", "Porch light at night"), "enabled": True, "objects": ["person"], "cameras": ["camera.entrada"], "place": "", "start": "18:00", "end": "06:00", "only_night": False, "alarm_states": [], "if_entity": "", "if_state": "", "cooldown": 60, "actions": [{"action": "on", "entity": "light.entrada", "seconds": 120}]}]})

TEMAS = {"claro": "--primary-background-color:#fafafa;--card-background-color:#fff;--primary-text-color:#212121;--secondary-text-color:#727272;--divider-color:rgba(0,0,0,.12);--primary-color:#009ac7;--ha-card-border-radius:16px;--error-color:#db4437;--success-color:#43a047;--warning-color:#ffa600",
         "escuro": "--primary-background-color:#111;--card-background-color:#1c1c1c;--primary-text-color:#e1e1e1;--secondary-text-color:#9b9b9b;--divider-color:rgba(225,225,225,.12);--primary-color:#e0a44a;--ha-card-border-radius:24px;--error-color:#ff6b5e;--success-color:#4cc36a;--warning-color:#ffb74d"}

def iniciar():
    """Sobe tudo e devolve as variáveis do app.py."""
    historico()
    threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", PORTA_HA), HA).serve_forever, daemon=True).start()
    sys.modules.setdefault("onnxruntime", types.ModuleType("onnxruntime"))
    fonte = open(f"{VIGIA}/app.py", encoding="utf-8").read()
    for a, b in (("http://supervisor/core/api/", f"http://127.0.0.1:{PORTA_HA}/api/"), ('"/data', f'"{PASTA}/data'), ('"/media/assis_vigia"', f'"{PASTA}/media/assis_vigia"'), ("/homeassistant/www", f"{PASTA}/ha/www"),
                 ('"/app/web"', repr(f"{VIGIA}/web")), ('"/app/card.js"', repr(f"{VIGIA}/card.js")), ("ws://supervisor/", "ws://127.0.0.1:9/")):
        assert a in fonte, a
        fonte = fonte.replace(a, b)
    g = {"__name__": "vigia"}
    exec(compile(fonte[:fonte.index('ThreadingHTTPServer(("0.0.0.0"')], "app.py", "exec"), g)
    g["infer"] = lambda img, c: []
    H = g["Handler"]; pagina = H.do_GET; livre = H.allowed
    H.allowed = lambda s: True
    def do_GET(s):
        if s.path.startswith("/painel"):
            t = TEMAS.get(s.path.partition("=")[2], TEMAS["escuro"])
            return s.send(f'<!DOCTYPE html><html style="{t}"><meta name=viewport content="width=device-width"><title>Assis Vigia</title><body style="margin:0"><iframe src="/" style="border:0;width:100vw;height:100vh;display:block"></iframe>'.encode(), "text/html; charset=utf-8")
        pagina(s)
    H.do_GET = do_GET
    g["_allowed"] = livre
    threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", PORTA), H).serve_forever, daemon=True).start()
    return g

if __name__ == "__main__":
    iniciar()
    print(f"Pronto: http://localhost:{PORTA}/painel?tema=escuro (ou tema=claro). Ctrl+C encerra.", flush=True)
    try: threading.Event().wait()
    finally: shutil.rmtree(PASTA, ignore_errors=True)
