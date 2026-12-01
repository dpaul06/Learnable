// P2.7: the data behind TrainingLoopDiagram.svelte. Plain data so a test can check that every step has a code line.

export type Kind = 'loop' | 'mode' | 'data' | 'forward' | 'gradient' | 'update';

export interface Step {
  name: string;
  kind: Kind;
  code: string;
  text: string;
}

export const kindLabel = (k: Kind): string =>
  ({ loop: 'loop', mode: 'mode switch', data: 'data', forward: 'forward', gradient: 'gradient', update: 'update' })[k];

export const STEPS: Step[] = [
  {
    name: 'Start an epoch',
    kind: 'loop',
    code: 'for epoch in range(num_epochs):',
    text: 'An epoch is one full pass over the training data. Training runs for a number of epochs that you choose.',
  },
  {
    name: 'Training mode',
    kind: 'mode',
    code: 'model.train()',
    text: 'Switches layers such as dropout and batch normalization to their training behaviour. A new model is already in training mode, but after an evaluation you must switch back.',
  },
  {
    name: 'Get a batch',
    kind: 'data',
    code: 'for xb, yb in train_loader:',
    text: 'The DataLoader hands over one batch: inputs xb and targets yb. With shuffle=True the examples come in a new random order every epoch.',
  },
  {
    name: 'Forward pass',
    kind: 'forward',
    code: 'pred = model(xb)',
    text: 'The model turns the inputs into predictions. Call the model like a function. PyTorch records the operations so it can compute gradients later.',
  },
  {
    name: 'Loss',
    kind: 'forward',
    code: 'loss = loss_fn(pred, yb)',
    text: 'Compares the predictions with the targets and gives one number for the whole batch: the average loss. Small is good.',
  },
  {
    name: 'Clear old gradients',
    kind: 'gradient',
    code: 'optimizer.zero_grad()',
    text: 'Gradients add up in each parameter\'s .grad every time you call backward. Clear what the last batch left, or this batch\'s gradient will be mixed with it.',
  },
  {
    name: 'Backward pass',
    kind: 'gradient',
    code: 'loss.backward()',
    text: 'Computes the gradient of the loss with respect to every parameter and stores it in the parameter\'s .grad. No parameter changes yet.',
  },
  {
    name: 'Update',
    kind: 'update',
    code: 'optimizer.step()',
    text: 'Reads each .grad and changes the parameters: for plain SGD, each parameter becomes itself minus the learning rate times its gradient.',
  },
  {
    name: 'Evaluation mode',
    kind: 'mode',
    code: 'model.eval()',
    text: 'Switches dropout and batch normalization to their evaluation behaviour, so the same input always gives the same output.',
  },
  {
    name: 'No gradients',
    kind: 'mode',
    code: 'with torch.no_grad():',
    text: 'Tells PyTorch not to record operations. Validation never calls backward, so recording would only waste memory and time.',
  },
  {
    name: 'Validate',
    kind: 'forward',
    code: 'val = loss_fn(model(xv), yv)',
    text: 'The same forward pass and loss on held-out data. There is no zero_grad, backward or step: the model is measured, not changed.',
  },
];

export const CODE: { text: string; step: number }[] = [
  { text: 'for epoch in range(num_epochs):', step: 0 },
  { text: '    model.train()', step: 1 },
  { text: '    for xb, yb in train_loader:', step: 2 },
  { text: '        pred = model(xb)', step: 3 },
  { text: '        loss = loss_fn(pred, yb)', step: 4 },
  { text: '        optimizer.zero_grad()', step: 5 },
  { text: '        loss.backward()', step: 6 },
  { text: '        optimizer.step()', step: 7 },
  { text: '    model.eval()', step: 8 },
  { text: '    with torch.no_grad():', step: 9 },
  { text: '        for xv, yv in val_loader:', step: 10 },
  { text: '            val = loss_fn(model(xv), yv)', step: 10 },
];
