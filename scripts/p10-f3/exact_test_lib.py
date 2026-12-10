import numpy as np
from scipy.stats import chi2 as chi2dist


def tv(a, b):
    return 0.5 * float(np.abs(a - b).sum())


def chisq(counts, p, n, minexp=5.0):
    """Pearson chi-square of counts against n*p; bins with expected count < 5 are pooled into one."""
    E = n * p
    big = E >= minexp
    O = np.append(counts[big], counts[~big].sum())
    Ex = np.append(E[big], E[~big].sum())
    if Ex[-1] < minexp:
        O[-2] += O[-1]
        Ex[-2] += Ex[-1]
        O, Ex = O[:-1], Ex[:-1]
    stat = float(((O - Ex) ** 2 / Ex).sum())
    dof = len(O) - 1
    return stat, dof, float(chi2dist.sf(stat, dof))
