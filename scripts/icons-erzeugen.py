"""App-Symbole der Produktivversion aus dem Original-Logo (brand/vivalink-logo-original.png, vom Gründer am 14.12.2026).
Keine Neuinterpretation: Bildmarke unverändert (Farben, Proportionen, Größe im Verhältnis zur Fläche wie im Original),
nur exakt mittig auf reinem Weiß gesetzt und verkleinert. Die Testversion hat eigene Symbole (test-build/) und bleibt unverändert.
Aufruf: python3 scripts/icons-erzeugen.py"""
from PIL import Image

SRC = "brand/vivalink-logo-original.png"
im = Image.open(SRC).convert("RGB")
W, H = im.size
px = im.load()
# Hintergrund des Originals ist fast weiß (253–254): als reines Weiß behandeln, Bildmarke bleibt unverändert
xs, ys = [], []
for y in range(H):
    for x in range(W):
        if min(px[x, y]) < 240:
            xs.append(x)
            ys.append(y)
x0, x1, y0, y1 = min(xs), max(xs) + 1, min(ys), max(ys) + 1
pad = 6
mark = im.crop((x0 - pad, y0 - pad, x1 + pad, y1 + pad))
mp = mark.load()
for y in range(mark.size[1]):
    for x in range(mark.size[0]):
        if min(mp[x, y]) >= 250:
            mp[x, y] = (255, 255, 255)
S = max(W, H)
canvas = Image.new("RGB", (S, S), (255, 255, 255))
canvas.paste(mark, ((S - mark.size[0]) // 2, (S - mark.size[1]) // 2))
canvas.save("brand/vivalink-app-icon.png", optimize=True)
for name, size in [("icon-167.png", 167), ("icon-180.png", 180), ("icon-192.png", 192), ("icon-512.png", 512), ("icon-maskable-512.png", 512)]:
    canvas.resize((size, size), Image.LANCZOS).save(name, optimize=True)
# Favicon (64 px): Bildmarke größer, damit sie im Browser-Tab erkennbar bleibt (wie bisher), weiterhin mittig auf Weiß
fav = Image.new("RGB", (64, 64), (255, 255, 255))
m = mark.copy()
m.thumbnail((58, 58), Image.LANCZOS)
fav.paste(m, ((64 - m.size[0]) // 2, (64 - m.size[1]) // 2))
fav.save("favicon.png", optimize=True)
print("Bildmarke", x1 - x0, "x", y1 - y0, "px in", W, "x", H, "– Breite", round((x1 - x0) / S, 3))
