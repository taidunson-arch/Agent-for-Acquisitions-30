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
  sale: scene(1, 'The sale'),
  rewind: scene(2, 'Five years in reverse'),
  price: scene(3, 'The price'),
  loan: scene(4, 'The loan'),
  split: scene(5, 'The split'),
  proof: scene(6, 'The proof'),
  signoff: scene(7, 'The sign-off'),
  file: scene(8, 'The file'),
};
