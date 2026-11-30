# Model Gallery: Plan

The Model Gallery is a set of **architecture cards** for influential models, separate from the lessons. Lessons teach concepts; cards show how real models put those concepts together and *why* their designers made each choice. Every card links back to the lessons it relies on, and lessons link to the cards that use them.

## Card Template

Every card has the same sections, so students can compare models side by side.

1. **At a glance:** year, authors/organization, paper link, domain, parameter count, license or availability
2. **The problem it solved:** what was broken or impossible before it (2–4 sentences)
3. **Architecture diagram:** our own redrawn SVG, never a copied paper figure, with clickable components that link to lessons
4. **Key ideas:** 3–5 innovations, each one sentence plus a link to the lesson that explains it
5. **Design rationale:** *why* each choice was made, which alternatives the authors considered or ablated, and the trade-offs
6. **Training recipe:** data, objective, compute, notable tricks
7. **Results and impact:** what it achieved and what it changed in the field
8. **Limitations:** what it got wrong and what later models fixed
9. **Family tree:** what it built on and what built on it (mini timeline)
10. **Try it:** in-browser demo or Colab notebook where possible
11. **Read more:** original paper, our annotated paper guide if one exists, and good blog posts

Optional: a **"Compare with…"** toggle that shows two cards' diagrams side by side (e.g. VGG vs. ResNet, GPT-2 vs. a modern decoder).

## Rules

- **Only state what is published.** For closed models (GPT-4 family, Claude, Gemini, etc.) the architecture is not public. Cover them in a "Frontier models timeline" page with capabilities and public facts only, never guessed architectures.
- **Redraw every diagram** in the site's visual style, and cite the source paper.
- **Stamp each card with a "last reviewed" date.** LLM cards go stale quickly; review them every quarter.

## Card List (≈60 cards)

### Foundations and Early Networks
| Model | Year | Why it matters |
|---|---|---|
| Perceptron (Rosenblatt) | 1958 | First learning machine; its limits shaped decades of research |
| Neocognitron (Fukushima) | 1980 | Hierarchical, convolution-like vision model; ancestor of CNNs |
| LeNet-5 (LeCun et al.) | 1998 | Practical CNN for digit recognition; the conv–pool–FC template |
| LSTM (Hochreiter & Schmidhuber) | 1997 | Gated memory that solved vanishing gradients in RNNs |

### The Deep Learning Revolution in Vision
| Model | Year | Why it matters |
|---|---|---|
| AlexNet | 2012 | Won ImageNet by a large margin with GPUs, ReLU and dropout; started the deep learning boom |
| VGG | 2014 | Showed that depth with small 3×3 filters works; simple and uniform design |
| GoogLeNet / Inception | 2014 | Multi-branch modules and 1×1 convolutions for efficiency |
| ResNet | 2015 | Residual connections made 100+ layer networks trainable |
| U-Net | 2015 | Encoder–decoder with skip connections; segmentation workhorse, later the backbone of diffusion |
| Faster R-CNN | 2015 | Two-stage detection with region proposal networks |
| YOLO | 2015–16 | Real-time single-pass detection |
| DenseNet | 2016 | Dense connectivity and feature reuse |
| MobileNet | 2017 | Depthwise separable convolutions for phones |
| EfficientNet | 2019 | Compound scaling of depth, width and resolution |
| ViT | 2020 | Pure transformer on image patches; vision meets NLP |
| DETR | 2020 | Detection as set prediction with transformers; no anchors or NMS |
| Swin Transformer | 2021 | Hierarchical windowed attention for vision |
| ConvNeXt | 2022 | Modernized CNN that matched vision transformers, which raised the question of what actually matters |
| Segment Anything (SAM) | 2023 | Promptable segmentation foundation model |

### Language Before Transformers
| Model | Year | Why it matters |
|---|---|---|
| word2vec | 2013 | Efficient word embeddings; vector arithmetic on meaning |
| GRU | 2014 | Simpler gated RNN |
| Seq2seq (Sutskever et al.) | 2014 | Encoder–decoder for translation |
| Bahdanau Attention | 2014 | First neural attention; fixed the seq2seq bottleneck |
| GloVe | 2014 | Embeddings from global co-occurrence statistics |
| ELMo | 2018 | Contextual embeddings from bidirectional LSTMs |

### The Transformer Era
| Model | Year | Why it matters |
|---|---|---|
| Transformer ("Attention Is All You Need") | 2017 | Attention-only architecture; the foundation of modern AI |
| GPT-1 | 2018 | Generative pretraining, then fine-tuning |
| BERT | 2018 | Masked-language-model pretraining; encoder-only; dominated NLP benchmarks |
| GPT-2 | 2019 | Scale plus zero-shot behavior; staged release debate |
| RoBERTa | 2019 | Showed BERT was undertrained: training recipe matters |
| T5 | 2019 | "Every task is text-to-text"; systematic study of design choices |
| GPT-3 | 2020 | 175B parameters; in-context few-shot learning |
| Whisper | 2022 | Robust speech recognition from weakly supervised data |

### Scaling, Alignment and Open-Weight LLMs
| Model | Year | Why it matters |
|---|---|---|
| Chinchilla | 2022 | Compute-optimal scaling: more tokens, fewer parameters |
| InstructGPT | 2022 | RLHF turned a base model into a helpful assistant |
| LLaMA (1, 2, 3 family) | 2023–24 | Openly released weights; the reference "modern decoder" (RMSNorm, SwiGLU, RoPE, GQA) |
| Mistral 7B | 2023 | Sliding-window attention and GQA; strong small model |
| Mixtral 8×7B | 2023–24 | Open sparse mixture-of-experts |
| Mamba | 2023 | Selective state-space model; attention alternative |
| LLaVA | 2023 | Simple vision-language recipe: vision encoder + projector + LLM |
| DeepSeek-V2 / V3 | 2024 | Multi-head latent attention, fine-grained MoE, efficient training |
| DeepSeek-R1 | 2025 | Reasoning learned largely through RL (GRPO) with openly published details |
| Gemma / Qwen / Phi families | 2023– | Small and mid-size open models; data quality and distillation |
| Frontier models timeline (closed) | 2022– | GPT-4 family, Claude, Gemini: capabilities and public facts only |

> Add newer open-weight models with published technical reports as they appear. Review this list every quarter.

### Generative Models
| Model | Year | Why it matters |
|---|---|---|
| GAN (Goodfellow et al.) | 2014 | Adversarial training |
| VAE (Kingma & Welling) | 2013 | Variational inference meets neural nets |
| DCGAN | 2015 | Convolutional GAN design rules that made training work |
| StyleGAN (1–3) | 2018–21 | Style-based generator; photorealistic faces |
| CycleGAN | 2017 | Unpaired image-to-image translation |
| DDPM | 2020 | Made diffusion competitive with GANs |
| CLIP | 2021 | Contrastive image–text pretraining; zero-shot vision |
| DALL·E (1, 2) | 2021–22 | Text-to-image goes mainstream |
| Latent Diffusion / Stable Diffusion | 2021–22 | Diffusion in a compressed latent space; open release |
| DiT (Diffusion Transformer) | 2022 | Transformers replace U-Nets in diffusion |

### Reinforcement Learning and Science
| Model | Year | Why it matters |
|---|---|---|
| DQN (Atari) | 2013–15 | Deep RL from pixels |
| AlphaGo | 2016 | Beat a world champion at Go |
| AlphaZero | 2017 | Self-play from scratch across games |
| MuZero | 2019 | Planning with a learned model |
| AlphaFold 2 | 2020–21 | Solved protein structure prediction at near-experimental accuracy |

### Key Techniques (cards in the same format)
Some "techniques" changed the field as much as models did, so they get cards too: **Dropout** (2012/14), **Batch Normalization** (2015), **Adam** (2014), **Layer Normalization** (2016), **LoRA** (2021), **FlashAttention** (2022), **QLoRA** (2023), **DPO** (2023), **Speculative Decoding** (2022–23), **RoPE** (2021).

## Signature Gallery Features

- **Interactive timeline:** every card on a zoomable 1958→today timeline, filterable by domain
- **Family tree graph:** "built on" edges between cards (e.g. Transformer → BERT → RoBERTa)
- **Size chart:** parameter counts and training compute on a log scale (published figures only)
- **Side-by-side compare:** two architectures with their differences highlighted
