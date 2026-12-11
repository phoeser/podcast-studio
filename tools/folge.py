#!/usr/bin/env python3
"""Baut aus einer Studio-Aufnahme (Drive-Ordner) die fertige Folge.

Ergebnis im selben Ordner:
  <Sitzung>__FOLGE.mp3            fertiger Mix, -16 LUFS (Spotify & Co.)
  <Sitzung>__SPUR_<name>.flac     je Stimme eine gesäuberte, synchrone Spur zum Weiterschneiden
  <Sitzung>__FOLGE_video.mp4      optional: alle Kameras nebeneinander + fertiger Ton

Aufruf (GitHub Actions): FID=… TOKEN=… VIDEO=0|1 python3 tools/folge.py
"""
import json, os, re, subprocess, sys, tempfile, urllib.request, urllib.parse, shutil
from collections import defaultdict

WORKER = 'https://hook.eu2.make.com/5bcv5n1fhjrj17gw7trrvnvmt1w6v5dj'
FID, TOKEN = os.environ['FID'], os.environ['TOKEN']
VIDEO = os.environ.get('VIDEO', '0') in ('1', 'true', 'ja')
MODEL_URL = 'https://raw.githubusercontent.com/GregorR/rnnoise-models/master/somnolent-hogwash-2018-09-01/sh.rnnn'
EBML = b'\x1a\x45\xdf\xa3'
PART = re.compile(r'^(?P<s>.+?)__(?P<who>[^_]+(?:-[^_]+)*)__(?P<kind>audio|video)__(?P<n>\d{4})\.(?P<ext>\w+)$')
META = re.compile(r'^(?P<s>.+?)__(?P<who>[^_]+(?:-[^_]+)*)__meta(?:_(?P<seg>\d+))?\.json$')


def post(fields, timeout=300):
    data = urllib.parse.urlencode(dict(fields, fid=FID, token=TOKEN)).encode()
    with urllib.request.urlopen(urllib.request.Request(WORKER, data=data), timeout=timeout) as r:
        return r.read()


def run(*args):
    print('$', ' '.join(map(str, args))[:300], flush=True)
    subprocess.run([str(a) for a in args], check=True)


def dur(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                         capture_output=True, text=True).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return 0.0


def upload(path, name, mime):
    loc = post({'action': 'upload', 'name': name, 'mime': mime}).decode().strip()
    if not loc.startswith('https://'):
        raise RuntimeError('Upload-Adresse fehlt für ' + name)
    size = os.path.getsize(path)
    with open(path, 'rb') as f:
        req = urllib.request.Request(loc, data=f, method='PUT', headers={'Content-Type': mime, 'Content-Length': str(size)})
        with urllib.request.urlopen(req, timeout=3600) as r:
            r.read()
    print(f'↑ {name} ({size/1e6:.1f} MB)', flush=True)


def slug(x):
    return re.sub(r'[^A-Za-z0-9-]+', '_', x)


def label(who):
    return re.sub(r'-[a-z0-9]{3}$', '', who).capitalize()


def main():
    work = tempfile.mkdtemp(prefix='folge_')
    os.chdir(work)
    lines = post({'action': 'list'}).decode('utf-8').splitlines()
    if not lines or not lines[0].startswith('OK|'):
        sys.exit('Ordner nicht lesbar oder Schlüssel falsch')
    session = lines[0][3:]
    files = []
    for ln in lines[1:]:
        p = ln.split('|')
        if len(p) >= 4 and p[0] == 'D':
            files.append({'id': p[1], 'name': p[2], 'size': int(p[3] or 0), 'created': p[5] if len(p) > 5 else ''})
    print('Sitzung:', session, '·', len(files), 'Dateien')

    # --- Meta: Startzeiten je Spur und Abschnitt
    starts = defaultdict(list)            # (who, kind) -> [offsetMs, …] in Aufnahme-Reihenfolge (who = Kennung pro Besuch)
    metas = []
    for f in files:
        m = META.match(f['name'])
        if m:
            metas.append((int(m['seg'] or 1), m['who'], f))
    for seg, who, f in sorted(metas, key=lambda x: x[0]):
        try:
            meta = json.loads(post({'action': 'file', 'id': f['id']}))
            for t in meta.get('tracks', []):
                if t.get('kind') in ('audio', 'video') and t.get('offsetMs') is not None:
                    starts[(who, t['kind'])].append(max(0, int(t['offsetMs'])))
        except Exception as e:
            print('Meta nicht lesbar:', f['name'], e)

    # --- Teile laden und zu abspielbaren Stücken zusammensetzen (neues Stück beginnt mit WebM-Kopf)
    parts = defaultdict(list)
    for f in files:
        m = PART.match(f['name'])
        if m and f['size'] > 100:
            parts[(m['who'], m['kind'])].append(((f['created'], int(m['n'])), f))
    pieces = {}                           # (who, kind) -> [(offset_s, path)]
    for key, lst in parts.items():
        if key[1] == 'video' and not VIDEO and any(k == (key[0], 'audio') for k in parts):
            continue
        lst.sort(key=lambda x: x[0])
        groups, cur = [], None
        for i, (n, f) in enumerate(lst):
            data = post({'action': 'file', 'id': f['id']})
            if data[:4] == EBML or cur is None:
                cur = f'{key[0]}_{key[1]}_{len(groups):02d}.webm'
                groups.append(cur)
                open(cur, 'wb').close()
            with open(cur, 'ab') as out:
                out.write(data)
        offs = starts.get(key, [])
        placed, t = [], 0.0
        # Fehlen Zeitangaben (z. B. abgebrochener Abschnitt), gelten die vorhandenen für die letzten Stücke
        skip = len(groups) - len(offs) if 0 < len(offs) <= len(groups) else None
        for k, g in enumerate(groups):
            d = dur_decoded(g, key[1])
            o = offs[k - skip] / 1000 if skip is not None and k >= skip else t
            if skip is not None and k >= skip and o < t - 0.5:
                o = t                      # nie überlappen lassen
            placed.append((o, g, d))
            t = o + d
        pieces[key] = placed
        print(key, [(round(o, 1), round(d, 1)) for o, g, d in placed])

    # Pausen zwischen Aufnahme-Abschnitten (z. B. Fortsetzung Stunden später) auf 1 s verkürzen
    iv = sorted((o, o + d) for (w, k), v in pieces.items() for o, g, d in v if k == 'audio' or (w, 'audio') not in pieces)
    blocks = []
    for a, b in iv:
        if blocks and a <= blocks[-1][1] + 5:
            blocks[-1][1] = max(blocks[-1][1], b)
        else:
            blocks.append([a, b])
    pos, newstart = 0.0, []
    for a, b in blocks:
        newstart.append(pos); pos += (b - a) + 1.0
    def shift(o):
        for (a, b), ns in zip(blocks, newstart):
            if o <= b + 5:
                return max(0.0, o - a + ns)
        return o
    for key in pieces:
        pieces[key] = [(shift(o), g, d) for o, g, d in pieces[key]]
    if len(blocks) > 1:
        print('Abschnitte:', [(round(a), round(b)) for a, b in blocks], '→ Pausen auf 1 s verkürzt')

    # Gleiche Person mit mehreren Besuchs-Kennungen (Gast lädt neu) zu einer Stimme zusammenführen
    merged = defaultdict(list)
    for (w, k), v in pieces.items():
        merged[(label(w), k)].extend(v)
    pieces = {k: sorted(v, key=lambda x: x[0]) for k, v in merged.items()}
    speakers = sorted({w for (w, k) in pieces if k == 'audio'} | {w for (w, k) in pieces if k == 'video' and (w, 'audio') not in pieces})
    if not speakers:
        sys.exit('Keine Sprachspuren gefunden')
    total = max(o + d for v in pieces.values() for o, g, d in v)

    # --- Entrauschungsmodell (RNNoise)
    model = None
    try:
        urllib.request.urlretrieve(MODEL_URL, 'sh.rnnn'); model = 'sh.rnnn'
    except Exception as e:
        print('RNNoise-Modell nicht ladbar, nutze afftdn:', e)
    denoise = f'arnndn=m={model}:mix=0.85' if model else 'afftdn=nf=-28'

    # --- Je Stimme: platzieren, säubern, auf gleiche Länge bringen
    clean = []
    for w in speakers:
        src = pieces.get((w, 'audio')) or pieces[(w, 'video')]
        raw = f'raw_{slug(w)}.wav'
        args, chains = [], []
        for i, (o, g, d) in enumerate(src):
            args += ['-fflags', '+genpts', '-i', g]
            chains.append(f'[{i}:a]aresample=48000,aformat=channel_layouts=mono,adelay={int(o*1000)}:all=1[a{i}]')
        mix = ''.join(f'[a{i}]' for i in range(len(src)))
        fc = ';'.join(chains) + f';{mix}amix=inputs={len(src)}:normalize=0,apad,atrim=0:{total:.3f}[out]'
        run('ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', fc, '-map', '[out]', '-ar', '48000', raw)
        out = f'clean_{slug(w)}.wav'
        chain = (f'highpass=f=75,{denoise},dynaudnorm=f=250:g=15:m=20:p=0.9,'
                 'acompressor=threshold=-22dB:ratio=3:attack=8:release=150:makeup=2,'
                 'loudnorm=I=-19:TP=-2:LRA=8,aresample=48000')
        run('ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', chain, '-ar', '48000', '-ac', '1', out)
        clean.append((w, out))

    # --- Ergebnisse
    results = []
    for w, out in clean:
        fl = f'{session}__SPUR_{w}.flac'
        run('ffmpeg', '-v', 'error', '-y', '-i', out, '-af', f'apad,atrim=0:{total:.3f}', '-c:a', 'flac', fl)
        results.append((fl, 'audio/flac'))
    mp3 = f'{session}__FOLGE.mp3'
    ins = [x for _, o in clean for x in ('-i', o)]
    mixin = ''.join(f'[{i}:a]' for i in range(len(clean)))
    run('ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex',
        f'{mixin}amix=inputs={len(clean)}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]', '-map', '[a]',
        '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '192k',
        '-metadata', f'title={session}', '-metadata', 'artist=' + ' & '.join(w for w in speakers), mp3)
    results.insert(0, (mp3, 'audio/mpeg'))

    if VIDEO:
        cams = [w for w in speakers if (w, 'video') in pieces]
        if cams:
            n = len(cams)
            cw, ch = (1920, 1080) if n == 1 else (960, 540)
            args, fc = ['-f', 'lavfi', '-i', f'color=c=black:s=1920x1080:r=30:d={total:.3f}'], []
            idx = 1
            last = '[0:v]'
            for ci, w in enumerate(cams):
                x = 0 if n == 1 else (ci % 2) * 960
                y = 0 if n == 1 else (270 if n == 2 else (ci // 2) * 540)
                for o, g, d in pieces[(w, 'video')]:
                    args += ['-fflags', '+genpts', '-i', g]
                    fc.append(f'[{idx}:v]fps=30,scale={cw}:{ch}:force_original_aspect_ratio=decrease,pad={cw}:{ch}:(ow-iw)/2:(oh-ih)/2,setpts=PTS-STARTPTS+{o:.3f}/TB[v{idx}]')
                    nxt = f'[o{idx}]'
                    fc.append(f"{last}[v{idx}]overlay={x}:{y}:eof_action=pass:enable='between(t,{o:.3f},{o+d:.3f})'{nxt}")
                    last = nxt; idx += 1
            mp4 = f'{session}__FOLGE_video.mp4'
            run('ffmpeg', '-v', 'error', '-y', *args, '-i', mp3, '-filter_complex', ';'.join(fc),
                '-map', last, '-map', f'{idx}:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
                '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4)
            results.append((mp4, 'video/mp4'))

    if os.environ.get('DRY'):
        for path, _ in results: shutil.copy(path, os.environ['DRY']); print('DRY:', path, round(dur(path), 1), 's')
        return
    for path, mime in results:
        upload(path, path, mime)
    li = ''.join(f'<li>{p}</li>' for p, _ in results)
    if os.environ.get('MAIL', '1') in ('0', 'false', 'nein'):
        print('Fertig (ohne Mail).'); return
    post({'action': 'done', 'title': session,
          'html': f'Länge: {int(total//60)}:{int(total%60):02d} Min. · Stimmen: {", ".join(w for w in speakers)}<ul>{li}</ul>'
                  'Die FLAC-Spuren sind gesäubert und synchron – einfach zusammen in Audacity/Descript ziehen und weiterschneiden.'})
    print('Fertig.')
    shutil.rmtree(work, ignore_errors=True)


def dur_decoded(path, kind):
    """Länge eines MediaRecorder-Stücks (die Dateien haben oft keine Längenangabe)."""
    r = subprocess.run(['ffmpeg', '-fflags', '+genpts', '-i', path, '-map', '0:a:0?', '-f', 'null', '-'], capture_output=True, text=True)
    ts = re.findall(r'time=(\d+):(\d+):([\d.]+)', r.stderr)
    if ts:
        h, m, s = ts[-1]
        return int(h) * 3600 + int(m) * 60 + float(s)
    return dur(path)


if __name__ == '__main__':
    main()
