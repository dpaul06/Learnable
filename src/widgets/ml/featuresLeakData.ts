// P3.A11: the "Spot the leak" scenarios. Each answer follows from the lesson's definition:
// a leak is information that will not exist when the model is used, or test information that reaches training.
export type Kind = 'none' | 'target' | 'contam' | 'time';

export const KINDS: { id: Kind; label: string }[] = [
  { id: 'none', label: 'No leak' },
  { id: 'target', label: 'Target leak: a feature built from the outcome or its consequences' },
  { id: 'contam', label: 'Contamination: test information reaches training' },
  { id: 'time', label: 'Time leak: the future reaches the past' },
];

export type Scenario = { id: string; text: string; answer: Kind; explain: string };

export const SCENARIOS: Scenario[] = [
  {
    id: 'collections',
    text: 'Goal: decide when a loan is approved whether it will default. One feature is the number of collection calls made after the loan became overdue.',
    answer: 'target',
    explain:
      'The calls happen because the borrower stopped paying, so the feature is a consequence of the outcome. At approval time it does not exist yet. A model trained with it looks excellent and cannot be used for the real decision.',
  },
  {
    id: 'lot-fill',
    text: 'Goal: predict house prices. Some lot sizes are missing. The mean lot size is computed from the training rows only, and that one number fills the gaps in both the training and the test rows.',
    answer: 'none',
    explain:
      'The fill value was learned from training rows and then reused unchanged, so the test rows had no influence on it. This is the correct procedure. Using the test rows to compute the mean would be the leak.',
  },
  {
    id: 'scale-all',
    text: 'Goal: classify images from 10 000 rows. The mean and standard deviation of each feature are computed over all rows, every row is standardized with them, and only then is the data split into training and test sets.',
    answer: 'contam',
    explain:
      'The test rows helped set the mean and standard deviation that the training rows were scaled with. For a scaler the effect is usually small, but it breaks the rule that every number learned from data comes from the training rows only. Splitting first removes the question.',
  },
  {
    id: 'weekly-shuffle',
    text: 'Goal: forecast next week’s sales of a shop. The weekly rows of three years are shuffled, and 20% of them are picked at random as the test rows.',
    answer: 'time',
    explain:
      'A test week sits between training weeks, so the model has already seen the weeks before and after it. When forecasting for real, the future is not available. Train on the earlier weeks and test on the later ones instead.',
  },
  {
    id: 'patients',
    text: 'Goal: recognise a skin disease in photos. The data hold 5 photos of each of 300 patients. The 1500 photos are shuffled and split at random, so photos of one patient can land in both the training and the test set.',
    answer: 'contam',
    explain:
      'The model can learn to recognise the patient (skin, lighting, camera) instead of the disease, and the test photos then reward it. Keep all photos of a patient on the same side of the split (a group split).',
  },
  {
    id: 'taxi',
    text: 'Goal: predict at booking time how long a taxi trip will take. One feature is the straight-line distance between the pickup point and the destination that the rider typed in when booking.',
    answer: 'none',
    explain:
      'The feature is strong, but it is known at booking time and is not computed from the trip time. A strong feature is not a leak. The question to ask is whether the value will exist at the moment of prediction. The distance actually driven, known only after the trip, would be a leak.',
  },
  {
    id: 'select-all',
    text: 'Goal: classify patients from 1000 measurements taken on 100 patients. The 10 measurements most strongly related to the label are chosen using all 100 rows, and then the rows are split into training and test sets.',
    answer: 'contam',
    explain:
      'The labels of the test rows helped choose the features. With so many measurements and so few rows, some look related to the label by chance, and the test rows then appear to confirm them. The choice must use the training rows only.',
  },
  {
    id: 'days-since-payment',
    text: 'Goal: predict when a loan is made whether it will default. One feature is “days since last payment”, computed from a snapshot of the loan table taken after each loan had defaulted or been repaid.',
    answer: 'target',
    explain:
      'The snapshot was taken after the outcome, so for a defaulted loan the feature already reflects the missed payments. When a loan is made there are no payments yet. Computing the feature from the table as it was on the decision date would be fine.',
  },
];
