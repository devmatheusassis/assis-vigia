import websocket
import shutil
import io, json, os, threading, time, uuid, urllib.parse, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import numpy as np, onnxruntime as ort
from PIL import Image, ImageDraw, ImageFont, ImageOps

HA = "http://supervisor/core/api/"
TOKEN = os.environ.get("SUPERVISOR_TOKEN", "")
VERSION = "1.1.0"
SNAPS = "/data/snaps"            # todas as fotos: só o Assis Vigia lê
MEDIA = "/media/assis_vigia"            # cópia das que vão na notificação e no cartão: o Home Assistant só entrega a quem fez login
MEDIA_URL = "/media/local/assis_vigia"
CLASSES = {"person": (0, "Pessoa"), "dog": (16, "Cachorro"), "cat": (15, "Gato"),
           "car": (2, "Carro"), "motorcycle": (3, "Moto"), "bicycle": (1, "Bicicleta"),
           "truck": (7, "Caminhão"), "bus": (5, "Ônibus")}
VEHICLES = {"car", "motorcycle", "bicycle", "truck", "bus"}
EN = {  # os textos são escritos em português no código; aqui fica a versão em inglês
    "Pessoa": "Person", "Cachorro": "Dog", "Gato": "Cat", "Carro": "Car", "Moto": "Motorcycle", "Bicicleta": "Bicycle", "Caminhão": "Truck", "Ônibus": "Bus",
    "Link da foto não foi assinado: {0}": "Photo link was not signed: {0}",
    "Silenciar 1h": "Mute for 1h",
    "Ver ao vivo": "View live",
    "Notificação enviada para {0}": "Notification sent to {0}",
    "Falha ao notificar {0}: {1}": "Could not notify {0}: {1}",
    "Condição não pôde ser lida, notificando mesmo assim: {0}": "Could not read the condition, notifying anyway: {0}",
    "Assis Vigia funcionando": "Assis Vigia running",
    "Assis Vigia alarme": "Assis Vigia alarm",
    "Assis Vigia galeria": "Assis Vigia gallery",
    "API respondendo": "API responding",
    "Fuso horário": "Time zone",
    "não obtido (usando o do sistema)": "unknown (using the system one)",
    "IA de detecção": "Detection AI",
    "modelo {0} funcionando ({1} ms)": "model {0} working ({1} ms)",
    "{0} em {1} s": "{0} in {1} s",
    " (lenta)": " (slow)",
    "sem resposta em 25 s": "no response in 25 s",
    "Câmera ": "Camera ",
    "Nenhum celular selecionado em Ajustes > Avisos": "No phone selected in Settings > Notifications",
    "Notificação": "Notification",
    "Verificação: as notificações estão funcionando.": "Check-up: notifications are working.",
    "teste enviado para {0} celular(es)": "test sent to {0} phone(s)",
    "Espaço em disco": "Disk space",
    "{0} GB livres de {1} GB · o Assis Vigia usa {2} MB": "{0} GB free of {1} GB · Assis Vigia uses {2} MB",
    "Alarme": "Alarm",
    "estado: ": "state: ",
    "🌙 Relatório da madrugada": "🌙 Night report",
    "{0} entre {1} e {2}": "{0} between {1} and {2}",
    "Não restaurou {0}: {1}": "Did not restore {0}: {1}",
    "Não acionou {0}: {1}": "Did not switch {0}: {1}",
    "Alarme automático sem leitura de presença: {0}": "Automatic alarm could not read presence: {0}",
    "Condição da automação: {0}": "Automation condition: {0}",
    "ALARME: {0} em {1}": "ALARM: {0} on {1}",
    "🚨 ALARME Assis Vigia": "🚨 ALARM Assis Vigia",
    " em {camera}": " on {camera}",
    "Confirmar e desligar": "Confirm and turn off",
    "Alarme confirmado": "Alarm confirmed",
    "Alarme encerrado pelo tempo máximo": "Alarm ended at the time limit",
    "nenhuma detecção": "no detections",
    "Assis Vigia: resumo do dia": "Assis Vigia: daily summary",
    "Automação “{0}” executada": "Automation “{0}” ran",
    "Automação: {0}: {1}": "Automation: {0}: {1}",
    "perto de ": "near ",
    "{0} em {1} ({2}%)": "{0} on {1} ({2}%)",
    "⚠ Horário incomum · ": "⚠ Unusual time · ",
    "GIF de {0}: {1}": "GIF from {0}: {1}",
    "{0}: ignorando {1} no mesmo lugar, sem nada ter se mexido (reflexo ou objeto)": "{0}: ignoring {1} in the same spot, as nothing moved (reflection or object)",
    "imagem congelada há mais de 5 minutos": "image frozen for more than 5 minutes",
    "Assis Vigia: permanência": "Assis Vigia: lingering",
    "Pessoa parada em {camera}": "Person standing still at {camera}",
    "Movimento suspeito · ": "Suspicious activity · ",
    "{0} voltou ao normal ({1} s fora)": "{0} is back to normal ({1} s down)",
    "Assis Vigia: falha": "Assis Vigia: failure",
    "Câmera {camera} sem funcionar": "Camera {camera} is not working",
    "Monitorando {0} câmera(s)": "Monitoring {0} camera(s)",
    "Desativado": "Off",
    "Falha ao atualizar o Home Assistant: {0}": "Could not update Home Assistant: {0}",
    "Silenciado por 1 hora pela notificação": "Muted for 1 hour from the notification",
    "câmera não monitorada": "camera not monitored",
    "sem imagem": "no image",
    "câmera inválida": "invalid camera",
    "não obtido": "unknown",
    "camera.teste": "camera.test",
    "Cartão não instalado: {0}": "Card not installed: {0}",
    "Assis Vigia iniciado": "Assis Vigia started",
}
STANDARD = {"pt": {"message": "{objeto} detectado em {camera}", "tags": ["Entregador", "Morador", "Visita", "Vizinho"]},  # textos de fábrica: trocam junto com o idioma
            "en": {"message": "{object} detected at {camera}", "tags": ["Delivery", "Resident", "Visitor", "Neighbor"]}}

def tr(text, *v):
    """Texto no idioma escolhido em Ajustes. {0}, {1}... são os valores."""
    text = text if cfg["lang"] == "pt" else EN.get(text, text)
    for i, x in enumerate(v): text = text.replace("{%d}" % i, str(x))
    return text

def kind(key): return tr(CLASSES[key][1])
def day_time(t=None): return time.strftime("%d/%m %H:%M" if cfg["lang"] == "pt" else "%b %d %H:%M", time.localtime(t))

cfg = {"lang": "en", "enabled": False, "cameras": [], "zones": {}, "color": "#ffbe00", "thickness": 3, "label": True,
       "detect": ["person"], "notify_on": ["person"],
       "targets": [], "model": "tiny", "confidence": 55, "interval": 2, "motion": .3,
       "confirm": 2, "cooldown": 60, "start": "00:00", "end": "23:59", "image": True,
       "message": STANDARD["en"]["message"],
       "title": "Assis Vigia", "priority": False, "down_alert": True, "gallery": True,
       "gate_entity": "", "gate_state": "", "snooze": 0,
       "photo_size": 1920, "quality": 92, "notify_photo": "full", "summary": "", "summary_sent": "",
       "loiter": 0, "gif": True,
       "names": {}, "unusual": True, "night": True, "night_start": "00:00", "night_end": "05:00", "night_objects": ["person"],
       "min_area": 0.0, "link_cameras": True, "link_window": 10, "cam_rules": {}, "pause": {}, "link_set": [], "places": {}, "place_margin": 6, "tags": STANDARD["en"]["tags"], "max_per_hour": 0, "alarmo_on": False, "alarmo_entity": "alarm_control_panel.alarmo",
       "alarmo_modes": {"disarmed": {"suspect": False, "objects": ["person"], "alarm": False},
                        "armed_night": {"suspect": True, "objects": ["person"], "alarm": False},
                        "armed_away": {"suspect": True, "objects": ["person"], "alarm": False}}, "night_report": "07:00", "night_sent": "", "mode": "off", "away_entity": "", "alarm_objects": ["person"], "alarm_cameras": [], "alarm_on": [],
       "alarm_off": [], "alarm_repeat": 30, "alarm_max": 5, "rules": [],
       "retention": 14, "max_events": 5000}
events, status = [], {"text": "Desativado"}
lock = threading.Lock()
ai = threading.Lock()
FULL = [0, 0, 100, 100]
WEB = "/app/web"
STATIC = {"/style.css": "text/css; charset=utf-8", "/app.js": "text/javascript; charset=utf-8", "/en.js": "text/javascript; charset=utf-8", "/icons.js": "text/javascript; charset=utf-8"}

def load(path, default):
    try:
        with open(path) as f: return json.load(f)
    except (OSError, ValueError): return default

disk = threading.Lock()

def save(path, data):
    with disk:  # gravar e renomear juntos: duas threads não disputam o mesmo .tmp
        with open(path + ".tmp", "w") as f: json.dump(data, f)
        os.replace(path + ".tmp", path)

logs, health = [], {}

def log(level, msg):
    print(level, msg)
    logs.insert(0, {"time": time.time(), "level": level, "msg": msg})
    del logs[500:]
    save("/data/logs.json", logs)

# ---------- histórico de alterações: quem mudou, como estava e como ficou ----------
changes = []
INNER = {"night_sent", "summary_sent", }  # controle interno, não é ajuste
GONE = object()

def norm_rule(r):
    """Preenche o que versões antigas não gravavam, para não parecer que alguém mexeu."""
    r = dict(r)
    obj, cam = r.pop("object", ""), r.pop("camera", "")
    r.setdefault("objects", [obj] if obj else []); r.setdefault("cameras", [cam] if cam else [])
    r.setdefault("alarm_states", []); r.setdefault("actions", [])
    r["start"], r["end"] = r.get("start") or "00:00", r.get("end") or "23:59"
    return r

def norm_place(p):
    if p.get("poly") or not p.get("box"): return p
    a, b, c, d = p["box"]
    return {**{k: v for k, v in p.items() if k != "box"}, "poly": [[a, b], [c, b], [c, d], [a, d]]}

def normal(k, v):
    if k == "rules": return [norm_rule(r) for r in v]
    if k == "places": return {c: [norm_place(p) for p in l] for c, l in v.items()}
    return v

def blank(v): return v is GONE or v is None or v == "" or v == [] or v == {}

def words(v): return isinstance(v, list) and all(isinstance(x, str) for x in v)

def same(a, b):  # em listas de marcados, a ordem não importa
    return a == b or (blank(a) and blank(b)) or (words(a) and words(b) and sorted(a) == sorted(b))

def items(p): return p == ["rules"] or (len(p) == 2 and p[0] == "places")  # listas de coisas com nome

def differ(p, a, b):
    """Diferenças entre dois ajustes. "a" é como estava, "b" é como ficou; a falta deles quer dizer que não existia."""
    if same(a, b): return []
    if items(p):
        a, b = [] if blank(a) else a, [] if blank(b) else b
        if len(a) == len(b): pairs = [(i, x, y) for i, (x, y) in enumerate(zip(a, b)) if x != y]
        else:
            rest, new = list(b), []
            for i, x in enumerate(a):
                if x in rest: rest.remove(x)
                else: new.append((i, x, GONE))
            pairs = new + [(b.index(y), GONE, y) for y in rest]
        return [{"p": p, "i": i, **({} if x is GONE else {"a": x}), **({} if y is GONE else {"b": y})} for i, x, y in pairs]
    if isinstance(a, dict) or isinstance(b, dict):
        a, b = a if isinstance(a, dict) else {}, b if isinstance(b, dict) else {}
        return [d for k in dict.fromkeys([*a, *b]) for d in differ(p + [k], a.get(k, GONE), b.get(k, GONE))]
    return [{"p": p, **({} if a is GONE else {"a": a}), **({} if b is GONE else {"b": b})}]

def note_change(who, before, after, undo=None):
    """Anota o que mudou. Ajustar a mesma opção várias vezes seguidas vira uma linha só. Chamar com o lock."""
    diff = [d for k in after if k not in INNER for d in differ([k], normal(k, before[k]), normal(k, after[k]))]
    if not diff: return
    spot = lambda e: [(d["p"], d.get("i")) for d in e.get("changes", [])]
    last = changes[0] if changes else None
    now = time.time()
    if (last and not undo and not last.get("undo") and not last.get("undone") and last["uid"] == who["uid"] and now - last["time"] < 60
            and spot(last) == spot({"changes": diff}) and all("a" in d and "b" in d for d in last["changes"] + diff)):
        for old, new in zip(last["changes"], diff): old["b"] = new["b"]
        last["time"] = now
        if all(same(d["a"], d["b"]) for d in last["changes"]): changes.pop(0)  # voltou ao que era
        return save_changes()
    add_change({**who, "changes": diff, **({"undo": undo} if undo else {})})

def add_change(e):
    changes.insert(0, {"id": uuid.uuid4().hex, "time": time.time(), **e})
    save_changes()

def save_changes():
    del changes[1000:]
    save("/data/changes.json", changes)

class Moved(Exception): pass

def revert(c, d):
    """Volta uma diferença a como estava. Só mexe no que ela mudou."""
    p = d["p"]
    if p[0] not in c: raise Moved
    node = c
    for k in p[:-1]: node = node.setdefault(k, {})
    k = p[-1]
    if items(p):
        cur = normal("rules", node.get(k) or []) if p == ["rules"] else [norm_place(x) for x in node.get(k) or []]
        if "b" in d:
            if d["b"] not in cur: raise Moved  # mudou de novo depois
            i = cur.index(d["b"])
            if "a" in d: cur[i] = d["a"]
            else: cur.pop(i)
        else: cur.insert(min(d.get("i", 0), len(cur)), d["a"])
        node[k] = cur
        return
    a, b = d.get("a"), d.get("b")
    if words(a) and words(b) and "a" in d and "b" in d:  # listas de marcados: tira o que entrou e devolve o que saiu
        cur = [x for x in node.get(k) or [] if x in a or x not in b]
        node[k] = cur + [x for x in a if x not in b and x not in cur]
    elif "a" in d: node[k] = a
    elif len(p) > 1: node.pop(k, None)

def undo(ident, who):
    """Desfaz uma alteração inteira, ou nada. Chamar com o lock."""
    e = next((x for x in changes if x["id"] == ident), None)
    if not e or not e.get("changes") or e.get("undone"): raise Moved
    new = json.loads(json.dumps(cfg))
    for d in reversed(json.loads(json.dumps(e["changes"]))): revert(new, d)
    before = dict(cfg)
    cfg.update(new)
    save("/data/config.json", cfg)
    e["undone"] = True
    for x in changes:
        if x["id"] == e.get("undo"): x.pop("undone", None)  # refez: a original volta a valer
    note_change(who, before, cfg, undo=ident)
    save_changes()

def person(uid):
    """Nome de quem tocou num botão da notificação."""
    try:
        for x in json.loads(ha("states")):
            if uid and x["entity_id"].startswith("person.") and x["attributes"].get("user_id") == uid:
                return x["attributes"].get("friendly_name") or ""
    except Exception: pass
    return ""

def signed(path, seconds=86400):
    """Link temporário, válido só para esta foto. Vence em 24 h ou quando o Home Assistant reinicia."""
    try:
        ws = websocket.create_connection("ws://supervisor/core/websocket", timeout=5)
        try:
            ws.recv()
            ws.send(json.dumps({"type": "auth", "access_token": TOKEN}))
            ws.recv()
            ws.send(json.dumps({"id": 1, "type": "auth/sign_path", "path": path, "expires": seconds}))
            return json.loads(ws.recv())["result"]["path"]
        finally: ws.close()
    except Exception as e:
        log("erro", tr("Link da foto não foi assinado: {0}", e))
        return path

def send_note(c, ident, label, cam, score):
    def fill(t):
        for k, v in (("objeto", label), ("object", label), ("time", time.strftime("%H:%M")), ("confidence", f"{score}%"), ("camera", c["names"].get(cam) or cam.split(".")[-1].replace("_", " ")),
                     ("hora", time.strftime("%H:%M")), ("confianca", f"{score}%")):
            t = t.replace("{%s}" % k, v)
        return t
    extra = {}
    if ident and c["image"]:
        # o app do celular se identifica ao baixar a imagem; já o toque abre uma página, que precisa de um link assinado
        url = signed(f"{MEDIA_URL}/{ident}{'_z' if c['notify_photo'] == 'zoom' else ''}.jpg")
        extra.update(image=f"{MEDIA_URL}/{ident}_n.jpg", icon_url=f"{MEDIA_URL}/{ident}_t.jpg", url=url, clickAction=url)
    if c["priority"]:
        extra.update(ttl=0, priority="high", channel="Assis Vigia", push={"interruption-level": "time-sensitive"})
    if cam != "camera.assis_vigia":
        extra["actions"] = c.get("actions") or [{"action": "ASSIS_VIGIA_SNOOZE", "title": tr("Silenciar 1h")},
                            {"action": "URI", "title": tr("Ver ao vivo"), "uri": "entityId:" + cam}]
    for t in c["targets"]:
        try:
            ha("services/notify/" + t, {"title": fill(c["title"]), "message": fill(c["message"]), "data": extra})
            log("info", tr("Notificação enviada para {0}", t))
        except Exception as e: log("erro", tr("Falha ao notificar {0}: {1}", t, e))

def allowed_now(c, bypass=False):
    if time.time() < c["snooze"] or (not bypass and not in_hours(c)): return False
    if not c["gate_entity"]: return True
    try: return json.loads(ha("states/" + c["gate_entity"].strip()))["state"] == c["gate_state"].strip()
    except Exception as e:
        log("erro", tr("Condição não pôde ser lida, notificando mesmo assim: {0}", e))
        return True

OWN = ("detect", "confidence", "motion", "min_area", "cooldown", "start", "end")

def cam_cfg(c, cam):
    """Configuração geral com os ajustes próprios da câmera por cima."""
    own = c["cam_rules"].get(cam, {})
    return {**c, **{k: own[k] for k in OWN if own.get(k) not in (None, "", [])}}

def cam_name(c, cam): return c["names"].get(cam) or cam.split(".")[-1].replace("_", " ")

def publish(c, sensors):
    for k in [k for k in CLASSES if k in c["detect"] or any(k in cam_cfg(c, x)["detect"] for x in c["cameras"])]:
        ha("states/binary_sensor.assis_vigia_" + k, {"state": "on" if time.time() - sensors.get(k, 0) < 15 else "off",
           "attributes": {"friendly_name": "Assis Vigia " + kind(k), "device_class": "occupancy"}})
    ok = c["enabled"] and c["cameras"] and all(health.get(x, {}).get("ok") for x in c["cameras"])
    ha("states/binary_sensor.assis_vigia_status", {"state": "on" if ok else "off",
       "attributes": {"friendly_name": tr("Assis Vigia funcionando"), "device_class": "running"}})
    with lock: recent = list(events[:40])
    images = [{"url": f"{MEDIA_URL}/{e['id']}.jpg", "label": kind(e["class"]), "type": e["class"],
               "camera": cam_name(c, e["camera"]), "place": e.get("place", ""), "night": bool(e.get("night")), "time": int(e["time"]),
               "when": day_time(e["time"])}
              for e in recent if os.path.exists(f"{MEDIA}/{e['id']}.jpg")] if c["gallery"] else []
    ha("states/binary_sensor.assis_vigia_alarme", {"state": "on" if alarm else "off", "attributes": {"friendly_name": tr("Assis Vigia alarme"), "device_class": "safety"}})
    ha("states/sensor.assis_vigia_galeria", {"state": str(len(images)),
       "attributes": {"friendly_name": tr("Assis Vigia galeria"), "images": images, "lang": cfg["lang"]}})

def ha(path, data=None):
    req = urllib.request.Request(HA + path, None if data is None else json.dumps(data).encode(),
          {"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as r: return r.read()

sessions = {}
def detect(img, c):
    with ai: return infer(img, c)

def infer(img, c):
    name = c["model"]
    if name not in sessions:
        o = ort.SessionOptions()
        o.intra_op_num_threads = max(1, (os.cpu_count() or 4) // 2)
        o.add_session_config_entry("session.intra_op.allow_spinning", "0")
        sessions.clear()
        sessions[name] = ort.InferenceSession(f"/models/{name}.onnx", o, providers=["CPUExecutionProvider"])
    s = sessions[name]
    size = s.get_inputs()[0].shape[2]
    r = min(size / img.width, size / img.height)
    small = img.resize((int(img.width * r), int(img.height * r)))
    canvas = np.full((size, size, 3), 114, np.float32)
    canvas[:small.height, :small.width] = np.asarray(small)[:, :, ::-1]
    out = s.run(None, {s.get_inputs()[0].name: canvas.transpose(2, 0, 1)[None]})[0][0]
    grids, strides = [], []
    for st in (8, 16, 32):
        n = size // st
        y, x = np.mgrid[:n, :n]
        grids.append(np.stack((x, y), 2).reshape(-1, 2))
        strides.append(np.full((n * n, 1), st))
    g, st = np.concatenate(grids), np.concatenate(strides)
    xy, wh = (out[:, :2] + g) * st, np.exp(out[:, 2:4]) * st
    found = []
    for key in c["detect"]:
        scores = out[:, 4] * out[:, 5 + CLASSES[key][0]]
        kept = []
        for i in np.argsort(-scores):
            if scores[i] < c["confidence"] / 100: break
            a, b = (xy[i] - wh[i] / 2) / r, (xy[i] + wh[i] / 2) / r
            box = [float(a[0]), float(a[1]), float(b[0]), float(b[1])]
            px = (box[0] + box[2]) / 2 / img.width * 100
            py = min(box[3] / img.height * 100, 100)
            z = c["zone"]
            if z[0] <= px <= z[2] and z[1] <= py <= z[3] and all(iou(box, k) < .45 for k in kept):
                kept.append(box)
                found.append((key, float(scores[i]), box))
    return found

def iou(a, b):
    i = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    u = (a[2]-a[0])*(a[3]-a[1]) + (b[2]-b[0])*(b[3]-b[1]) - i
    return i / u if u > 0 else 0

def in_hours(c):
    now, a, b = time.strftime("%H:%M"), c["start"], c["end"]
    return a <= now <= b if a <= b else now >= a or now <= b

def inwin(a, b, n=None):
    n = n or time.strftime("%H:%M")
    return a <= n <= b if a <= b else n >= a or n <= b

def prune(c):
    limit = time.time() - c["retention"] * 86400
    free = [e for e in events if not e.get("pin")]
    rest = [e for e in free if e["time"] >= limit]
    gone = [e for e in free if e["time"] < limit] + rest[c["max_events"]:]
    for old in gone:
        for d in (SNAPS, MEDIA):
            for end in (".jpg", "_z.jpg", "_n.jpg", "_t.jpg", ".gif"):
                try: os.remove(f"{d}/{old['id']}{end}")
                except OSError: pass
    keep = {e["id"] for e in events if e.get("pin")} | {e["id"] for e in rest[:c["max_events"]]}
    events[:] = [e for e in events if e["id"] in keep]

def erase(victims):
    for old in victims:
        for d in (SNAPS, MEDIA):
            for end in (".jpg", "_z.jpg", "_n.jpg", "_t.jpg", ".gif"):
                try: os.remove(f"{d}/{old['id']}{end}")
                except OSError: pass

def away_now(c):
    try: return json.loads(ha("states/" + c["away_entity"]))["state"] not in ("home", "unknown", "unavailable")
    except Exception: return False

tzname = ""
hist = {}

def set_tz():
    global tzname
    try:
        tzname = json.loads(ha("config"))["time_zone"]
        os.environ["TZ"] = tzname
        time.tzset()
        return True
    except Exception: return False

def hrec(cam, ok, fetch=0):
    d = hist.setdefault(time.strftime("%Y-%m-%d"), {}).setdefault(cam, {"n": 0, "fail": 0, "fs": 0.0, "slow": 0, "fh": [0] * 24})
    d["n"] += 1
    if ok:
        d["fs"] += fetch
        d["slow"] += fetch > 3
    else:
        d["fail"] += 1
        d["fh"][time.localtime().tm_hour] += 1

def run_checks():
    c = dict(cfg)
    out = []
    add = lambda name, ok, detail: out.append({"name": name, "ok": ok, "detail": detail})
    try:
        ha("config")
        add("Home Assistant", True, tr("API respondendo"))
    except Exception as e: add("Home Assistant", False, str(e))
    add(tr("Fuso horário"), bool(tzname), (tzname or tr("não obtido (usando o do sistema)")) + " · " + day_time())
    try:
        t = time.time()
        detect(Image.new("RGB", (640, 360)), {**c, "zone": FULL})
        add(tr("IA de detecção"), True, tr("modelo {0} funcionando ({1} ms)", c["model"], round((time.time() - t) * 1000)))
    except Exception as e: add(tr("IA de detecção"), False, str(e))
    res = {}
    def one(cam):
        t = time.time()
        try:
            im = fetch(cam)
            sec = time.time() - t
            res[cam] = (None if sec > 3 else True, tr("{0} em {1} s", f"{im.width}×{im.height}", f"{sec:.1f}") + (tr(" (lenta)") if sec > 3 else ""))
        except Exception as e: res[cam] = (False, str(e))
    ths = [threading.Thread(target=one, args=(x,), daemon=True) for x in c["cameras"]]
    for t in ths: t.start()
    for t in ths: t.join(25)
    for cam in c["cameras"]:
        ok, d = res.get(cam, (False, tr("sem resposta em 25 s")))
        add(tr("Câmera ") + cam.split(".")[-1].replace("_", " "), ok, d)
    if not c["targets"]: add(tr("Notificação"), None, tr("Nenhum celular selecionado em Ajustes > Avisos"))
    else:
        bad = []
        for t in c["targets"]:
            try: ha("services/notify/" + t, {"title": "Assis Vigia", "message": tr("Verificação: as notificações estão funcionando.")})
            except Exception as e: bad.append(f"{t}: {e}")
        add(tr("Notificação"), not bad, "; ".join(bad) or tr("teste enviado para {0} celular(es)", len(c["targets"])))
    try:
        total, _, free = shutil.disk_usage("/data")
        used = sum(os.path.getsize(os.path.join(r, f)) for d in (SNAPS, MEDIA) for r, _, fs in os.walk(d) for f in fs)
        pct = free / total * 100
        add(tr("Espaço em disco"), True if pct >= 15 and free > 2e9 else None if pct >= 5 else False,
            tr("{0} GB livres de {1} GB · o Assis Vigia usa {2} MB", f"{free / 1e9:.1f}", f"{total / 1e9:.0f}", f"{used / 1e6:.0f}"))
    except Exception as e: add(tr("Espaço em disco"), False, str(e))
    if c["alarmo_on"]:
        try: add(tr("Alarme"), True, tr("estado: ") + json.loads(ha("states/" + c["alarmo_entity"]))["state"])
        except Exception as e: add("Alarme", False, str(e))
    return out

def maintain():
    if not tzname: set_tz()
    for old in sorted(hist)[:-14]: hist.pop(old)
    save("/data/health.json", hist)
    with lock:
        prune(cfg)
        save("/data/events.json", events)
        old = [e["id"] for e in events[40:]]
    for i in old:  # a galeria só precisa das fotos mais recentes
        for end in (".jpg", "_z.jpg"):
            try: os.remove(f"{MEDIA}/{i}{end}")
            except OSError: pass

def night_report(c):
    today = time.strftime("%Y-%m-%d")
    if not (c["night"] and c["night_report"]) or c["night_sent"] == today or time.strftime("%H:%M") < c["night_report"]: return
    with lock:
        cfg["night_sent"] = today
        save("/data/config.json", cfg)
        got = [e["class"] for e in events if e.get("night") and time.strftime("%Y-%m-%d", time.localtime(e["time"])) == today]
    if got:
        text = ", ".join(f"{kind(k)}: {got.count(k)}" for k in CLASSES if k in got)
        send_note({**c, "title": tr("🌙 Relatório da madrugada"), "message": tr("{0} entre {1} e {2}", text, c["night_start"], c["night_end"]), "priority": False}, None, "", "camera.assis_vigia", 0)

timers, alarm, ack = {}, {}, threading.Event()

def actuate(e, on, seconds=0):
    try:
        if e in timers: timers.pop(e).cancel()
        elif json.loads(ha("states/" + e))["state"] == ("on" if on else "off"): return
        ha("services/homeassistant/turn_" + ("on" if on else "off"), {"entity_id": e})
        if seconds and not e.startswith(("scene.", "script.")):
            def back():
                timers.pop(e, None)
                try: ha("services/homeassistant/turn_" + ("off" if on else "on"), {"entity_id": e})
                except Exception as x: log("erro", tr("Não restaurou {0}: {1}", e, x))
            timers[e] = threading.Timer(seconds, back)
            timers[e].start()
    except Exception as x: log("erro", tr("Não acionou {0}: {1}", e, x))

amode = {"t": 0, "v": None}

def alarmo_mode(c):
    if not c["alarmo_on"]: return None
    if time.time() - amode["t"] < 5: return amode["v"]
    v = None
    try:
        st = json.loads(ha("states/" + c["alarmo_entity"]))
        v = st["state"]
        if not v.startswith("armed") and v != "disarmed": v = st.get("attributes", {}).get("arm_mode") or v
    except Exception as e: print("Alarmo:", e)
    amode.update(t=time.time(), v=v)
    return v

def armed(c):
    if c["alarmo_on"]: return bool(c["alarmo_modes"].get(alarmo_mode(c) or "", {}).get("alarm"))
    if c["mode"] != "auto": return c["mode"] == "on"
    try: return json.loads(ha("states/" + c["away_entity"]))["state"] not in ("home", "unknown", "unavailable")
    except Exception as e:
        log("erro", tr("Alarme automático sem leitura de presença: {0}", e))
        return False

rule_last = {}

def cond(r):
    if not r.get("if_entity"): return True
    try: return json.loads(ha("states/" + r["if_entity"]))["state"] == (r.get("if_state") or "").strip()
    except Exception as e:
        log("erro", tr("Condição da automação: {0}", e))
        return False

sun = {"t": 0, "v": False}

def sun_down():
    if time.time() - sun["t"] > 60:
        try: sun["v"] = json.loads(ha("states/sun.sun"))["state"] == "below_horizon"
        except Exception: sun["v"] = False
        sun["t"] = time.time()
    return sun["v"]

def on_detection(c, cam, k, place=""):
    now = time.strftime("%H:%M")
    for i, r in enumerate(c["rules"]):
        a, b = r.get("start") or "00:00", r.get("end") or "23:59"
        objs = r["objects"] if "objects" in r else [r["object"]] if r.get("object") else []
        cams = r["cameras"] if "cameras" in r else [r["camera"]] if r.get("camera") else []
        if (r.get("enabled", True) and (not objs or k in objs) and (not cams or cam in cams) and inwin(a, b, now)
                and (not r.get("place") or place == r["place"]) and (not r.get("only_night") or sun_down())
                and (not r.get("alarm_states") or alarmo_mode(c) in r["alarm_states"])
                and time.time() - rule_last.get((i, cam), 0) >= int(r.get("cooldown") or 30) and cond(r)):
            rule_last[(i, cam)] = time.time()
            run_actions(r, i)
    with lock:
        start = not alarm and k in c["alarm_objects"] and (not c["alarm_cameras"] or cam in c["alarm_cameras"])
    if start and armed(c):
        with lock:
            if alarm: return
            alarm.update(since=time.time(), camera=cam, object=kind(k))
            ack.clear()
        threading.Thread(target=ring, args=(c, cam, k), daemon=True).start()

def ring(c, cam, k):
    log("erro", tr("ALARME: {0} em {1}", kind(k), cam))
    try: ha("events/assis_vigia_alarm", {"camera": cam, "type": k})
    except Exception as e: print(e)
    for e in c["alarm_on"]: actuate(e, True)
    for e in c["alarm_off"]: actuate(e, False)
    note = {**c, "title": tr("🚨 ALARME Assis Vigia"), "message": kind(k) + tr(" em {camera}"), "priority": True,
            "actions": [{"action": "ASSIS_VIGIA_ACK", "title": tr("Confirmar e desligar")},
                        {"action": "URI", "title": tr("Ver ao vivo"), "uri": "entityId:" + cam}]}
    end = time.time() + c["alarm_max"] * 60
    while time.time() < end and not ack.is_set():
        send_note(note, None, "", cam, 0)
        ack.wait(max(10, c["alarm_repeat"]))
    for e in c["alarm_on"]: actuate(e, False)
    log("info", tr("Alarme confirmado" if ack.is_set() else "Alarme encerrado pelo tempo máximo"))
    with lock: alarm.clear()

def timelapse(day, cam, a="00:00", b="23:59"):
    with lock: picked = [e for e in reversed(events) if time.strftime("%Y-%m-%d", time.localtime(e["time"])) == day and cam in ("", e.get("camera")) and a <= time.strftime("%H:%M", time.localtime(e["time"])) <= b]
    frames = []
    for e in picked[::max(1, -(-len(picked) // 40))]:
        try: f = ImageOps.pad(Image.open(f"{SNAPS}/{e['id']}.jpg").convert("RGB"), (640, 360))
        except OSError: continue
        ImageDraw.Draw(f).text((8, 336), time.strftime("%H:%M:%S", time.localtime(e["time"])), fill="white",
                               font=ImageFont.load_default(18), stroke_width=2, stroke_fill="black")
        frames.append(f)
    if not frames: return None
    out = io.BytesIO()
    frames[0].save(out, "GIF", save_all=True, append_images=frames[1:], duration=700, loop=0)
    return out.getvalue()

def summary(c):
    today = time.strftime("%Y-%m-%d")
    if not c["summary"] or c["summary_sent"] == today or time.strftime("%H:%M") < c["summary"]: return
    with lock:
        cfg["summary_sent"] = today
        save("/data/config.json", cfg)
        got = [e["class"] for e in events if time.strftime("%Y-%m-%d", time.localtime(e["time"])) == today]
    text = ", ".join(f"{kind(k)}: {got.count(k)}" for k in CLASSES if k in got) or tr("nenhuma detecção")
    send_note({**c, "title": tr("Assis Vigia: resumo do dia"), "message": text, "priority": False}, None, "", "camera.assis_vigia", 0)

sent = []

def rate_ok(c):
    now = time.time()
    sent[:] = [t for t in sent if now - t < 3600]
    if c["max_per_hour"] and len(sent) >= c["max_per_hour"]: return False
    sent.append(now)
    return True

def run_actions(r, i=0):
    log("info", tr("Automação “{0}” executada", r.get("name") or i + 1))
    for x in r.get("actions", []):
        e, verb = x.get("entity"), x.get("action", "on")
        if not e: continue
        try:
            if verb == "run" and e.startswith("automation."): ha("services/automation/trigger", {"entity_id": e})
            elif verb in ("run", "toggle"): ha("services/homeassistant/" + ("toggle" if verb == "toggle" else "turn_on"), {"entity_id": e})
            else: actuate(e, verb != "off", int(x.get("seconds") or 0))
        except Exception as err: log("erro", tr("Automação: {0}: {1}", e, err))

def link_event(key, cam, c):
    """Mesmo objeto visto por câmeras diferentes em poucos segundos = mesma detecção."""
    if not c["link_cameras"] or (c["link_set"] and cam not in c["link_set"]): return None, False
    now = time.time()
    with lock:
        for o in events[:40]:
            if now - o["time"] > c["link_window"]: break
            g = o.get("group")
            members = {x["camera"] for x in events[:80] if g and x.get("group") == g} | {o["camera"]}
            if o["class"] == key and cam not in members and (not c["link_set"] or o["camera"] in c["link_set"]):
                o["group"] = g or o["id"]
                return o["group"], bool(o.get("sent"))
    return None, False

def collapse(lst):
    seen, out = set(), []
    for e in lst:
        g = e.get("group")
        if not g: out.append(e)
        elif g not in seen:
            seen.add(g)
            out.append({**e, "peers": [x for x in lst if x.get("group") == g and x["id"] != e["id"]]})
    return out

def _inpoly(x, y, poly):
    ins = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: ins = not ins
    return ins

def _dist(x, y, poly):
    best = 1e9
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        dx, dy = x2 - x1, y2 - y1
        t = 0 if dx == dy == 0 else max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
        best = min(best, ((x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2) ** .5)
    return best

def place_for(c, cam, box, W, H):
    """Retorna (nome, frase) do local marcado onde está (ou perto de onde está) a detecção."""
    px, py, m = (box[0] + box[2]) / 2 / W * 100, box[3] / H * 100, c["place_margin"]
    for p in c["places"].get(cam, []):
        b = p.get("box")
        poly = p.get("poly") or ([[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]] if b else [])
        if len(poly) >= 3 and (_inpoly(px, py, poly) or _dist(px, py, poly) <= m):
            return p["name"], p.get("phrase") or tr("perto de ") + p["name"]
    return "", ""

def register(img, cam, key, score, box, c, notify):
    ident, label = uuid.uuid4().hex, kind(key)
    if c.get("place"): label = f"{label} {c['place']}"
    pic = img.copy()
    size, q = int(c["photo_size"]), int(c["quality"])
    if size: pic.thumbnail((size, size))
    k = pic.width / img.width
    x1, y1, x2, y2 = [v * k for v in box]
    u = pic.width / 960
    d = ImageDraw.Draw(pic)
    d.rectangle((x1, y1, max(x1, x2), max(y1, y2)), outline=c["color"], width=max(1, round(c["thickness"] * u)))
    if c["label"]:
        text, font = f"{label} {round(score * 100)}%", ImageFont.load_default(max(12, round(18 * u)))
        pos = (max(0, x1), max(0, y1 - 24 * u))
        d.rectangle(d.textbbox(pos, text, font=font), fill=c["color"])
        d.text(pos, text, fill="black", font=font)
    # recorte do objeto na resolução original, com margem
    mx, my = (box[2] - box[0]) * .2, (box[3] - box[1]) * .2
    zoom = img.crop((int(max(0, box[0] - mx)), int(max(0, box[1] - my)),
                     int(min(img.width, box[2] + mx)) + 1, int(min(img.height, box[3] + my)) + 1))
    pic.save(f"{SNAPS}/{ident}.jpg", quality=q)
    zoom.save(f"{SNAPS}/{ident}_z.jpg", quality=q)
    unusual = is_unusual(key, c)
    night_now = bool(c.get("force_night"))
    gid, dup = link_event(key, cam, c)
    notify = notify and not dup  # a outra câmera já avisou
    with lock:
        events.insert(0, {"id": ident, "time": time.time(), "class": key, "camera": cam, "score": round(score * 100), "zoom": True, "night": night_now,
                          "pos": [(box[0] + box[2]) / 2 / img.width, min(1, box[3] / img.height)],
                          "sent": bool(notify), "place": c.get("place", ""), "why": c.get("why", ""), **({"group": gid} if gid else {})})
        prune_daily()
        day = daily.setdefault(time.strftime("%Y-%m-%d"), {"total": 0, "class": {}, "c": {}, "h": {}})
        day["total"] += 1
        if night_now: day["sus"] = day.get("sus", 0) + 1
        day["class"][key] = day["class"].get(key, 0) + 1
        ck = f"{cam}|{key}|{time.localtime().tm_hour}"
        day.setdefault("c", {})[ck] = day["c"].get(ck, 0) + 1
        hk = f"{cam}|{key}|{min(15, int((box[0] + box[2]) / 2 / img.width * 16))},{min(8, int(min(1, box[3] / img.height) * 9))}"
        day.setdefault("h", {})[hk] = day["h"].get(hk, 0) + 1
        save("/data/daily.json", daily)
        prune(c)
        save("/data/events.json", events)
    if c["gif"]: threading.Thread(target=gif, args=(cam, ident, time.time()), daemon=True).start()
    try: ha("events/assis_vigia_detection", {"type": key, "score": score, "camera": cam})
    except Exception as e: print("evento:", e)
    if c["gallery"] or (notify and c["image"]):
        os.makedirs(MEDIA, exist_ok=True)
        pic.save(f"{MEDIA}/{ident}.jpg", quality=q)
        zoom.save(f"{MEDIA}/{ident}_z.jpg", quality=q)
    if notify and c["image"]:
        small = (zoom if c["notify_photo"] == "zoom" else pic).copy()
        small.thumbnail((1280, 1280))
        small.save(f"{MEDIA}/{ident}_n.jpg", quality=85)
        side = int(max(box[2] - box[0], box[3] - box[1]) * 1.2)
        cx, cy = int((box[0] + box[2]) / 2), int((box[1] + box[3]) / 2)
        img.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)).resize((480, 480)).save(f"{MEDIA}/{ident}_t.jpg", quality=85)
    log("info", tr("{0} em {1} ({2}%)", label, cam, round(score * 100)))
    if notify and rate_ok(c):
        send_note({**c, "title": tr("⚠ Horário incomum · ") + c["title"], "priority": True} if unusual else c,
                  ident, label, cam, round(score * 100))

def fetch(cam):
    return Image.open(io.BytesIO(ha("camera_proxy/" + cam))).convert("RGB")

bufs, daily = {}, {}

def prune_daily():
    monday = time.strftime("%Y-%m-%d", time.localtime(time.time() - time.localtime().tm_wday * 86400))
    for d in [d for d in daily if d < monday]: daily.pop(d)  # a semana reinicia na segunda-feira

def is_unusual(key, c):
    today, hour = time.strftime("%Y-%m-%d"), str(time.localtime().tm_hour)
    prev = [d for d in daily if d != today]
    seen = sum(n for d in prev for k, n in daily[d].get("c", {}).items() if k.split("|")[1:] == [key, hour])
    return bool(c["unusual"] and key == "person" and len(prev) >= 2 and not seen)

def gif(cam, ident, t0):
    time.sleep(8)
    try:
        frames = []
        for ts, f in list(bufs.get(cam, {}).get("buf", [])):
            if t0 - 8 <= ts <= t0 + 8:
                f = f.copy()
                d = ImageDraw.Draw(f)
                d.text((8, f.height - 28), time.strftime("%d/%m %H:%M:%S", time.localtime(ts)), fill="white",
                       font=ImageFont.load_default(18), stroke_width=2, stroke_fill="black")
                if abs(ts - t0) < 2: d.rectangle((0, 0, f.width - 1, f.height - 1), outline="red", width=4)
                frames.append(f)
        if len(frames) < 2: return  # câmera lenta: sem quadros suficientes para o GIF
        frames[0].save(f"{SNAPS}/{ident}.gif", save_all=True, append_images=frames[1:], duration=700, loop=0)
        with lock:
            for e in events:
                if e["id"] == ident: e["gif"] = True
            save("/data/events.json", events)
    except Exception as e: log("erro", tr("GIF de {0}: {1}", cam, e))

MEXEU = 6  # % do quadro que precisa ter mudado; reflexo em carro parado muda menos de 3%

def mudou(hist, gray, box, W, H, now):
    """Quanto a área do quadro mudou em relação aos quadros anteriores, sem contar mudança de luz na cena toda."""
    x1, y1 = max(0, min(157, int(box[0] / W * 160))), max(0, min(87, int(box[1] / H * 90)))
    x2, y2 = max(x1 + 3, int(np.ceil(box[2] / W * 160))), max(y1 + 3, int(np.ceil(box[3] / H * 90)))
    best = 0
    for t, g in hist:
        if g.shape != gray.shape or now - t < 1: continue
        d = gray - g
        best = max(best, (np.abs(d[y1:y2, x1:x2] - np.median(d)) > 12).mean() * 100)
    return best

def parado(st, cam, k, box, gray, W, H, now, espera=60):
    """Pessoa ou bicho chega se mexendo. Se nada mudou naquele lugar, é reflexo ou objeto confundido."""
    fixos = st["fixos"] = [f for f in st.get("fixos", []) if now - f[2] < 6 * 3600]
    fixo = next((f for f in fixos if f[0] == k and iou(f[1], box) > .6), None)
    vivo = st.setdefault("vivos", {}).get(k)
    if mudou(([] if fixo else st["longe"]) + st["cinza"], gray, box, W, H, now) >= MEXEU:
        if fixo:  # lugar que já enganou: sombra ou claridade passando avisa uma vez só, não em série
            if now - fixo[3] > 120: fixo[3] = now
            fixo[2] = now
            return now - fixo[3] > 8
        st["vivos"][k] = [box, now]
        return False
    if fixo:
        fixo[2] = now
        return True
    if vivo and now - vivo[1] < espera and iou(vivo[0], box) > .2: return False  # acabou de chegar e parou
    if not st["cinza"] or now - (st["longe"] or st["cinza"])[0][0] < 12: return False  # ainda sem passado para comparar
    fixos.append([k, box, now, 0])
    log("info", tr("{0}: ignorando {1} no mesmo lugar, sem nada ter se mexido (reflexo ou objeto)", cam, kind(k).lower()))
    return True

def scan(cam, st, c, sensors):
    t0 = time.time()
    c = cam_cfg(c, cam)
    raw = ha("camera_proxy/" + cam)
    now = time.time()
    info = {"fetch": round(now - t0, 1)}
    if hash(raw) != st.get("hash"): st.update(hash=hash(raw), changed=now)
    if now - st["changed"] > 300: raise RuntimeError(tr("imagem congelada há mais de 5 minutos"))
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    W, H = img.size
    bufs[cam] = st
    fr = img.copy()
    fr.thumbnail((640, 640))
    st["buf"] = [b for b in st.get("buf", []) if now - b[0] < 20][-19:] + [(now, fr)]
    gray = np.asarray(img.convert("L").resize((160, 90)), np.int16)
    z = c["zones"].get(cam, FULL)
    key = (c["model"], str(c["detect"]), str(z), gray.shape)
    first = st.get("key") != key
    if first: st.update(key=key, cinza=[], longe=[], fixos=[], vivos={}, parked=[], last={}, hits={}, since={}, until=0, full=0, prev=gray)
    diff = np.abs(gray - st["prev"]) > 20
    st["prev"] = gray
    if len(st["cinza"]) > 24:  # recentes a cada quadro; os mais antigos, um a cada 10 s, até 3 min
        velho = st["cinza"].pop(0)
        if not st["longe"] or velho[0] - st["longe"][-1][0] >= 10: st["longe"].append(velho)
    st["longe"] = [x for x in st["longe"] if now - x[0] < 180]
    passado = (now, gray)
    mask = np.zeros_like(diff)
    mask[int(z[1] * .9):int(z[3] * .9) + 1, int(z[0] * 1.6):int(z[2] * 1.6) + 1] = True
    diff &= mask
    moved = diff.sum() / mask.sum() * 100 >= c["motion"]
    periodic = now - st["full"] >= 10  # rede de segurança, mesmo sem movimento
    if not (first or moved or periodic or now < st["until"]):
        st["cinza"].append(passado)
        return info
    region = [z[0] * W / 100, z[1] * H / 100, z[2] * W / 100, z[3] * H / 100]
    if moved and not periodic:  # amplia a área do movimento para achar objetos pequenos
        ys, xs = np.nonzero(diff)
        cx, cy = (xs.min() + xs.max()) / 2 * W / 160, (ys.min() + ys.max()) / 2 * H / 90
        side = max((xs.max() - xs.min()) * W / 160 * 1.4, (ys.max() - ys.min()) * H / 90 * 1.4, W * .4)
        region = [max(0, cx - side / 2), max(0, cy - side / 2), min(W, cx + side / 2), min(H, cy + side / 2)]
    else: st["full"] = now
    ox, oy = int(region[0]), int(region[1])
    t1 = time.time()
    found = detect(img.crop((ox, oy, int(region[2]), int(region[3]))), {**c, "zone": FULL})
    info["ai"] = round((time.time() - t1) * 1000)
    present = {}
    parked = st["parked"] = [p for p in st["parked"] if now - p[2] < 6 * 3600]
    for k, score, b in found:
        box = [b[0] + ox, b[1] + oy, b[2] + ox, b[3] + oy]
        if (box[2] - box[0]) * (box[3] - box[1]) < c["min_area"] / 100 * W * H: continue
        px, py = (box[0] + box[2]) / 2 / W * 100, min(box[3] / H * 100, 100)
        if not (z[0] <= px <= z[2] and z[1] <= py <= z[3]): continue
        if k in VEHICLES:
            same = next((p for p in parked if p[0] == k and iou(p[1], box) > .6), None)
            if same: same[2] = now; continue
            if first: parked.append([k, box, now]); continue
        elif parado(st, cam, k, box, gray, W, H, now, max(60, int(c["loiter"] or 0) + 30)): continue
        if k not in present or score > present[k][0]: present[k] = (score, box)
    st["cinza"].append(passado)
    for k, (score, box) in present.items():
        st["until"] = now + 8
        hits = st["hits"][k] = [h for h in st["hits"].get(k, []) if now - h < 12] + [now]
        if score < c["confidence"] / 100 + .15 and len(hits) < c["confirm"]: continue
        if k in VEHICLES: parked.append([k, box, now])
        sensors[k] = now
        pn, pp = place_for(c, cam, box, W, H)
        on_detection(c, cam, k, pn)
        if k == "person":
            stay = st["since"].get(k)
            if not stay or now - stay[1] > 20: stay = st["since"][k] = [now, now, False]
            stay[1] = now
            if c["loiter"] and not stay[2] and now - stay[0] >= c["loiter"] and allowed_now(c):
                stay[2] = True
                send_note({**c, "title": tr("Assis Vigia: permanência"), "message": tr("Pessoa parada em {camera}")}, None, "", cam, round(score * 100))
        if now - st["last"].get(k, 0) >= c["cooldown"]:
            st["last"][k] = now
            cr = c["cam_rules"].get(cam, {})
            sr = cr.get("susp", {})
            rule = c["alarmo_modes"].get(alarmo_mode(c) or "", {})
            by_time = bool(c["night"] and inwin(c["night_start"], c["night_end"]))
            by_alarm = bool(c["alarmo_on"] and rule.get("suspect"))
            ok_s = sr.get("mode", "all") == "all" or (sr.get("mode") == "place" and bool(pn) and (not sr.get("places") or pn in sr["places"]))
            alert = bool(k in (sr.get("objects") or c["night_objects"]) and ok_s and (by_time or by_alarm))
            why = "+".join(x for x in ("horário" if by_time else "", "alarme:" + (alarmo_mode(c) or "") if by_alarm else "") if x)
            ic = ("🌙" if by_time else "") + ("🔒" if by_alarm else "")
            cc = {**c, "title": f"{ic} " + tr("Movimento suspeito · ") + c["title"], "priority": True, "force_night": True, "why": why} if alert else c
            cc = {**cc, "place": pp}
            mode = cr.get("mode", "all")
            ok_cam = mode == "all" or (mode == "place" and bool(pn) and (not cr.get("places") or pn in cr["places"]))
            wanted = alert or (k in (cr.get("notify_on") or c["notify_on"]) and ok_cam)
            register(img, cam, k, score, box, cc, wanted and allowed_now(c, alert))
    return info

running, sensors = {}, {}

def camera_loop(cam):
    st, down, fails = {}, None, 0
    while True:
        with lock: c = dict(cfg)
        if not c["enabled"] or cam not in c["cameras"]: break
        if time.time() < c["pause"].get(cam, 0):  # câmera pausada pelo usuário
            health[cam] = {"ok": True, "time": time.time(), "fetch": 0, "ai": 0, "paused": True}
            st.clear()
            down, fails = None, 0
            time.sleep(2)
            continue
        t = time.time()
        try:
            info = scan(cam, st, c, sensors)
            hrec(cam, True, info.get("fetch", 0))
            old = health.get(cam, {})
            health[cam] = {**info, "ok": True, "time": time.time(), "ai": info.get("ai", old.get("ai", 0))}
            if down: log("info", tr("{0} voltou ao normal ({1} s fora)", cam, int(time.time() - down[0])))
            down, fails = None, 0
        except Exception as e:
            fails += 1
            hrec(cam, False)
            if fails >= 3:  # falhas isoladas não contam: só "cai" depois de 3 seguidas
                health[cam] = {"ok": False, "time": time.time(), "error": str(e)}
                if not down:
                    down = [time.time(), False]
                    log("erro", f"{cam}: {e}")
                if c["down_alert"] and not down[1] and time.time() - down[0] > 120:
                    down[1] = True
                    send_note({**c, "title": tr("Assis Vigia: falha"), "message": tr("Câmera {camera} sem funcionar")}, None, "", cam, 0)
            time.sleep(min(30, 2 * fails))  # espera crescente: poupa a câmera e a nuvem
            continue
        time.sleep(max(.1, c["interval"] - (time.time() - t)))

def watch():
    last_error, maint = "", 0
    while True:
        with lock: c = dict(cfg)
        active = c["cameras"] if c["enabled"] else []
        for cam in active:
            if cam not in running or not running[cam].is_alive():
                running[cam] = threading.Thread(target=camera_loop, args=(cam,), daemon=True)
                running[cam].start()
        status["text"] = tr("Monitorando {0} câmera(s)", len(active)) if active else tr("Desativado")
        try:
            if time.time() - maint > 60: maint = time.time(); maintain()
            summary(c); night_report(c); publish(c, sensors); last_error = ""
        except Exception as e:
            if str(e) != last_error: log("erro", tr("Falha ao atualizar o Home Assistant: {0}", e))
            last_error = str(e)
        time.sleep(2)

def actions():
    while True:
        try:
            ws = websocket.create_connection("ws://supervisor/core/websocket")
            ws.recv()
            ws.send(json.dumps({"type": "auth", "access_token": TOKEN}))
            ws.recv()
            ws.send(json.dumps({"id": 1, "type": "subscribe_events", "event_type": "mobile_app_notification_action"}))
            while True:
                msg = json.loads(ws.recv())
                if msg.get("event", {}).get("data", {}).get("action") == "ASSIS_VIGIA_ACK": ack.set()
                if msg.get("event", {}).get("data", {}).get("action") == "ASSIS_VIGIA_SNOOZE":
                    uid = (msg["event"].get("context") or {}).get("user_id") or ""
                    who = {"uid": uid, "who": person(uid), "via": "notificação"}
                    with lock:
                        before = {"snooze": cfg["snooze"]}
                        cfg["snooze"] = time.time() + 3600
                        save("/data/config.json", cfg)
                        note_change(who, before, {"snooze": cfg["snooze"]})
                    log("info", tr("Silenciado por 1 hora pela notificação"))
        except Exception as e:
            print("botões da notificação:", e)
            time.sleep(15)

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, body, kind="application/json", code=200):
        if not isinstance(body, bytes): body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "max-age=86400" if self.path.startswith("/snap/") or "?v=" in self.path else "no-store")
        self.end_headers()
        self.wfile.write(body)
    def who(self):
        """Quem está usando a tela. O Supervisor preenche estes campos e descarta os que vierem do navegador."""
        def h(k):
            v = self.headers.get(k) or ""
            try: return v.encode("latin-1").decode("utf-8")
            except UnicodeError: return v
        return {"uid": h("X-Remote-User-Id"), "who": h("X-Remote-User-Display-Name") or h("X-Remote-User-Name")}
    def allowed(self):
        if self.client_address[0] == "172.30.32.2": return True
        self.send({}, code=403)
    def do_GET(self):
        if not self.allowed(): return
        p = self.path.split("?")[0]
        if p == "/":
            with open(WEB + "/index.html", "rb") as f: self.send(f.read().replace(b"__V__", VERSION.encode()).replace(b"__LANG__", b"pt-BR" if cfg["lang"] == "pt" else b"en"), "text/html; charset=utf-8")
        elif p in STATIC:
            with open(WEB + p, "rb") as f: self.send(f.read(), STATIC[p])
        elif p == "/api/live":
            cam = urllib.parse.parse_qs(self.path.partition("?")[2]).get("camera", [""])[0]
            buf, h = bufs.get(cam, {}).get("buf") or [], health.get(cam, {})
            try:
                if cam not in cfg["cameras"]: raise ValueError(tr("câmera não monitorada"))
                if buf and time.time() - buf[-1][0] < 15: img = buf[-1][1]  # quadro já capturado: não pesa na câmera
                elif cfg["enabled"] and h and not h.get("ok"): raise RuntimeError(h.get("error", tr("sem imagem")))
                else: img = fetch(cam); img.thumbnail((640, 640))
                out = io.BytesIO(); img.save(out, "JPEG", quality=80)
                self.send(out.getvalue(), "image/jpeg")
            except Exception as e: self.send({"error": str(e)}, code=502)
        elif p == "/api/state":
            is_armed, amo = armed(cfg), alarmo_mode(cfg)  # consultam o HA: fora do lock
            with lock:
                out = {"config": cfg, "events": collapse(events[:60])[:24], "version": VERSION, "tz": tzname or tr("não obtido"), "clock": day_time(), "status": status["text"], "health": health, "now": time.time(), "alarm": dict(alarm), "today": daily.get(time.strftime("%Y-%m-%d")), "armed": is_armed, "alarmo": amo,
                       "classes": {k: kind(k) for k in CLASSES}}
                if "lite" not in self.path: out.update(hist=hist, logs=logs, daily=daily)  # pesados: só quando a tela precisa
                self.send(json.dumps(out).encode())
        elif p == "/api/changes":
            with lock: self.send(json.dumps(changes).encode())
        elif p in ("/api/preview", "/api/test"):
            cam = self.path.partition("camera=")[2].split("&")[0]
            try:
                if not cam.startswith("camera.") or not cam.replace(".", "").replace("_", "").isalnum(): raise ValueError(tr("câmera inválida"))
                img = Image.open(io.BytesIO(ha("camera_proxy/" + cam))).convert("RGB")
                if p == "/api/test":
                    w, h = img.size
                    self.send([{"class": k, "score": round(v * 100), "box": [b[0]/w, b[1]/h, b[2]/w, b[3]/h]}
                               for k, v, b in detect(img, {**cam_cfg(cfg, cam), "zone": cfg["zones"].get(cam, FULL)})])
                else:
                    img.thumbnail((960, 960)); out = io.BytesIO(); img.save(out, "JPEG")
                    self.send(out.getvalue(), "image/jpeg")
            except Exception as e: self.send({"error": str(e)}, code=502)
        elif p in ("/api/events", "/api/days"):
            q = {k: v[0] for k, v in urllib.parse.parse_qs(self.path.partition("?")[2]).items()}
            day = lambda e: time.strftime("%Y-%m-%d", time.localtime(e["time"]))
            ok = lambda e: all((not q.get("camera") or e.get("camera") == q["camera"], not q.get("cls") or e["class"] == q["cls"],
                                not q.get("pin") or e.get("pin"), not q.get("night") or e.get("night"), not q.get("tag") or e.get("tag") == q["tag"]))
            with lock: sel = [e for e in events if ok(e)]
            if p == "/api/days":
                out = {}
                for e in sel:
                    n = out.setdefault(day(e), [0, 0])
                    n[0] += 1; n[1] += 1 if e.get("night") else 0
                self.send(out)
            else:
                same = [e for e in sel if day(e) == q.get("day")]
                hours = [sum(1 for e in same if time.localtime(e["time"]).tm_hour == h) for h in range(24)]
                a, _, b = q.get("hours", "").partition("-")
                if a: same = [e for e in same if int(a) <= time.localtime(e["time"]).tm_hour <= int(b)]
                same = collapse(same)
                o, n = int(q.get("offset", 0)), int(q.get("limit", 10))
                self.send({"items": same[o:o + n], "total": len(same), "hours": hours, "night": sum(1 for e in same if e.get("night"))})
        elif p == "/api/timelapse":
            q = urllib.parse.parse_qs(self.path.partition("?")[2])
            data = timelapse(q.get("day", [""])[0], q.get("camera", [""])[0], q.get("from", ["00:00"])[0], q.get("to", ["23:59"])[0])
            self.send(data, "image/gif") if data else self.send({}, code=404)
        elif p == "/api/options":
            try:
                allst = json.loads(ha("states"))
                ids = [x["entity_id"] for x in allst]
                cams = [i for i in ids if i.startswith("camera.")]
                notify = [n for d in json.loads(ha("services")) if d["domain"] == "notify"
                          for n in d["services"] if n.startswith("mobile_app_")]
                names = {x["entity_id"]: x["attributes"].get("friendly_name", "") for x in allst}
                self.send({"cameras": cams, "targets": notify, "names": names, "all": sorted(ids), "states": {x["entity_id"]: str(x["state"])[:24] for x in allst}, "entities": sorted(i for i in ids if i.split(".")[0] in (
                    "alarm_control_panel", "light", "switch", "siren", "input_boolean", "script", "scene", "automation", "fan", "cover", "media_player", "person", "device_tracker"))})
            except Exception as e: self.send({"error": str(e)}, code=502)
        elif p.startswith("/snap/") and p[6:].removesuffix("_z").removesuffix(".gif").isalnum() and os.path.exists(f"{SNAPS}/{p[6:]}" + ("" if p.endswith(".gif") else ".jpg")):
            gifs = p.endswith(".gif")
            with open(f"{SNAPS}/{p[6:]}" + ("" if gifs else ".jpg"), "rb") as f: self.send(f.read(), "image/gif" if gifs else "image/jpeg")
        else: self.send({}, code=404)
    def do_POST(self):
        if not self.allowed(): return
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        if self.path == "/api/check": return self.send(run_checks())
        if self.path == "/api/notify":
            send_note(dict(cfg), None, kind("person"), (cfg["cameras"] or [tr("camera.teste")])[0], 90)
        if self.path == "/api/ack": ack.set()
        if self.path == "/api/runrule": run_actions(cfg["rules"][int(body["i"])], int(body["i"]))
        who = self.who()
        with lock:
            if self.path == "/api/config":
                if "max_events" in body: body["max_events"] = max(10, body["max_events"])
                if body.get("lang") not in STANDARD: body.pop("lang", None)
                old = STANDARD[cfg["lang"]]
                for k, v in STANDARD[body.get("lang", cfg["lang"])].items():  # textos que a pessoa não mudou acompanham o idioma
                    if cfg[k] == old[k] and "lang" in body: body.setdefault(k, v)
                new = {k: v for k, v in body.items() if k in cfg}
                before = {k: cfg[k] for k in new}
                cfg.update(new)
                save("/data/config.json", cfg)
                try: note_change(who, before, new)
                except Exception as e: print("alteração não anotada:", e)  # o ajuste já está salvo
            elif self.path == "/api/undo":
                try: undo(body.get("id"), who)
                except Moved: return self.send({"error": "mudou depois"}, code=409)
            elif self.path == "/api/tag":
                g = next((e.get("group") for e in events if e["id"] == body.get("id")), None)
                for e in events:
                    if e["id"] == body.get("id") or (g and e.get("group") == g):
                        if body.get("tag"): e["tag"] = str(body["tag"])[:30]
                        else: e.pop("tag", None)
                save("/data/events.json", events)
            elif self.path == "/api/pin":
                tgt, g = False, None
                for e in events:
                    if e["id"] == body.get("id"): tgt, g = not e.get("pin"), e.get("group")
                for e in events:
                    if e["id"] == body.get("id") or (g and e.get("group") == g): e["pin"] = tgt
                save("/data/events.json", events)
            elif self.path == "/api/delete":
                gone = [e for e in events if e["id"] == body.get("id")]
                erase(gone)
                events[:] = [e for e in events if e not in gone]
                save("/data/events.json", events)
                for e in gone: add_change({**who, "what": "delete", "camera": e.get("camera", ""), "class": e["class"], "when": e["time"]})
            elif self.path == "/api/clear":
                day = body.get("day")
                gone = [e for e in events if not e.get("pin") and (not day or time.strftime("%Y-%m-%d", time.localtime(e["time"])) == day)]
                erase(gone)
                events[:] = [e for e in events if e not in gone]
                save("/data/events.json", events)
                if gone: add_change({**who, "what": "clear", "day": day or "", "n": len(gone)})
            elif self.path == "/api/clearlogs":
                logs.clear()
                save("/data/logs.json", logs)
                add_change({**who, "what": "clearlogs"})
        self.send({"ok": True})

for _ in range(10):  # usa o fuso horário configurado no Home Assistant
    if set_tz(): break
    time.sleep(3)
os.makedirs(SNAPS, exist_ok=True)
daily.update(load("/data/daily.json", {}))
hist.update(load("/data/health.json", {}))
prune_daily()
saved = load("/data/config.json", {})
if saved and "lang" not in saved: saved["lang"] = "pt"  # veio da 1.0, que só tinha português: não muda nada para quem já usa
cfg.update({**STANDARD.get(saved.get("lang"), {}), **saved})
events.extend(load("/data/events.json", []))
threading.Thread(target=actions, daemon=True).start()
logs.extend(load("/data/logs.json", []))
changes.extend(load("/data/changes.json", []))
try:
    os.makedirs("/homeassistant/www", exist_ok=True)
    with open("/app/card.js") as a, open("/homeassistant/www/assis-vigia-card.js", "w") as b: b.write(a.read())
except OSError as e: log("erro", tr("Cartão não instalado: {0}", e))
log("info", tr("Assis Vigia iniciado"))
threading.Thread(target=watch, daemon=True).start()
ThreadingHTTPServer(("0.0.0.0", 8099), Handler).serve_forever()
