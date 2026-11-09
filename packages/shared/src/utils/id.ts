import { init } from '@paralleldrive/cuid2';

// 24-character collision-resistant cuid2 generator
export const createId = init({
  length: 24,
});

export const newId = createId;

