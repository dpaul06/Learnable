// P12.1: the seven stages of the loop and what the made-up late-delivery case shows in each one.
// Every number in `caseNote` is built from lifecycleData.json (written by scripts/p12-1-case.py), so text and data cannot drift apart.
import D from './lifecycleData.json';

export type Stage = {
  name: string;
  short: string;
  questions: string[];
  outputs: string;
  failure: string;
  taught: string;
  back: string;
  caseNote: string;
};

const f0 = (x: number) => Math.round(x).toLocaleString('en-US');
const f1 = (x: number) => x.toFixed(1);
const f3 = (x: number) => x.toFixed(3);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export const T = {
  rateTest: pct(D.late_rate.test), rateLive: `${(D.late_rate.live * 100).toFixed(2)}%`,
  noneVal: f0(D.dev.none_cost), allVal: f0(D.cost_flag_all.val), noneTest: f0(D.cost_flag_none.test),
  ruleKm: D.rule_km, ruleVal: D.dev.rule_cost.toFixed(2), ruleValAuc: f3(D.dev.rule_auc), ruleTest: f1(D.rule.test.cost),
  v1Auc: f3(D.dev.v1_auc), v1Cost: D.dev.v1_cost.toFixed(2), v1Below: f1(D.dev.v1_below_rule_pct),
  v2Auc: f3(D.dev.v2_auc), v2Cost: D.dev.v2_cost.toFixed(2), v2Test: f1(D.v2.test.cost),
  t: D.v2.t.toFixed(2),
  halfCost: f0((D.v2.grid_val['0.5'][0] + D.v2.grid_val['0.5'][1] + 8 * D.v2.grid_val['0.5'][2]) / 4),
  halfRec: f3(D.v2.grid_val['0.5'][0] / (D.v2.grid_val['0.5'][0] + D.v2.grid_val['0.5'][2])),
  bestValCost: f0(D.v2.val_cost),
  leakAuc: f3(D.dev.leak.auc_with_wait), leakOff: f0(D.dev.leak.cost_offline), leakReal: f0(D.dev.leak.cost_real),
  zoneBn: D.slices_val.zone_b.n, zoneBMisses: D.slices_val.zone_b.tab[2], allMisses: D.slices_val.all.tab[2],
  actModel: f1(D.acting.model_cost), actRule: f1(D.acting.rule_cost), actNone: f0(D.acting.none_cost),
  wk22pred: f3(D.live_weeks.find((w) => w.week === 22)!.mean_pred), wk22rate: f3(D.live_weeks.find((w) => w.week === 22)!.late_rate),
  flagObs: `${Math.round(D.loop.flag_rate_obs * 100)}%`, flagTrue: `${Math.round(D.loop.flag_rate_true * 100)}%`,
  costObs: f1(D.loop.cost_obs), costTrue: f1(D.loop.cost_true),
};

export const STAGES: Stage[] = [
  {
    name: 'Framing', short: 'Frame',
    questions: [
      'Is machine learning needed, or would a rule or a table do?',
      'Which decision will the prediction change, and who acts on it?',
      'What does each kind of mistake cost, and what is “good enough”?',
    ],
    outputs: 'A one-page problem statement: the decision, the business metric, the ML metric, the cost of each error and the number to beat.',
    failure: 'Building a model whose output nobody acts on, or improving an ML metric that is not the business goal.',
    taught: 'P3.A1 (the setup), P3.A9 (metrics and costs); this lesson',
    back: 'Reached again from Monitoring when the world or the goal changes.',
    caseNote: `Decision: alert the dispatcher when an order will probably arrive more than 10 minutes late. Business metric: cost per 1,000 orders, 8 for each late order nobody warned about and 1 for each alert. On the validation weeks, doing nothing costs ${T.noneVal} and alerting on every order costs ${T.allVal}.`,
  },
  {
    name: 'Data', short: 'Data',
    questions: [
      'What is known at the moment the prediction must be made?',
      'Where do the labels come from, and do they mean the target?',
      'Does the split copy the way the model will be used?',
    ],
    outputs: 'A dataset with a written source, a label definition and a split by time, plus a datasheet.',
    failure: 'Leakage: a feature that is only known after the event, or a random split for a model that must predict the future.',
    taught: 'P12.2 (collection and labels), P3.A4 (splits), P3.A11 (leakage), P2.5 (wrangling)',
    back: 'Often reached again from Evaluation: more or better data beats a fancier model.',
    caseNote: `24 weeks of 1,000 invented orders. Weeks 1 to 12 train, 13 to 16 validate (all development choices), 17 to 20 test (opened once) and 21 to 24 are the live weeks. A tempting feature, the minutes the courier waited at the restaurant, is only recorded after pickup. With it the validation AUC is ${T.leakAuc}; at order time it is unknown, and the cost is ${T.leakReal} instead of the ${T.leakOff} the validation weeks promised.`,
  },
  {
    name: 'Baseline', short: 'Baseline',
    questions: [
      'What is the simplest rule that could work, and how well does it do?',
      'What does the current process score on the business metric?',
      'Do data, model and metric flow through one working pipeline?',
    ],
    outputs: 'One or two simple baselines scored on the business metric, and a pipeline that runs end to end.',
    failure: 'Skipping it, so that a score such as “AUC 0.8” has nothing to be compared with.',
    taught: 'P3.A9 and P3.A10 (the majority-class baseline), P12.3 (tracking runs)',
    back: 'A baseline that is already good enough sends you back to Framing: maybe no model is needed.',
    caseNote: `Rule: alert when the distance is at least ${T.ruleKm} km (the cut-off with the lowest cost on the training weeks). Validation weeks: cost ${T.ruleVal} against ${T.noneVal} for doing nothing, and AUC ${T.ruleValAuc}. Any model has to beat ${T.ruleVal}.`,
  },
  {
    name: 'Model and error analysis', short: 'Model',
    questions: [
      'Which simple model and features come first?',
      'Where are the mistakes: which groups of orders have most of them?',
      'Is the next gain from features, labels, data or the model?',
    ],
    outputs: 'A model, and a list of its errors grouped by cause with a chosen next step.',
    failure: 'Tuning hyperparameters when the real problem is a missing feature or bad labels; reporting only an average.',
    taught: 'P3.A7 (logistic regression), P3.A5 (bias and variance), P12.3 (experiments), feature importance (P12.6)',
    back: 'Feeds Data (new features, more labels) and itself, many times per project.',
    caseNote: `Model 1 (distance, peak hour, rain, kitchen queue), on the validation weeks: AUC ${T.v1Auc}, cost ${T.v1Cost}, only ${T.v1Below}% below the rule. Hilly zone B holds only ${T.zoneBn} of the 4,000 orders but ${T.zoneBMisses} of the ${T.allMisses} missed late orders. Model 2 adds zone B and distance times zone B: AUC ${T.v2Auc}, cost ${T.v2Cost} on the same weeks.`,
  },
  {
    name: 'Evaluation', short: 'Evaluate',
    questions: [
      'Does the model beat the baseline on the business metric, on later data?',
      'Which threshold do the error costs choose?',
      'Does it hold on the groups that matter, and how uncertain is the number?',
    ],
    outputs: 'One report on the untouched test weeks, a chosen threshold and a go or no-go decision.',
    failure: 'Using the default 0.5, tuning on the test set, or reading only the average.',
    taught: 'P3.A4, P3.A9, P3.A10, P1.D13 (A/B tests), P12.7 (fairness)',
    back: 'Sends you back to Model, Data or even Framing.',
    caseNote: `The cost table picks the threshold on the validation weeks: ${T.t}, not 0.5 (there, at 0.5, recall is only ${T.halfRec} and the cost ${T.halfCost}, against ${T.bestValCost} at ${T.t}). The test weeks are then opened once: ${T.v2Test} for Model 2 against ${T.ruleTest} for the rule and ${T.noneTest} for doing nothing. Go.`,
  },
  {
    name: 'Deployment', short: 'Deploy',
    questions: [
      'Batch or online: how soon is the prediction needed?',
      'Is every feature computed the same way in training and in serving?',
      'How is it tried on real traffic (shadow mode, A/B test) and rolled back?',
    ],
    outputs: 'A running service or scheduled job, a rollout plan and a way back.',
    failure: 'Training and serving compute a feature differently; switching on for everyone at once.',
    taught: 'P12.4 (deploying models), P1.D13 (A/B tests)',
    back: 'A failed shadow week sends you back to Data or Model.',
    caseNote: `Scored online at order time, because a nightly batch would arrive after the order is gone. Week 21 is a shadow week: the model scores and logs, nobody acts. In weeks 22 to 24 the dispatcher acts on alerts.`,
  },
  {
    name: 'Monitoring', short: 'Monitor',
    questions: [
      'Do the inputs and the mean prediction still look like training?',
      'When do true labels arrive, and does the model change them?',
      'What triggers a retrain, and when does the framing get rethought?',
    ],
    outputs: 'Dashboards and alerts with an owner, a retraining trigger and fresh labelled data for the next round.',
    failure: 'Silent decay, a feedback loop, or alerts that nobody owns.',
    taught: 'P12.5 (monitoring and drift)',
    back: 'Back to Data (new labels) or Framing (the world or goal moved).',
    caseNote: `Two things change in week 21: it rains on more orders (a feature the model sees) and an unrecorded road closure hits long trips (which it cannot see). The late rate goes from ${T.rateTest} (test weeks) to ${T.rateLive} (live weeks). In week 22 the model's mean predicted risk is ${T.wk22pred} while ${T.wk22rate} of orders were late. Retraining on the labels the alerts left behind flags ${T.flagObs} of later orders instead of ${T.flagTrue}.`,
  },
];
