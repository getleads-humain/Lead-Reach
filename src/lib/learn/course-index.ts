/**
 * GENERATED FILE — do not edit by hand.
 * Source: the public Hugging Face course repositories (see
 * scripts/generate-learn-units.py). All course structure and content is
 * created by and credited to Hugging Face (https://huggingface.co).
 * Regenerate with: python3 scripts/generate-learn-units.py
 */

export interface CourseIndexEntry {
  slug: string;
  title: string;
  tagline: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  category: string;
  effort: string;
  unitCount: number;
  lessonCount: number;
  hfUrl: string;
}

/**
 * Light-weight course index (client-safe — no syllabus payload) for the
 * Learn hub panel and catalog cards. Full unit data lives in
 * course-units.ts (server-side).
 */
export const COURSE_INDEX: CourseIndexEntry[] =
[
  {
    'slug': 'llm-course',
    'title': 'LLM Course',
    'tagline': 'The original Hugging Face course on Transformers',
    'level': 'Beginner',
    'category': 'LLMs & Transformers',
    'effort': '~40 hours',
    'unitCount': 14,
    'lessonCount': 103,
    'hfUrl': 'https://huggingface.co/learn/llm-course'
  },
  {
    'slug': 'agents-course',
    'title': 'Agents Course',
    'tagline': 'From LLMs to autonomous agents with tools and reasoning',
    'level': 'Beginner',
    'category': 'AI Agents',
    'effort': '~20 hours',
    'unitCount': 12,
    'lessonCount': 74,
    'hfUrl': 'https://huggingface.co/learn/agents-course'
  },
  {
    'slug': 'context-course',
    'title': 'Context Course',
    'tagline': 'Context engineering for code agents',
    'level': 'Intermediate',
    'category': 'AI Agents',
    'effort': '~15 hours',
    'unitCount': 7,
    'lessonCount': 38,
    'hfUrl': 'https://huggingface.co/learn/context-course'
  },
  {
    'slug': 'training-agents-course',
    'title': 'Training Agents Course',
    'tagline': 'Post-train LLMs to work as agents — SFT, distillation and RL',
    'level': 'Advanced',
    'category': 'AI Agents',
    'effort': '~25 hours',
    'unitCount': 8,
    'lessonCount': 65,
    'hfUrl': 'https://huggingface.co/learn/training-agents-course'
  },
  {
    'slug': 'smol-course',
    'title': 'smol course',
    'tagline': 'Aligning small language models on your own machine',
    'level': 'Intermediate',
    'category': 'Model Alignment',
    'effort': '~12 hours',
    'unitCount': 5,
    'lessonCount': 17,
    'hfUrl': 'https://huggingface.co/learn/smol-course'
  },
  {
    'slug': 'deep-rl-course',
    'title': 'Deep RL Course',
    'tagline': 'Deep reinforcement learning, from Q-learning to PPO',
    'level': 'Intermediate',
    'category': 'Reinforcement Learning',
    'effort': '~35 hours',
    'unitCount': 16,
    'lessonCount': 114,
    'hfUrl': 'https://huggingface.co/learn/deep-rl-course'
  },
  {
    'slug': 'diffusion-course',
    'title': 'Diffusion Course',
    'tagline': 'Generate images and audio with diffusion models',
    'level': 'Intermediate',
    'category': 'Generative AI',
    'effort': '~15 hours',
    'unitCount': 6,
    'lessonCount': 14,
    'hfUrl': 'https://huggingface.co/learn/diffusion-course'
  },
  {
    'slug': 'audio-course',
    'title': 'Audio Course',
    'tagline': 'Transformers for audio and speech processing',
    'level': 'Beginner',
    'category': 'Audio & Speech',
    'effort': '~12 hours',
    'unitCount': 10,
    'lessonCount': 50,
    'hfUrl': 'https://huggingface.co/learn/audio-course'
  },
  {
    'slug': 'computer-vision-course',
    'title': 'Community Computer Vision Course',
    'tagline': 'From pixels to multimodal vision models',
    'level': 'Beginner',
    'category': 'Computer Vision',
    'effort': '~30 hours',
    'unitCount': 14,
    'lessonCount': 91,
    'hfUrl': 'https://huggingface.co/learn/computer-vision-course'
  },
  {
    'slug': 'ml-for-3d-course',
    'title': 'ML for 3D Course',
    'tagline': 'Machine learning for 3D content — meshes, views and generation',
    'level': 'Beginner',
    'category': '3D & Robotics',
    'effort': '~10 hours',
    'unitCount': 7,
    'lessonCount': 29,
    'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course'
  },
  {
    'slug': 'robotics-course',
    'title': 'Robotics Course',
    'tagline': 'From classical robotics to learned robot policies with LeRobot',
    'level': 'Intermediate',
    'category': '3D & Robotics',
    'effort': '~20 hours',
    'unitCount': 3,
    'lessonCount': 11,
    'hfUrl': 'https://huggingface.co/learn/robotics-course'
  },
  {
    'slug': 'ml-games-course',
    'title': 'ML for Games Course',
    'tagline': 'Ship AI-powered game experiences — from NPCs to full demos',
    'level': 'Intermediate',
    'category': 'Games & Creative',
    'effort': '~15 hours',
    'unitCount': 7,
    'lessonCount': 41,
    'hfUrl': 'https://huggingface.co/learn/ml-games-course'
  },
  {
    'slug': 'ai-cookbook',
    'title': 'Open-Source AI Cookbook',
    'tagline': 'Practical recipes for building with open models',
    'level': 'Advanced',
    'category': 'Practical Recipes',
    'effort': 'Self-paced',
    'unitCount': 8,
    'lessonCount': 74,
    'hfUrl': 'https://huggingface.co/cookbook'
  }
];

export const LEARN_STATS = {
  courses: 13,
  units: 117,
  lessons: 721,
} as const;
