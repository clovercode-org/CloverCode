"""Generate original electro effects only; never replace user-supplied music.

Run with Python 3. Mono PCM WAVs use no recordings or third-party samples.
"""
from array import array
import json
import math
from pathlib import Path
import random
import sys
import wave

ROOT = Path(__file__).resolve().parents[1] / "src" / "assets" / "Sounds"
RATE = 22050
TAU = math.tau


def write(name, samples):
    peak = max(abs(value) for value in samples) or 1
    pcm = array("h", (round(value / peak * 0.87 * 32767) for value in samples))
    if sys.byteorder != "little":
        pcm.byteswap()
    path = ROOT / "electro" / f"{name}.wav"
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as output:
        output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        output.writeframes(pcm.tobytes())
    manifest = ROOT / "durations.json"
    durations = json.loads(manifest.read_text())
    durations[f"electro/{name}"] = round(len(samples) / RATE, 4)
    manifest.write_text(json.dumps(durations, indent=2) + "\n")
    print(f"electro/{name}: {len(samples) / RATE:.2f}s")


def effect(name, duration, start, end, seed, noise=0, pulses=1):
    rng = random.Random(seed)
    output = array("f")
    phase = 0
    for i in range(round(duration * RATE)):
        t = i / RATE
        u = t / duration
        hz = start * (end / start) ** u
        phase += hz / RATE
        value = math.sin(TAU * phase + 1.6 * math.sin(TAU * phase * 2) * (1 - u))
        value = value * (1 - noise) + rng.uniform(-1, 1) * noise
        envelope = min(1, t / .003) * (1 - u) ** 1.5
        if pulses > 1:
            envelope *= .35 + .65 * max(0, math.sin(u * pulses * math.pi))
        output.append(value * envelope)
    write(name, output)


def thrust():
    # Integer frequencies over two seconds make a periodic engine bed.
    # Random-phase harmonics add turbulent air without a discontinuous seam.
    rng = random.Random(2381)
    partials = [(rng.randint(35, 180) / 2, rng.random() * TAU, .017) for _ in range(24)]
    partials += [(rng.randint(700, 4200) / 2, rng.random() * TAU, .0035) for _ in range(20)]
    output = array("f")
    for i in range(RATE * 2):
        t = i / RATE
        # Keep enough midrange for laptop/phone speakers, rather than only sub-bass.
        rumble = .18 * math.sin(TAU * 86 * t) + .18 * math.sin(TAU * 134 * t)
        turbine = .22 * math.sin(TAU * 346 * t + .9 * math.sin(TAU * 6 * t))
        air = sum(gain * math.sin(TAU * hz * t + phase) for hz, phase, gain in partials)
        output.append((rumble + turbine + air) * (.83 + .17 * math.cos(TAU * 2 * t)))
    write("thrust", output)


if __name__ == "__main__":
    for args in [
        ("laser", .16, 1900, 100, 1, .03, 1),
        ("beam", .38, 1100, 55, 2, .1, 3),
        ("impact", .2, 230, 38, 3, .45, 1),
        ("explosion", .75, 115, 24, 4, .65, 1),
        ("pickup", .17, 760, 2200, 5, 0, 2),
        ("combo", .3, 520, 2600, 6, 0, 4),
        ("power-up", .58, 190, 1800, 7, .02, 5),
        ("warning", .55, 820, 540, 8, .03, 6),
        ("click", .065, 940, 460, 9, 0, 1),
        ("confirm", .23, 440, 1320, 10, 0, 3),
        ("back", .16, 720, 320, 11, 0, 2),
        ("error", .28, 190, 110, 12, .12, 4),
    ]:
        effect(*args)
    thrust()