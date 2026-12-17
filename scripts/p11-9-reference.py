"""P11.9 reference numbers (NumPy, SciPy). Writes tests/data/P11.9-reference.json and prints the numbers quoted in
the lesson. Run from the repository root: python3 scripts/p11-9-reference.py
The vector field is hand-set (no training): a time-dependent swirl towards the unit circle."""
import json
import numpy as np
from scipy.integrate import solve_ivp

K, W0, W1 = 1.0, 1.0, 1.0          # radial pull, rotation rate omega(t) = W0 + W1 t
GRID = [-1.2, -0.4, 0.4, 1.2]
START = np.array([[a, b] for b in GRID for a in GRID])   # 16 points, row by row
NS = [1, 2, 4, 8, 32]


def f(h, t):
    x, y = h
    r2 = x * x + y * y
    w = W0 + W1 * t
    return np.array([-w * y + K * x * (1 - r2), w * x + K * y * (1 - r2)])


def euler(h, n, T=1.0):
    d, t, out = T / n, 0.0, [np.array(h, float)]
    for _ in range(n):
        h = h + d * f(h, t)
        t += d
        out.append(h)
    return np.array(out)


def rk4(h, n, T=1.0):
    d, t, out = T / n, 0.0, [np.array(h, float)]
    for _ in range(n):
        k1 = f(h, t); k2 = f(h + d / 2 * k1, t + d / 2); k3 = f(h + d / 2 * k2, t + d / 2); k4 = f(h + d * k3, t + d)
        h = h + d / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
        t += d
        out.append(h)
    return np.array(out)


REF_STEPS = 512        # the widget reference solve (RK4); 4000 steps agree to better than 1e-9
ode_end = np.array([rk4(p, 4000)[-1] for p in START])
ode_end512 = np.array([rk4(p, REF_STEPS)[-1] for p in START])
out = {"start": START.tolist(), "ode_end": ode_end.tolist(), "ode_end_512_maxdiff": float(np.abs(ode_end - ode_end512).max())}

res = {}
for n in NS:
    e_end = np.array([euler(p, n)[-1] for p in START])
    r_end = np.array([rk4(p, n)[-1] for p in START])
    de = np.linalg.norm(e_end - ode_end, axis=1)
    dr = np.linalg.norm(r_end - ode_end, axis=1)
    res[n] = {"euler_mean": float(de.mean()), "euler_max": float(de.max()), "euler_per_point": de.tolist(),
              "euler_end": e_end.tolist(),
              "rk4_mean": float(dr.mean()), "rk4_max": float(dr.max()), "rk4_end": r_end.tolist(),
              "euler_extent": float(max(np.abs(euler(p, n)).max() for p in START))}
    print(f"n={n:2d}  Euler mean {de.mean():.4f} max {de.max():.4f} extent {res[n]['euler_extent']:.3f} | RK4 mean {dr.mean():.5f} max {dr.max():.5f}")
out["flow"] = {str(n): v for n, v in res.items()}
print("point 5 (index 5):", START[5], "ODE end", ode_end[5].round(4))
for n in NS:
    print("  n", n, "Euler end", np.array(res[n]["euler_end"])[5].round(4), "dist", round(res[n]["euler_per_point"][5], 4))
print("max field |f| at t=0 on the grid:", max(np.linalg.norm(f(p, 0)) for p in START).round(3))

# ---- Euler on h' = h, h(0)=1, T=1
print("\nh'=h:")
ex = {}
for n in [1, 2, 4, 8, 16, 100, 1000]:
    e = (1 + 1 / n) ** n
    ex[n] = {"euler": e, "err": np.e - e}
    print(f"  n={n:4d} Euler {e:.4f} error {np.e - e:.4f}  error*n {n * (np.e - e):.4f}")
for n in [1, 2, 4, 8]:
    h = 1.0
    d = 1 / n
    for _ in range(n):
        k1 = h; k2 = h + d / 2 * k1; k3 = h + d / 2 * k2; k4 = h + d * k3
        h = h + d / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
    ex[n]["rk4"] = h
    ex[n]["rk4_err"] = np.e - h
    print(f"  n={n} RK4 {h:.5f} error {np.e - h:.2e}")
out["exp"] = {str(k): v for k, v in ex.items()}
print("  e =", np.e)
print("  error ratios Euler:", [round((np.e - (1 + 1 / n) ** n) / (np.e - (1 + 1 / (2 * n)) ** (2 * n)), 3) for n in [1, 2, 4, 8]])
print("  RK4 error ratios:", [round(ex[n]['rk4_err'] / ex[2 * n]['rk4_err'], 2) for n in [1, 2, 4]])

# ---- one-dimensional non-crossing
print("\n1-D field f(h) = -a h, x=1 (T=1): ODE e^-a ; Euler (1-a/n)^n")
cross = {}
for a in [1, 2, 3, 4]:
    row = {"ode": float(np.exp(-a))}
    for n in [1, 2, 3, 4, 8, 32]:
        row[str(n)] = float((1 - a / n) ** n)
    cross[str(a)] = row
    print(a, {k: round(v, 4) for k, v in row.items()})
out["cross"] = cross
th = np.pi
print("augmented: h(1)=x cos(pi) =", np.cos(th), "z(1)=", np.sin(th))
# Euler on the rotation field
for n in [1, 2, 4, 8, 32]:
    h = np.array([1.0, 0.0])
    for _ in range(n):
        h = h + (1 / n) * np.pi * np.array([-h[1], h[0]])
    print(f"  Euler n={n:2d} on the half-turn: end {h.round(3)} radius {np.linalg.norm(h):.3f}")

# ---- adjoint on f = theta h : L = h(T)
print("\nadjoint example theta=1, T=1, h0=1, L=h(T):")
th_, T, h0 = 1.0, 1.0, 1.0
true = T * h0 * np.exp(th_ * T)
print("  exact dL/dtheta =", true)
adj = {}
for n in [1, 2, 4, 8, 100, 1000]:
    d = T / n
    # forward Euler
    hs = [h0]
    for _ in range(n):
        hs.append(hs[-1] + d * th_ * hs[-1])
    disc = T * h0 * (1 + th_ * d) ** (n - 1)           # derivative of the discretised loss: d/dtheta h0 (1+theta d)^n = n d h0 (1+theta d)^(n-1)
    disc = n * d * h0 * (1 + th_ * d) ** (n - 1)
    # adjoint solved backwards with the same Euler steps: state z, adjoint a, gradient g
    z, a, g = hs[-1], 1.0, 0.0
    for _ in range(n):
        g += d * a * z                                 # dL/dtheta = integral a^T df/dtheta = a z   (df/dtheta = z)
        z, a = z - d * th_ * z, a + d * th_ * a        # backward Euler-explicit steps of dz/dt=f, da/dt=-a df/dz
    adj[n] = {"fwd": hs[-1], "discrete": disc, "adjoint": g, "z0_rebuilt": z}
    print(f"  n={n:3d}  h(T)={hs[-1]:.4f}  gradient of the Euler loss {disc:.4f}  Euler-adjoint {g:.4f}  rebuilt h(0) {z:.4f}")
out["adjoint"] = {str(k): v for k, v in adj.items()}
out["adjoint_true"] = true

# ---- solve_ivp RK45 (Dormand-Prince) function evaluations on the widget field
print("\nsolve_ivp RK45 on the widget field, from START[5], then all 16 points together:")
nfe = {}
for rtol in [1e-2, 1e-3, 1e-4, 1e-6, 1e-8]:
    fun = lambda t, y: np.concatenate([f(y[2 * i:2 * i + 2], t) for i in range(16)])
    s = solve_ivp(fun, (0, 1), START.ravel(), method="RK45", rtol=rtol, atol=rtol * 1e-2)
    err = np.linalg.norm(s.y[:, -1].reshape(16, 2) - ode_end, axis=1).mean()
    s1 = solve_ivp(lambda t, y: f(y, t), (0, 1), START[5], method="RK45", rtol=rtol, atol=rtol * 1e-2)
    nfe[str(rtol)] = {"nfev16": int(s.nfev), "steps16": len(s.t) - 1, "nfev1": int(s1.nfev), "steps1": len(s1.t) - 1, "err16": float(err)}
    print(f"  rtol {rtol:g}: all 16 together nfev {s.nfev} (steps {len(s.t)-1}) mean err {err:.2e} | point 5 alone nfev {s1.nfev} (steps {len(s1.t)-1})")
out["rk45"] = nfe

# ---- existence and uniqueness examples
print("\nh' = 3 h^(2/3), h(0)=0: h=0 and h=t^3 both solve it. check at t=0.7:",
      3 * (0.7 ** 3) ** (2 / 3), 3 * 0.7 ** 2)
print("h' = h^2, h(0)=1: h=1/(1-t); h(0.9)=", 1 / (1 - 0.9), " h(0.99)=", 1 / (1 - 0.99))

# ---- Hutchinson and the trace
A = np.array([[1., 2.], [3., 4.]])
vals = [float(np.array(e) @ A @ np.array(e)) for e in [(1, 1), (1, -1), (-1, 1), (-1, -1)]]
print("\nHutchinson: trace", np.trace(A), "eps^T A eps for the four Rademacher vectors:", vals, "mean", np.mean(vals))
B = np.array([[0.5, 1.0], [-1.0, 0.5]])
# matrix exponential by series
E = np.eye(2); term = np.eye(2)
for k in range(1, 40):
    term = term @ B / k
    E = E + term
print("linear flow dh/dt = B h, T=1: det exp(B) =", np.linalg.det(E).round(6), " e^trace =", np.exp(np.trace(B)).round(6),
      " trace B =", np.trace(B))
out["trace"] = {"vals": vals, "detE": float(np.linalg.det(E)), "trB": float(np.trace(B))}

json.dump(out, open("tests/data/P11.9-reference.json", "w"), indent=1)
print("\nwrote tests/data/P11.9-reference.json")
