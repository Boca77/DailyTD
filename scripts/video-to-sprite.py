"""Turn a generated walk/idle video (flat magenta background) into a sprite module.

Finds one loop of the animation, picks evenly spaced frames, shrinks them to game
size, reduces it to a small palette and writes a TypeScript module
that src/art/imported.ts turns into LitCanvas frames.

    python -I scripts/video-to-sprite.py art/raw/orc_walk.mp4 orc_walk --height 44 --frames 8

By default the palette is picked from the video itself, so the sprite keeps the colours
of the source art. Pass --ramps to snap to ramps from palette.ts instead.
scripts/make-sprites.sh holds the exact commands for every character.

Needs: opencv-python, numpy.
"""
import argparse
import colorsys
import re
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CHARS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def read_palette(ramps):
    src = (ROOT / "src/art/palette.ts").read_text(encoding="utf-8")
    colours = []
    for name in ramps:
        m = re.search(rf"^\s*{name}:\s*\[([^\]]*)\]", src, re.M)
        if not m:
            raise SystemExit(f"ramp '{name}' not found in palette.ts")
        colours += re.findall(r"#[0-9a-fA-F]{6}", m.group(1))
    eye = re.search(r"eye:\s*'(#[0-9a-fA-F]{6})'", src).group(1)
    return list(dict.fromkeys(colours + [eye])), eye


def lift(rgb, gamma, sat):
    """Brighten midtones and push saturation, so small sprites stand out from the grass."""
    v = (rgb.astype(np.float32) / 255) ** gamma
    grey = v.mean(-1, keepdims=True)
    return (np.clip(grey + (v - grey) * sat, 0, 1) * 255).astype(np.uint8)


def sharpen(rgb, amount):
    """Undo the softness of the area downscale, so pixels read as pixel art."""
    blur = cv2.GaussianBlur(rgb, (0, 0), 0.8).astype(np.float32)
    return np.clip(rgb + (rgb - blur) * amount, 0, 255).astype(np.uint8)


def adaptive_palette(pixels, k):
    """k representative colours of the sprite (k-means in Lab)."""
    lab = cv2.cvtColor(pixels[None], cv2.COLOR_RGB2LAB)[0].astype(np.float32)
    cv2.setRNGSeed(7)
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.5)
    _, _, centers = cv2.kmeans(lab, k, None, crit, 3, cv2.KMEANS_PP_CENTERS)
    rgb = cv2.cvtColor(centers[None].round().astype(np.uint8), cv2.COLOR_LAB2RGB)[0]
    return list(dict.fromkeys("#%02x%02x%02x" % tuple(int(v) for v in c) for c in rgb))


# Colours that stay lit at night, by (hue range in degrees, min saturation, min value)
GLOWS = {"cyan": (170, 205, 0.22, 0.88), "purple": (265, 310, 0.25, 0.85), "yellow": (38, 62, 0.6, 0.85), "none": None}


def glow_colours(palette, kind):
    rule = GLOWS[kind]
    out = []
    for h in palette if rule else []:
        hue, s, v = colorsys.rgb_to_hsv(*(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
        if rule[0] <= hue * 360 <= rule[1] and s >= rule[2] and v >= rule[3]:
            out.append(h)
    return out


KEY = "magenta"


def is_bg(img):
    """Background key: flat magenta by default, flat green for purple characters."""
    r, g, b = (img[..., i].astype(int) for i in range(3))
    if KEY == "green":
        return (g > 150) & (r < 120) & (b < 120)
    return (r > 170) & (b > 170) & (g < 110)


def fringe(r, g, b):
    """Edge pixels tinted by the key colour."""
    if KEY == "green":
        return (g - r > 45) & (g - b > 45)
    return (r - g > 45) & (b - g > 45)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("name", help="sprite id, e.g. orc_walk")
    ap.add_argument("--height", type=int, required=True, help="sprite height in px, feet to top")
    ap.add_argument("--frames", type=int, default=6)
    ap.add_argument("--ramps", help="snap to these ramps from palette.ts (comma-separated) instead of the video's own colours")
    ap.add_argument("--colours", type=int, default=44, help="palette size when --ramps is not given (max 61)")
    ap.add_argument("--glow", choices=list(GLOWS), default="none", help="which bright colours stay lit at night")
    ap.add_argument("--gamma", type=float, default=0.82, help="below 1 brightens midtones")
    ap.add_argument("--sat", type=float, default=1.12)
    ap.add_argument("--sharpen", type=float, default=0.7)
    ap.add_argument("--min-period", type=int, default=20, help="shortest loop to accept, in video frames")
    ap.add_argument("--key", choices=["magenta", "green"], default="magenta", help="flat background colour")
    ap.add_argument("--picks", help="exact video frame indices to use, e.g. 10,18,24,31 (skips loop detection)")
    ap.add_argument("--like", help="generated sprite to match (same scale, feet and centre), e.g. archer_idle; "
                                   "for a second animation made from the same still")
    ap.add_argument("--main-only", action="store_true",
                    help="drop loose pieces outside the character's box (e.g. a flying arrow)")
    a = ap.parse_args()
    global KEY
    KEY = a.key

    cap = cv2.VideoCapture(a.video)
    fps = cap.get(cv2.CAP_PROP_FPS)
    frames = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        frames.append(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
    n = len(frames)
    small = [cv2.resize(f, (160, 90), interpolation=cv2.INTER_AREA).astype(np.float32) for f in frames]
    diff = lambda i, j: float(np.abs(small[i] - small[j]).mean())

    # One loop: the lag at which the video best repeats itself, starting where the seam is smallest.
    period = min(range(a.min_period, n - 4), key=lambda lag: np.mean([diff(i, i + lag) for i in range(n - lag)]))
    start = min(range(n - period), key=lambda i: diff(i, i + period))
    picks = [start + round(k * period / a.frames) for k in range(a.frames)]
    if a.picks:
        picks = [int(p) for p in a.picks.split(",")]

    if a.main_only:
        # Paint over loose pieces that sit outside the character's own box, e.g. an arrow
        # already flying away (the game draws its own projectile). Thin bits inside the box,
        # like a bow string, stay.
        key_rgb = (255, 0, 255) if KEY == "magenta" else (0, 255, 0)
        for i in set(picks):
            fg = (~is_bg(frames[i])).astype(np.uint8)
            _, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
            bx, by, bw, bh, _ = stats[1 + int(np.argmax(stats[1:, 4]))]
            f = frames[i].copy()
            for k, (sx, sy, sw, sh, _) in enumerate(stats[1:], start=1):
                if sx >= bx + bw or sx + sw <= bx or sy >= by + bh or sy + sh <= by:
                    f[lab == k] = key_rgb
            frames[i] = f

    # Shared box over the picked frames keeps size and feet steady between frames.
    boxes = [cv2.boundingRect((~is_bg(frames[i])).astype(np.uint8)) for i in picks]
    x0 = min(b[0] for b in boxes); y0 = min(b[1] for b in boxes)
    x1 = max(b[0] + b[2] for b in boxes); y1 = max(b[1] + b[3] for b in boxes)
    scale = a.height / (y1 - y0)

    if a.like:
        # Same still, same locked camera: keep the other sprite's scale, feet line and
        # centre, and only grow the box (symmetrically) to fit wider or taller poses.
        meta = re.search(r"// box: (\d+),(\d+),(\d+),(\d+) scale: ([\d.]+)",
                         (ROOT / "src/art/generated" / f"{a.like}.ts").read_text(encoding="utf-8"))
        if not meta:
            raise SystemExit(f"{a.like}.ts has no box/scale line; regenerate it first")
        lx0, ly0, lx1, ly1 = (int(v) for v in meta.groups()[:4])
        scale = float(meta.group(5))
        cx = (lx0 + lx1) / 2
        half = max(cx - min(lx0, x0), max(lx1, x1) - cx)
        H_src, W_src = frames[0].shape[:2]
        x0, x1 = max(0, int(cx - half)), min(W_src, int(np.ceil(cx + half)))
        y0, y1 = min(ly0, y0), ly1           # feet stay on the same line; nothing below them

    ch = max(1, round((y1 - y0) * scale))
    cw = max(1, round((x1 - x0) * scale))
    pad = 2                      # room for the selective outline added in TS
    W, H = cw + pad * 2, ch + pad * 2
    cuts = []
    for i in picks:
        crop = frames[i][y0:y1, x0:x1]
        bg = is_bg(crop)
        # Average only the character's own pixels, so the key colour never bleeds into the edge.
        cover = cv2.resize((~bg).astype(np.float32), (cw, ch), interpolation=cv2.INTER_AREA)
        fg = cv2.resize(crop.astype(np.float32) * (~bg)[..., None], (cw, ch), interpolation=cv2.INTER_AREA)
        rgb = np.clip(fg / np.maximum(cover, 1e-3)[..., None], 0, 255).astype(np.uint8)
        alpha = cover >= 0.5
        r, g, b = (rgb[..., k].astype(int) for k in range(3))
        alpha &= ~fringe(r, g, b)
        rgb = lift(sharpen(rgb, a.sharpen), a.gamma, a.sat)
        cuts.append((rgb, alpha))

    if a.ramps:
        palette, eye = read_palette(a.ramps.split(","))
        glow = [eye]
    else:
        palette = adaptive_palette(np.concatenate([rgb[al] for rgb, al in cuts]), min(a.colours, len(CHARS) - 1))
        glow = glow_colours(palette, a.glow)
    pal = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in palette], np.uint8)
    pal_lab = cv2.cvtColor(pal[None], cv2.COLOR_RGB2LAB)[0].astype(np.float32)

    rows_out = []
    for rgb, alpha in cuts:
        lab = cv2.cvtColor(np.ascontiguousarray(rgb), cv2.COLOR_RGB2LAB).reshape(-1, 3).astype(np.float32)
        idx = np.argmin(((lab[:, None] - pal_lab[None]) ** 2).sum(-1), axis=1).reshape(ch, cw)

        # Despeckle: a lone pixel whose 4 neighbours all share another colour takes that colour.
        out = idx.copy()
        for y in range(1, ch - 1):
            for x in range(1, cw - 1):
                if not alpha[y, x]:
                    continue
                nb = [idx[y - 1, x], idx[y + 1, x], idx[y, x - 1], idx[y, x + 1]]
                if nb.count(nb[0]) == 4 and nb[0] != idx[y, x] and alpha[y - 1:y + 2, x - 1:x + 2].all():
                    out[y, x] = nb[0]

        grid = [["."] * W for _ in range(H)]
        for y in range(ch):
            for x in range(cw):
                if alpha[y, x]:
                    grid[y + pad][x + pad] = CHARS[out[y, x]]
        rows_out.append(["".join(row) for row in grid])

    frame_ms = round(period / fps * 1000 / a.frames)
    ts = [
        f"// Generated by scripts/video-to-sprite.py from {Path(a.video).as_posix()}. Do not edit by hand.",
        f"// {n} video frames at {fps:.0f} fps, loop of {period} frames from frame {start}, picked {picks}.",
        f"// box: {x0},{y0},{x1},{y1} scale: {scale:.6f}",
        "import type { IndexedSheet } from '../imported';",
        "",
        f"export const {a.name.upper()}: IndexedSheet = {{",
        f"  w: {W},",
        f"  h: {H},",
        f"  anchorY: {pad + ch - 1},",
        f"  videoFrameMs: {frame_ms},",
        "  glow: [" + ", ".join(f"'{c}'" for c in glow) + "],",
        "  palette: [" + ", ".join(f"'{c}'" for c in palette) + "],",
        "  frames: [",
    ]
    for rows in rows_out:
        ts.append("    [")
        ts += [f"      '{r}'," for r in rows]
        ts.append("    ],")
    ts += ["  ],", "};", ""]
    out_path = ROOT / "src/art/generated" / f"{a.name}.ts"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(ts), encoding="utf-8")
    print(f"loop {period} frames ({period / fps:.2f}s) from {start}, picks {picks}")
    print(f"{a.frames} frames of {W}x{H} (figure {cw}x{ch}) -> {out_path.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
