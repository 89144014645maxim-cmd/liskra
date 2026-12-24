"""Records every line of lines.json with Qwen3-TTS (Apache 2.0) and checks each take with Whisper.

usage: python gen.py refs | lines        (resumable: finished takes in raw/ are kept)
"""
import json, os, re, sys, time, difflib, zlib
import numpy as np, torch, soundfile as sf
from cast import CAST, MOOD, REF, ANCHOR

os.chdir(os.path.dirname(os.path.abspath(__file__)))
torch.set_num_threads(4)
MODEL = 'Qwen/Qwen3-TTS-12Hz-1.7B-'

def load(kind):
    from qwen_tts import Qwen3TTSModel
    return Qwen3TTSModel.from_pretrained(MODEL + kind, device_map='cpu', dtype=torch.bfloat16, attn_implementation='sdpa')

_ears = None
def hear(path):
    global _ears
    if _ears is None:
        from faster_whisper import WhisperModel
        _ears = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8', cpu_threads=4)
    # Decoded here: faster-whisper's own file reader does not work with every PyAV version.
    w, sr = sf.read(path, dtype='float32')
    w = np.interp(np.arange(0, len(w), sr / 16000), np.arange(len(w)), w).astype(np.float32)
    segs, _ = _ears.transcribe(w, language='ru', beam_size=3, condition_on_previous_text=False)
    return ' '.join(s.text for s in segs)

def norm(s):
    return re.sub(r'[^а-я]+', '', s.lower().replace('ё', 'е'))

def score(text, path):
    """1.0 means the words came out right and the take has no long babble or dead air."""
    heard = hear(path)
    ratio = difflib.SequenceMatcher(None, norm(text), norm(heard)).ratio()
    w, sr = sf.read(path)
    loud = np.flatnonzero(np.abs(w) > 0.02)
    dur = (loud[-1] - loud[0]) / sr if len(loud) else 0
    limit = 1.6 + 0.13 * len(norm(text))
    if dur > limit or dur < 0.18:
        ratio *= 0.6
    return round(ratio, 3), heard.strip()

def refs():
    os.makedirs('refs', exist_ok=True)
    picks = json.load(open('refs/picks.json')) if os.path.exists('refs/picks.json') else {}
    new = {k: v for k, v in REF.items() if f'{k[0]}-{k[1]}' not in picks}
    if not new:
        return print('every character already has its voice')
    todo = set(new) | {(who, ANCHOR[who]) for who, _ in new}
    design = load('VoiceDesign')
    for (who, mood), text in ((k, REF[k]) for k in todo):
        for k in range(3):
            path = f'refs/{who}-{mood}-{k}.wav'
            if os.path.exists(path):
                continue
            torch.manual_seed(zlib.crc32(f'{who}{mood}{k}'.encode()))
            wav, sr = design.generate_voice_design(text=text, language='Russian', instruct=f'{CAST[who]} {MOOD[mood]}', max_new_tokens=220)
            sf.write(path, wav[0], sr)
            print('ref', path, round(len(wav[0]) / sr, 1), flush=True)
    del design
    # Keep, for each mood, the take that says the words right and sounds most like the same character.
    base = load('Base')
    emb, ok = {}, {}
    for (who, mood), text in ((k, REF[k]) for k in todo):
        for k in range(3):
            path = f'refs/{who}-{mood}-{k}.wav'
            item = base.create_voice_clone_prompt(ref_audio=path, ref_text=text)[0]
            v = item.ref_spk_embedding.float().flatten()
            emb[who, mood, k] = v / v.norm()
            ok[who, mood, k] = score(text, path)[0]
    anchors = {}
    for who, mood in todo:
        if mood == ANCHOR[who]:
            key = f'{who}-{mood}'
            if key not in picks:
                picks[key] = max(range(3), key=lambda k: (ok[who, mood, k], sum(float(emb[who, mood, k] @ emb[who, mood, j]) for j in range(3))))
            anchors[who] = emb[who, mood, picks[key]]
    for (who, mood) in new:
        if f'{who}-{mood}' not in picks:
            picks[f'{who}-{mood}'] = max(range(3), key=lambda k: float(emb[who, mood, k] @ anchors[who]) + (0 if ok[who, mood, k] > 0.9 else -1))
    for who, mood in todo:
        key, k = f'{who}-{mood}', picks[f'{who}-{mood}']
        print('pick', key, k, 'words', ok[who, mood, k], 'voice match', round(float(emb[who, mood, k] @ anchors[who]), 2))
    json.dump(picks, open('refs/picks.json', 'w'))

def spoken(text):
    """What is sent to the model: capitals shouted on screen become normal sentences."""
    if text.upper() == text:
        text = text.capitalize()
    return text if text[-1] in '.!?…»”' else text + '!'

def lines():
    os.makedirs('raw', exist_ok=True)
    picks = json.load(open('refs/picks.json'))
    todo = json.load(open('lines.json'))
    base = load('Base')
    prompts = {}
    report = json.load(open('report.json')) if os.path.exists('report.json') else {}
    for attempt in range(3):
        need = [l for l in todo if report.get(l['id'], {}).get('text') != l['text']
                or (report[l['id']]['score'] < 0.86 and os.path.exists(f'raw/{l["id"]}.wav'))
                or not (os.path.exists(f'raw/{l["id"]}.wav') or os.path.exists(f'../../voice/{l["id"]}.mp3'))]
        if not need:
            break
        print('pass', attempt, len(need), 'lines', flush=True)
        groups = {}
        for l in need:
            groups.setdefault((l['who'], l['mood']), []).append(l)
        for (who, mood), group in groups.items():
            if (who, mood) not in prompts:
                # A mood without a reference of its own borrows another of the same voice.
                src = mood if f'{who}-{mood}' in picks else next(m for w, m in REF if w == who and f'{w}-{m}' in picks)
                prompts[who, mood] = base.create_voice_clone_prompt(ref_audio=f'refs/{who}-{src}-{picks[f"{who}-{src}"]}.wav', ref_text=REF[who, src])
            group.sort(key=lambda l: len(l['text']))
            for i in range(0, len(group), 6):
                part = group[i:i + 6]
                t0 = time.time()
                torch.manual_seed(zlib.crc32((part[0]['id'] + str(attempt)).encode()))
                cap = int(12 * (3 + 0.11 * max(len(l['text']) for l in part)))
                wavs, sr = base.generate_voice_clone(text=[spoken(l['text']) for l in part], language=['Russian'] * len(part),
                                                     voice_clone_prompt=prompts[who, mood] * len(part), max_new_tokens=cap)
                for l, w in zip(part, wavs):
                    sf.write('raw/try.wav', w, sr)
                    s, heard = score(l['text'], 'raw/try.wav')
                    old = report.get(l['id'])
                    if not old or old['text'] != l['text'] or s > old['score']:
                        os.replace('raw/try.wav', f'raw/{l["id"]}.wav')
                        report[l['id']] = {'text': l['text'], 'score': s, 'heard': heard}
                json.dump(report, open('report.json', 'w'), ensure_ascii=False, indent=1)
                print(who, mood, len(part), 'in', round(time.time() - t0), 's', [report[l['id']]['score'] for l in part], flush=True)
    bad = [(i, r) for i, r in report.items() if r['score'] < 0.86]
    print('doubtful', len(bad))
    for i, r in bad:
        print(' ', i, r['score'], '|', r['text'], '| heard:', r['heard'])

{'refs': refs, 'lines': lines}[sys.argv[1]]()
