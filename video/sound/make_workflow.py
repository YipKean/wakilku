"""Render the thirty-second Ah Bakes film mix with macOS say and FFmpeg."""
import array
import math
from pathlib import Path
from subprocess import check_output, run
from tempfile import TemporaryDirectory
import wave

PUBLIC = Path(__file__).resolve().parents[1] / "public" / "workflow"
# Seconds, voice, rate, spoken words, end of shot.
LINES = [
    (0.13, "Samantha", 175, "I need twelve matcha cookies. Is fifty ringgit enough?", 3.9),
    (4.18, "Daniel", 164, "At Ah Bakes, the seller reviews the listing. One box of ten, twenty-eight ringgit. She approves it.", 10.75),
    (11.17, "Daniel", 164, "The same price goes into a campaign caption. She edits the wording, approves it, and exports the text.", 17.85),
    (18.19, "Samantha", 164, "In my assistant, I find the matcha cookies, select that box, and check my budget.", 23.85),
    (24.10, "Samantha", 180, "Two boxes. Twenty cookies. Fifty-six ringgit before delivery. Six ringgit over budget.", 29.85),
]
RATE = 24000
TAU = 2 * math.pi


def score(path):
    # Twelve bars at 96 BPM. A sparse electric-piano figure leaves room for speech.
    pcm = array.array("f", [0]) * (30 * RATE)
    chords = ((50, 57, 61, 66), (47, 54, 57, 62), (43, 50, 59, 66), (45, 52, 59, 61))
    def pluck(at, pitch, level, decay):
        start = round(at * RATE)
        freq = 440 * 2 ** ((pitch - 69) / 12)
        for i in range(min(int(decay * 6 * RATE), len(pcm) - start)):
            t = i / RATE
            env = min(1, t / .012) * math.exp(-t / decay)
            phase = TAU * freq * t
            pcm[start + i] += level * env * (math.sin(phase) + .24 * math.sin(2 * phase) + .13 * math.sin(3.01 * phase) * math.exp(-10 * t))
    for bar in range(12):
        at = bar * 2.5
        chord = chords[bar % 4] if bar != 11 else chords[0]
        pluck(at + .04, chord[0] - 12, .12, .42)
        for j, pitch in enumerate(chord[1:]):
            pluck(at + .08 + .045 * j, pitch, .036, .56)
        if bar != 11:
            pluck(at + 1.60, chord[-1] + (2 if bar % 2 == 0 else 0), .038, .29)
            pluck(at + 2.08, chord[-2], .024, .26)
        else:
            pluck(at + .61, 69, .035, .51)
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(array.array("h", [round(max(-1, min(1, x)) * 32767) for x in pcm]).tobytes())


def main():
    PUBLIC.mkdir(exist_ok=True)
    with TemporaryDirectory() as temp:
        root = Path(temp)
        music = root / "music.wav"
        score(music)
        inputs = ["-i", str(music)]
        effects = ["[0:a]volume=0.72,afade=t=out:st=29.32:d=0.68,aresample=48000[bed]"]
        for n, (start, voice, pace, line, end) in enumerate(LINES, 1):
            source = root / f"line-{n}.aiff"
            run(["say", "-v", voice, "-r", str(pace), "-o", str(source), line], check=True)
            duration = float(check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(source)]))
            tempo = max(1, duration / (end - start))
            if tempo > 1.25:
                raise ValueError(f"Line {n} too long ({duration}s)")
            print(f"Line {n} at {start:.2f}–{start + duration/tempo:.2f}s", flush=True)
            inputs.extend(["-i", str(source)])
            effects.append(f"[{n}:a]atempo={tempo:.5f},highpass=f=80,loudnorm=I=-17:TP=-3:LRA=8,aresample=48000,adelay={round(start*1000)}[v{n}]")
        lanes = "[bed]" + "".join(f"[v{n}]" for n in range(1, len(LINES)+1))
        effects.append(f"{lanes}amix=inputs=6:duration=first:normalize=0,alimiter=limit=0.83:level=0:latency=1,apad=whole_dur=30,atrim=duration=30[mix]")
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs, "-filter_complex", ";".join(effects), "-map", "[mix]", "-c:a", "pcm_s16le", "-ar", "48000", str(PUBLIC / "mix.wav")], check=True)


if __name__ == "__main__":
    main()
