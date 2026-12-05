"""Rebuild the original 22-second phone-film mix with Python's standard library."""
from array import array
from math import cos, exp, pi, sin, tanh
from pathlib import Path
from random import Random
import sys
import wave

RATE = 32000
LENGTH = 22
TAU = 2 * pi
rng = Random(20261205)
mix = array('f', [0.0]) * (RATE * LENGTH)


def layer(start, length, level, sample, attack=.004):
    first = round(start * RATE)
    for i in range(min(round(length * RATE), len(mix) - first)):
        t = i / RATE
        edge = min(1, t / attack, max(0, (length - t) / .012))
        mix[first + i] += level * edge * sample(t)


def note(start, midi, level=.16, decay=.23):
    hz = 440 * 2 ** ((midi - 69) / 12)
    # A muted felt mallet with a short, slightly detuned upper register.
    layer(start, decay * 6, level, lambda t: exp(-t / decay) * (
        sin(TAU * hz * t) + .34 * exp(-14*t) * sin(TAU * hz * 3.01 * t)
        + .16 * exp(-19*t) * sin(TAU * hz * 4.98 * t)))


def kick(start, level):
    layer(start, .27, level, lambda t: exp(-17*t) * sin(TAU*(58*t + 1.9*(1-exp(-30*t)))))


def rub(start, length, level, movement=10):
    # Differences of noise samples suggest close-miked paper and tape.
    prev = .0
    def sample(t):
        nonlocal prev
        noise = rng.uniform(-1, 1)
        band = noise - prev
        prev = .7 * prev + .3 * noise
        return band * (.2 + .8 * sin(pi*t/length)**2) * (.6 + .4*cos(TAU*movement*t))
    layer(start, length, level, sample)


def tick(start, level=.10):
    layer(start, .05, level, lambda t: exp(-100*t) * (
        .65*sin(TAU*810*t) + .2*sin(TAU*2238*t) + .3*rng.uniform(-1, 1)), attack=.001)


def tap_pair(start, root, level):
    note(start, root, level, .13)
    note(start+.09, root+5, level*.65, .19)


# Two short motor pulses against the table, then the customer's first message.
for start in (.30, .54):
    layer(start, .15, .38, lambda t: sin(pi*t/.15)**.7 * (
        sin(TAU*122*t) + .28*sin(TAU*244*t) + .15*sin(TAU*362*t)), attack=.012)
tap_pair(1.70, 74, .26)

# An economical 120 BPM groove leaves gaps for messages and seller decisions.
roots = [50, 48, 46, 48, 50, 53, 46, 48]
for beat in range(32):
    at = 1.9 + beat * .5
    quiet = .42 if 6.2 <= at < 8.8 else 1.0
    root = roots[beat//4]
    pos = beat % 4
    if pos in (0, 2):
        kick(at, .35*quiet)
        note(at+.012, root-12, .31*quiet, .13 if pos else .21)
    if pos in (1, 3):
        tick(at, .14*quiet)
        rub(at+.004, .075, .12*quiet, 18)
    if not (6.2 < at < 8.8):
        tick(at+.255, .075 if pos % 2 else .10)
        if pos in (0, 3):
            note(at+.252, root+12+(7 if pos else 0), .115, .15)

# One cue per story action. A soft gap makes the later absence of a buzz audible.
tap_pair(4.30, 67, .26)
tick(6.30, .21)
tick(8.52, .14)
rub(9.19, .20, .19, 6)
kick(9.40, .49)
tick(9.40, .45)
tap_pair(11.40, 74, .32)
tap_pair(13.20, 69, .28)
for delay, midi in ((0, 74), (.095, 77), (.215, 81)):
    note(15.40+delay, midi, .22, .22)
# Quiet section: fold, tape peel, press, one low settling thud.
for at, dur, lev in ((17.55,.18,.19), (17.83,.26,.21), (18.42,.32,.18), (18.89,.07,.14)):
    rub(at, dur, lev, 12)
kick(19.02, .18)
# End signature: weight at the cut, then a descending open D-minor voicing.
kick(19.70, .49)
for offset, midi, level in ((0,38,.29),(.035,69,.22),(.14,65,.21),(.25,62,.24)):
    note(19.70+offset, midi, level, .46)

peak = max(abs(v) for v in mix)
pcm = array('h', (round(32767 * .86 * tanh(v*1.8) / tanh(peak*1.8)) for v in mix))
if sys.byteorder != 'little':
    pcm.byteswap()
path = Path(__file__).resolve().parents[1] / 'public' / 'phone-score.wav'
path.parent.mkdir(exist_ok=True)
with wave.open(str(path), 'wb') as output:
    output.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
    output.writeframes(pcm.tobytes())
