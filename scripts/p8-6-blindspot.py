"""P8.6: which earlier pixels can reach a pixel through stacked masked 3x3 convolutions (the PixelCNN blind spot).

Run:  python3 scripts/p8-6-blindspot.py
One mask-A layer followed by five mask-B layers on a 13 x 13 grid; the pixel X is at row 6, column 6.
'#' can influence X, '.' is an earlier pixel (earlier in reading order) that cannot, blank is a later pixel.
Prints the columns 2 to 10, which is the picture of the lesson.
"""
import numpy as np

A = np.array([[1, 1, 1], [1, 0, 0], [0, 0, 0]])
B = np.array([[1, 1, 1], [1, 1, 0], [0, 0, 0]])


def dependency(n, mask):
    """M[o, i] = 1 if the output at pixel o reads input pixel i through one convolution with this mask."""
    M = np.zeros((n * n, n * n), int)
    for i in range(n):
        for j in range(n):
            for u in range(3):
                for v in range(3):
                    a, b = i + u - 1, j + v - 1
                    if mask[u, v] and 0 <= a < n and 0 <= b < n:
                        M[i * n + j, a * n + b] = 1
    return M


n, layers = 13, 6
M = dependency(n, A)
for _ in range(layers - 1):
    M = (dependency(n, B) @ M) > 0
reach = M[6 * n + 6].reshape(n, n)
for r in range(7):
    print(' '.join('X' if (r, c) == (6, 6) else '#' if reach[r, c] else ('.' if (r < 6 or c < 6) else ' ')
                   for c in range(2, n - 2)).rstrip())
