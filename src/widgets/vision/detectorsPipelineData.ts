// P5.12 widget data: six detectors, each a list of pipeline stages with tensor shapes and an overlay drawn on one synthetic scene.
// Every number comes from the original papers (see lesson-plans/P5.12.md, Fact-check table).

export type Overlay =
  | 'none' | 'proposals' | 'warp' | 'grid' | 'anchors' | 'rpn' | 'yolo' | 'defaults' | 'queries' | 'dups' | 'final';

export interface Stage { label: string; shape: string; text: string; overlay: Overlay }
export interface Detector {
  id: string; short: string; name: string; year: number; paper: string;
  candidates: string; sharing: string; duplicates: string;
  stages: Stage[];
}

export type Box = [number, number, number, number]; // x1, y1, x2, y2 in scene units (320 x 220)
export const SCENE_W = 320;
export const SCENE_H = 220;
export const CAR: Box = [24, 112, 170, 192];
export const PERSON: Box = [212, 38, 282, 192];

/** Hand-placed candidate boxes for the "proposals" overlay (a handful of the thousands a real method makes). */
export const PROPOSALS: Box[] = [
  [20, 108, 176, 196], [30, 120, 150, 190], [8, 90, 110, 160], [100, 130, 240, 205], [205, 30, 290, 200],
  [215, 60, 275, 150], [60, 20, 140, 100], [150, 60, 230, 140], [10, 10, 90, 70], [240, 150, 310, 210],
];
/** Nine anchors (3 areas x 3 ratios, scaled to the scene) centred on the car. */
export function anchorBoxes(cx: number, cy: number): Box[] {
  const out: Box[] = [];
  for (const side of [40, 80, 150]) for (const r of [0.5, 1, 2]) {
    const w = side * Math.sqrt(r), h = side / Math.sqrt(r);
    out.push([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]);
  }
  return out;
}
export const RPN_PROPOSALS: Box[] = [[22, 110, 172, 194], [28, 116, 166, 190], [210, 36, 284, 194], [150, 60, 230, 140]];
export const DUP_BOXES: { box: Box; cls: 'car' | 'person' }[] = [
  { box: [24, 112, 170, 192], cls: 'car' }, { box: [20, 108, 176, 196], cls: 'car' }, { box: [30, 114, 166, 188], cls: 'car' },
  { box: [212, 38, 282, 192], cls: 'person' }, { box: [208, 34, 286, 196], cls: 'person' },
];
export const FINAL_BOXES: { box: Box; label: string }[] = [
  { box: CAR, label: 'car 0.97' }, { box: PERSON, label: 'person 0.95' },
];
export const QUERY_BOXES: { box: Box; kind: 'obj' | 'none' }[] = [
  { box: [26, 114, 168, 190], kind: 'obj' }, { box: [214, 40, 280, 190], kind: 'obj' },
  { box: [110, 20, 140, 44], kind: 'none' }, { box: [260, 170, 300, 205], kind: 'none' }, { box: [60, 60, 90, 90], kind: 'none' },
];

const NMS_NOTE = 'Many candidates land on one object, so a non-maximum suppression step (P5.11) keeps one box per object.';

export const DETECTORS: Detector[] = [
  {
    id: 'rcnn', short: 'R-CNN', name: 'R-CNN', year: 2014,
    paper: 'Girshick, Donahue, Darrell and Malik. Rich feature hierarchies for accurate object detection and semantic segmentation. CVPR 2014.',
    candidates: 'Selective search, about 2,000 boxes per image', sharing: 'None: one CNN pass per region', duplicates: 'NMS per class',
    stages: [
      { label: 'Input image', shape: '(H, W, 3)', text: 'One image of any size. In this widget the scene has a car and a person.', overlay: 'none' },
      { label: 'Region proposals', shape: 'about 2,000 boxes', text: 'Selective search, an older method that is not a neural network, proposes about 2,000 boxes that might hold an object. Ten are drawn here.', overlay: 'proposals' },
      { label: 'Warp each box', shape: '2,000 x (3, 227, 227)', text: 'Each proposal is cut out and warped to the fixed 227 x 227 size that the CNN expects, whatever its shape.', overlay: 'warp' },
      { label: 'CNN on every region', shape: '2,000 x 4,096', text: 'The same CNN runs 2,000 times, once per warped region, and gives a 4,096-number feature vector for each. Nothing is shared between regions, which is why R-CNN is slow.', overlay: 'warp' },
      { label: 'Classify + refine', shape: 'class scores, 4 box offsets', text: 'One linear SVM per class scores each vector, and a linear regressor refines the box with the offsets of P5.11. ' + NMS_NOTE, overlay: 'dups' },
      { label: 'Detections', shape: 'list of (box, class, score)', text: 'The output is the list of detections that P5.11 defined.', overlay: 'final' },
    ],
  },
  {
    id: 'fast', short: 'Fast R-CNN', name: 'Fast R-CNN', year: 2015,
    paper: 'Girshick. Fast R-CNN. ICCV 2015.',
    candidates: 'Selective search, about 2,000 boxes per image', sharing: 'One CNN pass for the whole image', duplicates: 'NMS per class',
    stages: [
      { label: 'Input image', shape: '(3, H, W)', text: 'One image. The network sees the whole image once.', overlay: 'none' },
      { label: 'One CNN pass', shape: '(512, H/16, W/16)', text: 'A VGG16 backbone turns the whole image into one feature map. Its stride is 16, so each cell covers a 16 x 16 patch of the image.', overlay: 'grid' },
      { label: 'Proposals on the map', shape: 'R boxes', text: 'The proposals still come from selective search. Each box is mapped onto the shared feature map instead of being cut out of the image.', overlay: 'proposals' },
      { label: 'RoI pooling', shape: 'R x (512, 7, 7)', text: 'Each region of interest (RoI) on the map is max-pooled to a fixed 7 x 7 grid, whatever its size, so one fully connected head can read every region.', overlay: 'grid' },
      { label: 'Two heads', shape: 'scores (K+1); boxes 4K', text: 'Fully connected layers feed a softmax over K classes plus background and a box regressor, trained together with one loss. ' + NMS_NOTE, overlay: 'dups' },
      { label: 'Detections', shape: 'list of (box, class, score)', text: 'The slow part is now the proposal step, which is not part of the network.', overlay: 'final' },
    ],
  },
  {
    id: 'faster', short: 'Faster R-CNN', name: 'Faster R-CNN', year: 2015,
    paper: 'Ren, He, Girshick and Sun. Faster R-CNN: Towards Real-Time Object Detection with Region Proposal Networks. NIPS 2015.',
    candidates: 'A Region Proposal Network, 300 proposals in the paper', sharing: 'One CNN pass shared by proposals and detection', duplicates: 'NMS on proposals and per class',
    stages: [
      { label: 'Input image', shape: '(3, H, W)', text: 'One image.', overlay: 'none' },
      { label: 'Shared CNN', shape: '(512, H/16, W/16)', text: 'The backbone features are used twice: to propose boxes and to classify them.', overlay: 'grid' },
      { label: 'Region Proposal Network', shape: '(18, h, w) and (36, h, w)', text: 'A 3 x 3 convolution and two 1 x 1 convolutions look at every cell and score k = 9 anchors there (2k = 18 scores and 4k = 36 offsets). The anchors are drawn at one cell.', overlay: 'anchors' },
      { label: 'Proposals', shape: '300 x 4', text: 'The best anchors, moved by their offsets and cleaned with NMS, become about 300 proposals (the paper’s number).', overlay: 'rpn' },
      { label: 'RoI pooling', shape: '300 x (512, 7, 7)', text: 'Exactly as in Fast R-CNN: pool each proposal from the shared map to 7 x 7.', overlay: 'rpn' },
      { label: 'Two heads', shape: 'scores (K+1); boxes 4K', text: 'Class scores and a second round of box refinement, then NMS per class.', overlay: 'dups' },
      { label: 'Detections', shape: 'list of (box, class, score)', text: 'Proposals and detection form one unified network with a shared backbone. The paper trained it in four alternating steps, and joint training is also possible.', overlay: 'final' },
    ],
  },
  {
    id: 'yolo', short: 'YOLO v1', name: 'YOLO (version 1)', year: 2016,
    paper: 'Redmon, Divvala, Girshick and Farhadi. You Only Look Once: Unified, Real-Time Object Detection. CVPR 2016.',
    candidates: 'A 7 x 7 grid, 2 boxes per cell (98 boxes)', sharing: 'One network pass, no proposals', duplicates: 'NMS',
    stages: [
      { label: 'Input image', shape: '(3, 448, 448)', text: 'The image is resized to 448 x 448.', overlay: 'none' },
      { label: 'Convolutions', shape: '(1024, 7, 7)', text: 'The paper’s network has 24 convolutional layers. The image shrinks to a 7 x 7 grid of feature cells.', overlay: 'grid' },
      { label: 'Fully connected', shape: '(7, 7, 30)', text: 'Two fully connected layers output 30 numbers per grid cell: 2 boxes x 5 numbers (x, y, w, h, confidence) plus 20 class probabilities. The cell that holds the centre of an object is responsible for it.', overlay: 'yolo' },
      { label: 'Read the boxes', shape: '98 boxes', text: 'Every cell gives 2 boxes. Each box score is its confidence times the class probability. Neighbouring cells can still fire on the same object. ' + NMS_NOTE, overlay: 'dups' },
      { label: 'Detections', shape: 'list of (box, class, score)', text: 'One pass of one network: no proposals, no RoI pooling.', overlay: 'final' },
    ],
  },
  {
    id: 'ssd', short: 'SSD', name: 'SSD (300 x 300)', year: 2016,
    paper: 'Liu, Anguelov, Erhan, Szegedy, Reed, Fu and Berg. SSD: Single Shot MultiBox Detector. ECCV 2016.',
    candidates: '8,732 default boxes on six feature maps', sharing: 'One network pass, no proposals', duplicates: 'NMS per class',
    stages: [
      { label: 'Input image', shape: '(3, 300, 300)', text: 'The image is resized to 300 x 300.', overlay: 'none' },
      { label: 'Feature maps of six sizes', shape: '38, 19, 10, 5, 3, 1 (squares)', text: 'A VGG16 backbone plus extra convolutional layers give six feature maps. The large maps see small objects, the small maps see large ones. Two grids are drawn here.', overlay: 'defaults' },
      { label: 'Predict from every map', shape: '8,732 x (C+1 scores, 4 offsets)', text: 'On every cell of every map, small 3 x 3 convolutions predict, for each default box (the SSD word for an anchor), class scores and four offsets. The paper’s counts per map add up to 8,732.', overlay: 'defaults' },
      { label: 'Clean up', shape: 'few boxes per object', text: 'Boxes below a score threshold are dropped, then NMS runs per class.', overlay: 'dups' },
      { label: 'Detections', shape: 'list of (box, class, score)', text: 'Like YOLO, one pass of one network. Unlike YOLO v1, it predicts from several map sizes.', overlay: 'final' },
    ],
  },
  {
    id: 'detr', short: 'DETR', name: 'DETR', year: 2020,
    paper: 'Carion, Massa, Synnaeve, Usunier, Kirillov and Zagoruyko. End-to-End Object Detection with Transformers. ECCV 2020.',
    candidates: '100 learned object queries', sharing: 'One network pass, no anchors', duplicates: 'None needed: set loss with bipartite matching',
    stages: [
      { label: 'Input image', shape: '(3, H0, W0)', text: 'One image.', overlay: 'none' },
      { label: 'CNN backbone', shape: '(2048, H0/32, W0/32)', text: 'A ResNet gives a small feature map with 2,048 channels.', overlay: 'grid' },
      { label: 'Flatten to tokens', shape: '(H0/32 · W0/32, 256)', text: 'A 1 x 1 convolution shrinks 2,048 channels to 256. Each map cell becomes one token, and position encodings are added.', overlay: 'grid' },
      { label: 'Transformer encoder', shape: '(H0/32 · W0/32, 256)', text: 'Self-attention lets every cell look at every other cell (Part 7 teaches attention).', overlay: 'grid' },
      { label: 'Transformer decoder', shape: '100 x 256', text: '100 learned vectors, the object queries, attend to the encoder output. Each query ends as one candidate object.', overlay: 'queries' },
      { label: 'Prediction heads', shape: '100 x (class or no object, 4)', text: 'A small feed-forward network turns each query into a class (or “no object”) and a box. Most of the 100 say “no object”.', overlay: 'queries' },
      { label: 'Detections', shape: 'list of (box, class, score)', text: 'No anchors and no NMS. In training, Hungarian matching pairs each ground-truth box with one query, so duplicates are punished.', overlay: 'final' },
    ],
  },
];
