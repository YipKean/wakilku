"""Mix original synchronized bakery foley under the recorded order-demo narration."""
from array import array
from math import cos, exp, pi, sin, sqrt
from pathlib import Path
from random import Random
import wave

SOUNDS = Path(__file__).resolve().parents[1] / "public" / "order-demo"
RATE = 48000
SAMPLES = RATE * 30
TAU = 2 * pi


def main():
    with wave.open(str(SOUNDS / "mix.wav"), "rb") as source:
        if (source.getnchannels(), source.getsampwidth(), source.getframerate(), source.getnframes()) != (1, 2, RATE, SAMPLES):
            raise ValueError("Expected the original mono 48 kHz, 30-second PCM mix.")
        voice = array("h", source.readframes(SAMPLES))
    left = array("f", [0]) * SAMPLES
    right = array("f", [0]) * SAMPLES
    rng = Random(437820)

    def add(at, duration, level, pan, synth):
        start = round(at * RATE)
        gain_l = level * sqrt((1 - pan) / 2)
        gain_r = level * sqrt((1 + pan) / 2)
        for i in range(min(round(duration * RATE), SAMPLES-start)):
            t = i / RATE
            tail = max(0, min(1, (duration-t) / .015))
            dry = synth(t) * tail
            left[start+i] += gain_l * dry
            right[start+i] += gain_r * dry
            if start+i+1320 < SAMPLES:
                left[start+i+1320] += .067 * gain_r * dry
                right[start+i+1320] += .067 * gain_l * dry

    def knock(at, freq, level, pan, decay=.045):
        def tone(t):
            phase = TAU * freq * (t + .0035 * (1-exp(-75*t)))
            return min(1,t/.0016) * exp(-t/decay) * (
                .72*sin(phase) + .24*sin(2.24*phase) + .18*sin(3.73*phase)*exp(-75*t) + .38*rng.uniform(-1,1)*exp(-210*t))
        add(at, min(.42, decay*7), level, pan, tone)

    def rustle(at, duration, level, pan, grain=28, smooth=.17):
        # A changing band of noise gives each fold a short papery attack.
        lo = mid = 0.
        def noise(t):
            nonlocal lo, mid
            n = rng.uniform(-1,1)
            lo += .028 * (n-lo)
            mid += smooth*(n-mid)
            return (mid-lo)*3.1*sin(pi*t/duration)**.85*(.32+.68*(.5+.5*sin(TAU*grain*t+.42*sin(57*t)))**2)
        add(at, duration, level, pan, noise)

    def chime(at, pitch, level, pan, decay):
        freq = 440 * 2**((pitch-69)/12)
        def ring(t):
            phase = TAU*freq*t
            return min(1,t/.009)*exp(-t/decay)*(.82*sin(phase)+.19*sin(2*phase)+.13*sin(3.0*phase)*exp(-20*t))
        add(at, min(1.8,decay*6), level, pan, ring)

    # Cookies landing in the lined carton. Three different thuds, one ricochet.
    for at, hz, gain, pan in [(.30,420,.14,-.33),(.66,340,.12,-.18),(1.04,380,.14,.12),(1.18,585,.05,.18)]:
        knock(at,hz,gain,pan)
    rustle(.32,.20,.038,-.25)
    rustle(.98,.29,.042,.08)
    for at,duration in [(2.08,.18),(2.35,.13)]:
        def buzz(t):
            return min(1,t/.022)*(.72*sin(TAU*142*t)+.21*sin(TAU*284*t))*(.72+.28*sin(TAU*38*t))
        add(at,duration,.094,.40,buzz)

    # Paper awning, shop placard and graphite scratching the price.
    rustle(4.59,.42,.105,-.42,15,.15)
    knock(4.98,215,.11,-.18,.069)
    rustle(5.09,.31,.067,.38,31,.19)
    knock(5.45,540,.083,.32,.033)
    for at,d in [(7.32,.097),(7.46,.071),(7.57,.15),(7.78,.087)]:
        rustle(at,d,.079,.27,65,.27)
    knock(7.94,770,.047,.27,.028)

    def keys(start,pan):
        for i,offset in enumerate([0,.065,.15,.23,.35,.415,.535]):
            knock(start+offset,630+75*(i%3),(.054 if i%3 else .071),pan+.04*(i%2),.023)

    keys(9.94,.21)
    knock(12.99,280,.105,.22,.045)
    chime(13.20,69,.084,.27,.18)
    chime(13.33,73,.095,.1,.25)
    rustle(14.39,.27,.079,-.17,9,.11)
    rustle(16.92,.25,.096,-.28,24,.16)
    knock(17.15,195,.125,-.13,.061)
    knock(18.20,445,.105,.24,.039)

    # Thermal head steps the roll with a short motor rise, then the tear bar.
    def feed(t):
        drift = 1-exp(-t*22)
        phase = TAU*(164*t - 1.8*(1-exp(-t*15)))
        tick = (.5+.5*cos(TAU*41*t))**5
        return drift*(.32*sin(phase)+.10*sin(phase*2)+.20*tick+rng.uniform(-.65,.65)*tick)
    add(18.72,.86,.099,.20,feed)
    rustle(19.07,.54,.058,.20,42,.19)
    rustle(19.85,.15,.096,.20,26,.27)
    rustle(21.49,.30,.083,-.11,11,.12)

    keys(22.13,.32)
    chime(25.06,69,.093,.24,.23)
    chime(25.20,74,.106,-.1,.32)
    rustle(27.10,.19,.065,-.08,29,.19)
    knock(27.28,137,.167,-.04,.077)
    knock(27.33,486,.045,.09,.035)
    chime(29.23,62,.052,-.17,.22)
    chime(29.34,69,.043,.23,.20)

    master = array("h")
    for i, sample in enumerate(voice):
        # Constant-power centre keeps the narration's original perceived loudness.
        center = sample*.70710678/32768
        for effect in (left[i],right[i]):
            v = center + effect
            if abs(v) > .92:
                raise ValueError(f"Unexpected peak at {i/RATE:.4f}s.")
            master.append(round(32767*v))
    with wave.open(str(SOUNDS / "motion-mix.wav"), "wb") as output:
        output.setparams((2,2,RATE,0,"NONE","not compressed"))
        output.writeframes(master.tobytes())


if __name__ == "__main__":
    main()
