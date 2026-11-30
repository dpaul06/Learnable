"""P1.F3: gradient descent on a 2D bowl, f(x, y) = x² + 10y².

The bowl is 10 times steeper in y than in x. With learning rate 0.095 each step
multiplies y by 1 - 20*0.095 = -0.9 (it flips sign and shrinks slowly: zig-zag) and
x by 1 - 2*0.095 = 0.81 (it creeps toward 0). A larger rate would make the y
direction diverge (needs rate < 0.1), so the shallow x direction stays slow: the
problem that momentum (P1.F5) and Adam (P4.13) were invented to fix.

Render: scripts/render-animation.sh animations/scenes/gradient_descent_2d.py GradientDescent2D P1.F3-gd-2d
"""
from manim import *

# Site palette (dark theme values) so the loop matches the site in both themes.
BG = "#121317"
VALUE = "#5AA2FF"   # values / positions
GRAD = "#FF9A3C"    # gradients are always orange
GRID = "#41454F"

config.background_color = BG

LR = 0.095
STEPS = 20


def grad(x, y):
    return np.array([2 * x, 20 * y])


class GradientDescent2D(Scene):
    def construct(self):
        plane = NumberPlane(
            x_range=[-4.5, 4.5, 1], y_range=[-2.5, 2.5, 1], x_length=10.8, y_length=6,
            background_line_style={"stroke_color": GRID, "stroke_width": 1, "stroke_opacity": 0.6},
            axis_config={"stroke_color": GRID},
        )
        # Contours f(x, y) = c are ellipses with semi-axes sqrt(c) and sqrt(c/10)
        contours = VGroup(*[
            ParametricFunction(
                lambda t, c=c: plane.c2p(np.sqrt(c) * np.cos(t), np.sqrt(c / 10) * np.sin(t)),
                t_range=[0, TAU], color=WHITE, stroke_width=1.6, stroke_opacity=0.25 + 0.05 * i,
            )
            for i, c in enumerate([20, 12, 6, 2.5, 0.8, 0.2])
        ])
        minimum = Dot(plane.c2p(0, 0), color=WHITE, radius=0.05)

        # The gradient-descent path
        p = np.array([-3.5, 1.0])
        points = [p.copy()]
        for _ in range(STEPS):
            p = p - LR * grad(*p)
            points.append(p.copy())

        self.add(plane, contours, minimum)
        ball = Dot(plane.c2p(*points[0]), color=VALUE, radius=0.11)
        self.play(FadeIn(ball, scale=0.5), run_time=0.4)

        trail = VGroup()
        for i, (a, b) in enumerate(zip(points, points[1:])):
            fast = i >= 6  # the first steps are slow so the pattern is clear
            # Orange arrow: the downhill direction (−gradient), drawn short
            g = -grad(*a)
            g_dir = g / (np.linalg.norm(g) + 1e-9) * 0.9
            arrow = Arrow(plane.c2p(*a), plane.c2p(*(a + g_dir)), buff=0, color=GRAD,
                          stroke_width=5, max_tip_length_to_length_ratio=0.3)
            self.play(GrowArrow(arrow), run_time=0.12 if fast else 0.3)
            seg = Line(plane.c2p(*a), plane.c2p(*b), color=VALUE, stroke_width=3)
            ghost = Dot(plane.c2p(*a), color=VALUE, radius=0.06, fill_opacity=0.5)
            self.play(ball.animate.move_to(plane.c2p(*b)), Create(seg), FadeOut(arrow), FadeIn(ghost), run_time=0.2 if fast else 0.45)
            trail.add(seg, ghost)

        self.wait(0.8)
        self.play(FadeOut(trail), FadeOut(ball), run_time=0.6)
        self.wait(0.2)
