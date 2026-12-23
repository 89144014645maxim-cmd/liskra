"""raw/*.wav -> ../../voice/*.mp3 plus src/core/voiceClips.json (id -> seconds)."""
import json, os, subprocess, glob
import numpy as np, soundfile as sf

os.chdir(os.path.dirname(os.path.abspath(__file__)))
OUT = '../../voice'
os.makedirs(OUT, exist_ok=True)

def shift(semitones, sr=24000):
    k = 2 ** (semitones / 12)
    return f'asetrate={int(sr * k)},aresample={sr},atempo={1 / k:.4f}'

# Each character's place in the sound picture.
FX = {
    'yeti': shift(-2) + ',bass=g=3',
    'cap': shift(-0.5),
    'drake': shift(1),
    'imp': shift(3),
    'brute': shift(-2.5),
    'gloom': 'aecho=0.8:0.7:55|110:0.28|0.16,lowpass=f=7500',
    'zarya': 'aecho=0.8:0.6:70|150:0.24|0.14,treble=g=2',
    'announcer': 'acompressor=threshold=-18dB:ratio=3:attack=5:release=80,bass=g=2,treble=g=2,aecho=0.8:0.5:35:0.18',
    'narrator': 'bass=g=2',
}
# Target loudness of the speaking parts, dB RMS.
LEVEL = {'announcer': -15, 'narrator': -18, 'imp': -20, 'brute': -20}

def trim(w, sr):
    loud = np.flatnonzero(np.abs(w) > 0.012)
    if not len(loud):
        return w
    w = w[max(0, loud[0] - int(0.03 * sr)):loud[-1] + int(0.12 * sr)].copy()
    n = int(0.008 * sr)
    w[:n] *= np.linspace(0, 1, n)
    w[-n * 4:] *= np.linspace(1, 0, n * 4)
    return w

old = json.load(open('../../src/core/voiceClips.json'))
clips = {}
for line in json.load(open('lines.json')):
    src = f'raw/{line["id"]}.wav'
    if not os.path.exists(src):
        if line['id'] in old and os.path.exists(f'{OUT}/{line["id"]}.mp3'):
            clips[line['id']] = old[line['id']]
        continue
    who = line['who']
    chain = ','.join(filter(None, ['highpass=f=70', FX.get(who), 'apad=pad_dur=0.25' if who in ('gloom', 'zarya') else None]))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', chain, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_f32le', 'raw/fx.wav'], check=True)
    w, sr = sf.read('raw/fx.wav')
    w = trim(w, sr)
    # Loudness measured over the voiced 20 ms blocks only, so pauses do not raise the gain.
    blocks = w[:len(w) // 480 * 480].reshape(-1, 480)
    rms = np.sqrt((blocks ** 2).mean(1))
    speech = rms[rms > rms.max() * 0.15]
    gain = 10 ** (LEVEL.get(who, -17) / 20) / max(1e-4, np.sqrt((speech ** 2).mean()))
    w = np.tanh(w * gain * 1.05) * 0.93          # soft ceiling instead of clipping
    sf.write('raw/fx.wav', w, sr)
    out = f'{OUT}/{line["id"]}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'raw/fx.wav', '-c:a', 'libmp3lame', '-b:a', '48k', out], check=True)
    clips[line['id']] = round(len(w) / sr, 2)
if os.path.exists('raw/fx.wav'):
    os.remove('raw/fx.wav')
json.dump(clips, open('../../src/core/voiceClips.json', 'w'), separators=(',', ':'))
size = sum(os.path.getsize(p) for p in glob.glob(f'{OUT}/*.mp3'))
print(len(clips), 'clips', round(sum(clips.values())), 's', round(size / 1024 / 1024, 2), 'MB')
