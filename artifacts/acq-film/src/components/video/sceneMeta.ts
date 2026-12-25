// One entry per SCENE_DURATIONS key in VideoTemplate.tsx. A click on a scene
// segment in the preview scopes the next chat request to that file.

export interface SceneDetails {
  title: string;
  filePath: string;
}

const scene = (n: number, title: string): SceneDetails => ({
  title,
  filePath: `src/components/video/video_scenes/Scene${n}.tsx`,
});

export const SCENE_DETAILS: Record<string, SceneDetails> = {
  arrival: scene(1, 'The Veranda'),
  pitch: scene(2, 'The pitch'),
  books: scene(3, 'The books'),
  gap: scene(4, 'The $138,820 gap'),
  expenses: scene(5, 'Expense ratio'),
  analyst: scene(6, 'Deal Analyst'),
  price: scene(7, 'The price'),
  verdict: scene(8, 'Negotiate'),
};
