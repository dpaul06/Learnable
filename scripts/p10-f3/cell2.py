alpha, c = 0.8, 0.05
for k in range(1, 9):
    a = alpha ** (k + 1)
    n = (1 - a) / (1 - alpha)
    s = n / (1 + c * k)
    print(k, round(n, 2), round(s, 2))
