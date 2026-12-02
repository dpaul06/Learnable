// P5.10: stored results of a real local run (notebooks/P5.10-transfer-learning-and-fine-tuning.ipynb, same code).
// ResNet-18 (torchvision, ImageNet-1k weights), CIFAR-10 subsets of 100 and 500 training images resized to 96x96, 20 epochs, SGD with
// momentum 0.9 and a cosine schedule, a fixed test set of 2,000 images, seeds 0, 1 and 2. Nothing here is computed in the browser.

export const SETUP =
  'Setup: ResNet-18 with ImageNet-1k weights, CIFAR-10 images resized to 96 by 96, 100 or 500 training images (10 or 50 per class), 20 epochs, SGD with momentum, cosine schedule, no augmentation, 3 seeds. Test set: the same 2,000 CIFAR-10 test images for every run. Learning rates were picked on a validation split of the training images. Spread is the sample standard deviation of the 3 seeds. One dataset, one network and one input size: it shows what happened here, not a general ranking.';

export const KINDS: { id: string; name: string; cls: string }[] = [
  {
    "id": "scratch",
    "name": "From scratch",
    "cls": "scratch"
  },
  {
    "id": "feature",
    "name": "Feature extraction",
    "cls": ""
  },
  {
    "id": "layer4",
    "name": "Fine-tune layer4 and head",
    "cls": ""
  },
  {
    "id": "all",
    "name": "Fine-tune all",
    "cls": ""
  },
  {
    "id": "all_hilr",
    "name": "Fine-tune all, one large rate",
    "cls": "second"
  },
  {
    "id": "allbneval",
    "name": "Fine-tune all, BatchNorm in eval mode",
    "cls": "good"
  },
  {
    "id": "feature_noscale",
    "name": "Feature extraction, no mean/std",
    "cls": "second"
  }
];

export const RESULTS: Record<string, Record<string, { accs: number[]; trainable: number; secs: number[] }>> = {
  "10": {
    "scratch": {
      "accs": [
        0.24,
        0.2175,
        0.219
      ],
      "trainable": 11181642,
      "secs": [
        16.6,
        15.3,
        15.6
      ]
    },
    "feature": {
      "accs": [
        0.6215,
        0.596,
        0.5745
      ],
      "trainable": 5130,
      "secs": [
        3.9,
        4.7,
        4.0
      ]
    },
    "layer4": {
      "accs": [
        0.569,
        0.522,
        0.536
      ],
      "trainable": 8398858,
      "secs": [
        7.0,
        8.1,
        6.7
      ]
    },
    "all": {
      "accs": [
        0.515,
        0.493,
        0.487
      ],
      "trainable": 11181642,
      "secs": [
        15.1,
        15.1,
        13.5
      ]
    },
    "all_hilr": {
      "accs": [
        0.3285,
        0.3175,
        0.3205
      ],
      "trainable": 11181642,
      "secs": [
        14.8,
        17.2,
        13.9
      ]
    },
    "allbneval": {
      "accs": [
        0.636,
        0.603,
        0.572
      ],
      "trainable": 11181642,
      "secs": [
        14.0,
        16.0,
        13.2
      ]
    },
    "feature_noscale": {
      "accs": [
        0.493,
        0.4265,
        0.452
      ],
      "trainable": 5130,
      "secs": [
        4.2,
        4.7,
        3.8
      ]
    }
  },
  "50": {
    "scratch": {
      "accs": [
        0.3445,
        0.3455,
        0.344
      ],
      "trainable": 11181642,
      "secs": [
        66.3,
        80.3,
        60.3
      ]
    },
    "feature": {
      "accs": [
        0.741,
        0.7185,
        0.7375
      ],
      "trainable": 5130,
      "secs": [
        18.9,
        23.0,
        17.8
      ]
    },
    "layer4": {
      "accs": [
        0.7055,
        0.6905,
        0.713
      ],
      "trainable": 8398858,
      "secs": [
        39.1,
        38.6,
        34.7
      ]
    },
    "all": {
      "accs": [
        0.6935,
        0.68,
        0.694
      ],
      "trainable": 11181642,
      "secs": [
        73.7,
        81.6,
        78.8
      ]
    },
    "all_hilr": {
      "accs": [
        0.654,
        0.633,
        0.657
      ],
      "trainable": 11181642,
      "secs": [
        80.9,
        88.3,
        73.0
      ]
    },
    "allbneval": {
      "accs": [
        0.7925,
        0.7835,
        0.793
      ],
      "trainable": 11181642,
      "secs": [
        67.1,
        74.4,
        72.5
      ]
    },
    "feature_noscale": {
      "accs": [
        0.591,
        0.5745,
        0.589
      ],
      "trainable": 5130,
      "secs": [
        23.8,
        23.2,
        22.5
      ]
    }
  }
};

export const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
export const spread = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};
