"""Reference for tests/P4.9.spec.ts: the lesson's autograd engine run on the widget's expressions.

Run `python3 tests/data/P4.9-reference.py > tests/data/P4.9-expected.json` to regenerate.
The engine below is a copy of the one in the lesson (kept identical by the lesson spec, which runs the page's own cells).
"""
import json
import math


class Value:
    def __init__(self, data, parents=(), op=""):
        self.data = float(data)
        self.grad = 0.0
        self.parents = parents
        self.op = op
        self._backward = lambda: None

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data + other.data, (self, other), "+")
        def _backward():
            self.grad += out.grad
            other.grad += out.grad
        out._backward = _backward
        return out

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data * other.data, (self, other), "*")
        def _backward():
            self.grad += other.data * out.grad
            other.grad += self.data * out.grad
        out._backward = _backward
        return out

    def __pow__(self, k):
        out = Value(self.data ** k, (self,), f"**{k}")
        def _backward():
            self.grad += k * self.data ** (k - 1) * out.grad
        out._backward = _backward
        return out

    def exp(self):
        out = Value(math.exp(self.data), (self,), "exp")
        def _backward():
            self.grad += out.data * out.grad
        out._backward = _backward
        return out

    def log(self):
        out = Value(math.log(self.data), (self,), "log")
        def _backward():
            self.grad += out.grad / self.data
        out._backward = _backward
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), "tanh")
        def _backward():
            self.grad += (1 - t * t) * out.grad
        out._backward = _backward
        return out

    def relu(self):
        out = Value(max(0.0, self.data), (self,), "relu")
        def _backward():
            self.grad += (1.0 if self.data > 0 else 0.0) * out.grad
        out._backward = _backward
        return out

    def sigmoid(self):
        z = self.data
        s = 1 / (1 + math.exp(-z)) if z >= 0 else math.exp(z) / (1 + math.exp(z))
        out = Value(s, (self,), "sigmoid")
        def _backward():
            self.grad += s * (1 - s) * out.grad
        out._backward = _backward
        return out

    def __neg__(self):         return self * -1.0
    def __radd__(self, other): return self + other
    def __sub__(self, other):  return self + (-other)
    def __rsub__(self, other): return (-self) + other
    def __rmul__(self, other): return self * other
    def __truediv__(self, other):  return self * other ** -1
    def __rtruediv__(self, other): return other * self ** -1

    def topo(self):
        order, seen = [], set()
        def visit(v):
            if v not in seen:
                seen.add(v)
                for p in v.parents:
                    visit(p)
                order.append(v)
        visit(self)
        return order

    def backward(self):
        order = self.topo()
        for v in order:
            if v.parents:
                v.grad = 0.0
        self.grad = 1.0
        for v in reversed(order):
            v._backward()


FUNCS = {
    "tanh": lambda v: v.tanh(),
    "relu": lambda v: v.relu(),
    "sigmoid": lambda v: v.sigmoid(),
    "exp": lambda v: v.exp(),
    "log": lambda v: v.log(),
}

CASES = [
    ("(w*x + b - y)**2", {"w": 1.5, "x": 2, "b": -1, "y": 3}),
    ("a + a", {"a": 3}),
    ("x*x + x", {"x": 3}),
    ("tanh(w*x + b)", {"w": 0.8, "x": 1.5, "b": -0.4}),
    ("tanh(a*b) + exp(a - b)/log(1 + a*a) + sigmoid(b)*relu(a)**2", {"a": 0.7, "b": -1.3}),
    ("-x**2 + 3/y", {"x": 1.5, "y": 2}),
    ("exp(-x*x)*log(y)", {"x": 0.4, "y": 2.5}),
    ("relu(a - 1)*b", {"a": 2.5, "b": -0.5}),
    ("relu(a - 1)*b", {"a": 0.2, "b": -0.5}),
    ("(x + 1)**-1 * x**0.5", {"x": 4}),
    ("sigmoid(z*w) - sigmoid(-z)", {"z": -2, "w": 0.3}),
    ("(a*b + c)*(a - c)/b", {"a": 1.2, "b": -0.7, "c": 2}),
    ("x*x*x - 2*x", {"x": -1.5}),
]


def run(expr, vals):
    env = {k: Value(v) for k, v in vals.items()}
    out = eval(expr, {"__builtins__": {}, **FUNCS}, env)  # test-only: the expressions are the ones listed above
    out.backward()
    return {"value": out.data, "grads": {k: v.grad for k, v in env.items()}}


if __name__ == "__main__":
    print(json.dumps([{"expr": e, "vals": v, **run(e, v)} for e, v in CASES], indent=1))
