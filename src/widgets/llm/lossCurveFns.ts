// P10.B2: the data of the loss-curve widget (lossCurves.json: logged runs of small character-level GPTs, the recipe of P7.11).
// The pure functions live in lossCurveMath.ts so that tests can import them without the JSON.
import data from './lossCurves.json';
import type { LossData } from './lossCurveMath';
export * from './lossCurveMath';
export const D = data as unknown as LossData;
