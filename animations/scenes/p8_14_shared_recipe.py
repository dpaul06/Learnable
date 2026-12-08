"""P8.14: one recipe for video, audio and 3D.

Three short acts on the same four-box skeleton (data -> compact code -> generate or fit -> decode or render):
  video: a stack of frames (a time axis added to an image), a small grid of latent tokens, tokens refined, frames again
  audio: a waveform, a grid of codec tokens (rows = residual quantiser levels), tokens predicted left to right, a waveform
  3D:    a few photos, a handful of Gaussians, a ray blending the Gaussians front to back, a new view
The 3D act shows reconstruction from photos (not text-to-3D generation); the caption says so.

Render: scripts/render-animation.sh animations/scenes/p8_14_shared_recipe.py SharedRecipe P8.14-shared-recipe
"""
from manim import *
import numpy as np

BG = "#121317"
VALUE = "#5AA2FF"
SECOND = "#F06FAE"
GOOD = "#4CC584"
NEUTRAL = "#8D929D"
TEXT = "#E8EAF0"

config.background_color = BG

XS = [-4.8, -1.6, 1.6, 4.8]
Y = 0.2


def box(x, color=NEUTRAL):
    return RoundedRectangle(corner_radius=0.15, width=2.7, height=2.3, stroke_color=color, stroke_width=2).move_to([x, Y, 0])


def label(text, x, size=22):
    return Text(text, font_size=size, color=TEXT).move_to([x, Y - 1.6, 0])


def title(text):
    return Text(text, font_size=34, color=TEXT, weight=BOLD).to_edge(UP, buff=0.45)


def grid(n_cols, n_rows, size, gap, center, color, opacity=0.9):
    sq = VGroup(*[
        Square(side_length=size, stroke_width=0, fill_color=color, fill_opacity=opacity)
        .move_to([(c - (n_cols - 1) / 2) * (size + gap), (r - (n_rows - 1) / 2) * (size + gap), 0])
        for r in range(n_rows) for c in range(n_cols)
    ])
    return sq.move_to(center)


def frames_stack(x, color, n=4):
    g = VGroup()
    for i in range(n):
        g.add(Square(side_length=1.2, stroke_color=color, stroke_width=3, fill_color=color, fill_opacity=0.22 + 0.1 * i)
              .move_to([x - 0.45 + 0.3 * i, Y - 0.4 + 0.25 * i, 0]))
    return g


def wave(x, color):
    f = lambda t: 0.45 * np.sin(5 * t) * np.cos(1.3 * t) + 0.2 * np.sin(17 * t)
    return ParametricFunction(lambda t: np.array([x + t * 1.1, Y + f(t * 1.3), 0]), t_range=[-1, 1, 0.01],
                              color=color, stroke_width=3)


def arrow(x0, x1):
    return Arrow([x0, Y, 0], [x1, Y, 0], buff=0.05, stroke_width=3, color=NEUTRAL, max_tip_length_to_length_ratio=0.35)


class SharedRecipe(Scene):
    def construct(self):
        arrows = VGroup(arrow(-3.35, -3.05), arrow(-0.15, 0.15), arrow(3.05, 3.35))  # replaced below
        arrows = VGroup(arrow(XS[0] + 1.4, XS[1] - 1.4), arrow(XS[1] + 1.4, XS[2] - 1.4), arrow(XS[2] + 1.4, XS[3] - 1.4))
        boxes = VGroup(*[box(x) for x in XS])

        # ---------- act 1: video ----------
        t1 = title("Video: an image with a time axis")
        labs = VGroup(label("T frames", XS[0]), label("latent tokens", XS[1]), label("denoise", XS[2]), label("decode", XS[3]))
        self.play(FadeIn(t1), Create(boxes), Create(arrows), FadeIn(labs), run_time=1.5)

        img = Square(side_length=1.2, stroke_color=VALUE, stroke_width=3, fill_color=VALUE, fill_opacity=0.3).move_to([XS[0], Y, 0])
        self.play(FadeIn(img), run_time=0.6)
        stack = frames_stack(XS[0], VALUE)
        self.play(Transform(img, stack), run_time=1.2)
        tok = grid(4, 4, 0.36, 0.08, [XS[1], Y, 0], VALUE)
        self.play(FadeIn(tok, lag_ratio=0.03), run_time=1.2)
        rng = np.random.default_rng(1)
        noise = grid(4, 4, 0.36, 0.08, [XS[2], Y, 0], NEUTRAL)
        self.play(FadeIn(noise), run_time=0.5)
        for _ in range(3):
            self.play(*[sq.animate.set_fill(color=interpolate_color(ManimColor(NEUTRAL), ManimColor(SECOND), float(rng.random())), opacity=0.9) for sq in noise], run_time=0.7)
        self.play(*[sq.animate.set_fill(color=VALUE, opacity=0.9) for sq in noise], run_time=0.6)
        out = frames_stack(XS[3], GOOD)
        self.play(FadeIn(out), run_time=0.8)
        self.wait(0.6)

        # ---------- act 2: audio ----------
        t2 = title("Audio: samples become codec tokens")
        self.play(*[FadeOut(m) for m in (img, tok, noise, out)], Transform(t1, t2),
                  Transform(labs[0], label("waveform", XS[0])), Transform(labs[1], label("codec tokens", XS[1])),
                  Transform(labs[2], label("next token", XS[2])), Transform(labs[3], label("decode", XS[3])), run_time=1.0)
        w1 = wave(XS[0], VALUE)
        self.play(Create(w1), run_time=1.2)
        rv = grid(6, 4, 0.3, 0.06, [XS[1], Y, 0], VALUE)
        self.play(FadeIn(rv, lag_ratio=0.02), run_time=1.2)
        pred = grid(6, 4, 0.3, 0.06, [XS[2], Y, 0], NEUTRAL, 0.5)
        self.play(FadeIn(pred), run_time=0.4)
        # left to right: a column at a time turns pink then green (the 4 rows of one time step come out together)
        for c in range(6):
            col = VGroup(*[pred[r * 6 + c] for r in range(4)])
            self.play(col.animate.set_fill(color=SECOND, opacity=0.95), run_time=0.45)
        w2 = wave(XS[3], GOOD)
        self.play(Create(w2), run_time=1.0)
        self.wait(0.5)

        # ---------- act 3: 3D ----------
        t3 = title("3D: from photos to a scene you can render")
        self.play(*[FadeOut(m) for m in (w1, rv, pred, w2)], Transform(t1, t3),
                  Transform(labs[0], label("photos", XS[0])), Transform(labs[1], label("3D Gaussians", XS[1])),
                  Transform(labs[2], label("ray, front to back", XS[2], 20)), Transform(labs[3], label("new view", XS[3])), run_time=1.0)
        photos = VGroup(*[
            Rectangle(width=0.9, height=0.65, stroke_color=VALUE, stroke_width=2, fill_color=VALUE, fill_opacity=0.25)
            .rotate(a).move_to([XS[0] - 0.5 + 0.5 * i, Y + 0.45 - 0.45 * i, 0])
            for i, a in enumerate([0.25, 0.0, -0.25])
        ])
        self.play(FadeIn(photos, lag_ratio=0.3), run_time=1.0)
        cols = [SECOND, GOOD, VALUE, SECOND]
        pos = [(-0.5, 0.5), (0.4, 0.2), (-0.3, -0.35), (0.5, -0.5)]
        gs = VGroup(*[
            Ellipse(width=0.9 - 0.1 * i, height=0.45 + 0.1 * i, fill_color=cols[i], fill_opacity=0.5, stroke_width=1.5, stroke_color=cols[i])
            .rotate(0.6 * i - 0.5).move_to([XS[1] + p[0], Y + p[1], 0])
            for i, p in enumerate(pos)
        ])
        self.play(FadeIn(gs, lag_ratio=0.25), run_time=1.2)
        # ray through four translucent blobs, front to back
        blobs = VGroup(*[
            Ellipse(width=0.55, height=0.8, fill_color=cols[i], fill_opacity=0.45, stroke_width=1.5, stroke_color=cols[i])
            .move_to([XS[2] - 0.75 + 0.5 * i, Y, 0]) for i in range(4)
        ])
        ray = Arrow([XS[2] - 1.25, Y, 0], [XS[2] + 1.25, Y, 0], buff=0, stroke_width=3, color=TEXT, max_tip_length_to_length_ratio=0.12)
        self.play(FadeIn(blobs), Create(ray), run_time=1.0)
        # the pixel colour builds up as a running blend
        pix = Square(side_length=1.3, stroke_color=TEXT, stroke_width=2, fill_color=BG, fill_opacity=1).move_to([XS[3], Y, 0])
        self.play(FadeIn(pix), run_time=0.3)
        T, acc = 1.0, np.zeros(3)
        alphas = [0.2, 0.45, 0.6, 0.7]
        for i in range(4):
            c = np.array(ManimColor(cols[i]).to_rgb())
            acc = acc + T * alphas[i] * c
            T *= 1 - alphas[i]
            self.play(blobs[i].animate.set_fill(opacity=0.85), pix.animate.set_fill(color=rgb_to_color(np.clip(acc, 0, 1)), opacity=1), run_time=0.7)
        cap = Text("Fitting a scene to photos is reconstruction, not text-to-3D generation.", font_size=22, color=NEUTRAL).to_edge(DOWN, buff=0.45)
        self.play(FadeIn(cap), run_time=0.6)
        self.wait(1.2)

        # ---------- outro ----------
        end = Text("compress  →  generate or fit  →  decode or render", font_size=30, color=TEXT)
        self.play(*[FadeOut(m) for m in self.mobjects], run_time=0.6)
        self.play(FadeIn(end), run_time=0.8)
        self.wait(1.5)
