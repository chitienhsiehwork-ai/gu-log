// gu-log 文章可以用的 MDX 元件：每個元件對應的 rendered adapter 標記，以及它接受的 props。
// inventory 驗 MDX 原文、projection 對 rendered HTML 計數，兩邊都讀這份。

export const COMPONENT_ADAPTERS = Object.freeze({
  MoguNote: 'mogu-note',
  ShroomDogNote: 'shroomdog-note',
  Toggle: 'toggle',
  LevelUpProgress: 'level-up-progress',
  LevelUpQuiz: 'level-up-quiz',
  AnalogyBox: 'analogy-box',
  Mermaid: 'mermaid',
  PostImage: 'post-image',
  PostVideo: 'post-video',
  DiffBlock: 'diff-block',
  FeelDiff: 'feel-diff',
  WebLab: 'web-lab',
});

export const COMPONENT_PROP_CONTRACTS = Object.freeze({
  MoguNote: {
    props: { prefix: 'string', summary: 'string', variant: 'string' },
    required: [],
    children: 'required',
  },
  ShroomDogNote: {
    props: {
      prefix: 'string',
      collapseThreshold: 'number',
      minExpandableOverflow: 'number',
      autoFold: 'boolean',
    },
    required: [],
    children: 'required',
  },
  Toggle: {
    props: { title: 'string', open: 'boolean' },
    required: ['title'],
    children: 'required',
  },
  LevelUpProgress: {
    props: { current: 'number', total: 'number', title: 'string' },
    required: ['current', 'total'],
    children: 'forbidden',
  },
  LevelUpQuiz: {
    props: {
      question: 'string',
      options: 'quiz-options',
      answer: 'string',
      explanation: 'string',
    },
    required: ['question', 'options', 'answer', 'explanation'],
    children: 'forbidden',
  },
  AnalogyBox: {
    props: { title: 'string' },
    required: [],
    children: 'required',
  },
  Mermaid: {
    props: { chart: 'string', caption: 'string' },
    required: ['chart'],
    children: 'forbidden',
  },
  PostImage: {
    props: { src: 'image-import', alt: 'string', caption: 'string', width: 'number' },
    required: ['src', 'alt'],
    children: 'forbidden',
  },
  PostVideo: {
    props: {
      src: 'string',
      poster: 'string',
      label: 'string',
      width: 'number',
      height: 'number',
    },
    required: ['src', 'poster', 'label', 'width', 'height'],
    children: 'forbidden',
  },
  DiffBlock: {
    props: {
      before: 'string',
      after: 'string',
      beforeLabel: 'string',
      afterLabel: 'string',
    },
    required: ['before', 'after'],
    children: 'forbidden',
  },
  FeelDiff: {
    props: { scenario: 'string' },
    required: ['scenario'],
    children: 'forbidden',
  },
  WebLab: {
    props: { scenario: 'string' },
    required: ['scenario'],
    children: 'forbidden',
  },
});
