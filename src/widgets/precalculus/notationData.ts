// P1.A4: data for the notation cheat sheet and the formula translator (plain Unicode, no KaTeX).
export type Cat = 'sets' | 'logic' | 'functions' | 'ml' | 'greek';
export type Entry = { cat: Cat; sym: string; say: string; mean: string; ex: string };

export const CATS: { id: Cat; name: string }[] = [
  { id: 'sets', name: 'Sets' },
  { id: 'logic', name: 'Logic' },
  { id: 'functions', name: 'Functions' },
  { id: 'ml', name: 'ML conventions' },
  { id: 'greek', name: 'Greek letters' },
];

export const ENTRIES: Entry[] = [
  // Sets
  { cat: 'sets', sym: '{a, b, c}', say: 'the set containing a, b and c', mean: 'A set is a collection of distinct things. Order and repeats do not matter.', ex: '{1, 2, 2, 3} = {3, 2, 1}, a set with 3 elements' },
  { cat: 'sets', sym: 'x ∈ S', say: 'x is in S / x belongs to S', mean: 'x is an element (member) of the set S.', ex: '3 ∈ {1, 2, 3} is true' },
  { cat: 'sets', sym: 'x ∉ S', say: 'x is not in S', mean: 'x is not an element of S.', ex: '5 ∉ {1, 2, 3} is true' },
  { cat: 'sets', sym: 'A ⊆ B', say: 'A is a subset of B', mean: 'Every element of A is also in B. A set is a subset of itself. Some authors write ⊂ for the same thing, others for a strict subset: check.', ex: '{1, 2} ⊆ {1, 2, 3}' },
  { cat: 'sets', sym: 'A ∪ B', say: 'A union B', mean: 'Everything that is in A or in B (or both).', ex: '{1, 2, 3, 4} ∪ {3, 4, 5} = {1, 2, 3, 4, 5}' },
  { cat: 'sets', sym: 'A ∩ B', say: 'A intersect B', mean: 'Only what is in both A and B.', ex: '{1, 2, 3, 4} ∩ {3, 4, 5} = {3, 4}' },
  { cat: 'sets', sym: 'A \\ B (or A − B)', say: 'A minus B', mean: 'The elements of A that are not in B. Order matters.', ex: '{1, 2, 3, 4} \\ {3, 4, 5} = {1, 2}' },
  { cat: 'sets', sym: '∅', say: 'the empty set', mean: 'The set with no elements. It is a subset of every set.', ex: '|∅| = 0' },
  { cat: 'sets', sym: '|S|', say: 'size of S / number of elements of S', mean: 'How many elements S has (its cardinality). For numbers, |x| means absolute value: read the context.', ex: '|{1, 2, 3, 4}| = 4' },
  { cat: 'sets', sym: '{x ∈ ℝ : x > 0}', say: 'the set of all x in ℝ such that x is greater than 0', mean: 'Set-builder notation: {what kind of thing : condition it must satisfy}. Many authors write a bar | instead of the colon.', ex: '{n ∈ ℤ : n is even} = {…, −2, 0, 2, …}' },
  { cat: 'sets', sym: 'ℕ, ℤ, ℚ, ℝ', say: 'the naturals, integers, rationals, reals', mean: 'ℕ counting numbers (whether ℕ includes 0 depends on the author), ℤ whole numbers with signs, ℚ fractions, ℝ the whole number line.', ex: '−2 ∈ ℤ, 1/3 ∈ ℚ, √2 ∈ ℝ but √2 ∉ ℚ' },
  { cat: 'sets', sym: 'ℝ⁺, ℝ≥0', say: 'positive reals, non-negative reals', mean: 'Conventions vary: ℝ⁺ sometimes includes 0 and sometimes does not. ℝ≥0 is unambiguous.', ex: '0 ∈ ℝ≥0; whether 0 ∈ ℝ⁺ depends on the book' },
  { cat: 'sets', sym: '[a, b], (a, b)', say: 'closed interval, open interval', mean: 'All real numbers from a to b. Square bracket includes the end, round excludes it. Mixed forms like [a, b) also exist.', ex: '[0, 1] contains 0 and 1; (0, 1) contains neither' },
  { cat: 'sets', sym: '{1, …, N} or [N]', say: 'the integers 1 to N', mean: 'A common shorthand for index sets. The form [N] is used in some papers (not all); check its definition.', ex: '[3] = {1, 2, 3}' },
  { cat: 'sets', sym: 'A × B', say: 'A cross B (Cartesian product)', mean: 'All ordered pairs (a, b) with a in A and b in B.', ex: '{0, 1} × {x, y} has 2 · 2 = 4 pairs' },
  { cat: 'sets', sym: 'ℝⁿ', say: 'R n', mean: 'All lists of n real numbers: vectors with n entries. It is ℝ × ℝ × … × ℝ (n times).', ex: '(2, −1, 0.5) ∈ ℝ³' },
  { cat: 'sets', sym: 'ℝ^(m×n)', say: 'R m by n', mean: 'All matrices with m rows and n columns of real numbers: the shape of a matrix.', ex: 'a 2 × 3 table of reals is in ℝ^(2×3)' },
  { cat: 'sets', sym: '{0, 1}ⁿ', say: 'zero-one to the n', mean: 'All length-n lists whose entries are 0 or 1, so 2ⁿ of them.', ex: '{0, 1}³ has 8 elements, such as (1, 0, 1)' },
  // Functions
  { cat: 'functions', sym: 'f: X → Y', say: 'f maps X to Y', mean: 'f takes an input from X (its domain) and returns an output in Y. It says nothing about the formula.', ex: 'f: ℝⁿ → ℝ takes a vector and returns one number' },
  { cat: 'functions', sym: 'x ↦ x²', say: 'x maps to x squared', mean: 'The arrow with a tail names what one input turns into: a formula for the function.', ex: 'x ↦ 2x + 1 sends 3 to 7' },
  { cat: 'functions', sym: 'f(x; θ)', say: 'f of x, parametrized by theta', mean: 'The input is before the semicolon; the parameters (the knobs that training adjusts) are after it.', ex: 'f(x; θ) = θx: input x, parameter θ' },
  { cat: 'functions', sym: 'f ∘ g', say: 'f after g / f composed with g', mean: '(f ∘ g)(x) = f(g(x)): apply g first, then f.', ex: 'f(x) = x + 1, g(x) = 2x: (f ∘ g)(3) = 7 but (g ∘ f)(3) = 8' },
  // Logic
  { cat: 'logic', sym: '∀', say: 'for all / for every', mean: 'The claim holds for every element of the set.', ex: '∀ x ∈ ℝ: x² ≥ 0' },
  { cat: 'logic', sym: '∃', say: 'there exists', mean: 'At least one element makes the claim true.', ex: '∃ x ∈ ℝ: x² = 4 (x = 2 works)' },
  { cat: 'logic', sym: 'P ⇒ Q', say: 'P implies Q / if P then Q', mean: 'Whenever P is true, Q is true. It does not say Q implies P.', ex: 'x > 2 ⇒ x > 1 is true, but x > 1 ⇒ x > 2 is false' },
  { cat: 'logic', sym: 'P ⇔ Q  (iff)', say: 'P if and only if Q', mean: 'P and Q are true together or false together: each implies the other.', ex: 'x² = 4 ⇔ x = 2 or x = −2' },
  { cat: 'logic', sym: '¬P', say: 'not P', mean: 'True exactly when P is false. Some texts write ~P instead.', ex: '¬(3 ∈ {1, 2}) is true' },
  { cat: 'logic', sym: 'P ∧ Q,  P ∨ Q', say: 'P and Q;  P or Q', mean: '∧ is "both", ∨ is "at least one" (inclusive or).', ex: '(2 > 1) ∧ (2 < 3) is true' },
  { cat: 'logic', sym: 's.t.  (or | or :)', say: 'such that / subject to', mean: 'Introduces a condition. In optimization, "minimize f(x) s.t. g(x) = 0" means minimize f only among x that satisfy g.', ex: 'min x² s.t. x ≥ 1 has the answer 1' },
  { cat: 'logic', sym: 'w.r.t.', say: 'with respect to', mean: 'Which variable something is measured against, e.g. the derivative or gradient of the loss w.r.t. the weights.', ex: '∂L/∂w: the change in L w.r.t. w' },
  { cat: 'logic', sym: 'i.i.d.', say: 'independent and identically distributed', mean: 'Each data point is drawn independently from the same distribution. Full meaning in Part 1D.', ex: 'training examples are usually assumed i.i.d.' },
  { cat: 'logic', sym: 'WLOG', say: 'without loss of generality', mean: 'We pick a convenient case; the other cases work the same way.', ex: 'WLOG assume x ≥ 0' },
  { cat: 'logic', sym: ':=  ≜  ≡  def.', say: 'is defined to be', mean: 'A definition, not a claim. Authors differ: some use = for definitions, and ≡ can also mean "identical for all inputs".', ex: 'p̂ := exp(z) / Σ exp(z)' },
  { cat: 'logic', sym: '∎  or  □  or  QED', say: 'end of proof', mean: 'Marks the end of a proof.', ex: '' },
  // ML conventions
  { cat: 'ml', sym: 'max, min', say: 'the maximum, the minimum', mean: 'The largest (smallest) VALUE.', ex: 'max over (3, 7, 2) is 7' },
  { cat: 'ml', sym: 'argmax, argmin', say: 'arg max: the argument that gives the largest value', mean: 'The LOCATION (input) where the max (min) happens, not the value. If there is a tie, the argmax is a set; NumPy returns the first.', ex: 'argmax over (3, 7, 2) is position 2 (1-based), the max is 7' },
  { cat: 'ml', sym: '≈', say: 'is approximately', mean: 'Close to, but not equal.', ex: 'π ≈ 3.14' },
  { cat: 'ml', sym: '∝', say: 'is proportional to', mean: 'Equal up to a constant factor that does not depend on the variable of interest.', ex: 'p(y | x) ∝ p(x | y) p(y)' },
  { cat: 'ml', sym: 'x ∼ p', say: 'x is distributed as p / x is drawn from p', mean: 'In probability, "∼" says which distribution a random variable has. In other contexts a tilde can mean "is similar to" or "is on the order of": read the context.', ex: 'ε ∼ 𝒩(0, 1)' },
  { cat: 'ml', sym: 'ŷ, θ̂', say: 'y hat, theta hat', mean: 'A hat marks an estimate or prediction (what the model produces), as opposed to the true value.', ex: 'ŷ is the prediction, y the true target' },
  { cat: 'ml', sym: 'x̄', say: 'x bar', mean: 'Usually the mean (average) of x. A bar can mean other things in some papers.', ex: 'x̄ = (1/N) Σ xᵢ' },
  { cat: 'ml', sym: 'x⁽ⁱ⁾ and xⱼ', say: 'x superscript i; x sub j', mean: 'A common convention: parenthesized superscript = the i-th example, subscript = the j-th feature (entry). Papers vary, so check.', ex: 'xⱼ⁽ⁱ⁾ is feature j of example i' },
  { cat: 'ml', sym: 'xᵀ', say: 'x transpose', mean: 'Flip rows and columns. For a vector, it turns a column into a row.', ex: 'aᵀb = Σ aᵢbᵢ' },
  { cat: 'ml', sym: '‖x‖', say: 'norm of x', mean: 'The length of a vector. Without a subscript, usually the L2 (Euclidean) norm.', ex: '‖(3, 4)‖ = 5' },
  { cat: 'ml', sym: '|x|', say: 'absolute value of x', mean: 'For a number, its size ignoring sign. For a set, the number of elements.', ex: '|−3| = 3' },
  { cat: 'ml', sym: '⌊x⌋, ⌈x⌉', say: 'floor, ceiling', mean: 'Round down, round up to a whole number.', ex: '⌊2.7⌋ = 2, ⌈2.1⌉ = 3, ⌊−2.5⌋ = −3' },
  { cat: 'ml', sym: '𝔼[X]', say: 'expectation of X', mean: 'The average value of a random quantity. Subscripts say what is averaged over. (P1.D4)', ex: '𝔼ₓ∼p[f(x)]' },
  { cat: 'ml', sym: 'p(x), ℙ(A), p(y | x)', say: 'probability of x; of A; of y given x', mean: 'Probability (density). The bar "|" inside p(·) is read "given".', ex: 'p(y | x): how likely y is once x is known' },
  { cat: 'ml', sym: '𝟙[cond]', say: 'indicator of cond', mean: '1 if the condition is true, 0 if false. Also written 1_cond or I[cond].', ex: '𝟙[3 > 2] = 1, 𝟙[3 < 2] = 0' },
  { cat: 'ml', sym: 'log', say: 'log (usually natural log)', mean: 'In ML papers log with no base usually means the natural log (ln). Check: in some fields it means base 10 or base 2.', ex: 'np.log(np.e) = 1.0; np.log10 is base 10' },
  { cat: 'ml', sym: 'O(·)', say: 'big-oh of', mean: 'An upper bound on how fast a cost grows as the input gets big, ignoring constant factors. (P1.G4)', ex: 'a sum over N items costs O(N)' },
  { cat: 'ml', sym: '⊙', say: 'element-wise product / Hadamard', mean: 'Multiply two arrays entry by entry.', ex: '(1, 2, 3) ⊙ (4, 5, 6) = (4, 10, 18)' },
  { cat: 'ml', sym: '{(x⁽ⁱ⁾, y⁽ⁱ⁾)}ᵢ₌₁ᴺ', say: 'the set of pairs x i, y i for i from 1 to N', mean: 'A training set: N examples, each an input with its target.', ex: 'N = 3 examples: (1, 2), (2, 3), (3, 5)' },
  // Greek
  { cat: 'greek', sym: 'θ  (theta)', say: 'theta', mean: 'Very often: all the parameters of a model, as one vector.', ex: 'f(x; θ)' },
  { cat: 'greek', sym: 'η  (eta)', say: 'eta', mean: 'Usually the learning rate (step size). Some books use α instead.', ex: 'θ ← θ − η ∇L' },
  { cat: 'greek', sym: 'λ  (lambda)', say: 'lambda', mean: 'Often the strength of regularization; also eigenvalues in linear algebra.', ex: 'L + λ‖θ‖²' },
  { cat: 'greek', sym: 'σ  (sigma)', say: 'sigma', mean: 'Context! Either the sigmoid function or a standard deviation. Capital Σ is the sum sign.', ex: 'σ(z) = 1/(1 + e^(−z)) vs 𝒩(μ, σ²)' },
  { cat: 'greek', sym: 'μ  (mu)', say: 'mu', mean: 'Usually the mean of a distribution.', ex: '𝒩(μ, σ²)' },
  { cat: 'greek', sym: 'ε  (epsilon)', say: 'epsilon', mean: 'A small number (for example to avoid dividing by 0) or a noise term.', ex: 'x / (s + ε)' },
  { cat: 'greek', sym: 'α, β', say: 'alpha, beta', mean: 'Generic coefficients. Both are used for many things: learning rate, momentum or decay rates (Adam uses β₁, β₂), mixing weights. Always check the paper.', ex: 'check the definition near the formula' },
  { cat: 'greek', sym: 'γ  (gamma)', say: 'gamma', mean: 'Often a discount factor in reinforcement learning, or a scale parameter.', ex: 'γ = 0.99' },
  { cat: 'greek', sym: 'δ, Δ', say: 'delta', mean: 'Small δ: a small change or an error signal. Capital Δ: a difference or change.', ex: 'Δx = x₂ − x₁' },
  { cat: 'greek', sym: 'π  (pi)', say: 'pi', mean: 'The number 3.14159… but in reinforcement learning also a policy.', ex: 'π ≈ 3.14159' },
  { cat: 'greek', sym: 'φ, ϕ  (phi)', say: 'phi', mean: 'Often a feature map or another function; also used for parameters.', ex: 'φ(x): the features of x' },
  { cat: 'greek', sym: 'τ  (tau)', say: 'tau', mean: 'Often a temperature or a time constant; in reinforcement learning, a trajectory.', ex: 'softmax(z / τ)' },
  { cat: 'greek', sym: '∇  (nabla)', say: 'nabla / del / grad', mean: 'The gradient (vector of slopes), taught in Part 1C. Not a Greek letter but used alongside them.', ex: '∇L' },
];

// ---- Formula translator ----
export type Tok = { s: string; title: string; type: string; body: string };
export type Formula = { id: string; name: string; tokens: Tok[]; aloud: string; steps: string };

const t = (s: string, title: string, type: string, body: string): Tok => ({ s, title, type, body });

export const FORMULAS: Formula[] = [
  {
    id: 'mse', name: 'MSE loss',
    aloud: 'The loss of theta is one over N times the sum, for i from 1 to N, of the squared difference between f of x-i with parameters theta, and y-i.',
    steps: 'Outermost operator: "1/N times a sum" so it is an average. Inside: a squared error for one example i. Check with numbers: N = 3, model θx, θ = 1.5, data (1,2), (2,3), (3,5): errors −0.5, 0, −0.5, squares 0.25, 0, 0.25, average 1/6 ≈ 0.1667.',
    tokens: [
      t('ℒ(θ)', 'ℒ(θ): the average loss', 'a single number (a scalar)', 'The loss over the whole data set, as a function of the parameters θ. Calligraphic ℒ is the course notation for the average over data (plain L is one example).'),
      t(' = ', '=', 'equation', 'Here this is the definition of ℒ(θ) (some papers would write := or ≜).'),
      t('1/N', '1/N', 'a number', 'One divided by N, the number of examples. Multiplying by it turns a sum into an average.'),
      t('Σ', 'Σ: sum', 'operator', 'Add up the terms for each value of the index written at the bottom and top. The Σ is the outermost operation after 1/N.'),
      t('ᵢ₌₁ᴺ', 'i = 1 to N', 'index range', 'The index i runs over 1, 2, …, N: one term per training example. Both ends are included.'),
      t('(', '(…)²', 'grouping', 'The parentheses group the error; the square applies to the whole group.'),
      t('f(xᵢ; θ)', 'f(xᵢ; θ): the prediction', 'a number (ŷᵢ)', 'The model f applied to example i. Before the semicolon is the input xᵢ, after it the parameters θ. This is what many papers also write as ŷᵢ.'),
      t(' − ', '−', 'subtraction', 'Prediction minus target: the error for example i.'),
      t('yᵢ', 'yᵢ: the target', 'a number', 'The true value for example i, given in the data.'),
      t(')²', 'square', 'operator', 'Squaring makes every error non-negative (a perfect prediction gives 0) and punishes big errors more.'),
    ],
  },
  {
    id: 'argmin', name: 'argmin',
    aloud: 'Theta hat is the argument theta that minimizes L-script of theta.',
    steps: 'Outermost: "θ̂ is defined as the argmin". The thing returned is a location (a θ), not a loss value. Check with numbers: candidates θ = 1, 1.5, 2 give ℒ = 2, 0.1667, 0.6667, so the argmin among them is 1.5 and the minimum is 0.1667.',
    tokens: [
      t('θ̂', 'θ̂: the estimate', 'a parameter (same type as θ)', 'The hat means "found from the data": the best parameter values we could find. It has the same shape as θ.'),
      t(' := ', ':=', 'definition', 'Defined to be. (Other papers: = or ≜.)'),
      t('argmin', 'argmin', 'operator', 'Returns the input that gives the smallest output, not the smallest output itself. If several inputs tie, there are several answers (a set).'),
      t('_θ', 'subscript θ: what we search over', 'variable', 'The thing being varied. Everything else (the data) is held fixed.'),
      t(' ℒ(θ)', 'ℒ(θ): what we minimize', 'a single number', 'The loss from the previous formula. argmin tries every θ and reports where this is smallest.'),
    ],
  },
  {
    id: 'softmax', name: 'softmax',
    aloud: 'The k-th entry of softmax of z is e to the z-k, divided by the sum over j of e to the z-j.',
    steps: 'Outermost: a fraction. Top: one exponential. Bottom: a sum of the same exponentials over all j. Check with numbers: z = (2, 1, 0.1): e² = 7.389, e¹ = 2.718, e^0.1 = 1.105; sum 11.212; entries 0.659, 0.242, 0.099, adding to 1.',
    tokens: [
      t('softmax(z)', 'softmax(z)', 'a vector in ℝᴷ', 'A function that turns a vector z of K scores into K positive numbers that add up to 1 (probabilities).'),
      t('ₖ', 'subscript k: which entry', 'an index', 'We are looking at entry number k of the output vector. The left side defines one entry at a time.'),
      t(' = ', '=', 'equation', 'Defined as.'),
      t('e^(zₖ)', 'e^(zₖ): top of the fraction', 'a positive number', 'The exponential of the k-th score. It makes every value positive and keeps the order of the scores.'),
      t(' / ', 'fraction bar', 'division', 'Divides the top by the bottom so that all entries add up to 1.'),
      t('Σ', 'Σ: sum', 'operator', 'Add over all the scores.'),
      t('ⱼ', 'j: dummy index', 'index', 'A new letter j runs over all K entries. It is a dummy variable, not the same as k. Using k again would be wrong, because k already names the entry on top.'),
      t('e^(zⱼ)', 'e^(zⱼ): the same exponential, for every j', 'a positive number', 'The terms being added up; the bottom is the same for all k, so it is a normalizing constant.'),
    ],
  },
  {
    id: 'ce', name: 'cross-entropy',
    aloud: 'L is minus the sum over k of y-k times the log of p-hat-k.',
    steps: 'Outermost: a minus sign in front of a sum. Inside: y_k × log p̂_k. y is one-hot, so only one term is nonzero. Check with numbers: y = (1, 0, 0), p̂ = (0.659, 0.242, 0.099): L = −log 0.659 = 0.417.',
    tokens: [
      t('L', 'L: loss for one example', 'a single number', 'Plain L is the course notation for the loss of one example.'),
      t(' = −', '= −', 'equation and sign', 'The minus sign makes the loss non-negative, because the log of a probability below 1 is negative (and log 1 = 0).'),
      t('Σ', 'Σ: sum', 'operator', 'Add over the K classes.'),
      t('ₖ', 'k: index over classes', 'index', 'Runs over the classes 1, …, K (there is no explicit range here: the paper means "all classes").'),
      t(' yₖ', 'yₖ: the true label entry', '0 or 1', 'The true label written as a one-hot vector: 1 for the correct class, 0 for all others.'),
      t(' log ', 'log', 'function', 'The natural log in ML (convention; check the paper). It rewards putting high probability on the right class.'),
      t('p̂ₖ', 'p̂ₖ: predicted probability', 'a number between 0 and 1', 'The hat means a prediction: the model\'s probability for class k.'),
    ],
  },
  {
    id: 'bayes', name: 'Bayes (∝ form)',
    aloud: 'p of theta given D is proportional to p of D given theta, times p of theta.',
    steps: 'Outermost: ∝ says the two sides differ by a constant factor. Left: a conditional probability. Right: a product of two probabilities. The constant (the evidence p(D)) is dropped because it does not depend on θ.',
    tokens: [
      t('p(θ | D)', 'p(θ | D)', 'a probability (density)', 'Probability of parameters θ given the data D. The vertical bar is read "given".'),
      t(' ∝ ', '∝', 'proportional to', 'Equal up to a constant factor that does not depend on θ. It is not "approximately".'),
      t('p(D | θ)', 'p(D | θ)', 'a probability (density)', 'How likely the data is under parameters θ: the likelihood.'),
      t(' p(θ)', 'p(θ)', 'a probability (density)', 'The prior: how plausible θ was before seeing the data.'),
    ],
  },
];
