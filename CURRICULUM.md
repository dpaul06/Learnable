# Curriculum: From Basic Math to Advanced LLMs

This is the full lesson plan. Every lesson lists its **key ideas** and its **signature visual**: the one animation or interactive that carries the lesson. If a lesson has no strong visual idea yet, it isn't ready to be written.

**ID scheme:** `P<part>.<module><n>`, e.g. `P1.B3` = Part 1, Module B, Lesson 3. Lesson URLs use slugs (`/math/linear-algebra/dot-product`), and the IDs stay fixed for internal reference.

**Legend for visuals:**
- 🎛️ interactive widget (sliders, drag, step-through)
- 🎞️ pre-rendered animation (short silent loop, made with Manim/Motion Canvas)
- 🎥 narrated video (YouTube)
- 🖼️ static diagram
- 💻 runnable code (in-browser Pyodide or a Colab notebook)

**Size:** about 255 lessons across 13 parts. Each lesson is 10–25 minutes of reading and interaction. Nobody has to take them all; see the [learning paths](#learning-paths) at the end.

---

## Part 0: Start Here (5 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P0.1 | What are AI, ML and Deep Learning? | Nested definitions, rules vs. learning from data, a short history | 🎞️ Animated timeline 1950→today; Venn diagram that zooms in |
| P0.2 | How a machine "learns" | Data → model → prediction → loss → update loop | 🎛️ A line fitting itself to points, one loop step per click |
| P0.3 | Kinds of learning | Supervised, unsupervised, self-supervised, reinforcement | 🖼️ Four-panel illustrated comparison |
| P0.4 | Your toolkit | Python, Jupyter, Google Colab, running code in this site | 💻 First in-browser cell: `print` and a NumPy array |
| P0.5 | How to use this site | Intuition / Math / Code tabs, quizzes, progress tracking, paths | 🖼️ Annotated screenshot tour |

---

## Part 1: Math Foundations (≈60 lessons)

Principle: every math lesson **starts** with a **"Why this matters for machine learning"** section, before any math: a one-line reason and at least two concrete uses in ML, each linked to the lesson that teaches it (e.g. dot product → neurons, attention, semantic search). The site build enforces this for every Part 1 lesson.

### Module 1A: Pre-calculus Refresher (5)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P1.A1 | Functions and graphs | Input→output, domain, composition, common shapes (linear, quadratic, exponential) | 🎛️ Function plotter with sliders for coefficients |
| P1.A2 | Exponents and logarithms | Growth, log as inverse, log rules, why ML loves logs (products→sums) | 🎛️ Linear vs. log-scale axis toggle |
| P1.A3 | Summation, products and indices | Σ and Π notation, nested sums, index juggling | 🎞️ Σ unrolling into a row of additions |
| P1.A4 | Sets, notation and reading math | ℝⁿ, ∈, ∀, argmax, the math "dialect" of papers | 🖼️ Printable notation cheat sheet |
| P1.A5 | The sigmoid, tanh and other squashing functions | Saturation, ranges, first look at the S-curve | 🎛️ Overlaid curves with draggable input |

### Module 1B: Linear Algebra (15)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P1.B1 | Scalars, vectors and spaces | Vectors as arrows, as lists, as points; dimension | 🎛️ Drag a 2D/3D arrow and watch its coordinates update |
| P1.B2 | Vector operations | Addition, scaling, linear combinations | 🎛️ Tip-to-tail addition, scaled with sliders |
| P1.B3 | Dot product and cosine similarity | Projection, angle, similarity | 🎛️ Two arrows, live dot product and angle, projection shadow |
| P1.B4 | Norms and distances | L1, L2, L∞, unit balls, Euclidean vs. Manhattan, triangle inequality | 🎞️ Unit "circles" morphing from L1 to L∞ |
| P1.B5 | Matrices as data and as transformations | Rows as samples, matrices as functions that warp space | 🎛️ 2D grid that warps as you edit the 4 matrix entries |
| P1.B6 | Matrix multiplication | Row×column, composition of transformations, shapes `(m×n)(n×p)` | 🎞️ Row sliding across column; 🎛️ shape checker |
| P1.B7 | Span, independence, basis and rank | Redundant directions, dimension of the output; the formal vector-space definition and subspaces | 🎛️ Two vectors whose span collapses to a line when they align |
| P1.B8 | The determinant | Area/volume scaling, sign = orientation flip, det = 0 means squashing | 🎛️ Unit square's area changing as the grid warps |
| P1.B9 | Inverse and linear systems | Undoing a transformation, solving Ax = b, when no inverse exists | 🎞️ Transform then inverse-transform the grid |
| P1.B10 | Transpose, symmetric and orthogonal matrices | Rotations and reflections preserve length | 🎛️ Rotation matrix with angle slider |
| P1.B11 | Projections and least squares | Projecting onto a subspace; foundation of linear regression | 🎞️ Point dropping a perpendicular onto a plane |
| P1.B12 | Eigenvalues and eigenvectors | Directions that only stretch | 🎛️ Grid warp with eigen-directions highlighted in color |
| P1.B13 | Singular Value Decomposition | Rotate–stretch–rotate, low-rank approximation, the pseudo-inverse | 🎛️ Image compression with a "rank k" slider (→ LoRA preview) |
| P1.B14 | Tensors, shapes and broadcasting | N-D arrays, axes, reshape, broadcasting rules | 🎞️ Broadcasting "stretching" a smaller array; 💻 shape puzzles |
| P1.B15 | Linear algebra in neural nets: a map | Wx + b everywhere, embeddings as rows, attention as matmuls | 🖼️ Concept map linking forward to later lessons |

### Module 1C: Calculus (11)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P1.C1 | Rates of change and the derivative | Slope of secant → tangent, limit idea | 🎛️ Zoom into a curve until it looks straight |
| P1.C2 | Derivative rules | Power, sum, product, quotient, exp, log | 🖼️ Rule cards; 💻 check with finite differences |
| P1.C3 | The chain rule | Nested functions, rates multiply | 🎞️ Gears of different sizes turning together |
| P1.C4 | Partial derivatives | Change one input at a time | 🎛️ 3D surface sliced along x or y |
| P1.C5 | The gradient | Vector of partials, direction of steepest ascent | 🎛️ Contour map with gradient arrow following the cursor |
| P1.C6 | Directional derivatives | Slope in any direction, why gradient is steepest | 🎛️ Rotating direction arrow with live slope readout |
| P1.C7 | Vector functions and the Jacobian | Matrix of partials, local linear approximation | 🎞️ Tiny square warped into a parallelogram |
| P1.C8 | The Hessian, curvature and Taylor approximation | Second derivatives, bowls vs. saddles | 🎛️ Taylor polynomial terms added one at a time |
| P1.C9 | Integrals as accumulation | Area under curve, Riemann sums, needed for probability | 🎛️ Rectangles getting thinner |
| P1.C10 | Computational graphs and automatic differentiation | Forward mode vs. reverse mode, why reverse wins for ML | 🎛️ Step-through graph with values going forward and gradients flowing back |
| P1.C11 | Matrix calculus for ML | Gradients of Wx, xᵀAx, ‖x‖², softmax; shape rules | 🖼️ Cheat sheet; 💻 verify with autograd |

### Module 1D: Probability and Statistics (13)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P1.D1 | Probability basics | Sample space, events, axioms, counting | 🎛️ Dice/coin simulator with running frequencies |
| P1.D2 | Random variables | Discrete vs. continuous, PMF, PDF, CDF | 🎛️ PDF and CDF linked: drag a point on one, see the other |
| P1.D3 | Common distributions | Bernoulli, binomial, categorical, uniform, Gaussian, Poisson | 🎛️ Distribution gallery with parameter sliders |
| P1.D4 | Expectation and variance | Mean as balance point, spread, linearity of expectation | 🎞️ Histogram balancing on a fulcrum |
| P1.D5 | Joint, marginal and conditional probability | Tables, slicing, independence | 🎛️ 2D heatmap with marginals on the edges; click to condition |
| P1.D6 | Bayes' theorem | Prior, likelihood, posterior, base-rate fallacy | 🎛️ Medical test "1000 people" frequency grid |
| P1.D7 | Covariance and the multivariate Gaussian | Correlation, covariance matrix as an ellipse | 🎛️ Drag ellipse; covariance matrix updates |
| P1.D8 | Law of large numbers and the Central Limit Theorem | Averages converge, sums become Gaussian | 🎞️ Galton board; 🎛️ sample-mean histogram |
| P1.D9 | Sampling and Monte Carlo | Estimating with random samples, estimating π | 🎛️ Darts thrown at a square |
| P1.D10 | Maximum Likelihood Estimation | Fit parameters to data; MLE → MSE and cross-entropy | 🎛️ Slide a Gaussian over data, watch likelihood peak |
| P1.D11 | MAP estimation and priors | Priors as regularization | 🎞️ Prior × likelihood → posterior animation |
| P1.D12 | Descriptive statistics and visualization | Mean/median/mode, percentiles, box plots, outliers | 🎛️ Add outliers and watch mean vs. median |
| P1.D13 | Statistical thinking for ML | Confidence intervals, significance, correlation ≠ causation, comparing models fairly | 🎛️ Run "experiments" and see how often you're fooled |

### Module 1E: Information Theory (5)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P1.E1 | Information and surprise | −log p, bits | 🎛️ Probability slider vs. surprise curve |
| P1.E2 | Entropy | Average surprise, uncertainty, coding intuition | 🎛️ Bar chart distribution you can reshape; entropy meter |
| P1.E3 | Cross-entropy | Why it's *the* classification loss | 🎛️ True vs. predicted distribution, loss updating live |
| P1.E4 | KL divergence | Distance-like, asymmetric, forward vs. reverse KL | 🎞️ Fitting one Gaussian to a bimodal one both ways |
| P1.E5 | Mutual information and perplexity | Shared information, perplexity = "effective choices" (→ LLM eval) | 🖼️ Venn of entropies; 🎛️ perplexity of a die |

### Module 1F: Optimization (7)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P1.F1 | What is optimization? | Objective, parameters, minima, loss landscapes | 🎛️ 3D landscape you can rotate |
| P1.F2 | Convex vs. non-convex | Local vs. global minima, saddle points | 🎞️ Ball rolling into different valleys from different starts |
| P1.F3 | Gradient descent | Update rule, learning rate too small / right / too big | 🎛️ Ball on surface with learning-rate slider (diverges when too big) |
| P1.F4 | Stochastic and mini-batch gradient descent | Noisy gradients, batch size trade-offs | 🎛️ Full-batch vs. SGD paths side by side |
| P1.F5 | Momentum and adaptive steps (preview) | Heavy ball, per-parameter step sizes | 🎞️ Ravine: plain GD zig-zags, momentum glides |
| P1.F6 | Second-order methods | Newton's method, why it's rarely used at scale | 🎛️ Newton vs. GD on a 1D function |
| P1.F7 | Constrained optimization and Lagrange multipliers | Optimizing on a constraint (→ SVMs) | 🎞️ Contours touching a constraint curve |

### Module 1G: Numerical Computing (4)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P1.G1 | How computers store numbers | fp32, fp16, bf16, int8, fp8 bit layouts, precision vs. range | 🎛️ Bit-flipper showing the value each bit pattern encodes |
| P1.G2 | Numerical stability | Overflow, underflow, log-sum-exp, stable softmax | 💻 Naive softmax breaks, stable one doesn't |
| P1.G3 | Randomness, seeds and reproducibility | PRNGs, seeding, nondeterminism on GPUs | 💻 Same seed, same result |
| P1.G4 | Big-O and compute cost | Time and memory complexity, FLOPs | 🎛️ Growth curves n, n log n, n² (→ attention cost) |

---

## Part 2: Programming Toolkit (8 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P2.1 | Python essentials for ML | Lists, dicts, functions, classes, comprehensions | 💻 In-browser exercises |
| P2.2 | NumPy: arrays and vectorization | Why loops are slow, slicing, axis operations | 💻 Timer: loop vs. vectorized |
| P2.3 | NumPy broadcasting and einsum | Shape rules in practice, einsum notation | 🎛️ Einsum visualizer |
| P2.4 | Plotting with Matplotlib | Line, scatter, histogram, image plots | 💻 Live plots |
| P2.5 | Data wrangling with Pandas | DataFrames, filtering, grouping, cleaning | 💻 Titanic dataset walk-through |
| P2.6 | PyTorch tensors and autograd | Tensors, devices, `requires_grad`, `.backward()` | 💻 Colab |
| P2.7 | The PyTorch training loop | `nn.Module`, `Dataset`, `DataLoader`, optimizer, GPU | 🖼️ Annotated loop diagram; 💻 Colab |
| P2.8 | Tooling: Git, environments, Hugging Face Hub | venv/conda/uv, using pretrained models | 💻 Load a model in 5 lines |

---

## Part 3: Classical Machine Learning (≈24 lessons)

Kept compact: these lessons build intuition that deep learning reuses (loss, overfitting, regularization, evaluation).

### Module 3A: Core Concepts (11)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P3.A1 | The supervised learning setup | Features, labels, hypothesis, loss, generalization | 🖼️ Pipeline diagram |
| P3.A2 | Linear regression | Line fitting, MSE, closed-form vs. gradient descent | 🎛️ Drag points; line and residuals update |
| P3.A3 | Polynomial regression, underfitting and overfitting | Model capacity | 🎛️ Degree slider: wiggly curve through noise |
| P3.A4 | Train, validation and test sets | Why we hold out data, cross-validation | 🎞️ K-fold rotation animation |
| P3.A5 | The bias–variance trade-off | Decomposition, U-shaped test error | 🎛️ Many fits from resampled data overlaid |
| P3.A6 | Regularization: L1 and L2 | Penalizing weights, sparsity, geometry | 🎛️ Loss contours meeting the L1 diamond vs. L2 circle |
| P3.A7 | Logistic regression | Sigmoid, probability output, decision boundary, BCE | 🎛️ 2D points with a boundary that trains live |
| P3.A8 | Softmax regression | Multi-class, logits, softmax | 🎛️ Logit sliders → probability bars |
| P3.A9 | Evaluation metrics | Confusion matrix, precision, recall, F1, ROC, AUC, PR curves | 🎛️ Threshold slider moving through the ROC curve |
| P3.A10 | Calibration and class imbalance | Reliability diagrams, resampling, class weights | 🎛️ Reliability diagram |
| P3.A11 | Features, scaling and data leakage | Normalization, encoding categories, leakage traps | 🖼️ "Spot the leak" puzzles |

### Module 3B: Classic Algorithms (7)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P3.B1 | k-Nearest Neighbors | Distance-based prediction, curse of dimensionality | 🎛️ Click to add points; decision regions redraw for k |
| P3.B2 | Naive Bayes | Bayes for classification, spam filter | 💻 Build a spam filter |
| P3.B3 | Decision trees | Splits, Gini and entropy, depth | 🎞️ Plane getting cut into rectangles |
| P3.B4 | Bagging and random forests | Wisdom of crowds, variance reduction | 🎛️ Number-of-trees slider smoothing the boundary |
| P3.B5 | Boosting | AdaBoost, gradient boosting, XGBoost/LightGBM | 🎞️ Each new tree fixing the previous residuals |
| P3.B6 | Support Vector Machines | Margin, support vectors, hinge loss | 🎛️ Drag points; margin adjusts |
| P3.B7 | The kernel trick | Lifting data to higher dimensions | 🎞️ 2D rings lifted into 3D and split by a plane |

### Module 3C: Unsupervised Learning (6)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P3.C1 | k-means clustering | Assign–update loop, choosing k | 🎛️ Step-through centroid updates |
| P3.C2 | Gaussian mixtures and EM | Soft clustering, expectation-maximization | 🎞️ Ellipses fitting clusters iteration by iteration |
| P3.C3 | Principal Component Analysis | Directions of max variance, link to SVD/eigen | 🎛️ Rotate a projection line; variance meter |
| P3.C4 | t-SNE and UMAP | Nonlinear embeddings, how to misread them | 🎛️ Perplexity slider changing the picture |
| P3.C5 | Anomaly detection | Density, isolation forests, autoencoder preview | 🎛️ Contamination slider |
| P3.C6 | Hierarchical and density clustering | Dendrograms, DBSCAN | 🎞️ Dendrogram building up |

---

## Part 4: Neural Network Foundations (≈24 lessons)

This is the heart of the site. Lessons P4.7–P4.9 (backprop, then building an autograd engine, then building an MLP) are the most important ones to get right.

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P4.1 | From neurons to the perceptron | Biological inspiration (and its limits), weighted sum + threshold | 🎞️ Neuron firing animation; 🎛️ perceptron weights → boundary |
| P4.2 | The perceptron learning rule and the XOR problem | Linear separability, the first AI winter | 🎛️ Perceptron failing on XOR forever |
| P4.3 | Multi-layer perceptrons | Hidden layers, how layers bend space | 🎛️ Playground: watch hidden layers warp the plane until data is separable |
| P4.4 | Activation functions | Step, sigmoid, tanh, ReLU, Leaky ReLU, GELU, SiLU/Swish and their derivatives | 🎛️ Curve + derivative toggles; effect on a tiny net |
| P4.5 | The forward pass in matrix form | Layers as matmuls, batch dimension, shape tracking | 🎞️ Batch of inputs flowing through layers with shapes labeled |
| P4.6 | Loss functions | MSE, BCE, CE, Huber; connection to MLE | 🎛️ Loss vs. prediction plots |
| P4.7 | Backpropagation: intuition | Credit assignment, "blame" flowing backward | 🎥 Narrated video; 🎞️ glowing gradients flowing back |
| P4.8 | Backpropagation: step by step with numbers | Local gradients, chain rule on a graph | 🎛️ Step-through tiny network with every number visible |
| P4.9 | Build an autograd engine from scratch | A `Value` class, topological sort, backward() | 💻 ~100 lines of Python, run in browser |
| P4.10 | Build an MLP from scratch (NumPy) | Train on MNIST digits without a framework | 💻 Colab; 🎛️ draw a digit, see the prediction |
| P4.11 | Universal approximation | Building any function from ReLU bumps | 🎛️ Add neurons; approximation improves |
| P4.12 | Weight initialization | Symmetry breaking, Xavier/Glorot, He/Kaiming, orthogonal initialization | 🎛️ Activation histograms per layer for each init |
| P4.13 | Optimizers | SGD, momentum, Nesterov, AdaGrad, RMSProp, Adam, AdamW | 🎛️ Optimizer race on a loss surface |
| P4.14 | Learning-rate schedules | Step decay, warmup, cosine, one-cycle, LR range test | 🎛️ Schedule designer + loss curve |
| P4.15 | Batch size and training dynamics | Noise, generalization, gradient accumulation | 🎛️ Batch-size slider on loss curves |
| P4.16 | Vanishing and exploding gradients | Deep chains of multiplications, gradient clipping | 🎞️ Gradient magnitude per layer fading or blowing up |
| P4.17 | Regularization for neural nets | Weight decay, dropout, early stopping, label smoothing | 🎞️ Dropout randomly switching neurons off |
| P4.18 | Data augmentation | Flips, crops, color jitter, mixup | 🎛️ Augmentation preview on a sample image |
| P4.19 | Normalization layers | BatchNorm, LayerNorm, GroupNorm, RMSNorm: which axes they normalize | 🎞️ Tensor cube with the normalized slice highlighted |
| P4.20 | Residual connections | Skip paths, gradient highways, enabling depth | 🎞️ Gradient flow with and without skips |
| P4.21 | Embedding layers | Lookup tables, learned representations | 🎛️ Embedding table row lookup |
| P4.22 | The training recipe and debugging | Overfit one batch, read loss curves, sanity checks | 🖼️ "Loss curve diagnosis" gallery: what each shape means |
| P4.23 | Hyperparameter tuning | Grid, random, Bayesian search, what matters most | 🎞️ Grid vs. random search coverage |
| P4.24 | Modern generalization puzzles | Double descent, implicit regularization, grokking | 🎛️ Test-error curve vs. model size |

---

## Part 5: Computer Vision and CNNs (≈17 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P5.1 | Images as tensors | Pixels, channels, H×W×C, color spaces | 🎛️ Zoom into an image until numbers appear |
| P5.2 | The convolution operation | Sliding kernels, dot products, feature maps | 🎛️ Kernel sliding over an image; edit kernel values |
| P5.3 | Kernels as feature detectors | Edges, blur, sharpen | 🎛️ Apply classic kernels to your own photo |
| P5.4 | Padding, stride and dilation | Output size formula | 🎛️ Output-size calculator with live diagram |
| P5.5 | Multi-channel convolutions and 1×1 convs | Kernels across channels, channel mixing | 🎞️ 3D kernel block sweeping through a volume |
| P5.6 | Pooling and receptive fields | Downsampling, how far each neuron "sees" | 🎛️ Click a neuron, highlight its receptive field |
| P5.7 | Build a CNN | Training on CIFAR-10 in PyTorch | 💻 Colab |
| P5.8 | What do CNNs learn? | Filter visualization, feature maps, saliency, Grad-CAM | 🎛️ Layer-by-layer feature map explorer |
| P5.9 | The CNN architecture tour | LeNet → AlexNet → VGG → Inception → ResNet → DenseNet → MobileNet → EfficientNet → ConvNeXt | 🎞️ Architectures evolving; links to the Model Gallery |
| P5.10 | Transfer learning and fine-tuning | Frozen backbones, feature extraction | 💻 Fine-tune on a small custom dataset |
| P5.11 | Object detection basics | Bounding boxes, IoU, anchors, NMS | 🎛️ IoU calculator; NMS step-through |
| P5.12 | Detection architectures | R-CNN family, YOLO, SSD, DETR | 🖼️ Side-by-side pipeline diagrams |
| P5.13 | Semantic and instance segmentation | FCN, U-Net, Mask R-CNN | 🎞️ U-Net encoder-decoder with skip connections |
| P5.14 | Foundation models for vision | Segment Anything, open-vocabulary detection | 🎛️ Click-to-segment demo (in-browser where feasible) |
| P5.15 | Vision Transformers | Images as patches, ViT, Swin (after Part 7) | 🎞️ Image chopped into a patch sequence |
| P5.16 | Self-supervised vision | Contrastive learning (SimCLR, MoCo), DINO, MAE | 🎞️ Augmented views pulled together in embedding space |
| P5.17 | Adversarial examples and robustness | FGSM, why nets are brittle | 🎛️ Epsilon slider flipping a prediction |

---

## Part 6: Sequences and Language Foundations (≈13 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P6.1 | Text as data | Characters, words, vocabularies, one-hot | 🎛️ Type a sentence, see one-hot vectors |
| P6.2 | N-gram language models | Counting, smoothing, perplexity | 🎛️ Generate text from a bigram model |
| P6.3 | Word embeddings: word2vec | Skip-gram, CBOW, negative sampling | 🎞️ Words drifting into clusters during training |
| P6.4 | Exploring embedding space | Analogies (king − man + woman), GloVe, bias in embeddings | 🎛️ 2D embedding explorer |
| P6.5 | Recurrent Neural Networks | Hidden state, unrolling through time | 🎞️ RNN cell unrolling across a sentence |
| P6.6 | Backprop through time | Vanishing gradients in sequences | 🎛️ Gradient strength vs. distance back in time |
| P6.7 | LSTM | Cell state, forget/input/output gates | 🎛️ Step through gates with live values |
| P6.8 | GRU | Simplified gating, LSTM comparison | 🖼️ Side-by-side cell diagrams |
| P6.9 | Bidirectional and stacked RNNs | Context from both sides, depth | 🖼️ Diagram |
| P6.10 | Character-level language model | Train an RNN to generate names | 💻 Colab; 🎛️ temperature slider on generated names |
| P6.11 | Sequence-to-sequence models | Encoder-decoder for translation, the bottleneck problem | 🎞️ Whole sentence squeezed into one vector |
| P6.12 | Attention (Bahdanau and Luong) | Soft alignment, attention weights | 🎛️ Translation alignment heatmap |
| P6.13 | Temporal convolutions and time series | WaveNet-style dilated convs, forecasting | 🎞️ Dilated convolution tree |

---

## Part 7: Transformers (≈15 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P7.1 | Why transformers? | RNN limits: sequential compute, long-range memory | 🎞️ RNN processing one word at a time vs. transformer all at once |
| P7.2 | Self-attention intuition | Each token looks at every other token | 🎛️ Click a word, see attention lines to others |
| P7.3 | Queries, keys and values step by step | Projections, scores, weights, weighted sum, with real numbers | 🎛️ Step-through with every matrix visible |
| P7.4 | Scaled dot-product attention | Why divide by √d_k, softmax saturation | 🎛️ Toggle scaling, watch softmax become peaky |
| P7.5 | Multi-head attention | Different heads, different relations; concat + project | 🎛️ Head selector over a real sentence |
| P7.6 | Positional encoding | Order matters; sinusoidal and learned encodings | 🎛️ Sinusoidal encoding heatmap; dot-product similarity by distance |
| P7.7 | The transformer block | Attention + FFN + residual + LayerNorm; pre-LN vs. post-LN | 🎞️ Token vector flowing through one block |
| P7.8 | Masking | Padding masks, causal masks | 🎛️ Attention matrix with causal triangle toggle |
| P7.9 | Encoder, decoder and cross-attention | "Attention Is All You Need" full walkthrough | 🎥 Narrated walkthrough of the original architecture |
| P7.10 | Three families | Encoder-only (BERT), decoder-only (GPT), encoder-decoder (T5): objectives and uses | 🖼️ Comparison chart |
| P7.11 | Build a GPT from scratch | Character-level then subword; ~300 lines of PyTorch | 💻 Colab; 🎥 code-along video |
| P7.12 | The cost of attention | O(n²) memory and compute | 🎛️ Sequence-length slider vs. memory |
| P7.13 | Efficient attention variants | Sparse, sliding window, linear attention | 🎞️ Different attention patterns as matrices |
| P7.14 | Modern positional methods: RoPE and ALiBi | Rotations encode relative position | 🎛️ Vectors rotating by position; dot product depends only on offset |
| P7.15 | Transformers beyond text | ViT, audio (Whisper), time series, proteins | 🖼️ "Everything is tokens" diagram |

---

## Part 8: Generative Models (≈16 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P8.1 | Generative vs. discriminative models | Modeling p(x) vs. p(y\|x) | 🖼️ Diagram |
| P8.2 | Autoencoders | Bottleneck, reconstruction, latent space | 🎛️ MNIST latent space: hover to decode |
| P8.3 | Variational Autoencoders | Probabilistic latent, ELBO, reparameterization trick | 🎛️ Latent interpolation between two digits |
| P8.4 | GANs | Generator vs. discriminator game, training instability | 🎞️ 1D GAN: generated distribution chasing the real one |
| P8.5 | GAN variants | DCGAN, WGAN, conditional GAN, CycleGAN, StyleGAN | 🖼️ Gallery + Model Gallery links |
| P8.6 | Autoregressive image models and flows | PixelCNN, normalizing flows (brief) | 🎞️ Pixels generated one at a time |
| P8.7 | Diffusion: intuition | Add noise gradually, learn to remove it | 🎛️ Slider from clean image to pure noise and back |
| P8.8 | DDPM: the math | Forward process, noise prediction objective, sampling | 🎞️ 2D point cloud diffusing and being denoised |
| P8.9 | Score-based view and faster sampling | Score functions, SDE view, DDIM | 🎛️ Vector field of scores over 2D data |
| P8.10 | Conditioning and classifier-free guidance | Text conditioning, guidance scale | 🎛️ Guidance-scale slider on pre-generated grids |
| P8.11 | Latent diffusion (Stable Diffusion) | VAE + U-Net + text encoder | 🎞️ Full pipeline animation |
| P8.12 | Diffusion Transformers and flow matching | DiT, rectified flow, straighter paths | 🎞️ Curved vs. straight sampling trajectories |
| P8.13 | CLIP and contrastive image-text learning | Shared embedding space, zero-shot classification | 🎛️ Similarity matrix of images × captions |
| P8.14 | Video, audio and 3D generation | Temporal consistency, NeRF, Gaussian splatting (overview) | 🎥 Overview video |
| P8.15 | Evaluating generative models | FID, IS, CLIP score, human eval | 🖼️ Metric explainer |
| P8.16 | Ethics of generative media | Deepfakes, watermarking, consent, copyright | 🖼️ Discussion lesson |

---

## Part 9: Reinforcement Learning Essentials (≈11 lessons)

Needed before RLHF and reasoning models in Part 10.

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P9.1 | The RL setup | Agent, environment, state, action, reward, MDP, return and discounting | 🎛️ Gridworld you can play yourself |
| P9.2 | Exploration vs. exploitation | Multi-armed bandits, ε-greedy, UCB | 🎛️ Slot-machine bandit game |
| P9.3 | Value functions and the Bellman equation | V and Q, Bellman equations (returns and discounting from P9.1) | 🎞️ Values propagating across the grid |
| P9.4 | Q-learning | Temporal difference learning | 🎛️ Watch the agent learn in gridworld, live |
| P9.5 | Deep Q-Networks | Replay buffer, target networks | 🎥 Agent playing a simple game over training |
| P9.6 | Policy gradients | REINFORCE, baselines | 🎞️ Policy probability bars shifting toward rewarded actions |
| P9.7 | Actor-critic and PPO | Advantage, clipped objective | 🎛️ PPO clipping region plot |
| P9.8 | Model-based RL and planning | MCTS, AlphaGo/AlphaZero/MuZero, learned world models (Dreamer) | 🎞️ Search tree expanding |
| P9.10 | Continuous control and maximum-entropy RL | DDPG, TD3, SAC: off-policy actor-critics for continuous actions | 🎛️ Q-function landscape with the actor climbing it |
| P9.11 | Offline RL and learning from demonstrations | Behaviour cloning, DAgger, distribution shift, CQL/IQL, Decision Transformer | 🎞️ Cloned policy drifting off the expert's path |
| P9.9 | RL for language models (bridge) | Text generation as an MDP, reward models | 🖼️ Bridge diagram to Part 10D |

---

## Part 10: Large Language Models (≈44 lessons)

The capstone. Architecture lessons use **open-weight models with published details** as examples, because closed models don't disclose their architectures.

### Module 10A: Building Blocks (5)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P10.A1 | What is a Large Language Model? | Next-token prediction at scale, base vs. chat models | 🎛️ Token probability viewer (small model in browser) |
| P10.A2 | Tokenization deep dive | BPE merges, WordPiece, Unigram/SentencePiece, byte-level | 🎛️ BPE merge animation on your own text |
| P10.A3 | Tokenization quirks | Numbers, spaces, multilingual cost, why LLMs struggle to spell | 🎛️ Tokenizer comparison across languages |
| P10.A4 | The residual stream view | Embeddings in, layers read and write, unembedding out | 🎞️ Residual stream as a highway with layers as on-ramps |
| P10.A5 | Decoding strategies | Greedy, beam, temperature, top-k, top-p, min-p, repetition penalty | 🎛️ Live sliders reshaping the probability bar chart |

### Module 10B: Pretraining (8)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P10.B1 | Pretraining data | Web crawls, filtering, deduplication, mixtures, licensing | 🎞️ Funnel from raw crawl to clean tokens |
| P10.B2 | The pretraining objective and loss curves | Causal LM loss, what the curve tells you | 🎛️ Annotated real loss curves |
| P10.B3 | Scaling laws | Kaplan, Chinchilla compute-optimal training, data constraints | 🎛️ Compute-budget calculator → optimal params/tokens |
| P10.B4 | Counting compute and memory | FLOPs ≈ 6ND, memory for weights, gradients, optimizer, activations | 🎛️ "Will it fit on my GPU?" calculator |
| P10.B5 | Mixed-precision training | fp16/bf16/fp8, loss scaling, master weights | 🎞️ Values falling outside fp16 range |
| P10.B6 | Distributed training | Data, tensor, pipeline, sequence parallelism; FSDP/ZeRO | 🎞️ Animated GPU grid with shards moving |
| P10.B7 | Training stability | Loss spikes, warmup, z-loss, QK-norm, gradient clipping | 🖼️ Spike gallery and fixes |
| P10.B8 | Hardware for deep learning | GPUs, TPUs, memory bandwidth, the roofline model | 🎛️ Roofline plot |

### Module 10C: Modern Architecture (8)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P10.C1 | Anatomy of a modern decoder | Llama-style block: RMSNorm, SwiGLU, RoPE, no biases | 🎞️ Diff animation: 2017 transformer → modern block |
| P10.C2 | The KV cache | Avoiding recomputation during generation, memory cost | 🎞️ Cache growing token by token |
| P10.C3 | MQA, GQA and MLA | Sharing or compressing keys and values | 🎛️ Heads-sharing diagram with memory meter |
| P10.C4 | FlashAttention | Memory hierarchy, tiling, IO-awareness | 🎞️ Tiles moving between HBM and SRAM |
| P10.C5 | Mixture of Experts | Router, top-k experts, load balancing, sparse compute | 🎛️ Tokens routed to experts, live load bars |
| P10.C6 | Long context | RoPE scaling, sliding windows, ring attention, "lost in the middle" | 🎛️ Needle-in-a-haystack visual |
| P10.C7 | State space models and alternatives | S4, Mamba, RWKV, hybrids | 🎞️ Recurrent scan vs. attention |
| P10.C8 | Architecture reading lab | Read a real config file and model code, line by line | 💻 Annotated walkthrough of an open-weight model's code |

### Module 10D: Post-training and Alignment (6)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P10.D1 | From base model to assistant | Supervised fine-tuning, instruction data, chat templates | 🎛️ Same prompt to base vs. instruction-tuned model |
| P10.D2 | Reward models and RLHF | Preference data, Bradley-Terry, PPO with KL penalty | 🎞️ Full RLHF pipeline animation |
| P10.D3 | Direct Preference Optimization and friends | DPO, IPO, KTO, ORPO: RLHF without a separate RL loop | 🖼️ Derivation with progressive disclosure |
| P10.D4 | AI feedback and constitutional methods | RLAIF, rule-guided self-critique | 🖼️ Pipeline diagram |
| P10.D5 | Reasoning models | Chain of thought, RL with verifiable rewards, GRPO, test-time compute | 🎛️ Accuracy vs. "thinking budget" plot |
| P10.D6 | Reward hacking and alignment challenges | Goodhart's law, sycophancy, specification gaming | 🎞️ Classic specification-gaming examples |

### Module 10E: Adapting and Using LLMs (7)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P10.E1 | Prompting techniques | Zero-/few-shot, chain of thought, self-consistency, structured output | 🎛️ Prompt playground (pre-computed outputs, no API cost) |
| P10.E2 | In-context learning | Why it works, induction heads (link to 10G) | 🎞️ Pattern-copying animation |
| P10.E3 | Parameter-efficient fine-tuning | LoRA, QLoRA, adapters, prefix/prompt tuning | 🎛️ Big frozen W + small trainable B×A, rank slider with param count |
| P10.E4 | Embedding models and semantic search | Contrastive training, cosine search | 🎛️ Search a small corpus in browser |
| P10.E5 | Retrieval-Augmented Generation | Chunking, vector databases, HNSW, reranking, evaluation | 🎞️ Query → retrieve → augment → generate pipeline |
| P10.E6 | Tool use and agents | Function calling, ReAct loop, planning, failure modes | 🎞️ Agent loop with tool calls appearing |
| P10.E7 | Multimodal LLMs | Vision encoder + projector + LLM, audio and video inputs | 🎞️ Image patches becoming "tokens" in the prompt |

### Module 10F: Efficiency and Deployment (4)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P10.F1 | Quantization | INT8/INT4, GPTQ, AWQ, GGUF, quality trade-offs | 🎛️ Bit-width slider on a weight histogram |
| P10.F2 | Distillation and small models | Teacher-student, synthetic data | 🖼️ Diagram |
| P10.F3 | Inference serving | Continuous batching, PagedAttention, speculative decoding | 🎞️ Draft model proposing, big model verifying |
| P10.F4 | Running LLMs locally | Hardware sizing, local runtimes | 💻 Guided setup |

### Module 10G: Evaluation, Safety and Interpretability (6)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P10.G1 | Evaluating LLMs | Benchmarks, contamination, LLM-as-judge, human preference arenas | 🖼️ Benchmark anatomy |
| P10.G2 | Hallucination and factuality | Why models confabulate, mitigation | 🖼️ Case studies |
| P10.G3 | Safety, bias and misuse | Red-teaming, jailbreaks (defensive view), bias measurement | 🖼️ Discussion lesson |
| P10.G4 | Mechanistic interpretability I | Attention patterns, induction heads, circuits | 🎛️ Attention-head explorer on a small model |
| P10.G5 | Mechanistic interpretability II | Superposition, sparse autoencoders, features, probing | 🎛️ Superposition toy model |
| P10.G6 | LLMs and society | Labor, copyright, environmental cost, open vs. closed | 🖼️ Discussion lesson |

---

## Part 11: Electives and Advanced Topics (≈11 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P11.1 | Graph Neural Networks | Message passing, GCN, GAT | 🎞️ Messages flowing between nodes |
| P11.2 | Speech and audio | Spectrograms, wav2vec, Whisper | 🎛️ Live microphone spectrogram |
| P11.3 | Recommender systems | Collaborative filtering, two-tower models | 🎛️ Movie embedding explorer |
| P11.4 | Deep learning for time series | Forecasting, transformers for series | 💻 Colab |
| P11.5 | Self-supervised learning theory | Pretext tasks, collapse, JEPA | 🖼️ Diagram |
| P11.6 | Meta-learning and few-shot learning | MAML, prototypical networks | 🎞️ Prototypes in embedding space |
| P11.7 | Privacy and federated learning | Differential privacy, federated averaging | 🎞️ Phones training locally, sharing updates |
| P11.8 | Pruning and model compression | Magnitude pruning, lottery ticket hypothesis | 🎛️ Prune-percentage slider vs. accuracy |
| P11.9 | Neural ODEs and continuous models | Depth as time | 🎞️ Continuous flow of data |
| P11.10 | AI for science | AlphaFold, weather models, materials | 🎥 Overview video |
| P11.11 | World models and embodied AI | Robotics, simulation, video world models | 🎥 Overview video |

---

## Part 12: Practical ML Engineering (≈9 lessons)

| ID | Lesson | Key ideas | Signature visual |
|---|---|---|---|
| P12.1 | The ML project lifecycle | Problem framing → data → model → deploy → monitor | 🖼️ Lifecycle loop |
| P12.2 | Data collection and labeling | Label quality, annotation guidelines, active learning | 🖼️ Diagram |
| P12.3 | Experiment tracking and reproducibility | Configs, logging, seeds, versioning | 💻 Demo |
| P12.4 | Deploying models | APIs, ONNX, mobile/edge, serverless | 🖼️ Deployment options map |
| P12.5 | Monitoring and drift | Data drift, concept drift, alerts | 🎛️ Drifting distribution animation |
| P12.6 | Explainability | SHAP, LIME, feature importance | 🎛️ SHAP waterfall |
| P12.7 | Fairness | Fairness metrics, their trade-offs | 🎛️ Threshold sliders per group |
| P12.8 | How to read a research paper | Three-pass method, reading figures and equations | 🖼️ Annotated paper |
| P12.9 | Building a portfolio | Projects, write-ups, open source | 🖼️ Guide |

---

## Capstone Projects

Each comes with a starter notebook, milestones and a reference solution.

1. **Digit recognizer from scratch:** NumPy MLP, no frameworks (after Part 4)
2. **Image classifier for your own photos:** transfer learning plus deployment as a web demo (Part 5)
3. **Name generator:** character-level RNN, then a transformer (Parts 6–7)
4. **Build and train a tiny GPT:** on a public-domain text corpus (Part 7)
5. **Train a tiny diffusion model:** on small images such as MNIST or emoji (Part 8)
6. **Fine-tune a small LLM with LoRA:** for a specific task (Part 10E)
7. **Build a RAG question-answering system:** over this site's own lessons (Part 10E)
8. **Gridworld to game-playing agent:** Q-learning to DQN (Part 9)

---

## Cross-cutting Content (not lessons)

- **Model Gallery:** architecture cards for about 60 influential models (see `MODEL_GALLERY.md`)
- **Glossary:** every term, with hover definitions inside lessons
- **Cheat sheets:** one printable page per module
- **Paper reading guides:** annotated walkthroughs of ~25 landmark papers
- **Concept map:** interactive prerequisite graph of all lessons
- **Flashcards:** spaced-repetition review built from each lesson's key ideas

---

## Learning Paths

| Path | For | Lessons (approx.) | Route |
|---|---|---|---|
| **Complete** | Students with time who want everything | ~255 | Everything, in order |
| **Deep Learning Core** | The main backbone | ~100 | P0 → P1 (B, C, D, E, F) → P2.6–2.7 → P3.A → P4 → P5.1–5.10 → P6.1–6.12 → P7 |
| **Fast Track to LLMs** | Programmers who want to understand LLMs | ~55 | P1.B1–B6, B14, C1–C5, C10, D10, E3 → P4.1–4.13, 4.19–4.21 → P6.1, 6.3 → P7.1–7.11, 7.14 → P10 (all) |
| **Math Refresher** | People who know ML but forgot the math | ~60 | Part 1 only |
| **Code-First Practitioner** | Engineers who learn by building | ~45 | All 💻 lessons + capstones, with math shown on demand |
| **Generative AI** | Creators interested in images and media | ~40 | Core essentials → P5.1–5.8 → P7 → P8 |
