"""Independent implementation of the T1 tomato mesh, with a JSON stdin/stdout interface."""
from math import cos, floor, isfinite, pi, sin, tau
from struct import Struct
import json
import re
import sys

F32XYZ = Struct('<fff')
LEVELS = ('group', 'far', 'mid', 'near')
RESOLUTION = {'far': (16, 8, 0), 'mid': (32, 16, 3), 'near': (64, 48, 10)}


def select_level(pixels, previous):
    if previous not in (*LEVELS, 'none'):
        raise ValueError('unknown previous level')
    if type(pixels) not in (float, int) or not isfinite(pixels) or pixels < 0:
        raise ValueError('invalid projected diameter')
    if pixels == 0:
        return 'none'
    level = 0 if previous == 'none' else LEVELS.index(previous)
    while level < 3 and pixels >= (4, 64, 256)[level]:
        level += 1
    while level > 0 and pixels < (3, 48, 192)[level - 1]:
        level -= 1
    return LEVELS[level]


def generate(*, variant, pixels, seed=20261224, cell=(0, 0), id='left', previous='none'):
    if type(seed) is not int or not 0 <= seed < 2**32:
        raise ValueError('bad seed')
    if len(cell) != 2 or not all(type(x) is int and -(2**31) <= x < 2**31 for x in cell):
        raise ValueError('bad cell')
    if not re.fullmatch(r'[a-zA-Z0-9_-]{1,32}', id):
        raise ValueError('bad id')
    if variant not in ('A', 'B'):
        raise ValueError('bad variant')

    level = select_level(pixels, previous)
    vertices, faces = [], []
    result = dict(level=level, vertices=vertices, faces=faces)
    if level not in RESOLUTION:
        return result
    M, N, J = RESOLUTION[level]

    key = f'PTSG/0.1|T1|{seed}|{cell[0]}|{cell[1]}|{id}|'

    def draw(name):
        value = 2166136261
        for byte in (key + name).encode('ascii'):
            value = ((value ^ byte) * 16777619) & 0xffffffff
        return value / 2**32

    height = 0.94 + 0.12 * draw('height')
    breadth = 0.95 + 0.08 * draw('breadth')
    shoulder = 0.10 * (draw('shoulder') - 0.5)
    lean = 0.08 * (draw('lean') - 0.5)
    depth = 0 if variant == 'A' else 0.045
    n = 5 + floor(2 * draw('count'))
    phase = tau * draw('phase')

    def surface(theta, phi):
        t = cos(theta)
        r = sin(theta) * (1 + shoulder * t)
        weight = max(0, 1 - (1 - t) * (1 + 0.22 * cos(2 * phi)) / 0.09)
        return (lean * t + r * cos(phi),
                height * t - depth * weight**3,
                breadth * r * sin(phi))

    def add(point):
        index = len(vertices)
        vertices.append(list(F32XYZ.unpack(F32XYZ.pack(*point))))
        return index

    def stitch(upper, lower):
        for a, b, c, d in zip(upper, upper[1:], lower, lower[1:]):
            for triple in ((a, b, c), (b, d, c)):
                if len(set(triple)) == 3:
                    faces.append(list(triple))

    north = add((lean, height - depth, 0))
    last = [north] * (M + 1)
    for i in range(1, N):
        current = [add(surface(pi * i / N, tau * k / M)) for k in range(M)]
        current.append(current[0])
        stitch(last, current)
        last = current
    stitch(last, [add((-lean, -height, 0))] * (M + 1))

    if J:
        for j in range(n):
            azimuth = phase + tau * j / n
            length = 0.94 if j == 0 else 0.48 + 0.24 * draw(f'sepal/{j}/length')
            curl = 0.33 if j == 0 else 0.05 + 0.14 * draw(f'sepal/{j}/curl')
            sweep = 0.50 * (draw(f'sepal/{j}/sweep') - 0.5)

            def sepal(u, v):
                phi = azimuth + sweep * u**2 + 0.36 * v * (1 - u)
                x, y, z = surface(length * u, phi)
                elevation = curl * u**3 + (0.04 + 0.08 * (1 - v**2)) * u * (1 - u)
                return x, y + elevation, z

            last = [north] * 3
            for i in range(1, J):
                current = [add(sepal(i / J, v)) for v in (-1, 0, 1)]
                stitch(last, current)
                last = current
            stitch(last, [add(sepal(1, 0))] * 3)
    return result


if __name__ == '__main__':
    request = json.load(sys.stdin)
    output = [generate(**item) for item in request] if isinstance(request, list) else generate(**request)
    json.dump(output, sys.stdout, allow_nan=False, separators=(',', ':'))
    print()
