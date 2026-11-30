"""Gera os ícones da Roseta de 7 (identidade-temas.md, seção 4) para os 4 temas.
Saída: ícones da capa Android (adaptável + PNG) e do web app (SVG e PNG do Ervas).
Uso: python3 scripts/gerar-icones.py   (precisa de Pillow)"""
import math, os
from PIL import Image, ImageDraw

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(RAIZ, 'android/app/src/main/res')
TEMAS = {  # fundo (degradê do bloco principal), folha clara, folha escura, luz
    'ervas': ('#24493A', '#3B6E53', '#FFFFFF', '#DAE7D6', '#7FA27B'),
    'manto': ('#5B3820', '#8A5A36', '#FFFDF9', '#F0DDC8', '#C49A72'),
    'poco': ('#124550', '#2A6F7B', '#FFFFFF', '#CFE6EB', '#66A9B0'),
    'flores': ('#46356C', '#6D579E', '#FFFFFF', '#E5DBF2', '#E2B94A'),
}
FOLHA = 'M0,0 C10,-9.6 10,-24 0,-32 C-10,-24 -10,-9.6 0,0Z'  # sai do centro (60,47) até (60,15) no quadro de 120

def vetor_frente(tema):
    a, b, f1, f2, luz = TEMAS[tema]
    folhas = ''.join(f'''
        <group android:rotation="{i * 360 / 7:.2f}" android:pivotX="60" android:pivotY="60">
            <group android:translateX="60" android:translateY="47">
                <path android:pathData="{FOLHA}">
                    <aapt:attr name="android:fillColor">
                        <gradient android:type="linear" android:startX="0" android:startY="0" android:endX="0" android:endY="-32"
                            android:startColor="{f2}" android:endColor="{f1}" />
                    </aapt:attr>
                </path>
            </group>
        </group>''' for i in range(7))
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!-- Roseta de 7, tema {tema} (gerado por scripts/gerar-icones.py). -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp" android:height="108dp" android:viewportWidth="120" android:viewportHeight="120">
    <group android:scaleX="0.78" android:scaleY="0.78" android:pivotX="60" android:pivotY="60">{folhas}
        <path android:pathData="M48,60a12,12 0,1 0,24 0a12,12 0,1 0,-24 0">
            <aapt:attr name="android:fillColor">
                <gradient android:type="radial" android:centerX="55" android:centerY="55" android:gradientRadius="16"
                    android:startColor="#FFFFFF" android:centerColor="{luz}" android:endColor="{luz}" />
            </aapt:attr>
        </path>
    </group>
</vector>
'''

def vetor_monocromo():
    folhas = ''.join(f'''
        <group android:rotation="{i * 360 / 7:.2f}" android:pivotX="60" android:pivotY="60">
            <group android:translateX="60" android:translateY="47"><path android:fillColor="#FFFFFFFF" android:pathData="{FOLHA}" /></group>
        </group>''' for i in range(7))
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!-- Roseta de 7 numa cor só (ícone temático do Android 13+ e notificação). -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="120" android:viewportHeight="120">
    <group android:scaleX="0.78" android:scaleY="0.78" android:pivotX="60" android:pivotY="60">{folhas}
        <path android:fillColor="#FFFFFFFF" android:pathData="M49,60a11,11 0,1 0,22 0a11,11 0,1 0,-22 0" />
    </group>
</vector>
'''

def fundo(tema):
    a, b = TEMAS[tema][:2]
    return f'''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android">
    <gradient android:angle="315" android:startColor="{a}" android:endColor="{b}" />
</shape>
'''

def adaptavel(tema):
    return f'''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/fundo_{tema}"/>
    <foreground android:drawable="@drawable/roseta_{tema}"/>
    <monochrome android:drawable="@drawable/roseta_mono"/>
</adaptive-icon>
'''

# --- PNG (Android antigo e web app) ---
def bezier(p0, p1, p2, p3, n=24):
    return [tuple((1-t)**3*p0[k] + 3*(1-t)**2*t*p1[k] + 3*(1-t)*t**2*p2[k] + t**3*p3[k] for k in (0, 1)) for t in (i / n for i in range(n + 1))]

def hexrgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def png(tema, tam, redondo=False, sangria=0.06, raio=0.22):
    a, b, f1, f2, luz = TEMAS[tema]
    E = 4; T = tam * E
    img = Image.new('RGBA', (T, T))
    # fundo em degradê
    ca, cb = hexrgb(a), hexrgb(b)
    grad = Image.new('RGBA', (T, T))
    gp = grad.load()
    for y in range(T):
        for x in range(0, T):
            t = (x + (T - y)) / (2 * T)
            gp[x, y] = tuple(int(ca[k] + (cb[k] - ca[k]) * t) for k in range(3)) + (255,)
    masc = Image.new('L', (T, T), 0)
    d = ImageDraw.Draw(masc)
    if redondo: d.ellipse((0, 0, T - 1, T - 1), fill=255)
    else: d.rounded_rectangle((0, 0, T - 1, T - 1), radius=int(T * raio), fill=255)
    img.paste(grad, (0, 0), masc)
    d = ImageDraw.Draw(img)
    esc = T * (1 - 2 * sangria) / 120
    ox = oy = T * sangria
    pts0 = bezier((0, 0), (10, -9.6), (10, -24), (0, -32)) + bezier((0, -32), (-10, -24), (-10, -9.6), (0, 0))
    c1, c2 = hexrgb(f1), hexrgb(f2)
    for i in range(7):
        ang = math.radians(i * 360 / 7)
        pol = []
        for (px, py) in pts0:
            x, y = px, py + 47 - 60
            xr = x * math.cos(ang) - y * math.sin(ang); yr = x * math.sin(ang) + y * math.cos(ang)
            pol.append((ox + (60 + xr) * esc, oy + (60 + yr) * esc))
        cor = tuple((c1[k] + c2[k]) // 2 for k in range(3))
        d.polygon(pol, fill=cor + (255,))
    r = 12 * esc; cx = cy = ox + 60 * esc
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=hexrgb(luz) + (255,))
    r2 = 5 * esc; d.ellipse((cx - r2 - 2 * esc, cy - r2 - 2 * esc, cx + r2 - 2 * esc, cy + r2 - 2 * esc), fill=(255, 255, 255, 200))
    return img.resize((tam, tam), Image.LANCZOS)

def salvar(caminho, texto):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    open(caminho, 'w').write(texto)

if __name__ == '__main__':
    salvar(f'{RES}/drawable/roseta_mono.xml', vetor_monocromo())
    dens = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    for t in TEMAS:
        salvar(f'{RES}/drawable/roseta_{t}.xml', vetor_frente(t))
        salvar(f'{RES}/drawable/fundo_{t}.xml', fundo(t))
        salvar(f'{RES}/mipmap-anydpi-v26/ic_tema_{t}.xml', adaptavel(t))
        for d, n in dens.items():
            png(t, n).save(f'{RES}/mipmap-{d}/ic_tema_{t}.png')
    # o ícone padrão (ic_launcher) é o do Ervas
    salvar(f'{RES}/mipmap-anydpi-v26/ic_launcher.xml', adaptavel('ervas'))
    salvar(f'{RES}/mipmap-anydpi-v26/ic_launcher_round.xml', adaptavel('ervas'))
    for d, n in dens.items():
        png('ervas', n).save(f'{RES}/mipmap-{d}/ic_launcher.png')
        png('ervas', n, redondo=True).save(f'{RES}/mipmap-{d}/ic_launcher_round.png')
    # web app
    pub = os.path.join(RAIZ, 'public')
    png('ervas', 512).save(f'{pub}/icone-512.png'); png('ervas', 192).save(f'{pub}/icone-192.png'); png('ervas', 180, raio=0).save(f'{pub}/icone-180.png')
    png('ervas', 512, sangria=0.16, raio=0).save(f'{pub}/icone-mascara-512.png')
    print('ícones gerados')
