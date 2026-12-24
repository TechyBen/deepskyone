"""Build the standalone example (the dive with demo posts, no extension) into
dist/example/, ready to host as a static page or publish as an artifact.

    python tools/build_example.py
"""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'ext' / 'deep', ROOT / 'dist' / 'example'
if OUT.exists():
    shutil.rmtree(OUT)
shutil.copytree(SRC, OUT)
html = (OUT / 'index.html').read_text(encoding='utf8')
html = html.replace('<title>deepskyone</title>', '''<title>deepskyone</title>
<meta name="claude:search" content="A playable PS1-style deep-sea dive: lower a bathysphere off a research ship and sink through the changing colours of the ocean into the dark. Switch the sphere's lamps (halogen, LED, red, UV, IR night vision) to find rarer animals for a specimen log, with generative music made from the light. Demo posts appear as glowing creatures.">''')
html = html.replace('<script type="module" src="main.js"></script>',
                    "<script>window.DEEPSKY_QUERY = 'demo=1&dive=1&standalone=1';</script>\n<script type=\"module\" src=\"main.js\"></script>")
(OUT / 'index.html').write_text(html, encoding='utf8')
print('built', OUT)
