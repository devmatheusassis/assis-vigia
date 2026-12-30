"""Testes rápidos do servidor: python testes/testar.py"""
import json, os, time, urllib.error, urllib.request
import simular

g = simular.iniciar(); base = f"http://127.0.0.1:{simular.PORTA}"; falhas = 0
def ok(nome, c):
    global falhas
    falhas += not c
    print("ok   " if c else "FALHA", nome)
def pede(p, d=None, quem="ana"):
    r = urllib.request.Request(base + p, None if d is None else json.dumps(d).encode(), {"Content-Type": "application/json", "X-Remote-User-Id": quem, "X-Remote-User-Display-Name": quem.title()})
    try:
        with urllib.request.urlopen(r, timeout=10) as x: return x.status, x.read()
    except urllib.error.HTTPError as e: return e.code, e.read()
J = lambda p, *a: json.loads(pede(p, *a)[1])
time.sleep(3)
s = J("/api/state"); ok("estado", s["config"]["enabled"] and len(s["events"]) > 5)
for p in ("/", "/app.js", "/style.css", "/icons.js", "/api/live?camera=camera.entrada", "/snap/" + s["events"][0]["id"]): ok("abre " + p.split("?")[0][:20], pede(p)[0] == 200)
ok("não sai da pasta", pede("/snap/../../data/config")[0] == 404 and pede("/snap/..%2f..%2fdata%2fconfig")[0] == 404)
class Fora: client_address = ("192.168.0.9", 1); send = lambda self, *a, **k: None
ok("só atende o Home Assistant", not g["_allowed"](Fora()))
c = s["config"]
pede("/api/config", {"night": not c["night"]}, "joao"); ch = J("/api/changes"); ok("alteração registrada com o nome", ch[0]["who"] == "Joao")
pede("/api/undo", {"id": ch[0]["id"]}); ok("desfazer", J("/api/state")["config"]["night"] == c["night"])
# idioma
E = lambda: J("/api/state")
ok("começa em inglês", '"lang": "en", "enabled"' in open(f"{simular.VIGIA}/app.py", encoding="utf-8").read())
tag = E()["config"]["tags"]; pede("/api/config", {"lang": "en"}); s = E()
ok("troca para inglês", s["classes"]["person"] == "Person" and b'lang="en"' in pede("/")[1] and s["config"]["message"].startswith("{object}") and s["config"]["tags"][0] == "Delivery")
pede("/api/config", {"message": "Oi {object}"}); pede("/api/config", {"lang": "xx"}); pede("/api/config", {"lang": "pt"}); s = E()
ok("volta ao português sem mexer no texto da pessoa", s["classes"]["person"] == "Pessoa" and b'lang="pt-BR"' in pede("/")[1] and s["config"]["message"] == "Oi {object}" and s["config"]["tags"] == tag)
# detecção completa: foto, aviso e galeria
simular.enviados.clear(); im, obj = simular.cena("camera.entrada", 1, time.time())
with g["lock"]: conf = dict(g["cfg"])
g["register"](im, "camera.entrada", "person", .9, obj[0]["b"], conf, True); time.sleep(3)
av = [d for p, d in simular.enviados if "notify" in p]; ok("aviso enviado", len(av) == 1)
img = av[0]["data"]["image"]; ok("foto do aviso na pasta que exige login", img.startswith("/media/local/assis_vigia/") and os.path.exists(f"{simular.PASTA}/media/assis_vigia/{img.split('/')[-1]}"))
ok("nada em /local (público)", os.listdir(f"{simular.PASTA}/ha/www") == ["assis-vigia-card.js"] and "/local/assis_vigia/" not in json.dumps([d for p, d in simular.enviados if "/states/" in p or "notify" in p]).replace("/media/local/assis_vigia/", ""))
gal = [d for p, d in simular.enviados if p.endswith("sensor.assis_vigia_galeria")][-1]["attributes"]["images"]; ok("galeria", gal and gal[0]["url"].startswith("/media/local/assis_vigia/"))
n = J("/api/state")["events"][0]["id"]
with g["lock"]: g["erase"]([e for e in g["events"] if e["id"] == n])
ok("apagar remove as cópias", not any(n in f for f in os.listdir(f"{simular.PASTA}/media/assis_vigia")))
print("falhas:", falhas); simular.shutil.rmtree(simular.PASTA, ignore_errors=True); os._exit(bool(falhas))
