"""Simulated weight quantization (quantize, then dequantize and run in fp32).
Used by run_quant.py for P10.F1. NumPy/PyTorch only."""
import torch


def rtn_sym(w, bits, gran, group=128):
    """Symmetric absmax round-to-nearest. gran: tensor | channel | group.
    Returns (dequantized weights, number of scales)."""
    qmax = 2 ** (bits - 1) - 1
    out_f, in_f = w.shape
    if gran == 'tensor':
        s = w.abs().max().clamp(min=1e-12) / qmax
        q = torch.clamp(torch.round(w / s), -qmax, qmax)
        return q * s, 1
    if gran == 'channel':
        s = w.abs().amax(1, keepdim=True).clamp(min=1e-12) / qmax
        q = torch.clamp(torch.round(w / s), -qmax, qmax)
        return q * s, out_f
    n_g = -(-in_f // group)
    pad = n_g * group - in_f
    wp = torch.nn.functional.pad(w, (0, pad)).reshape(out_f, n_g, group)
    s = wp.abs().amax(2, keepdim=True).clamp(min=1e-12) / qmax
    q = torch.clamp(torch.round(wp / s), -qmax, qmax)
    return (q * s).reshape(out_f, n_g * group)[:, :in_f], out_f * n_g


def asym_params(x, bits):
    """Min-max asymmetric parameters per row of x (rows x k). The range includes 0."""
    maxq = 2 ** bits - 1
    xmin = torch.clamp(x.min(1).values, max=0)
    xmax = torch.clamp(x.max(1).values, min=0)
    same = (xmax - xmin) == 0
    xmin = torch.where(same, xmin - 1, xmin)
    xmax = torch.where(same, xmax + 1, xmax)
    s = (xmax - xmin) / maxq
    z = torch.round(-xmin / s)
    return s, z, maxq


def asym_q(x, s, z, maxq):
    q = torch.clamp(torch.round(x / s[:, None]) + z[:, None], 0, maxq)
    return s[:, None] * (q - z[:, None])


def rtn_asym_group(w, bits, group=128):
    out_f, in_f = w.shape
    res = torch.empty_like(w)
    n = 0
    for c in range(0, in_f, group):
        blk = w[:, c:c + group]
        s, z, maxq = asym_params(blk, bits)
        res[:, c:c + group] = asym_q(blk, s, z, maxq)
        n += out_f
    return res, n


def gptq(w, H, bits, sym, group=128, percdamp=0.01):
    """GPTQ (Frantar et al. 2022): quantize columns in order and spread each column's
    error over the columns not yet done, using the inverse Hessian. Group scales,
    no act-order. Follows the reference implementation's structure."""
    w = w.clone().double()
    H = H.clone().double()
    out_f, n = w.shape
    dead = torch.diag(H) == 0
    H[dead, dead] = 1
    w[:, dead] = 0
    H += percdamp * torch.mean(torch.diag(H)) * torch.eye(n, dtype=H.dtype)
    L = torch.linalg.cholesky(H)
    Hinv = torch.linalg.cholesky(torch.cholesky_inverse(L), upper=True)
    Q = torch.zeros_like(w)
    nscales = 0
    for i1 in range(0, n, group):
        i2 = min(i1 + group, n)
        W1 = w[:, i1:i2].clone()
        Q1 = torch.zeros_like(W1)
        E1 = torch.zeros_like(W1)
        Hi = Hinv[i1:i2, i1:i2]
        if sym:
            qmax = 2 ** (bits - 1) - 1
            s = W1.abs().amax(1).clamp(min=1e-12) / qmax
        else:
            s, z, maxq = asym_params(W1, bits)
        nscales += out_f
        for i in range(i2 - i1):
            col = W1[:, i]
            if sym:
                q = torch.clamp(torch.round(col / s), -qmax, qmax) * s
            else:
                q = asym_q(col[:, None], s, z, maxq)[:, 0]
            Q1[:, i] = q
            err = (col - q) / Hi[i, i]
            W1[:, i:] -= err[:, None] @ Hi[i, i:][None, :]
            E1[:, i] = err
        Q[:, i1:i2] = Q1
        w[:, i2:] -= E1 @ Hinv[i1:i2, i2:]
    return Q.float(), nscales


def nf4_levels():
    """The 16 NF4 values (QLoRA, Appendix E): quantiles of N(0,1), 8 positive, 7 negative
    and an exact zero, scaled to [-1, 1]."""
    from scipy.stats import norm
    offset = 0.9677083
    pos = norm.ppf(torch.linspace(offset, 0.5, 9)[:-1].numpy()).tolist()
    neg = (-norm.ppf(torch.linspace(offset, 0.5, 8)[:-1].numpy())).tolist()
    v = torch.tensor(sorted(pos + [0.0] + neg), dtype=torch.float32)
    return v / v.abs().max()


def nf4(w, block=64, double=False, dq_block=256):
    """Blockwise NF4 over the flattened tensor. With double=True the block absmax values
    are themselves quantized to 8-bit integers in blocks of 256 after subtracting their
    mean (a simulation: QLoRA uses an 8-bit float format for this step)."""
    lv = nf4_levels()
    flat = w.reshape(-1)
    pad = (-flat.numel()) % block
    fp = torch.nn.functional.pad(flat, (0, pad)).reshape(-1, block)
    c = fp.abs().amax(1).clamp(min=1e-12)
    if double:
        mean = c.mean()
        cc = c - mean
        pad2 = (-cc.numel()) % dq_block
        cb = torch.nn.functional.pad(cc, (0, pad2)).reshape(-1, dq_block)
        s2 = cb.abs().amax(1, keepdim=True).clamp(min=1e-12) / 127
        cb = torch.clamp(torch.round(cb / s2), -127, 127) * s2
        c = cb.reshape(-1)[:cc.numel()] + mean
    x = fp / c[:, None]
    idx = (x[..., None] - lv).abs().argmin(-1)
    deq = lv[idx] * c[:, None]
    return deq.reshape(-1)[:flat.numel()].reshape(w.shape), c.numel()
