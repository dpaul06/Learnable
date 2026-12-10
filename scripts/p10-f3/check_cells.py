"""Run the lesson's two cells the way the page delivers them (two leading spaces stripped per line) and check line lengths."""
import os, subprocess, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
for f in ['cell1.py', 'cell2.py']:
    src = open(f).read()
    lines = [l[2:] if l.startswith('  ') else l for l in src.split('\n')]
    print(f, 'max source', max(len(l) for l in src.split('\n')), 'max delivered', max(len(l) for l in lines))
    out = subprocess.run([sys.executable, '-I', '-c', '\n'.join(lines)], capture_output=True, text=True)
    print(out.stdout, out.stderr)
    print('max output line', max(len(l) for l in out.stdout.split('\n')))
