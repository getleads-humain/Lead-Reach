/**
 * GENERATED FILE — do not edit by hand.
 * Source: the public Hugging Face course repositories (see
 * scripts/generate-learn-units.py). All course structure and content is
 * created by and credited to Hugging Face (https://huggingface.co).
 * Regenerate with: python3 scripts/generate-learn-units.py
 */

export type LearnLessonKind = 'lesson' | 'quiz' | 'live';

export interface LearnLesson {
  /** Stable id: '<course-slug>::<source path>'. */
  id: string;
  title: string;
  kind: LearnLessonKind;
  /** Canonical lesson page on huggingface.co. */
  hfUrl: string;
  /** Source file in the course's public GitHub repository. */
  ghUrl: string;
}

export interface LearnUnit {
  title: string;
  lessons: LearnLesson[];
}

export const COURSE_UNITS: Record<string, LearnUnit[]> =
{
  'llm-course': [
    {
      'title': '0. Setup',
      'lessons': [
        {
          'id': 'llm-course::chapter0/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter0/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter0/1.mdx'
        }
      ]
    },
    {
      'title': '1. Transformer models',
      'lessons': [
        {
          'id': 'llm-course::chapter1/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/1.mdx'
        },
        {
          'id': 'llm-course::chapter1/2',
          'title': 'Natural Language Processing and Large Language Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/2.mdx'
        },
        {
          'id': 'llm-course::chapter1/3',
          'title': 'Transformers, what can they do?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/3.mdx'
        },
        {
          'id': 'llm-course::chapter1/4',
          'title': 'How do Transformers work?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/4.mdx'
        },
        {
          'id': 'llm-course::chapter1/5',
          'title': 'How 🤗 Transformers solve tasks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/5.mdx'
        },
        {
          'id': 'llm-course::chapter1/6',
          'title': 'Transformer Architectures',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/6.mdx'
        },
        {
          'id': 'llm-course::chapter1/7',
          'title': 'Quick quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/7.mdx'
        },
        {
          'id': 'llm-course::chapter1/8',
          'title': 'Inference with LLMs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/8',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/8.mdx'
        },
        {
          'id': 'llm-course::chapter1/9',
          'title': 'Bias and limitations',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/9',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/9.mdx'
        },
        {
          'id': 'llm-course::chapter1/10',
          'title': 'Summary',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/10',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/10.mdx'
        },
        {
          'id': 'llm-course::chapter1/11',
          'title': 'Certification exam',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter1/11',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter1/11.mdx'
        }
      ]
    },
    {
      'title': '2. Using 🤗 Transformers',
      'lessons': [
        {
          'id': 'llm-course::chapter2/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/1.mdx'
        },
        {
          'id': 'llm-course::chapter2/2',
          'title': 'Behind the pipeline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/2.mdx'
        },
        {
          'id': 'llm-course::chapter2/3',
          'title': 'Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/3.mdx'
        },
        {
          'id': 'llm-course::chapter2/4',
          'title': 'Tokenizers',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/4.mdx'
        },
        {
          'id': 'llm-course::chapter2/5',
          'title': 'Handling multiple sequences',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/5.mdx'
        },
        {
          'id': 'llm-course::chapter2/6',
          'title': 'Putting it all together',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/6.mdx'
        },
        {
          'id': 'llm-course::chapter2/7',
          'title': 'Basic usage completed!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/7.mdx'
        },
        {
          'id': 'llm-course::chapter2/8',
          'title': 'Optimized Inference Deployment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/8',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/8.mdx'
        },
        {
          'id': 'llm-course::chapter2/9',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter2/9',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter2/9.mdx'
        }
      ]
    },
    {
      'title': '3. Fine-tuning a pretrained model',
      'lessons': [
        {
          'id': 'llm-course::chapter3/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter3/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter3/1.mdx'
        },
        {
          'id': 'llm-course::chapter3/2',
          'title': 'Processing the data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter3/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter3/2.mdx'
        },
        {
          'id': 'llm-course::chapter3/3',
          'title': 'Fine-tuning a model with the Trainer API',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter3/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter3/3.mdx'
        },
        {
          'id': 'llm-course::chapter3/4',
          'title': 'A full training loop',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter3/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter3/4.mdx'
        },
        {
          'id': 'llm-course::chapter3/5',
          'title': 'Understanding Learning Curves',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter3/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter3/5.mdx'
        },
        {
          'id': 'llm-course::chapter3/6',
          'title': 'Fine-tuning, Check!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter3/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter3/6.mdx'
        },
        {
          'id': 'llm-course::chapter3/7',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter3/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter3/7.mdx'
        }
      ]
    },
    {
      'title': '4. Sharing models and tokenizers',
      'lessons': [
        {
          'id': 'llm-course::chapter4/1',
          'title': 'The Hugging Face Hub',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter4/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter4/1.mdx'
        },
        {
          'id': 'llm-course::chapter4/2',
          'title': 'Using pretrained models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter4/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter4/2.mdx'
        },
        {
          'id': 'llm-course::chapter4/3',
          'title': 'Sharing pretrained models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter4/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter4/3.mdx'
        },
        {
          'id': 'llm-course::chapter4/4',
          'title': 'Building a model card',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter4/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter4/4.mdx'
        },
        {
          'id': 'llm-course::chapter4/5',
          'title': 'Part 1 completed!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter4/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter4/5.mdx'
        },
        {
          'id': 'llm-course::chapter4/6',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter4/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter4/6.mdx'
        }
      ]
    },
    {
      'title': '5. The 🤗 Datasets library',
      'lessons': [
        {
          'id': 'llm-course::chapter5/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/1.mdx'
        },
        {
          'id': 'llm-course::chapter5/2',
          'title': 'What if my dataset isn\'t on the Hub?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/2.mdx'
        },
        {
          'id': 'llm-course::chapter5/3',
          'title': 'Time to slice and dice',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/3.mdx'
        },
        {
          'id': 'llm-course::chapter5/4',
          'title': 'Big data? 🤗 Datasets to the rescue!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/4.mdx'
        },
        {
          'id': 'llm-course::chapter5/5',
          'title': 'Creating your own dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/5.mdx'
        },
        {
          'id': 'llm-course::chapter5/6',
          'title': 'Semantic search with FAISS',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/6.mdx'
        },
        {
          'id': 'llm-course::chapter5/7',
          'title': '🤗 Datasets, check!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/7.mdx'
        },
        {
          'id': 'llm-course::chapter5/8',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter5/8',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter5/8.mdx'
        }
      ]
    },
    {
      'title': '6. The 🤗 Tokenizers library',
      'lessons': [
        {
          'id': 'llm-course::chapter6/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/1.mdx'
        },
        {
          'id': 'llm-course::chapter6/2',
          'title': 'Training a new tokenizer from an old one',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/2.mdx'
        },
        {
          'id': 'llm-course::chapter6/3',
          'title': 'Fast tokenizers\' special powers',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/3.mdx'
        },
        {
          'id': 'llm-course::chapter6/3b',
          'title': 'Fast tokenizers in the QA pipeline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/3b',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/3b.mdx'
        },
        {
          'id': 'llm-course::chapter6/4',
          'title': 'Normalization and pre-tokenization',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/4.mdx'
        },
        {
          'id': 'llm-course::chapter6/5',
          'title': 'Byte-Pair Encoding tokenization',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/5.mdx'
        },
        {
          'id': 'llm-course::chapter6/6',
          'title': 'WordPiece tokenization',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/6.mdx'
        },
        {
          'id': 'llm-course::chapter6/7',
          'title': 'Unigram tokenization',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/7.mdx'
        },
        {
          'id': 'llm-course::chapter6/8',
          'title': 'Building a tokenizer, block by block',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/8',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/8.mdx'
        },
        {
          'id': 'llm-course::chapter6/9',
          'title': 'Tokenizers, check!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/9',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/9.mdx'
        },
        {
          'id': 'llm-course::chapter6/10',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter6/10',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter6/10.mdx'
        }
      ]
    },
    {
      'title': '7. Classical NLP tasks',
      'lessons': [
        {
          'id': 'llm-course::chapter7/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/1.mdx'
        },
        {
          'id': 'llm-course::chapter7/2',
          'title': 'Token classification',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/2.mdx'
        },
        {
          'id': 'llm-course::chapter7/3',
          'title': 'Fine-tuning a masked language model',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/3.mdx'
        },
        {
          'id': 'llm-course::chapter7/4',
          'title': 'Translation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/4.mdx'
        },
        {
          'id': 'llm-course::chapter7/5',
          'title': 'Summarization',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/5.mdx'
        },
        {
          'id': 'llm-course::chapter7/6',
          'title': 'Training a causal language model from scratch',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/6.mdx'
        },
        {
          'id': 'llm-course::chapter7/7',
          'title': 'Question answering',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/7.mdx'
        },
        {
          'id': 'llm-course::chapter7/8',
          'title': 'Mastering LLMs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/8',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/8.mdx'
        },
        {
          'id': 'llm-course::chapter7/9',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter7/9',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter7/9.mdx'
        }
      ]
    },
    {
      'title': '8. How to ask for help',
      'lessons': [
        {
          'id': 'llm-course::chapter8/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter8/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter8/1.mdx'
        },
        {
          'id': 'llm-course::chapter8/2',
          'title': 'What to do when you get an error',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter8/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter8/2.mdx'
        },
        {
          'id': 'llm-course::chapter8/3',
          'title': 'Asking for help on the forums',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter8/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter8/3.mdx'
        },
        {
          'id': 'llm-course::chapter8/4',
          'title': 'Debugging the training pipeline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter8/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter8/4.mdx'
        },
        {
          'id': 'llm-course::chapter8/5',
          'title': 'How to write a good issue',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter8/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter8/5.mdx'
        },
        {
          'id': 'llm-course::chapter8/6',
          'title': 'Part 2 completed!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter8/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter8/6.mdx'
        },
        {
          'id': 'llm-course::chapter8/7',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter8/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter8/7.mdx'
        }
      ]
    },
    {
      'title': '9. Building and sharing demos',
      'lessons': [
        {
          'id': 'llm-course::chapter9/1',
          'title': 'Introduction to Gradio',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/1.mdx'
        },
        {
          'id': 'llm-course::chapter9/2',
          'title': 'Building your first demo',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/2.mdx'
        },
        {
          'id': 'llm-course::chapter9/3',
          'title': 'Understanding the Interface class',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/3.mdx'
        },
        {
          'id': 'llm-course::chapter9/4',
          'title': 'Sharing demos with others',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/4.mdx'
        },
        {
          'id': 'llm-course::chapter9/5',
          'title': 'Integrations with the Hugging Face Hub',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/5.mdx'
        },
        {
          'id': 'llm-course::chapter9/6',
          'title': 'Advanced Interface features',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/6.mdx'
        },
        {
          'id': 'llm-course::chapter9/7',
          'title': 'Introduction to Blocks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/7.mdx'
        },
        {
          'id': 'llm-course::chapter9/8',
          'title': 'Gradio, check!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/8',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/8.mdx'
        },
        {
          'id': 'llm-course::chapter9/9',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter9/9',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter9/9.mdx'
        }
      ]
    },
    {
      'title': '10. Curate high-quality datasets',
      'lessons': [
        {
          'id': 'llm-course::chapter10/1',
          'title': 'Introduction to Argilla',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter10/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter10/1.mdx'
        },
        {
          'id': 'llm-course::chapter10/2',
          'title': 'Set up your Argilla instance',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter10/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter10/2.mdx'
        },
        {
          'id': 'llm-course::chapter10/3',
          'title': 'Load your dataset to Argilla',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter10/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter10/3.mdx'
        },
        {
          'id': 'llm-course::chapter10/4',
          'title': 'Annotate your dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter10/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter10/4.mdx'
        },
        {
          'id': 'llm-course::chapter10/5',
          'title': 'Use your annotated dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter10/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter10/5.mdx'
        },
        {
          'id': 'llm-course::chapter10/6',
          'title': 'Argilla, check!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter10/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter10/6.mdx'
        },
        {
          'id': 'llm-course::chapter10/7',
          'title': 'End-of-chapter quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter10/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter10/7.mdx'
        }
      ]
    },
    {
      'title': '11. Fine-tune Large Language Models',
      'lessons': [
        {
          'id': 'llm-course::chapter11/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter11/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter11/1.mdx'
        },
        {
          'id': 'llm-course::chapter11/2',
          'title': 'Chat Templates',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter11/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter11/2.mdx'
        },
        {
          'id': 'llm-course::chapter11/3',
          'title': 'Fine-Tuning with SFTTrainer',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter11/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter11/3.mdx'
        },
        {
          'id': 'llm-course::chapter11/4',
          'title': 'LoRA (Low-Rank Adaptation)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter11/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter11/4.mdx'
        },
        {
          'id': 'llm-course::chapter11/5',
          'title': 'Evaluation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter11/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter11/5.mdx'
        },
        {
          'id': 'llm-course::chapter11/6',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter11/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter11/6.mdx'
        },
        {
          'id': 'llm-course::chapter11/7',
          'title': 'Exam Time!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter11/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter11/7.mdx'
        }
      ]
    },
    {
      'title': '12. Build Reasoning Models',
      'lessons': [
        {
          'id': 'llm-course::chapter12/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/1.mdx'
        },
        {
          'id': 'llm-course::chapter12/2',
          'title': 'Reinforcement Learning on LLMs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/2.mdx'
        },
        {
          'id': 'llm-course::chapter12/3',
          'title': 'The Aha Moment in the DeepSeek R1 Paper',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/3.mdx'
        },
        {
          'id': 'llm-course::chapter12/3b',
          'title': 'Advanced Understanding of GRPO in DeepSeekMath',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/3b',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/3b.mdx'
        },
        {
          'id': 'llm-course::chapter12/4',
          'title': 'Implementing GRPO in TRL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/4',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/4.mdx'
        },
        {
          'id': 'llm-course::chapter12/5',
          'title': 'Practical Exercise to Fine-tune a model with GRPO',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/5',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/5.mdx'
        },
        {
          'id': 'llm-course::chapter12/6',
          'title': 'Practical Exercise with Unsloth',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/6',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/6.mdx'
        },
        {
          'id': 'llm-course::chapter12/7',
          'title': 'Where to go next',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/chapter12/7',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/chapter12/7.mdx'
        }
      ]
    },
    {
      'title': 'Course Events',
      'lessons': [
        {
          'id': 'llm-course::events/1',
          'title': 'Live sessions and workshops',
          'kind': 'live',
          'hfUrl': 'https://huggingface.co/learn/llm-course/events/1',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/events/1.mdx'
        },
        {
          'id': 'llm-course::events/2',
          'title': 'Part 2 release event',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/events/2',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/events/2.mdx'
        },
        {
          'id': 'llm-course::events/3',
          'title': 'Gradio Blocks party',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/llm-course/events/3',
          'ghUrl': 'https://github.com/huggingface/course/blob/main/chapters/en/events/3.mdx'
        }
      ]
    }
  ],
  'agents-course': [
    {
      'title': 'Unit 0. Welcome to the course',
      'lessons': [
        {
          'id': 'agents-course::unit0/introduction',
          'title': 'Welcome to the course 🤗',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit0/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit0/introduction.mdx'
        },
        {
          'id': 'agents-course::unit0/onboarding',
          'title': 'Onboarding',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit0/onboarding',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit0/onboarding.mdx'
        },
        {
          'id': 'agents-course::unit0/discord101',
          'title': '(Optional) Discord 101',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit0/discord101',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit0/discord101.mdx'
        }
      ]
    },
    {
      'title': 'Live 1. How the course works and Q&A',
      'lessons': [
        {
          'id': 'agents-course::communication/live1',
          'title': 'Live 1. How the course works and Q&A',
          'kind': 'live',
          'hfUrl': 'https://huggingface.co/learn/agents-course/communication/live1',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/communication/live1.mdx'
        }
      ]
    },
    {
      'title': 'Unit 1. Introduction to Agents',
      'lessons': [
        {
          'id': 'agents-course::unit1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/introduction.mdx'
        },
        {
          'id': 'agents-course::unit1/what-are-agents',
          'title': 'What is an Agent?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/what-are-agents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/what-are-agents.mdx'
        },
        {
          'id': 'agents-course::unit1/quiz1',
          'title': 'Quick Quiz 1',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/quiz1',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/quiz1.mdx'
        },
        {
          'id': 'agents-course::unit1/what-are-llms',
          'title': 'What are LLMs?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/what-are-llms',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/what-are-llms.mdx'
        },
        {
          'id': 'agents-course::unit1/messages-and-special-tokens',
          'title': 'Messages and Special Tokens',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/messages-and-special-tokens',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/messages-and-special-tokens.mdx'
        },
        {
          'id': 'agents-course::unit1/tools',
          'title': 'What are Tools?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/tools',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/tools.mdx'
        },
        {
          'id': 'agents-course::unit1/quiz2',
          'title': 'Quick Quiz 2',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/quiz2',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/quiz2.mdx'
        },
        {
          'id': 'agents-course::unit1/agent-steps-and-structure',
          'title': 'Understanding AI Agents through the Thought-Action-Observation Cycle',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/agent-steps-and-structure',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/agent-steps-and-structure.mdx'
        },
        {
          'id': 'agents-course::unit1/thoughts',
          'title': 'Thought, Internal Reasoning and the Re-Act Approach',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/thoughts',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/thoughts.mdx'
        },
        {
          'id': 'agents-course::unit1/actions',
          'title': 'Actions, Enabling the Agent to Engage with Its Environment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/actions',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/actions.mdx'
        },
        {
          'id': 'agents-course::unit1/observations',
          'title': 'Observe, Integrating Feedback to Reflect and Adapt',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/observations',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/observations.mdx'
        },
        {
          'id': 'agents-course::unit1/dummy-agent-library',
          'title': 'Dummy Agent Library',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/dummy-agent-library',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/dummy-agent-library.mdx'
        },
        {
          'id': 'agents-course::unit1/tutorial',
          'title': 'Let’s Create Our First Agent Using smolagents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/tutorial',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/tutorial.mdx'
        },
        {
          'id': 'agents-course::unit1/final-quiz',
          'title': 'Unit 1 Final Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/final-quiz',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/final-quiz.mdx'
        },
        {
          'id': 'agents-course::unit1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit1/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit1/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2. Frameworks for AI Agents',
      'lessons': [
        {
          'id': 'agents-course::unit2/introduction',
          'title': 'Frameworks for AI Agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/introduction.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2.1 The smolagents framework',
      'lessons': [
        {
          'id': 'agents-course::unit2/smolagents/introduction',
          'title': 'Introduction to smolagents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/introduction.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/why_use_smolagents',
          'title': 'Why use smolagents?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/why_use_smolagents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/why_use_smolagents.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/quiz1',
          'title': 'Quick Quiz 1',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/quiz1',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/quiz1.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/code_agents',
          'title': 'Building Agents That Use Code',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/code_agents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/code_agents.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/tool_calling_agents',
          'title': 'Writing actions as code snippets or JSON blobs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/tool_calling_agents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/tool_calling_agents.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/tools',
          'title': 'Tools',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/tools',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/tools.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/retrieval_agents',
          'title': 'Retrieval Agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/retrieval_agents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/retrieval_agents.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/quiz2',
          'title': 'Quick Quiz 2',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/quiz2',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/quiz2.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/multi_agent_systems',
          'title': 'Multi-Agent Systems',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/multi_agent_systems',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/multi_agent_systems.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/vision_agents',
          'title': 'Vision and Browser agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/vision_agents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/vision_agents.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/final_quiz',
          'title': 'Final Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/final_quiz',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/final_quiz.mdx'
        },
        {
          'id': 'agents-course::unit2/smolagents/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/smolagents/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/smolagents/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2.2 The LlamaIndex framework',
      'lessons': [
        {
          'id': 'agents-course::unit2/llama-index/introduction',
          'title': 'Introduction to LLamaIndex',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/introduction.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/llama-hub',
          'title': 'Introduction to LlamaHub',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/llama-hub',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/llama-hub.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/components',
          'title': 'What are Components in LlamaIndex?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/components',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/components.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/tools',
          'title': 'Using Tools in LlamaIndex',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/tools',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/tools.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/quiz1',
          'title': 'Quick Quiz 1',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/quiz1',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/quiz1.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/agents',
          'title': 'Using Agents in LlamaIndex',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/agents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/agents.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/workflows',
          'title': 'Creating Agentic Workflows in LlamaIndex',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/workflows',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/workflows.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/quiz2',
          'title': 'Quick Quiz 2',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/quiz2',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/quiz2.mdx'
        },
        {
          'id': 'agents-course::unit2/llama-index/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/llama-index/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/llama-index/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2.3 The LangGraph framework',
      'lessons': [
        {
          'id': 'agents-course::unit2/langgraph/introduction',
          'title': 'Introduction to LangGraph',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/langgraph/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/langgraph/introduction.mdx'
        },
        {
          'id': 'agents-course::unit2/langgraph/when_to_use_langgraph',
          'title': 'What is LangGraph?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/langgraph/when_to_use_langgraph',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/langgraph/when_to_use_langgraph.mdx'
        },
        {
          'id': 'agents-course::unit2/langgraph/building_blocks',
          'title': 'Building Blocks of LangGraph',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/langgraph/building_blocks',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/langgraph/building_blocks.mdx'
        },
        {
          'id': 'agents-course::unit2/langgraph/first_graph',
          'title': 'Building Your First LangGraph',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/langgraph/first_graph',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/langgraph/first_graph.mdx'
        },
        {
          'id': 'agents-course::unit2/langgraph/document_analysis_agent',
          'title': 'Document Analysis Graph',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/langgraph/document_analysis_agent',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/langgraph/document_analysis_agent.mdx'
        },
        {
          'id': 'agents-course::unit2/langgraph/quiz1',
          'title': 'Quick Quiz 1',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/langgraph/quiz1',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/langgraph/quiz1.mdx'
        },
        {
          'id': 'agents-course::unit2/langgraph/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit2/langgraph/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit2/langgraph/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 3. Use Case for Agentic RAG',
      'lessons': [
        {
          'id': 'agents-course::unit3/agentic-rag/introduction',
          'title': 'Introduction to Use Case for Agentic RAG',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit3/agentic-rag/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit3/agentic-rag/introduction.mdx'
        },
        {
          'id': 'agents-course::unit3/agentic-rag/agentic-rag',
          'title': 'Agentic Retrieval Augmented Generation (RAG)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit3/agentic-rag/agentic-rag',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit3/agentic-rag/agentic-rag.mdx'
        },
        {
          'id': 'agents-course::unit3/agentic-rag/invitees',
          'title': 'Creating a RAG Tool for Guest Stories',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit3/agentic-rag/invitees',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit3/agentic-rag/invitees.mdx'
        },
        {
          'id': 'agents-course::unit3/agentic-rag/tools',
          'title': 'Building and Integrating Tools for Your Agent',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit3/agentic-rag/tools',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit3/agentic-rag/tools.mdx'
        },
        {
          'id': 'agents-course::unit3/agentic-rag/agent',
          'title': 'Creating Your Gala Agent',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit3/agentic-rag/agent',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit3/agentic-rag/agent.mdx'
        },
        {
          'id': 'agents-course::unit3/agentic-rag/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit3/agentic-rag/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit3/agentic-rag/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 4. Final Project - Create, Test, and Certify Your Agent',
      'lessons': [
        {
          'id': 'agents-course::unit4/introduction',
          'title': 'Introduction to the Final Unit',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit4/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit4/introduction.mdx'
        },
        {
          'id': 'agents-course::unit4/what-is-gaia',
          'title': 'What is GAIA?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit4/what-is-gaia',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit4/what-is-gaia.mdx'
        },
        {
          'id': 'agents-course::unit4/hands-on',
          'title': 'The Final Hands-On',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit4/hands-on',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit4/hands-on.mdx'
        },
        {
          'id': 'agents-course::unit4/get-your-certificate',
          'title': 'Get Your Certificate Of Excellence',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit4/get-your-certificate',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit4/get-your-certificate.mdx'
        },
        {
          'id': 'agents-course::unit4/conclusion',
          'title': 'Conclusion of the Course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit4/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit4/conclusion.mdx'
        },
        {
          'id': 'agents-course::unit4/additional-readings',
          'title': 'What Should You Learn Now?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/unit4/additional-readings',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/unit4/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Bonus Unit 1. Fine-tuning an LLM for Function-calling',
      'lessons': [
        {
          'id': 'agents-course::bonus-unit1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit1/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit1/introduction.mdx'
        },
        {
          'id': 'agents-course::bonus-unit1/what-is-function-calling',
          'title': 'What is Function Calling?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit1/what-is-function-calling',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit1/what-is-function-calling.mdx'
        },
        {
          'id': 'agents-course::bonus-unit1/fine-tuning',
          'title': 'Let\'s Fine-Tune your model for Function-calling',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit1/fine-tuning',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit1/fine-tuning.mdx'
        },
        {
          'id': 'agents-course::bonus-unit1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit1/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit1/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Bonus Unit 2. Agent Observability and Evaluation',
      'lessons': [
        {
          'id': 'agents-course::bonus-unit2/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit2/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit2/introduction.mdx'
        },
        {
          'id': 'agents-course::bonus-unit2/what-is-agent-observability-and-evaluation',
          'title': 'What is agent observability and evaluation?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit2/what-is-agent-observability-and-evaluation',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit2/what-is-agent-observability-and-evaluation.mdx'
        },
        {
          'id': 'agents-course::bonus-unit2/monitoring-and-evaluating-agents-notebook',
          'title': 'Monitoring and evaluating agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit2/monitoring-and-evaluating-agents-notebook',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit2/monitoring-and-evaluating-agents-notebook.mdx'
        },
        {
          'id': 'agents-course::bonus-unit2/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit2/quiz',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit2/quiz.mdx'
        }
      ]
    },
    {
      'title': 'Bonus Unit 3. Agents in Games with Pokemon',
      'lessons': [
        {
          'id': 'agents-course::bonus-unit3/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit3/introduction',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit3/introduction.mdx'
        },
        {
          'id': 'agents-course::bonus-unit3/state-of-art',
          'title': 'The State of the Art in Using LLMs in Games',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit3/state-of-art',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit3/state-of-art.mdx'
        },
        {
          'id': 'agents-course::bonus-unit3/from-llm-to-agents',
          'title': 'From LLMs to AI Agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit3/from-llm-to-agents',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit3/from-llm-to-agents.mdx'
        },
        {
          'id': 'agents-course::bonus-unit3/building_your_pokemon_agent',
          'title': 'Build Your Own Pokémon Battle Agent',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit3/building_your_pokemon_agent',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit3/building_your_pokemon_agent.mdx'
        },
        {
          'id': 'agents-course::bonus-unit3/launching_agent_battle',
          'title': 'Launching Your Pokémon Battle Agent',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit3/launching_agent_battle',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit3/launching_agent_battle.mdx'
        },
        {
          'id': 'agents-course::bonus-unit3/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/agents-course/bonus-unit3/conclusion',
          'ghUrl': 'https://github.com/huggingface/agents-course/blob/main/units/en/bonus-unit3/conclusion.mdx'
        }
      ]
    }
  ],
  'context-course': [
    {
      'title': '0. Welcome to the Context Course',
      'lessons': [
        {
          'id': 'context-course::unit0/introduction',
          'title': 'Welcome to The Context Course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit0/introduction',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit0/introduction.mdx'
        }
      ]
    },
    {
      'title': '1. Skills: Portable Knowledge for Code Agents',
      'lessons': [
        {
          'id': 'context-course::unit1/introduction',
          'title': 'Unit 1: Agent Skills',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit1/introduction',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit1/introduction.mdx'
        },
        {
          'id': 'context-course::unit1/what-are-skills',
          'title': 'What Are Agent Skills?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit1/what-are-skills',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit1/what-are-skills.mdx'
        },
        {
          'id': 'context-course::unit1/skill-format',
          'title': 'The SKILL.md Format',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit1/skill-format',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit1/skill-format.mdx'
        },
        {
          'id': 'context-course::unit1/quiz1',
          'title': 'Quiz 1: Understanding Skills and the Specification',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit1/quiz1',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit1/quiz1.mdx'
        },
        {
          'id': 'context-course::unit1/using-skills',
          'title': 'Using Skills with Code Agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit1/using-skills',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit1/using-skills.mdx'
        },
        {
          'id': 'context-course::unit1/building-skills',
          'title': 'Building Your First Skill',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit1/building-skills',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit1/building-skills.mdx'
        },
        {
          'id': 'context-course::unit1/quiz2',
          'title': 'Quiz 2: Building and Using Skills',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit1/quiz2',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit1/quiz2.mdx'
        }
      ]
    },
    {
      'title': '2. MCP: The Model Context Protocol',
      'lessons': [
        {
          'id': 'context-course::unit2/introduction',
          'title': 'Introduction to Model Context Protocol',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/introduction',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/introduction.mdx'
        },
        {
          'id': 'context-course::unit2/key-concepts',
          'title': 'MCP Key Concepts and Architecture',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/key-concepts',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/key-concepts.mdx'
        },
        {
          'id': 'context-course::unit2/building-servers',
          'title': 'Building MCP Servers with Python',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/building-servers',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/building-servers.mdx'
        },
        {
          'id': 'context-course::unit2/quiz1',
          'title': 'Quiz 1: MCP Fundamentals',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/quiz1',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/quiz1.mdx'
        },
        {
          'id': 'context-course::unit2/mcp-clients',
          'title': 'Configuring Agents as MCP Clients',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/mcp-clients',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/mcp-clients.mdx'
        },
        {
          'id': 'context-course::unit2/gradio-mcp',
          'title': 'Gradio MCP Integration: Web UIs + MCP Servers',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/gradio-mcp',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/gradio-mcp.mdx'
        },
        {
          'id': 'context-course::unit2/hands-on',
          'title': 'Hands-On: Build and Deploy an MCP Server',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/hands-on',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/hands-on.mdx'
        },
        {
          'id': 'context-course::unit2/quiz2',
          'title': 'Quiz 2: MCP in Practice',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit2/quiz2',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit2/quiz2.mdx'
        }
      ]
    },
    {
      'title': '3. Plugins: Bundling Tools for Distribution',
      'lessons': [
        {
          'id': 'context-course::unit3/introduction',
          'title': 'Unit 3: Plugins',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit3/introduction',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit3/introduction.mdx'
        },
        {
          'id': 'context-course::unit3/anatomy',
          'title': 'Plugin Anatomy',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit3/anatomy',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit3/anatomy.mdx'
        },
        {
          'id': 'context-course::unit3/building-plugins',
          'title': 'Building Your Own Plugin',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit3/building-plugins',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit3/building-plugins.mdx'
        },
        {
          'id': 'context-course::unit3/quiz1',
          'title': 'Quiz 1: Plugin Fundamentals',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit3/quiz1',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit3/quiz1.mdx'
        },
        {
          'id': 'context-course::unit3/using-plugins',
          'title': 'Using Plugins',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit3/using-plugins',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit3/using-plugins.mdx'
        },
        {
          'id': 'context-course::unit3/quiz2',
          'title': 'Quiz 2: Building and Distributing Plugins',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit3/quiz2',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit3/quiz2.mdx'
        }
      ]
    },
    {
      'title': '4. Subagents: Orchestrating Multi-Agent Workflows',
      'lessons': [
        {
          'id': 'context-course::unit4/introduction',
          'title': 'Unit 4: Subagents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit4/introduction',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit4/introduction.mdx'
        },
        {
          'id': 'context-course::unit4/patterns',
          'title': 'Subagent Patterns',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit4/patterns',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit4/patterns.mdx'
        },
        {
          'id': 'context-course::unit4/using-subagents',
          'title': 'Using Subagents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit4/using-subagents',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit4/using-subagents.mdx'
        },
        {
          'id': 'context-course::unit4/quiz1',
          'title': 'Quiz 1: Subagent Concepts',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit4/quiz1',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit4/quiz1.mdx'
        },
        {
          'id': 'context-course::unit4/hands-on',
          'title': 'Hands-On: Multi-Agent Workflow',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit4/hands-on',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit4/hands-on.mdx'
        },
        {
          'id': 'context-course::unit4/quiz2',
          'title': 'Quiz 2: Multi-Agent Workflows',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit4/quiz2',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit4/quiz2.mdx'
        }
      ]
    },
    {
      'title': '5. Hooks: Observing and Guarding the Agent Lifecycle',
      'lessons': [
        {
          'id': 'context-course::unit5/introduction',
          'title': 'Unit 5: Hooks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit5/introduction',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit5/introduction.mdx'
        },
        {
          'id': 'context-course::unit5/hook-events',
          'title': 'Hook Events and the Agent Lifecycle',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit5/hook-events',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit5/hook-events.mdx'
        },
        {
          'id': 'context-course::unit5/quiz1',
          'title': 'Quiz 1: Hook Fundamentals',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit5/quiz1',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit5/quiz1.mdx'
        },
        {
          'id': 'context-course::unit5/hands-on',
          'title': 'Hands-On: Agent Activity Dashboard with Gradio',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit5/hands-on',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit5/hands-on.mdx'
        },
        {
          'id': 'context-course::unit5/quiz2',
          'title': 'Quiz 2: Hooks in Practice',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit5/quiz2',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit5/quiz2.mdx'
        }
      ]
    },
    {
      'title': '6. Bonus: Nano Harness — Build Your Own Agent',
      'lessons': [
        {
          'id': 'context-course::unit6/introduction',
          'title': 'Introduction to Nano Harness',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit6/introduction',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit6/introduction.mdx'
        },
        {
          'id': 'context-course::unit6/agent-loop',
          'title': 'The Agentic Loop Deep Dive',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit6/agent-loop',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit6/agent-loop.mdx'
        },
        {
          'id': 'context-course::unit6/tools-and-sandboxing',
          'title': 'Tools and Sandboxing in Detail',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit6/tools-and-sandboxing',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit6/tools-and-sandboxing.mdx'
        },
        {
          'id': 'context-course::unit6/hands-on',
          'title': 'Hands-On: Extending Nano Harness',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit6/hands-on',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit6/hands-on.mdx'
        },
        {
          'id': 'context-course::unit6/quiz1',
          'title': 'Quiz: Nano Harness and Agent Internals',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/context-course/unit6/quiz1',
          'ghUrl': 'https://github.com/huggingface/context-course/blob/main/units/en/unit6/quiz1.mdx'
        }
      ]
    }
  ],
  'training-agents-course': [
    {
      'title': '0. Welcome to the course',
      'lessons': [
        {
          'id': 'training-agents-course::unit0/introduction',
          'title': 'Welcome to the Training Agents course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit0/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit0/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit0/onboarding',
          'title': 'Onboarding',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit0/onboarding',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit0/onboarding.mdx'
        },
        {
          'id': 'training-agents-course::unit0/setup',
          'title': 'Setup',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit0/setup',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit0/setup.mdx'
        },
        {
          'id': 'training-agents-course::unit0/troubleshooting',
          'title': 'Troubleshooting',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit0/troubleshooting',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit0/troubleshooting.mdx'
        }
      ]
    },
    {
      'title': '1. Foundations: what it means to train an agent',
      'lessons': [
        {
          'id': 'training-agents-course::unit1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit1/from-responses-to-trajectories',
          'title': 'From responses to trajectories',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/from-responses-to-trajectories',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/from-responses-to-trajectories.mdx'
        },
        {
          'id': 'training-agents-course::unit1/vocabulary',
          'title': 'Key terms',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/vocabulary',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/vocabulary.mdx'
        },
        {
          'id': 'training-agents-course::unit1/anatomy-of-a-trace',
          'title': 'Anatomy of an agent trace',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/anatomy-of-a-trace',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/anatomy-of-a-trace.mdx'
        },
        {
          'id': 'training-agents-course::unit1/evaluating-agents',
          'title': 'Evaluating agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/evaluating-agents',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/evaluating-agents.mdx'
        },
        {
          'id': 'training-agents-course::unit1/hands-on',
          'title': 'Hands-on: measure your baseline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/hands-on',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/hands-on.mdx'
        },
        {
          'id': 'training-agents-course::unit1/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/quiz',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/quiz.mdx'
        },
        {
          'id': 'training-agents-course::unit1/advanced',
          'title': 'Advanced: going further',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/advanced',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/advanced.mdx'
        },
        {
          'id': 'training-agents-course::unit1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit1/conclusion',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit1/conclusion.mdx'
        }
      ]
    },
    {
      'title': '2. Supervised fine-tuning on agent traces',
      'lessons': [
        {
          'id': 'training-agents-course::unit2/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit2/learning-from-traces',
          'title': 'Learning from traces',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/learning-from-traces',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/learning-from-traces.mdx'
        },
        {
          'id': 'training-agents-course::unit2/trace-datasets',
          'title': 'Trace datasets',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/trace-datasets',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/trace-datasets.mdx'
        },
        {
          'id': 'training-agents-course::unit2/completion-only-loss',
          'title': 'Training only on the assistant turns',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/completion-only-loss',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/completion-only-loss.mdx'
        },
        {
          'id': 'training-agents-course::unit2/hands-on',
          'title': 'Hands-on: SFT on agent traces',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/hands-on',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/hands-on.mdx'
        },
        {
          'id': 'training-agents-course::unit2/evaluate',
          'title': 'Evaluate against the baseline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/evaluate',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/evaluate.mdx'
        },
        {
          'id': 'training-agents-course::unit2/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/quiz',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/quiz.mdx'
        },
        {
          'id': 'training-agents-course::unit2/advanced',
          'title': 'Advanced: going further',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/advanced',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/advanced.mdx'
        },
        {
          'id': 'training-agents-course::unit2/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit2/conclusion',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit2/conclusion.mdx'
        }
      ]
    },
    {
      'title': '3. Distillation',
      'lessons': [
        {
          'id': 'training-agents-course::unit3/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit3/teacher-and-student',
          'title': 'Teacher and student',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/teacher-and-student',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/teacher-and-student.mdx'
        },
        {
          'id': 'training-agents-course::unit3/off-policy-vs-on-policy',
          'title': 'Off-policy vs on-policy distillation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/off-policy-vs-on-policy',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/off-policy-vs-on-policy.mdx'
        },
        {
          'id': 'training-agents-course::unit3/hands-on',
          'title': 'Hands-on: on-policy distillation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/hands-on',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/hands-on.mdx'
        },
        {
          'id': 'training-agents-course::unit3/evaluate',
          'title': 'Evaluate against the baseline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/evaluate',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/evaluate.mdx'
        },
        {
          'id': 'training-agents-course::unit3/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/quiz',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/quiz.mdx'
        },
        {
          'id': 'training-agents-course::unit3/advanced',
          'title': 'Advanced: going further',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/advanced',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/advanced.mdx'
        },
        {
          'id': 'training-agents-course::unit3/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit3/conclusion',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit3/conclusion.mdx'
        }
      ]
    },
    {
      'title': '4. Reinforcement learning with GRPO',
      'lessons': [
        {
          'id': 'training-agents-course::unit4/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit4/learning-from-a-score',
          'title': 'Learning from a score',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/learning-from-a-score',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/learning-from-a-score.mdx'
        },
        {
          'id': 'training-agents-course::unit4/grpo',
          'title': 'GRPO',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/grpo',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/grpo.mdx'
        },
        {
          'id': 'training-agents-course::unit4/reward-functions',
          'title': 'Reward functions',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/reward-functions',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/reward-functions.mdx'
        },
        {
          'id': 'training-agents-course::unit4/reward-hacking',
          'title': 'Reward hacking',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/reward-hacking',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/reward-hacking.mdx'
        },
        {
          'id': 'training-agents-course::unit4/hands-on',
          'title': 'Hands-on: GRPO with verifiable rewards',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/hands-on',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/hands-on.mdx'
        },
        {
          'id': 'training-agents-course::unit4/evaluate',
          'title': 'Evaluate against the baseline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/evaluate',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/evaluate.mdx'
        },
        {
          'id': 'training-agents-course::unit4/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/quiz',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/quiz.mdx'
        },
        {
          'id': 'training-agents-course::unit4/advanced',
          'title': 'Advanced: going further',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/advanced',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/advanced.mdx'
        },
        {
          'id': 'training-agents-course::unit4/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/conclusion',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/conclusion.mdx'
        },
        {
          'id': 'training-agents-course::unit4/certificate',
          'title': 'Get the Fundamentals certificate',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit4/certificate',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit4/certificate.mdx'
        }
      ]
    },
    {
      'title': '5. RL environments',
      'lessons': [
        {
          'id': 'training-agents-course::unit5/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit5/from-rewards-to-environments',
          'title': 'From reward functions to environments',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/from-rewards-to-environments',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/from-rewards-to-environments.mdx'
        },
        {
          'id': 'training-agents-course::unit5/openenv',
          'title': 'OpenEnv',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/openenv',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/openenv.mdx'
        },
        {
          'id': 'training-agents-course::unit5/environment-factory',
          'title': 'Connecting an environment to GRPOTrainer',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/environment-factory',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/environment-factory.mdx'
        },
        {
          'id': 'training-agents-course::unit5/build-your-own-environment',
          'title': 'Build and share your own environment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/build-your-own-environment',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/build-your-own-environment.mdx'
        },
        {
          'id': 'training-agents-course::unit5/hands-on',
          'title': 'Hands-on: train in an environment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/hands-on',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/hands-on.mdx'
        },
        {
          'id': 'training-agents-course::unit5/evaluate',
          'title': 'Evaluate against the baseline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/evaluate',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/evaluate.mdx'
        },
        {
          'id': 'training-agents-course::unit5/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/quiz',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/quiz.mdx'
        },
        {
          'id': 'training-agents-course::unit5/advanced',
          'title': 'Advanced: going further',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/advanced',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/advanced.mdx'
        },
        {
          'id': 'training-agents-course::unit5/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit5/conclusion',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit5/conclusion.mdx'
        }
      ]
    },
    {
      'title': '6. Harnesses and scale',
      'lessons': [
        {
          'id': 'training-agents-course::unit6/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit6/async-rl',
          'title': 'Async RL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/async-rl',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/async-rl.mdx'
        },
        {
          'id': 'training-agents-course::unit6/sandboxes',
          'title': 'One sandbox per rollout',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/sandboxes',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/sandboxes.mdx'
        },
        {
          'id': 'training-agents-course::unit6/training-through-a-harness',
          'title': 'Training through a harness',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/training-through-a-harness',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/training-through-a-harness.mdx'
        },
        {
          'id': 'training-agents-course::unit6/multi-harness',
          'title': 'Multi-harness training',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/multi-harness',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/multi-harness.mdx'
        },
        {
          'id': 'training-agents-course::unit6/hands-on',
          'title': 'Hands-on: train asynchronously',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/hands-on',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/hands-on.mdx'
        },
        {
          'id': 'training-agents-course::unit6/evaluate',
          'title': 'Evaluate against the baseline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/evaluate',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/evaluate.mdx'
        },
        {
          'id': 'training-agents-course::unit6/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/quiz',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/quiz.mdx'
        },
        {
          'id': 'training-agents-course::unit6/advanced',
          'title': 'Advanced: going further',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/advanced',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/advanced.mdx'
        },
        {
          'id': 'training-agents-course::unit6/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit6/conclusion',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit6/conclusion.mdx'
        }
      ]
    },
    {
      'title': '7. Final project',
      'lessons': [
        {
          'id': 'training-agents-course::unit7/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit7/introduction',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit7/introduction.mdx'
        },
        {
          'id': 'training-agents-course::unit7/the-project',
          'title': 'The project',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit7/the-project',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit7/the-project.mdx'
        },
        {
          'id': 'training-agents-course::unit7/certificate',
          'title': 'Get the Final certificate',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit7/certificate',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit7/certificate.mdx'
        },
        {
          'id': 'training-agents-course::unit7/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/training-agents-course/unit7/conclusion',
          'ghUrl': 'https://github.com/huggingface/training-agents-course/blob/main/units/en/unit7/conclusion.mdx'
        }
      ]
    }
  ],
  'smol-course': [
    {
      'title': '0. Welcome to the Fine-Tuning Course',
      'lessons': [
        {
          'id': 'smol-course::unit0/1',
          'title': 'Welcome to the Fine-Tuning Course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit0/1',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit0/1.mdx'
        }
      ]
    },
    {
      'title': '1. Instruction Tuning',
      'lessons': [
        {
          'id': 'smol-course::unit1/1',
          'title': 'Introduction to Instruction Tuning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit1/1',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit1/1.md'
        },
        {
          'id': 'smol-course::unit1/2',
          'title': 'Chat Templates',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit1/2',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit1/2.md'
        },
        {
          'id': 'smol-course::unit1/3',
          'title': 'Supervised Fine-Tuning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit1/3',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit1/3.md'
        },
        {
          'id': 'smol-course::unit1/3a',
          'title': 'LoRA and PEFT',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit1/3a',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit1/3a.md'
        },
        {
          'id': 'smol-course::unit1/4',
          'title': 'Practical Exercises',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit1/4',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit1/4.md'
        },
        {
          'id': 'smol-course::unit1/5',
          'title': 'Training with Hugging Face Jobs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit1/5',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit1/5.md'
        },
        {
          'id': 'smol-course::unit1/6',
          'title': 'Submit your final project!',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit1/6',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit1/6.md'
        }
      ]
    },
    {
      'title': '2. Preference Alignment',
      'lessons': [
        {
          'id': 'smol-course::unit2/1',
          'title': 'Introduction to Preference Alignment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit2/1',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit2/1.md'
        },
        {
          'id': 'smol-course::unit2/2',
          'title': 'Direct Preference Optimization (DPO)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit2/2',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit2/2.md'
        },
        {
          'id': 'smol-course::unit2/3',
          'title': 'Advanced DPO Techniques',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit2/3',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit2/3.md'
        },
        {
          'id': 'smol-course::unit2/4',
          'title': 'DPO Hands-on Implementation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit2/4',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit2/4.md'
        }
      ]
    },
    {
      'title': '3. Vision Language Models',
      'lessons': [
        {
          'id': 'smol-course::unit3/1',
          'title': 'Introduction to Vision Language Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit3/1',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit3/1.md'
        },
        {
          'id': 'smol-course::unit3/2',
          'title': 'Using Pretrained VLMs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit3/2',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit3/2.md'
        },
        {
          'id': 'smol-course::unit3/3',
          'title': 'Fine-Tuning VLMs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit3/3',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit3/3.md'
        },
        {
          'id': 'smol-course::unit3/4',
          'title': 'Hands-On Fine-Tuning VLMs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit3/4',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit3/4.md'
        }
      ]
    },
    {
      'title': '4. Model Evaluation',
      'lessons': [
        {
          'id': 'smol-course::unit4/1',
          'title': 'Coming soon!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/smol-course/unit4/1',
          'ghUrl': 'https://github.com/huggingface/smol-course/blob/main/units/en/unit4/1.mdx'
        }
      ]
    }
  ],
  'deep-rl-course': [
    {
      'title': 'Unit 0. Welcome to the course',
      'lessons': [
        {
          'id': 'deep-rl-course::unit0/introduction',
          'title': 'Welcome to the course 🤗',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit0/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit0/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit0/setup',
          'title': 'Setup',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit0/setup',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit0/setup.mdx'
        },
        {
          'id': 'deep-rl-course::unit0/discord101',
          'title': 'Discord 101',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit0/discord101',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit0/discord101.mdx'
        }
      ]
    },
    {
      'title': 'Unit 1. Introduction to Deep Reinforcement Learning',
      'lessons': [
        {
          'id': 'deep-rl-course::unit1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/what-is-rl',
          'title': 'What is Reinforcement Learning?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/what-is-rl',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/what-is-rl.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/rl-framework',
          'title': 'The Reinforcement Learning Framework',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/rl-framework',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/rl-framework.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/tasks',
          'title': 'The type of tasks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/tasks',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/tasks.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/exp-exp-tradeoff',
          'title': 'The Exploration/ Exploitation tradeoff',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/exp-exp-tradeoff',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/exp-exp-tradeoff.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/two-methods',
          'title': 'The two main approaches for solving RL problems',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/two-methods',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/two-methods.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/deep-rl',
          'title': 'The “Deep” in Deep Reinforcement Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/deep-rl',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/deep-rl.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/summary',
          'title': 'Summary',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/summary',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/summary.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/glossary',
          'title': 'Glossary',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/glossary',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/glossary.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/hands-on.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/quiz',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/quiz.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::unit1/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit1/additional-readings',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit1/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Bonus Unit 1. Introduction to Deep Reinforcement Learning with Huggy',
      'lessons': [
        {
          'id': 'deep-rl-course::unitbonus1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus1/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus1/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus1/how-huggy-works',
          'title': 'How Huggy works?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus1/how-huggy-works',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus1/how-huggy-works.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus1/train',
          'title': 'Train Huggy',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus1/train',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus1/train.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus1/play',
          'title': 'Play with Huggy',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus1/play',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus1/play.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus1/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus1/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Live 1. How the course work, Q&A, and playing with Huggy',
      'lessons': [
        {
          'id': 'deep-rl-course::live1/live1',
          'title': 'Live 1. How the course work, Q&A, and playing with Huggy 🐶',
          'kind': 'live',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/live1/live1',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/live1/live1.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2. Introduction to Q-Learning',
      'lessons': [
        {
          'id': 'deep-rl-course::unit2/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/what-is-rl',
          'title': 'What is RL? A short recap',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/what-is-rl',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/what-is-rl.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/two-types-value-based-methods',
          'title': 'The two types of value-based methods',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/two-types-value-based-methods',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/two-types-value-based-methods.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/bellman-equation',
          'title': 'The Bellman Equation, simplify our value estimation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/bellman-equation',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/bellman-equation.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/mc-vs-td',
          'title': 'Monte Carlo vs Temporal Difference Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/mc-vs-td',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/mc-vs-td.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/mid-way-recap',
          'title': 'Mid-way Recap',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/mid-way-recap',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/mid-way-recap.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/mid-way-quiz',
          'title': 'Mid-way Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/mid-way-quiz',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/mid-way-quiz.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/q-learning',
          'title': 'Introducing Q-Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/q-learning',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/q-learning.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/q-learning-example',
          'title': 'A Q-Learning example',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/q-learning-example',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/q-learning-example.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/q-learning-recap',
          'title': 'Q-Learning Recap',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/q-learning-recap',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/q-learning-recap.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/glossary',
          'title': 'Glossary',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/glossary',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/glossary.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/hands-on.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/quiz2',
          'title': 'Q-Learning Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/quiz2',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/quiz2.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::unit2/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit2/additional-readings',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit2/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Unit 3. Deep Q-Learning with Atari Games',
      'lessons': [
        {
          'id': 'deep-rl-course::unit3/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/from-q-to-dqn',
          'title': 'From Q-Learning to Deep Q-Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/from-q-to-dqn',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/from-q-to-dqn.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/deep-q-network',
          'title': 'The Deep Q-Network (DQN)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/deep-q-network',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/deep-q-network.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/deep-q-algorithm',
          'title': 'The Deep Q Algorithm',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/deep-q-algorithm',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/deep-q-algorithm.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/glossary',
          'title': 'Glossary',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/glossary',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/glossary.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/hands-on.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/quiz',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/quiz.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::unit3/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit3/additional-readings',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit3/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Bonus Unit 2. Automatic Hyperparameter Tuning with Optuna',
      'lessons': [
        {
          'id': 'deep-rl-course::unitbonus2/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus2/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus2/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus2/optuna',
          'title': 'Optuna',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus2/optuna',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus2/optuna.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus2/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus2/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus2/hands-on.mdx'
        }
      ]
    },
    {
      'title': 'Unit 4. Policy Gradient with PyTorch',
      'lessons': [
        {
          'id': 'deep-rl-course::unit4/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/what-are-policy-based-methods',
          'title': 'What are the policy-based methods?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/what-are-policy-based-methods',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/what-are-policy-based-methods.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/advantages-disadvantages',
          'title': 'The advantages and disadvantages of policy-gradient methods',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/advantages-disadvantages',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/advantages-disadvantages.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/policy-gradient',
          'title': 'Diving deeper into policy-gradient',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/policy-gradient',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/policy-gradient.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/pg-theorem',
          'title': '(Optional) the Policy Gradient Theorem',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/pg-theorem',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/pg-theorem.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/glossary',
          'title': 'Glossary',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/glossary',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/glossary.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/hands-on.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/quiz',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/quiz.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::unit4/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit4/additional-readings',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit4/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Unit 5. Introduction to Unity ML-Agents',
      'lessons': [
        {
          'id': 'deep-rl-course::unit5/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/how-mlagents-works',
          'title': 'How ML-Agents works?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/how-mlagents-works',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/how-mlagents-works.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/snowball-target',
          'title': 'The SnowballTarget environment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/snowball-target',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/snowball-target.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/pyramids',
          'title': 'The Pyramids environment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/pyramids',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/pyramids.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/curiosity',
          'title': '(Optional) What is curiosity in Deep Reinforcement Learning?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/curiosity',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/curiosity.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/hands-on.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/bonus',
          'title': 'Bonus. Learn to create your own environments with Unity and MLAgents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/bonus',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/bonus.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/quiz',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/quiz.mdx'
        },
        {
          'id': 'deep-rl-course::unit5/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit5/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit5/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 6. Actor Critic methods with Robotics environments',
      'lessons': [
        {
          'id': 'deep-rl-course::unit6/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit6/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit6/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit6/variance-problem',
          'title': 'The Problem of Variance in Reinforce',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit6/variance-problem',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit6/variance-problem.mdx'
        },
        {
          'id': 'deep-rl-course::unit6/advantage-actor-critic',
          'title': 'Advantage Actor Critic (A2C)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit6/advantage-actor-critic',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit6/advantage-actor-critic.mdx'
        },
        {
          'id': 'deep-rl-course::unit6/hands-on',
          'title': 'Advantage Actor Critic (A2C) using Robotics Simulations with Panda-Gym 🤖',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit6/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit6/hands-on.mdx'
        },
        {
          'id': 'deep-rl-course::unit6/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit6/quiz',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit6/quiz.mdx'
        },
        {
          'id': 'deep-rl-course::unit6/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit6/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit6/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::unit6/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit6/additional-readings',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit6/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Unit 7. Introduction to Multi-Agents and AI vs AI',
      'lessons': [
        {
          'id': 'deep-rl-course::unit7/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit7/introduction-to-marl',
          'title': 'An introduction to Multi-Agents Reinforcement Learning (MARL)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/introduction-to-marl',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/introduction-to-marl.mdx'
        },
        {
          'id': 'deep-rl-course::unit7/multi-agent-setting',
          'title': 'Designing Multi-Agents systems',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/multi-agent-setting',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/multi-agent-setting.mdx'
        },
        {
          'id': 'deep-rl-course::unit7/self-play',
          'title': 'Self-Play',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/self-play',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/self-play.mdx'
        },
        {
          'id': 'deep-rl-course::unit7/hands-on',
          'title': 'Let\'s train our soccer team to beat your classmates\' teams (AI vs. AI)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/hands-on',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/hands-on.mdx'
        },
        {
          'id': 'deep-rl-course::unit7/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/quiz',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/quiz.mdx'
        },
        {
          'id': 'deep-rl-course::unit7/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::unit7/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit7/additional-readings',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit7/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Unit 8. Part 1 Proximal Policy Optimization (PPO)',
      'lessons': [
        {
          'id': 'deep-rl-course::unit8/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/intuition-behind-ppo',
          'title': 'The intuition behind PPO',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/intuition-behind-ppo',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/intuition-behind-ppo.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/clipped-surrogate-objective',
          'title': 'Introducing the Clipped Surrogate Objective Function',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/clipped-surrogate-objective',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/clipped-surrogate-objective.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/visualize',
          'title': 'Visualize the Clipped Surrogate Objective Function',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/visualize',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/visualize.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/hands-on-cleanrl',
          'title': 'PPO with CleanRL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/hands-on-cleanrl',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/hands-on-cleanrl.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/additional-readings',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Unit 8. Part 2 Proximal Policy Optimization (PPO) with Doom',
      'lessons': [
        {
          'id': 'deep-rl-course::unit8/introduction-sf',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/introduction-sf',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/introduction-sf.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/hands-on-sf',
          'title': 'PPO with Sample Factory and Doom',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/hands-on-sf',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/hands-on-sf.mdx'
        },
        {
          'id': 'deep-rl-course::unit8/conclusion-sf',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unit8/conclusion-sf',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unit8/conclusion-sf.mdx'
        }
      ]
    },
    {
      'title': 'Bonus Unit 3. Advanced Topics in Reinforcement Learning',
      'lessons': [
        {
          'id': 'deep-rl-course::unitbonus3/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/model-based',
          'title': 'Model-Based Reinforcement Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/model-based',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/model-based.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/offline-online',
          'title': 'Offline vs. Online Reinforcement Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/offline-online',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/offline-online.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/generalisation',
          'title': 'Generalisation Reinforcement Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/generalisation',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/generalisation.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/rlhf',
          'title': 'Reinforcement Learning from Human Feedback',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/rlhf',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/rlhf.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/decision-transformers',
          'title': 'Decision Transformers and Offline RL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/decision-transformers',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/decision-transformers.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/language-models',
          'title': 'Language models in RL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/language-models',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/language-models.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/curriculum-learning',
          'title': '(Automatic) Curriculum Learning for RL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/curriculum-learning',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/curriculum-learning.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/envs-to-try',
          'title': 'Interesting environments to try',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/envs-to-try',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/envs-to-try.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/learning-agents',
          'title': 'An introduction to Unreal Learning Agents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/learning-agents',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/learning-agents.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/godotrl',
          'title': 'An Introduction to Godot RL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/godotrl',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/godotrl.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/student-works',
          'title': 'Students projects',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/student-works',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/student-works.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus3/rl-documentation',
          'title': 'Brief introduction to RL documentation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus3/rl-documentation',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus3/rl-documentation.mdx'
        }
      ]
    },
    {
      'title': 'Bonus Unit 5. Imitation Learning with Godot RL Agents',
      'lessons': [
        {
          'id': 'deep-rl-course::unitbonus5/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus5/introduction',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus5/introduction.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus5/the-environment',
          'title': 'The environment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus5/the-environment',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus5/the-environment.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus5/getting-started',
          'title': 'Getting started',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus5/getting-started',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus5/getting-started.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus5/train-our-robot',
          'title': 'Train our robot',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus5/train-our-robot',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus5/train-our-robot.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus5/customize-the-environment',
          'title': '(Optional) Customize the environment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus5/customize-the-environment',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus5/customize-the-environment.mdx'
        },
        {
          'id': 'deep-rl-course::unitbonus5/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/unitbonus5/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/unitbonus5/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Certification and congratulations',
      'lessons': [
        {
          'id': 'deep-rl-course::communication/conclusion',
          'title': 'Congratulations',
          'kind': 'live',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/communication/conclusion',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/communication/conclusion.mdx'
        },
        {
          'id': 'deep-rl-course::communication/certification',
          'title': 'Get your certificate of completion',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/deep-rl-course/communication/certification',
          'ghUrl': 'https://github.com/huggingface/deep-rl-class/blob/main/units/en/communication/certification.mdx'
        }
      ]
    }
  ],
  'diffusion-course': [
    {
      'title': 'Course introduction',
      'lessons': [
        {
          'id': 'diffusion-course::unit0/README',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit0/1',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit0/README.md'
        }
      ]
    },
    {
      'title': '1. Introduction to diffusion models',
      'lessons': [
        {
          'id': 'diffusion-course::unit1/README',
          'title': 'Overview',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit1/1',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit1/README.md'
        },
        {
          'id': 'diffusion-course::unit1/01_introduction_to_diffusers',
          'title': 'Introduction to 🤗 Diffusers',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit1/2',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit1/01_introduction_to_diffusers.ipynb'
        },
        {
          'id': 'diffusion-course::unit1/02_diffusion_models_from_scratch',
          'title': 'Diffusion Models from Scratch',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit1/3',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit1/02_diffusion_models_from_scratch.ipynb'
        }
      ]
    },
    {
      'title': '2. Fine-Tuning, Guidance and Conditioning',
      'lessons': [
        {
          'id': 'diffusion-course::unit2/README',
          'title': 'Overview',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit2/1',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit2/README.md'
        },
        {
          'id': 'diffusion-course::unit2/01_finetuning_and_guidance',
          'title': 'Fine-Tuning and Guidance',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit2/2',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit2/01_finetuning_and_guidance.ipynb'
        },
        {
          'id': 'diffusion-course::unit2/02_class_conditioned_diffusion_model_example',
          'title': 'Making a Class-Conditioned Diffusion Model',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit2/3',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit2/02_class_conditioned_diffusion_model_example.ipynb'
        }
      ]
    },
    {
      'title': '3. Stable Diffusion',
      'lessons': [
        {
          'id': 'diffusion-course::unit3/README',
          'title': 'Overview',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit3/1',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit3/README.md'
        },
        {
          'id': 'diffusion-course::unit3/01_stable_diffusion_introduction',
          'title': 'Stable Diffusion Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit3/2',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit3/01_stable_diffusion_introduction.ipynb'
        }
      ]
    },
    {
      'title': '4. Going Further with Diffusion Models',
      'lessons': [
        {
          'id': 'diffusion-course::unit4/README',
          'title': 'Overview',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit4/1',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit4/README.md'
        },
        {
          'id': 'diffusion-course::unit4/01_ddim_inversion',
          'title': 'DDIM Inversion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit4/2',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit4/01_ddim_inversion.ipynb'
        },
        {
          'id': 'diffusion-course::unit4/02_diffusion_for_audio',
          'title': 'Diffusion for Audio',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/unit4/3',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/unit4/02_diffusion_for_audio.ipynb'
        }
      ]
    },
    {
      'title': 'Events related to the course',
      'lessons': [
        {
          'id': 'diffusion-course::hackathon/README',
          'title': 'Overview',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/hackathon/introduction',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/hackathon/README.md'
        },
        {
          'id': 'diffusion-course::hackathon/dreambooth',
          'title': 'DreamBooth Hackathon 🏆',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/diffusion-course/hackathon/dreambooth',
          'ghUrl': 'https://github.com/huggingface/diffusion-models-class/blob/main/hackathon/dreambooth.ipynb'
        }
      ]
    }
  ],
  'audio-course': [
    {
      'title': 'Unit 0. Welcome to the course!',
      'lessons': [
        {
          'id': 'audio-course::chapter0/introduction',
          'title': 'What to expect from the course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter0/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter0/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter0/get_ready',
          'title': 'Get ready',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter0/get_ready',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter0/get_ready.mdx'
        },
        {
          'id': 'audio-course::chapter0/community',
          'title': 'Join the community',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter0/community',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter0/community.mdx'
        }
      ]
    },
    {
      'title': 'Unit 1. Working with audio data',
      'lessons': [
        {
          'id': 'audio-course::chapter1/introduction',
          'title': 'What you\'ll learn',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter1/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter1/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter1/audio_data',
          'title': 'Introduction to audio data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter1/audio_data',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter1/audio_data.mdx'
        },
        {
          'id': 'audio-course::chapter1/load_and_explore',
          'title': 'Load and explore an audio dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter1/load_and_explore',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter1/load_and_explore.mdx'
        },
        {
          'id': 'audio-course::chapter1/preprocessing',
          'title': 'Preprocessing audio data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter1/preprocessing',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter1/preprocessing.mdx'
        },
        {
          'id': 'audio-course::chapter1/streaming',
          'title': 'Streaming audio data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter1/streaming',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter1/streaming.mdx'
        },
        {
          'id': 'audio-course::chapter1/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter1/quiz',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter1/quiz.mdx'
        },
        {
          'id': 'audio-course::chapter1/supplemental_reading',
          'title': 'Supplemental reading and resources',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter1/supplemental_reading',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter1/supplemental_reading.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2. A gentle introduction to audio applications',
      'lessons': [
        {
          'id': 'audio-course::chapter2/introduction',
          'title': 'Tour of audio applications',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter2/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter2/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter2/audio_classification_pipeline',
          'title': 'Audio classification with a pipeline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter2/audio_classification_pipeline',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter2/audio_classification_pipeline.mdx'
        },
        {
          'id': 'audio-course::chapter2/asr_pipeline',
          'title': 'Automatic speech recognition with a pipeline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter2/asr_pipeline',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter2/asr_pipeline.mdx'
        },
        {
          'id': 'audio-course::chapter2/tts_pipeline',
          'title': 'Audio generation with a pipeline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter2/tts_pipeline',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter2/tts_pipeline.mdx'
        },
        {
          'id': 'audio-course::chapter2/hands_on',
          'title': 'Hands-on exercise',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter2/hands_on',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter2/hands_on.mdx'
        }
      ]
    },
    {
      'title': 'Unit 3. Transformer architectures for audio',
      'lessons': [
        {
          'id': 'audio-course::chapter3/introduction',
          'title': 'Refresher on transformer models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter3/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter3/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter3/ctc',
          'title': 'CTC architectures',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter3/ctc',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter3/ctc.mdx'
        },
        {
          'id': 'audio-course::chapter3/seq2seq',
          'title': 'Seq2Seq architectures',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter3/seq2seq',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter3/seq2seq.mdx'
        },
        {
          'id': 'audio-course::chapter3/classification',
          'title': 'Audio classification architectures',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter3/classification',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter3/classification.mdx'
        },
        {
          'id': 'audio-course::chapter3/quiz',
          'title': 'Quiz',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter3/quiz',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter3/quiz.mdx'
        },
        {
          'id': 'audio-course::chapter3/supplemental_reading',
          'title': 'Supplemental reading and resources',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter3/supplemental_reading',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter3/supplemental_reading.mdx'
        }
      ]
    },
    {
      'title': 'Unit 4. Build a music genre classifier',
      'lessons': [
        {
          'id': 'audio-course::chapter4/introduction',
          'title': 'What you\'ll learn and what you\'ll build',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter4/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter4/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter4/classification_models',
          'title': 'Pre-trained models for audio classification',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter4/classification_models',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter4/classification_models.mdx'
        },
        {
          'id': 'audio-course::chapter4/fine-tuning',
          'title': 'Fine-tuning a model for music classification',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter4/fine-tuning',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter4/fine-tuning.mdx'
        },
        {
          'id': 'audio-course::chapter4/demo',
          'title': 'Build a demo with Gradio',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter4/demo',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter4/demo.mdx'
        },
        {
          'id': 'audio-course::chapter4/hands_on',
          'title': 'Hands-on exercise',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter4/hands_on',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter4/hands_on.mdx'
        }
      ]
    },
    {
      'title': 'Unit 5. Automatic Speech Recognition',
      'lessons': [
        {
          'id': 'audio-course::chapter5/introduction',
          'title': 'What you\'ll learn and what you\'ll build',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter5/asr_models',
          'title': 'Pre-trained models for speech recognition',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/asr_models',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/asr_models.mdx'
        },
        {
          'id': 'audio-course::chapter5/choosing_dataset',
          'title': 'Choosing a dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/choosing_dataset',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/choosing_dataset.mdx'
        },
        {
          'id': 'audio-course::chapter5/evaluation',
          'title': 'Evaluation and metrics for speech recognition',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/evaluation',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/evaluation.mdx'
        },
        {
          'id': 'audio-course::chapter5/fine-tuning',
          'title': 'How to fine-tune an ASR system with the Trainer API',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/fine-tuning',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/fine-tuning.mdx'
        },
        {
          'id': 'audio-course::chapter5/demo',
          'title': 'Building a demo',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/demo',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/demo.mdx'
        },
        {
          'id': 'audio-course::chapter5/hands_on',
          'title': 'Hands-on exercise',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/hands_on',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/hands_on.mdx'
        },
        {
          'id': 'audio-course::chapter5/supplemental_reading',
          'title': 'Supplemental reading and resources',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter5/supplemental_reading',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter5/supplemental_reading.mdx'
        }
      ]
    },
    {
      'title': 'Unit 6. From text to speech',
      'lessons': [
        {
          'id': 'audio-course::chapter6/introduction',
          'title': 'What you\'ll learn and what you\'ll build',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter6/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter6/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter6/tts_datasets',
          'title': 'Text-to-speech datasets',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter6/tts_datasets',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter6/tts_datasets.mdx'
        },
        {
          'id': 'audio-course::chapter6/pre-trained_models',
          'title': 'Pre-trained models for text-to-speech',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter6/pre-trained_models',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter6/pre-trained_models.mdx'
        },
        {
          'id': 'audio-course::chapter6/fine-tuning',
          'title': 'Fine-tuning SpeechT5',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter6/fine-tuning',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter6/fine-tuning.mdx'
        },
        {
          'id': 'audio-course::chapter6/evaluation',
          'title': 'Evaluating text-to-speech models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter6/evaluation',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter6/evaluation.mdx'
        },
        {
          'id': 'audio-course::chapter6/hands_on',
          'title': 'Hands-on exercise',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter6/hands_on',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter6/hands_on.mdx'
        },
        {
          'id': 'audio-course::chapter6/supplemental_reading',
          'title': 'Supplemental reading and resources',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter6/supplemental_reading',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter6/supplemental_reading.mdx'
        }
      ]
    },
    {
      'title': 'Unit 7. Putting it all together',
      'lessons': [
        {
          'id': 'audio-course::chapter7/introduction',
          'title': 'What you\'ll learn and what you\'ll build',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter7/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter7/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter7/speech-to-speech',
          'title': 'Speech-to-speech translation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter7/speech-to-speech',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter7/speech-to-speech.mdx'
        },
        {
          'id': 'audio-course::chapter7/voice-assistant',
          'title': 'Creating a voice assistant',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter7/voice-assistant',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter7/voice-assistant.mdx'
        },
        {
          'id': 'audio-course::chapter7/transcribe-meeting',
          'title': 'Transcribe a meeting',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter7/transcribe-meeting',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter7/transcribe-meeting.mdx'
        },
        {
          'id': 'audio-course::chapter7/hands_on',
          'title': 'Hands-on exercise',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter7/hands_on',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter7/hands_on.mdx'
        },
        {
          'id': 'audio-course::chapter7/supplemental_reading',
          'title': 'Supplemental reading and resources',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter7/supplemental_reading',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter7/supplemental_reading.mdx'
        }
      ]
    },
    {
      'title': 'Unit 8. Finish line',
      'lessons': [
        {
          'id': 'audio-course::chapter8/introduction',
          'title': 'Congratulations!',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter8/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter8/introduction.mdx'
        },
        {
          'id': 'audio-course::chapter8/certification',
          'title': 'Get your certificate of completion',
          'kind': 'quiz',
          'hfUrl': 'https://huggingface.co/learn/audio-course/chapter8/certification',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/chapter8/certification.mdx'
        }
      ]
    },
    {
      'title': 'Course Events',
      'lessons': [
        {
          'id': 'audio-course::events/introduction',
          'title': 'Live sessions and workshops',
          'kind': 'live',
          'hfUrl': 'https://huggingface.co/learn/audio-course/events/introduction',
          'ghUrl': 'https://github.com/huggingface/audio-transformers-course/blob/main/chapters/en/events/introduction.mdx'
        }
      ]
    }
  ],
  'computer-vision-course': [
    {
      'title': 'Unit 0 - Welcome',
      'lessons': [
        {
          'id': 'computer-vision-course::unit0/welcome/welcome',
          'title': 'Welcome to the Community Computer Vision Course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit0/welcome/welcome',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit0/welcome/welcome.mdx'
        },
        {
          'id': 'computer-vision-course::unit0/welcome/TableOfContents',
          'title': 'Table of Contents for Notebooks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit0/welcome/TableOfContents',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit0/welcome/TableOfContents.mdx'
        }
      ]
    },
    {
      'title': 'Unit 1 - Fundamentals',
      'lessons': [
        {
          'id': 'computer-vision-course::unit1/chapter1/motivation',
          'title': 'Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/chapter1/motivation',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/chapter1/motivation.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/image_and_imaging/image',
          'title': 'Image',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/image_and_imaging/image',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/image_and_imaging/image.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/image_and_imaging/imaging',
          'title': 'Imaging',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/image_and_imaging/imaging',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/image_and_imaging/imaging.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/image_and_imaging/extension-image',
          'title': 'Imaging in Real-life',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/image_and_imaging/extension-image',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/image_and_imaging/extension-image.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/chapter1/definition',
          'title': 'What Is Computer Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/chapter1/definition',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/chapter1/definition.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/chapter1/applications',
          'title': 'Applications of Computer Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/chapter1/applications',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/chapter1/applications.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/image_and_imaging/examples-preprocess',
          'title': 'Pre-processing for Computer Vision Tasks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/image_and_imaging/examples-preprocess',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/image_and_imaging/examples-preprocess.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/feature-extraction/feature_description',
          'title': 'Feature Description',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/feature-extraction/feature_description',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/feature-extraction/feature_description.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/feature-extraction/feature-matching',
          'title': 'Feature Matching',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/feature-extraction/feature-matching',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/feature-extraction/feature-matching.mdx'
        },
        {
          'id': 'computer-vision-course::unit1/feature-extraction/real-world-applications',
          'title': 'Real-world Applications of Feature Extraction in Computer Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit1/feature-extraction/real-world-applications',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit1/feature-extraction/real-world-applications.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2 - Convolutional Neural Networks',
      'lessons': [
        {
          'id': 'computer-vision-course::unit2/cnns/introduction',
          'title': 'Introduction to Convolutional Neural Networks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/vgg',
          'title': 'Very Deep Convolutional Networks for Large Scale Image Recognition',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/vgg',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/vgg.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/googlenet',
          'title': 'Googlenet',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/googlenet',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/googlenet.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/mobilenet',
          'title': 'MobileNet',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/mobilenet',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/mobilenet.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/convnext',
          'title': 'ConvNext - A ConvNet for the 2020s (2022)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/convnext',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/convnext.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/intro-transfer-learning',
          'title': 'Introduction to Transfer Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/intro-transfer-learning',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/intro-transfer-learning.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/mobilenetextra',
          'title': 'Lets Dive Further with MobileNet',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/mobilenetextra',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/mobilenetextra.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/resnet',
          'title': 'Resnet',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/resnet',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/resnet.mdx'
        },
        {
          'id': 'computer-vision-course::unit2/cnns/yolo',
          'title': 'YOLO; You Only Look Once',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit2/cnns/yolo',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit2/cnns/yolo.mdx'
        }
      ]
    },
    {
      'title': 'Unit 3 - Vision Transformers',
      'lessons': [
        {
          'id': 'computer-vision-course::unit3/vision-transformers/vision-transformers-for-image-classification',
          'title': 'Vision Transformers for Image Classification',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/vision-transformers-for-image-classification',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/vision-transformers-for-image-classification.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/swin-transformer',
          'title': 'Swin Transformer',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/swin-transformer',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/swin-transformer.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/cvt',
          'title': 'Convolutional Vision Transformer (CvT)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/cvt',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/cvt.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/dinat',
          'title': 'Dilated Neighborhood Attention Transformer (DINAT)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/dinat',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/dinat.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/mobilevit',
          'title': 'MobileViT v2',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/mobilevit',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/mobilevit.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/vision-transformer-for-object-detection',
          'title': 'FineTuning Vision Transformer for Object Detection',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/vision-transformer-for-object-detection',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/vision-transformer-for-object-detection.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/detr',
          'title': 'DEtection TRansformer (DETR)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/detr',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/detr.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/vision-transformers-for-image-segmentation',
          'title': 'Vision Transformers for Image Segmentation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/vision-transformers-for-image-segmentation',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/vision-transformers-for-image-segmentation.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/oneformer',
          'title': 'OneFormer',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/oneformer',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/oneformer.mdx'
        },
        {
          'id': 'computer-vision-course::unit3/vision-transformers/knowledge-distillation',
          'title': 'Knowledge Distillation with Vision Transformers',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit3/vision-transformers/knowledge-distillation',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit3/vision-transformers/knowledge-distillation.mdx'
        }
      ]
    },
    {
      'title': 'Unit 4 - Multimodal Models',
      'lessons': [
        {
          'id': 'computer-vision-course::unit4/multimodal-models/pre-intro',
          'title': 'Exploring Multimodal Text and Vision Models - Uniting Senses in AI',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/pre-intro',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/pre-intro.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/a_multimodal_world',
          'title': 'A Multimodal World',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/a_multimodal_world',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/a_multimodal_world.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/vlm-intro',
          'title': 'Introduction to Vision Language Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/vlm-intro',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/vlm-intro.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/tasks-models-part1',
          'title': 'Multimodal Tasks and Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/tasks-models-part1',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/tasks-models-part1.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/clip-and-relatives/Introduction',
          'title': 'CLIP and Relatives',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/clip-and-relatives/Introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/clip-and-relatives/Introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/clip-and-relatives/losses',
          'title': 'Losses',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/clip-and-relatives/losses',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/clip-and-relatives/losses.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/clip-and-relatives/clip',
          'title': 'Contrastive Language-Image Pre-training (CLIP)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/clip-and-relatives/clip',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/clip-and-relatives/clip.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/clip-and-relatives/blip',
          'title': 'Multimodal Text Generation (BLIP)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/clip-and-relatives/blip',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/clip-and-relatives/blip.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/clip-and-relatives/owl_vit',
          'title': 'Multimodal Object Detection (OWL-ViT)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/clip-and-relatives/owl_vit',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/clip-and-relatives/owl_vit.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/transfer_learning',
          'title': 'Transfer Learning of Multimodal Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/transfer_learning',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/transfer_learning.mdx'
        },
        {
          'id': 'computer-vision-course::unit4/multimodal-models/supplementary-material',
          'title': 'Supplementary Reading and Resources',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit4/multimodal-models/supplementary-material',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit4/multimodal-models/supplementary-material.mdx'
        }
      ]
    },
    {
      'title': 'Unit 5 - Generative Models',
      'lessons': [
        {
          'id': 'computer-vision-course::unit5/generative-models/introduction/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/introduction/introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/introduction/introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/variational_autoencoders',
          'title': 'Variational Autoencoders',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/variational_autoencoders',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/variational_autoencoders.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/gans',
          'title': 'Generative Adversarial Networks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/gans',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/gans.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/gans-vaes/stylegan',
          'title': 'StyleGAN Variants',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/gans-vaes/stylegan',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/gans-vaes/stylegan.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/practical-applications/cycle_gan',
          'title': 'CycleGAN Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/practical-applications/cycle_gan',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/practical-applications/cycle_gan.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/diffusion-models/introduction',
          'title': 'Introduction to Diffusion Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/diffusion-models/introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/diffusion-models/introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/diffusion-models/stable-diffusion',
          'title': 'Introduction to Stable Diffusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/diffusion-models/stable-diffusion',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/diffusion-models/stable-diffusion.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/diffusion-models/simple-explanation',
          'title': 'Control over Diffusion Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/diffusion-models/simple-explanation',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/diffusion-models/simple-explanation.mdx'
        },
        {
          'id': 'computer-vision-course::unit5/generative-models/practical-applications/ethical-issues',
          'title': 'Privacy, Bias and Societal Concerns',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit5/generative-models/practical-applications/ethical-issues',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit5/generative-models/practical-applications/ethical-issues.mdx'
        }
      ]
    },
    {
      'title': 'Unit 6 - Basic CV Tasks',
      'lessons': [
        {
          'id': 'computer-vision-course::unit6/basic-cv-tasks/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit6/basic-cv-tasks/introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit6/basic-cv-tasks/introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit6/basic-cv-tasks/object_detection',
          'title': 'Object Detection',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit6/basic-cv-tasks/object_detection',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit6/basic-cv-tasks/object_detection.mdx'
        },
        {
          'id': 'computer-vision-course::unit6/basic-cv-tasks/segmentation',
          'title': 'Image Segmentation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit6/basic-cv-tasks/segmentation',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit6/basic-cv-tasks/segmentation.mdx'
        }
      ]
    },
    {
      'title': 'Unit 7 - Video and Video Processing',
      'lessons': [
        {
          'id': 'computer-vision-course::unit7/video-processing/introduction-to-video',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit7/video-processing/introduction-to-video',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit7/video-processing/introduction-to-video.mdx'
        },
        {
          'id': 'computer-vision-course::unit7/video-processing/video-processing-basics',
          'title': 'Video Processing Basics',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit7/video-processing/video-processing-basics',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit7/video-processing/video-processing-basics.mdx'
        },
        {
          'id': 'computer-vision-course::unit7/video-processing/multimodal-based-video-models',
          'title': 'Multimodal Based Video Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit7/video-processing/multimodal-based-video-models',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit7/video-processing/multimodal-based-video-models.mdx'
        },
        {
          'id': 'computer-vision-course::unit7/video-processing/cnn-based-video-model',
          'title': 'CNN Based Video Model',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit7/video-processing/cnn-based-video-model',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit7/video-processing/cnn-based-video-model.mdx'
        },
        {
          'id': 'computer-vision-course::unit7/video-processing/rnn-based-video-models',
          'title': 'RNN Based Video Model',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit7/video-processing/rnn-based-video-models',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit7/video-processing/rnn-based-video-models.mdx'
        },
        {
          'id': 'computer-vision-course::unit7/video-processing/transformers-based-models',
          'title': 'Transformers based models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit7/video-processing/transformers-based-models',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit7/video-processing/transformers-based-models.mdx'
        }
      ]
    },
    {
      'title': 'Unit 8 - 3D Vision, Scene Rendering and Reconstruction',
      'lessons': [
        {
          'id': 'computer-vision-course::unit8/introduction/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/introduction/introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/introduction/introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/introduction/applications',
          'title': 'Applications of 3D Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/introduction/applications',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/introduction/applications.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/introduction/brief_history',
          'title': 'A Brief History of 3D Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/introduction/brief_history',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/introduction/brief_history.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/terminologies/camera-models',
          'title': 'Camera models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/terminologies/camera-models',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/terminologies/camera-models.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/terminologies/linear-algebra',
          'title': 'Basics of Linear Algebra for 3D Data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/terminologies/linear-algebra',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/terminologies/linear-algebra.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/terminologies/representations',
          'title': 'Representations for 3D Data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/terminologies/representations',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/terminologies/representations.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/monocular_depth_estimation',
          'title': 'Metric and Relative Monocular Depth Estimation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/monocular_depth_estimation',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/monocular_depth_estimation.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/3d-vision/nvs',
          'title': 'Novel View Synthesis',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/3d-vision/nvs',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/3d-vision/nvs.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/3d_measurements_stereo_vision',
          'title': 'Introduction to Stereo Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/3d_measurements_stereo_vision',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/3d_measurements_stereo_vision.mdx'
        },
        {
          'id': 'computer-vision-course::unit8/nerf',
          'title': 'Neural Radiance Fields (NeRFs)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit8/nerf',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit8/nerf.mdx'
        }
      ]
    },
    {
      'title': 'Unit 9 - Model Optimization',
      'lessons': [
        {
          'id': 'computer-vision-course::unit9/intro_to_model_optimization',
          'title': 'Introduction to Model Optimization for Deployment',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit9/intro_to_model_optimization',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit9/intro_to_model_optimization.mdx'
        },
        {
          'id': 'computer-vision-course::unit9/model_deployment',
          'title': 'Model Deployment Considerations',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit9/model_deployment',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit9/model_deployment.mdx'
        },
        {
          'id': 'computer-vision-course::unit9/tools_and_frameworks',
          'title': 'Model Optimization Tools and Frameworks',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit9/tools_and_frameworks',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit9/tools_and_frameworks.mdx'
        }
      ]
    },
    {
      'title': 'Unit 10 - Synthetic Data Creation',
      'lessons': [
        {
          'id': 'computer-vision-course::unit10/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit10/introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit10/introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit10/synthetic_datasets',
          'title': 'Synthetic Datasets',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit10/synthetic_datasets',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit10/synthetic_datasets.mdx'
        },
        {
          'id': 'computer-vision-course::unit10/blenderProc',
          'title': 'Using a 3D Renderer to Generate Synthetic Data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit10/blenderProc',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit10/blenderProc.mdx'
        },
        {
          'id': 'computer-vision-course::unit10/synthetic-lung-images',
          'title': 'Synthetic Data Generation Using DCGAN',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit10/synthetic-lung-images',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit10/synthetic-lung-images.mdx'
        },
        {
          'id': 'computer-vision-course::unit10/datagen-diffusion-models',
          'title': 'Synthetic Data Generation with Diffusion Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit10/datagen-diffusion-models',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit10/datagen-diffusion-models.mdx'
        },
        {
          'id': 'computer-vision-course::unit10/challenges',
          'title': 'Challenges and Opportunities Associated With Using Synthetic Data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit10/challenges',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit10/challenges.mdx'
        },
        {
          'id': 'computer-vision-course::unit10/point_clouds',
          'title': 'Introduction to Point Clouds',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit10/point_clouds',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit10/point_clouds.mdx'
        }
      ]
    },
    {
      'title': 'Unit 11  - Zero Shot Computer Vision',
      'lessons': [
        {
          'id': 'computer-vision-course::unit11/1',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit11/1',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit11/1.mdx'
        },
        {
          'id': 'computer-vision-course::unit11/2',
          'title': 'Zero-shot Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit11/2',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit11/2.mdx'
        }
      ]
    },
    {
      'title': 'Unit 12 - Ethics and Biases',
      'lessons': [
        {
          'id': 'computer-vision-course::unit12/pre-intro',
          'title': 'Exploring Ethical Foundations in CV Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit12/pre-intro',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit12/pre-intro.mdx'
        },
        {
          'id': 'computer-vision-course::unit12/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit12/introduction',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit12/introduction.mdx'
        },
        {
          'id': 'computer-vision-course::unit12/ethics-bias-ai',
          'title': 'Ethics and Bias in AI',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit12/ethics-bias-ai',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit12/ethics-bias-ai.mdx'
        },
        {
          'id': 'computer-vision-course::unit12/conclusion',
          'title': 'Hugging Face\'s efforts: Ethics and Society',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit12/conclusion',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit12/conclusion.mdx'
        },
        {
          'id': 'computer-vision-course::unit12/supplementary-material',
          'title': 'Supplementary reading and resources',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit12/supplementary-material',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit12/supplementary-material.mdx'
        }
      ]
    },
    {
      'title': 'Unit 13 - Outlook',
      'lessons': [
        {
          'id': 'computer-vision-course::unit13/retention',
          'title': 'Retention In Vision',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit13/retention',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit13/retention.mdx'
        },
        {
          'id': 'computer-vision-course::unit13/hiera',
          'title': 'Overview of Hiera',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit13/hiera',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit13/hiera.mdx'
        },
        {
          'id': 'computer-vision-course::unit13/hyena',
          'title': 'Overview of Hyena',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit13/hyena',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit13/hyena.mdx'
        },
        {
          'id': 'computer-vision-course::unit13/i-jepa',
          'title': 'Overview of I-JEPA',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/computer-vision-course/unit13/i-jepa',
          'ghUrl': 'https://github.com/huggingface/computer-vision-course/blob/main/chapters/en/unit13/i-jepa.mdx'
        }
      ]
    }
  ],
  'ml-for-3d-course': [
    {
      'title': 'Unit 0. Introduction',
      'lessons': [
        {
          'id': 'ml-for-3d-course::unit0/introduction',
          'title': 'Welcome 🤗',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit0/introduction',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit0/introduction.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit0/whats-going-on',
          'title': 'What\'s going on?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit0/whats-going-on',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit0/whats-going-on.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit0/why-does-it-matter',
          'title': 'Why does it matter?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit0/why-does-it-matter',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit0/why-does-it-matter.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit0/how-to-do-it-yourself',
          'title': 'How to do it yourself',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit0/how-to-do-it-yourself',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit0/how-to-do-it-yourself.mdx'
        }
      ]
    },
    {
      'title': 'Unit 1. What is 3D?',
      'lessons': [
        {
          'id': 'ml-for-3d-course::unit1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit1/introduction',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit1/introduction.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit1/meshes',
          'title': 'Meshes',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit1/meshes',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit1/meshes.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit1/non-meshes',
          'title': 'Non-meshes',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit1/non-meshes',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit1/non-meshes.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit1/pipelines',
          'title': 'Generative 3D pipelines',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit1/pipelines',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit1/pipelines.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2. Multi-view diffusion',
      'lessons': [
        {
          'id': 'ml-for-3d-course::unit2/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit2/introduction',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit2/introduction.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit2/setup',
          'title': 'Setup',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit2/setup',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit2/setup.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit2/what-is-it',
          'title': 'What is it?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit2/what-is-it',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit2/what-is-it.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit2/pipeline',
          'title': 'Pipeline',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit2/pipeline',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit2/pipeline.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit2/hands-on-1',
          'title': 'Hands-on (Part 1)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit2/hands-on-1',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit2/hands-on-1.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit2/hands-on-2',
          'title': 'Hands-on (Part 2)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit2/hands-on-2',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit2/hands-on-2.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit2/bonus',
          'title': 'Bonus',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit2/bonus',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit2/bonus.mdx'
        }
      ]
    },
    {
      'title': 'Unit 3. Gaussian Splatting',
      'lessons': [
        {
          'id': 'ml-for-3d-course::unit3/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit3/introduction',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit3/introduction.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit3/what-is-it',
          'title': 'What is it?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit3/what-is-it',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit3/what-is-it.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit3/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit3/hands-on',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit3/hands-on.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit3/bonus',
          'title': 'Bonus',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit3/bonus',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit3/bonus.mdx'
        }
      ]
    },
    {
      'title': 'Unit 4. Meshes',
      'lessons': [
        {
          'id': 'ml-for-3d-course::unit4/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit4/introduction',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit4/introduction.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit4/marching-cubes',
          'title': 'Marching Cubes',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit4/marching-cubes',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit4/marching-cubes.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit4/mesh-generation',
          'title': 'Mesh generation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit4/mesh-generation',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit4/mesh-generation.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit4/hands-on',
          'title': 'Hands-on',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit4/hands-on',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit4/hands-on.mdx'
        }
      ]
    },
    {
      'title': 'Unit 5. Capstone',
      'lessons': [
        {
          'id': 'ml-for-3d-course::unit5/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit5/introduction',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit5/introduction.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit5/walkthrough',
          'title': 'Walkthrough',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit5/walkthrough',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit5/walkthrough.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit5/run-in-notebook',
          'title': 'Run in notebook',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit5/run-in-notebook',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit5/run-in-notebook.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit5/run-locally',
          'title': 'Run locally',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit5/run-locally',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit5/run-locally.mdx'
        },
        {
          'id': 'ml-for-3d-course::unit5/run-via-api',
          'title': 'Run via API',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/unit5/run-via-api',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/unit5/run-via-api.mdx'
        }
      ]
    },
    {
      'title': 'Conclusion',
      'lessons': [
        {
          'id': 'ml-for-3d-course::conclusion/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-for-3d-course/conclusion/conclusion',
          'ghUrl': 'https://github.com/huggingface/ml-for-3d-course/blob/main/units/en/conclusion/conclusion.mdx'
        }
      ]
    }
  ],
  'robotics-course': [
    {
      'title': '0. Welcome to the Robotics Course',
      'lessons': [
        {
          'id': 'robotics-course::unit0/1',
          'title': 'Welcome to the Robotics Course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit0/1',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit0/1.mdx'
        },
        {
          'id': 'robotics-course::unit0/2',
          'title': 'Getting Started with LeRobot',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit0/2',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit0/2.mdx'
        }
      ]
    },
    {
      'title': '1. Course Introduction',
      'lessons': [
        {
          'id': 'robotics-course::unit1/1',
          'title': 'Introduction to Robot Learning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit1/1',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit1/1.mdx'
        },
        {
          'id': 'robotics-course::unit1/2',
          'title': 'LeRobot An Open-Source Library',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit1/2',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit1/2.mdx'
        },
        {
          'id': 'robotics-course::unit1/3',
          'title': 'LeRobotDataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit1/3',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit1/3.mdx'
        },
        {
          'id': 'robotics-course::unit1/4',
          'title': 'Code Example: Batching a (Streaming) Dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit1/4',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit1/4.mdx'
        }
      ]
    },
    {
      'title': '2. Classical Robotics',
      'lessons': [
        {
          'id': 'robotics-course::unit2/1',
          'title': 'Introduction to Classical Robotics',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit2/1',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit2/1.mdx'
        },
        {
          'id': 'robotics-course::unit2/2',
          'title': 'Types of Robot Motion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit2/2',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit2/2.mdx'
        },
        {
          'id': 'robotics-course::unit2/3',
          'title': 'Robot Kinematics',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit2/3',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit2/3.mdx'
        },
        {
          'id': 'robotics-course::unit2/4',
          'title': 'Control Systems and Their Limitations',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit2/4',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit2/4.mdx'
        },
        {
          'id': 'robotics-course::unit2/5',
          'title': 'From Classical to Learning-Based Robotics',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/robotics-course/unit2/5',
          'ghUrl': 'https://github.com/huggingface/robotics-course/blob/main/units/en/unit2/5.mdx'
        }
      ]
    }
  ],
  'ml-games-course': [
    {
      'title': 'Unit 0. Welcome to the course',
      'lessons': [
        {
          'id': 'ml-games-course::unit0/introduction',
          'title': 'Welcome to the course 🤗',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/introduction',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/introduction.mdx'
        },
        {
          'id': 'ml-games-course::unit0/game-demo',
          'title': 'The Goal, Build Your own Game Demo',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/game-demo',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/game-demo.mdx'
        },
        {
          'id': 'ml-games-course::unit0/syllabus',
          'title': 'Syllabus',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/syllabus',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/syllabus.mdx'
        },
        {
          'id': 'ml-games-course::unit0/who-are-we',
          'title': 'The Team',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/who-are-we',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/who-are-we.mdx'
        },
        {
          'id': 'ml-games-course::unit0/setup',
          'title': 'Onboarding',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/setup',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/setup.mdx'
        },
        {
          'id': 'ml-games-course::unit0/discord101',
          'title': 'Discord 101',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/discord101',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/discord101.mdx'
        },
        {
          'id': 'ml-games-course::unit0/how-to-get-most',
          'title': 'Getting the most of the course',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/how-to-get-most',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/how-to-get-most.mdx'
        },
        {
          'id': 'ml-games-course::unit0/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit0/conclusion',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit0/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 1. Create a smart Robot NPC using Hugging Face 🤗 and Unity Sentis',
      'lessons': [
        {
          'id': 'ml-games-course::unit1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit1/introduction',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit1/introduction.mdx'
        },
        {
          'id': 'ml-games-course::unit1/sentence-similarity-explained',
          'title': 'What is Sentence Similarity?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit1/sentence-similarity-explained',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit1/sentence-similarity-explained.mdx'
        },
        {
          'id': 'ml-games-course::unit1/local-vs-api',
          'title': 'How to run an AI model local vs remote inference',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit1/local-vs-api',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit1/local-vs-api.mdx'
        },
        {
          'id': 'ml-games-course::unit1/what-is-hf',
          'title': 'What is Hugging Face 🤗?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit1/what-is-hf',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit1/what-is-hf.mdx'
        },
        {
          'id': 'ml-games-course::unit1/make-demo',
          'title': 'Let\'s build our smart robot demo 🤖',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit1/make-demo',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit1/make-demo.mdx'
        },
        {
          'id': 'ml-games-course::unit1/next-steps',
          'title': 'What can you do now?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit1/next-steps',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit1/next-steps.mdx'
        },
        {
          'id': 'ml-games-course::unit1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit1/conclusion',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit1/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Defining my Demo Part 1. Finding the idea and writing the GDD',
      'lessons': [
        {
          'id': 'ml-games-course::demo1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/demo1/introduction',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/demo1/introduction.mdx'
        },
        {
          'id': 'ml-games-course::demo1/first-game',
          'title': 'It\'s your first game?',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/demo1/first-game',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/demo1/first-game.mdx'
        },
        {
          'id': 'ml-games-course::demo1/game-idea',
          'title': 'Step 1. Crafting the Game Idea',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/demo1/game-idea',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/demo1/game-idea.mdx'
        },
        {
          'id': 'ml-games-course::demo1/game-design-document',
          'title': 'Step 2. Writing the GDD',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/demo1/game-design-document',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/demo1/game-design-document.mdx'
        },
        {
          'id': 'ml-games-course::demo1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/demo1/conclusion',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/demo1/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Bonus 1. Classical AI in Video Games',
      'lessons': [
        {
          'id': 'ml-games-course::unitbonus1/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unitbonus1/introduction',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unitbonus1/introduction.mdx'
        },
        {
          'id': 'ml-games-course::unitbonus1/ai-and-games',
          'title': 'AI 101 by AI and Games',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unitbonus1/ai-and-games',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unitbonus1/ai-and-games.mdx'
        },
        {
          'id': 'ml-games-course::unitbonus1/ai-gmtk',
          'title': 'AI Studies by GMTK (Game Maker Toolkit)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unitbonus1/ai-gmtk',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unitbonus1/ai-gmtk.mdx'
        },
        {
          'id': 'ml-games-course::unitbonus1/ai-in-unity',
          'title': 'Classical AI in Unity',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unitbonus1/ai-in-unity',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unitbonus1/ai-in-unity.mdx'
        },
        {
          'id': 'ml-games-course::unitbonus1/ai-in-unreal',
          'title': 'Classical AI in Unreal',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unitbonus1/ai-in-unreal',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unitbonus1/ai-in-unreal.mdx'
        },
        {
          'id': 'ml-games-course::unitbonus1/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unitbonus1/conclusion',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unitbonus1/conclusion.mdx'
        },
        {
          'id': 'ml-games-course::unitbonus1/additional-readings',
          'title': 'Additional Readings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unitbonus1/additional-readings',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unitbonus1/additional-readings.mdx'
        }
      ]
    },
    {
      'title': 'Unit 2. AI Tools for Game Developers 🎨',
      'lessons': [
        {
          'id': 'ml-games-course::unit2/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/introduction',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/introduction.mdx'
        },
        {
          'id': 'ml-games-course::unit2/code-assistants',
          'title': 'Code Assistants 👩‍💻',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/code-assistants',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/code-assistants.mdx'
        },
        {
          'id': 'ml-games-course::unit2/music-generation',
          'title': 'Music Generation 🎵',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/music-generation',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/music-generation.mdx'
        },
        {
          'id': 'ml-games-course::unit2/ai-voice-actors',
          'title': 'AI Voice Actors 🤖',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/ai-voice-actors',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/ai-voice-actors.mdx'
        },
        {
          'id': 'ml-games-course::unit2/animation-generation',
          'title': 'Animation Generation 💃',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/animation-generation',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/animation-generation.mdx'
        },
        {
          'id': 'ml-games-course::unit2/texture-generation',
          'title': 'Texture Generation 🖼️',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/texture-generation',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/texture-generation.mdx'
        },
        {
          'id': 'ml-games-course::unit2/2d-generation',
          'title': '2D Assets Generation 🎮',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/2d-generation',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/2d-generation.mdx'
        },
        {
          'id': 'ml-games-course::unit2/sound-generation',
          'title': 'Sound Effects Generation 🔊',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/sound-generation',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/sound-generation.mdx'
        },
        {
          'id': 'ml-games-course::unit2/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit2/conclusion',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit2/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'Unit 3. Crafting LLM-powered NPC with Gigax and Cubzh',
      'lessons': [
        {
          'id': 'ml-games-course::unit3/introduction',
          'title': 'Introduction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit3/introduction',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit3/introduction.mdx'
        },
        {
          'id': 'ml-games-course::unit3/demo',
          'title': 'A deep dive on the NPC-Playground',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit3/demo',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit3/demo.mdx'
        },
        {
          'id': 'ml-games-course::unit3/customize',
          'title': 'Make your own Demo',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit3/customize',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit3/customize.mdx'
        },
        {
          'id': 'ml-games-course::unit3/conclusion',
          'title': 'Conclusion',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/unit3/conclusion',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/unit3/conclusion.mdx'
        }
      ]
    },
    {
      'title': 'When the next units will be published?',
      'lessons': [
        {
          'id': 'ml-games-course::communication/publishing-schedule',
          'title': 'Publishing Schedule',
          'kind': 'live',
          'hfUrl': 'https://huggingface.co/learn/ml-games-course/communication/publishing-schedule',
          'ghUrl': 'https://github.com/huggingface/making-games-with-ai-course/blob/main/units/en/communication/publishing-schedule.mdx'
        }
      ]
    }
  ],
  'ai-cookbook': [
    {
      'title': 'MLOps Recipes',
      'lessons': [
        {
          'id': 'ai-cookbook::mlflow_ray_serve',
          'title': 'Signature-Aware Model Serving from MLflow with Ray Serve',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/mlflow_ray_serve',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/mlflow_ray_serve.ipynb'
        }
      ]
    },
    {
      'title': 'LLM Recipes',
      'lessons': [
        {
          'id': 'ai-cookbook::automatic_embedding_tei_inference_endpoints',
          'title': 'Automatic Embeddings with TEI through Inference Endpoints',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/automatic_embedding_tei_inference_endpoints',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/automatic_embedding_tei_inference_endpoints.ipynb'
        },
        {
          'id': 'ai-cookbook::tgi_messages_api_demo',
          'title': 'Migrating from OpenAI to Open LLMs Using TGI\'s Messages API',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/tgi_messages_api_demo',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/tgi_messages_api_demo.ipynb'
        },
        {
          'id': 'ai-cookbook::advanced_rag',
          'title': 'Advanced RAG on HuggingFace documentation using LangChain',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/advanced_rag',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/advanced_rag.ipynb'
        },
        {
          'id': 'ai-cookbook::labelling_feedback_setfit',
          'title': 'Suggestions for Data Annotation with SetFit in Zero-shot Text Classification',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/labelling_feedback_setfit',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/labelling_feedback_setfit.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_code_llm_on_single_gpu',
          'title': 'Fine-tuning a Code LLM on Custom Code on a single GPU',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_code_llm_on_single_gpu',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_code_llm_on_single_gpu.ipynb'
        },
        {
          'id': 'ai-cookbook::prompt_tuning_peft',
          'title': 'Prompt tuning with PEFT',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/prompt_tuning_peft',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/prompt_tuning_peft.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_with_hf_and_milvus',
          'title': 'RAG with Hugging Face and Milvus',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_with_hf_and_milvus',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_with_hf_and_milvus.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_evaluation',
          'title': 'RAG Evaluation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_evaluation',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_evaluation.ipynb'
        },
        {
          'id': 'ai-cookbook::llm_judge',
          'title': 'Using LLM-as-a-judge for an automated and versatile evaluation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/llm_judge',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/llm_judge.ipynb'
        },
        {
          'id': 'ai-cookbook::llm_judge_evaluating_ai_search_engines_with_judges_library',
          'title': 'Evaluating AI Search Engines with `judges` - the open-source library for LLM-as-a-judge evaluators',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/llm_judge_evaluating_ai_search_engines_with_judges_library',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/llm_judge_evaluating_ai_search_engines_with_judges_library.ipynb'
        },
        {
          'id': 'ai-cookbook::issues_in_text_dataset',
          'title': 'Detecting Issues in a Text Dataset with Cleanlab',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/issues_in_text_dataset',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/issues_in_text_dataset.ipynb'
        },
        {
          'id': 'ai-cookbook::annotate_text_data_transformers_via_active_learning',
          'title': 'Annotate text data using Active Learning with Cleanlab',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/annotate_text_data_transformers_via_active_learning',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/annotate_text_data_transformers_via_active_learning.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_with_hugging_face_gemma_elasticsearch',
          'title': 'Building a RAG System with Gemma, Elasticsearch and Open Source Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_with_hugging_face_gemma_elasticsearch',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_with_hugging_face_gemma_elasticsearch.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_with_hugging_face_gemma_mongodb',
          'title': 'Building A RAG System with Gemma, MongoDB and Open Source Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_with_hugging_face_gemma_mongodb',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_with_hugging_face_gemma_mongodb.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_zephyr_langchain',
          'title': 'Simple RAG using Hugging Face Zephyr and LangChain',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_zephyr_langchain',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_zephyr_langchain.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_llamaindex_librarian',
          'title': 'RAG "Librarian" Using LlamaIndex',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_llamaindex_librarian',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_llamaindex_librarian.ipynb'
        },
        {
          'id': 'ai-cookbook::semantic_cache_chroma_vector_database',
          'title': 'Implementing semantic cache to improve a RAG system.',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/semantic_cache_chroma_vector_database',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/semantic_cache_chroma_vector_database.ipynb'
        },
        {
          'id': 'ai-cookbook::structured_generation',
          'title': 'RAG with source highlighting using Structured generation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/structured_generation',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/structured_generation.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_with_unstructured_data',
          'title': 'Building RAG with Custom Unstructured Data',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_with_unstructured_data',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_with_unstructured_data.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_llm_to_generate_persian_product_catalogs_in_json_format',
          'title': 'Fine-tuning LLM to Generate Persian Product Catalogs in JSON Format',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_llm_to_generate_persian_product_catalogs_in_json_format',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_llm_to_generate_persian_product_catalogs_in_json_format.ipynb'
        },
        {
          'id': 'ai-cookbook::finetune_t5_for_search_tag_generation',
          'title': 'Fine-tuning T5 for Automatic GitHub Tag Generation with PEFT',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/finetune_t5_for_search_tag_generation',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/finetune_t5_for_search_tag_generation.ipynb'
        },
        {
          'id': 'ai-cookbook::llm_gateway_pii_detection',
          'title': 'LLM Gateway for PII Detection',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/llm_gateway_pii_detection',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/llm_gateway_pii_detection.ipynb'
        },
        {
          'id': 'ai-cookbook::information_extraction_haystack_nuextract',
          'title': 'Information Extraction with Haystack and NuExtract',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/information_extraction_haystack_nuextract',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/information_extraction_haystack_nuextract.ipynb'
        },
        {
          'id': 'ai-cookbook::code_search',
          'title': 'Code Search With Vector Embeddings Using Qdrant',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/code_search',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/code_search.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_with_sql_reranker',
          'title': 'RAG backed by SQL and Jina Reranker',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_with_sql_reranker',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_with_sql_reranker.ipynb'
        },
        {
          'id': 'ai-cookbook::generate_preference_dataset_distilabel',
          'title': 'Generate a Preference Dataset with distilabel',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/generate_preference_dataset_distilabel',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/generate_preference_dataset_distilabel.ipynb'
        },
        {
          'id': 'ai-cookbook::clean_dataset_judges_distilabel',
          'title': 'Clean an Existing Preference Dataset with LLMs as Judges',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/clean_dataset_judges_distilabel',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/clean_dataset_judges_distilabel.ipynb'
        },
        {
          'id': 'ai-cookbook::benchmarking_tgi',
          'title': 'Benchmarking TGI',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/benchmarking_tgi',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/benchmarking_tgi.ipynb'
        },
        {
          'id': 'ai-cookbook::rag_with_knowledge_graphs_neo4j',
          'title': 'Enhancing RAG Reasoning with Knowledge Graphs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rag_with_knowledge_graphs_neo4j',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rag_with_knowledge_graphs_neo4j.ipynb'
        },
        {
          'id': 'ai-cookbook::phoenix_observability_on_hf_spaces',
          'title': 'Phoenix Observability Dashboard on HF Spaces',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/phoenix_observability_on_hf_spaces',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/phoenix_observability_on_hf_spaces.ipynb'
        },
        {
          'id': 'ai-cookbook::search_and_learn',
          'title': 'Scaling Test-Time Compute for Longer Thinking in LLMs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/search_and_learn',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/search_and_learn.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_llm_grpo_trl',
          'title': 'Post training an LLM for reasoning with GRPO in TRL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_llm_grpo_trl',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_llm_grpo_trl.ipynb'
        },
        {
          'id': 'ai-cookbook::trl_grpo_reasoning_advanced_reward',
          'title': 'TRL GRPO Reasoning with Advanced Reward',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/trl_grpo_reasoning_advanced_reward',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/trl_grpo_reasoning_advanced_reward.ipynb'
        },
        {
          'id': 'ai-cookbook::medical_rag_and_reasoning',
          'title': 'HuatuoGPT-o1 Medical RAG and Reasoning',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/medical_rag_and_reasoning',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/medical_rag_and_reasoning.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tune_chatbot_docs_synthetic',
          'title': 'Documentation Chatbot with Meta Synthetic Data Kit',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tune_chatbot_docs_synthetic',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tune_chatbot_docs_synthetic.ipynb'
        },
        {
          'id': 'ai-cookbook::optuna_hpo_with_transformers',
          'title': 'Hyperparameter Optimization with Optuna and Transformers',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/optuna_hpo_with_transformers',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/optuna_hpo_with_transformers.ipynb'
        },
        {
          'id': 'ai-cookbook::function_calling_fine_tuning_llms_on_xlam',
          'title': 'Fine-tuning LLMs for Function Calling with the xLAM Dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/function_calling_fine_tuning_llms_on_xlam',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/function_calling_fine_tuning_llms_on_xlam.ipynb'
        },
        {
          'id': 'ai-cookbook::dspy_gepa',
          'title': 'Optimizing Language Models with DSPy GEPA',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/dspy_gepa',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/dspy_gepa.ipynb'
        },
        {
          'id': 'ai-cookbook::grpo_vllm_online_training',
          'title': 'Efficient Online Training with GRPO and vLLM in TRL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/grpo_vllm_online_training',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/grpo_vllm_online_training.ipynb'
        },
        {
          'id': 'ai-cookbook::rapidfire_sft_multiconfig_training',
          'title': 'Concurrent Multi-Config SFT Training with RapidFire AI',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/rapidfire_sft_multiconfig_training',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/rapidfire_sft_multiconfig_training.ipynb'
        }
      ]
    },
    {
      'title': 'Computer Vision Recipes',
      'lessons': [
        {
          'id': 'ai-cookbook::fine_tuning_vit_custom_dataset',
          'title': 'Fine-tuning a Vision Transformer Model With a Custom Biomedical Dataset',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_vit_custom_dataset',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_vit_custom_dataset.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_detr_custom_dataset',
          'title': 'Fine-Tuning Object Detection on a Custom Dataset, Deployment in Spaces, and Gradio API Integration',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_detr_custom_dataset',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_detr_custom_dataset.ipynb'
        },
        {
          'id': 'ai-cookbook::semantic_segmentation_fine_tuning_inference',
          'title': 'Fine-Tuning a Semantic Segmentation Model on a Custom Dataset and Usage via the Inference API',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/semantic_segmentation_fine_tuning_inference',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/semantic_segmentation_fine_tuning_inference.ipynb'
        }
      ]
    },
    {
      'title': 'Diffusion Recipes',
      'lessons': [
        {
          'id': 'ai-cookbook::stable_diffusion_interpolation',
          'title': 'Stable Diffusion Interpolation',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/stable_diffusion_interpolation',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/stable_diffusion_interpolation.ipynb'
        }
      ]
    },
    {
      'title': 'Multimodal Recipes',
      'lessons': [
        {
          'id': 'ai-cookbook::analyzing_art_with_hf_and_fiftyone',
          'title': 'Analyzing Artistic Styles with Multimodal Embeddings',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/analyzing_art_with_hf_and_fiftyone',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/analyzing_art_with_hf_and_fiftyone.ipynb'
        },
        {
          'id': 'ai-cookbook::faiss_with_hf_datasets_and_clip',
          'title': 'Embedding multimodal data for similarity search',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/faiss_with_hf_datasets_and_clip',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/faiss_with_hf_datasets_and_clip.ipynb'
        },
        {
          'id': 'ai-cookbook::multimodal_rag_using_document_retrieval_and_vlms',
          'title': 'Multimodal Retrieval-Augmented Generation (RAG) with Document Retrieval (ColPali) and Vision Language Models (VLMs)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/multimodal_rag_using_document_retrieval_and_vlms',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/multimodal_rag_using_document_retrieval_and_vlms.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_vlm_trl',
          'title': 'Fine-Tuning a Vision Language Model (Qwen2-VL-7B) with the Hugging Face Ecosystem (TRL)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_vlm_trl',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_vlm_trl.ipynb'
        },
        {
          'id': 'ai-cookbook::multimodal_rag_using_document_retrieval_and_reranker_and_vlms',
          'title': 'Multimodal RAG with ColQwen2, Reranker, and Quantized VLMs on Consumer GPUs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/multimodal_rag_using_document_retrieval_and_reranker_and_vlms',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/multimodal_rag_using_document_retrieval_and_reranker_and_vlms.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_smol_vlm_sft_trl',
          'title': 'Fine-tuning SmolVLM with TRL on a consumer GPU',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_smol_vlm_sft_trl',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_smol_vlm_sft_trl.ipynb'
        },
        {
          'id': 'ai-cookbook::multimodal_rag_using_document_retrieval_and_smol_vlm',
          'title': 'Smol Multimodal RAG, Building with ColSmolVLM and SmolVLM on Colab\'s Free-Tier GPU',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/multimodal_rag_using_document_retrieval_and_smol_vlm',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/multimodal_rag_using_document_retrieval_and_smol_vlm.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_vlm_dpo_smolvlm_instruct',
          'title': 'Fine-tuning SmolVLM using direct preference optimization (DPO) with TRL on a consumer GPU',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_vlm_dpo_smolvlm_instruct',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_vlm_dpo_smolvlm_instruct.ipynb'
        },
        {
          'id': 'ai-cookbook::structured_generation_vision_language_models',
          'title': 'Structured Generation from Images or Documents Using Vision Language Models',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/structured_generation_vision_language_models',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/structured_generation_vision_language_models.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_granite_vision_sft_trl',
          'title': 'Fine-tuning Granite Vision with TRL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_granite_vision_sft_trl',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_granite_vision_sft_trl.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_vlm_object_detection_grounding',
          'title': 'Fine tuning a VLM for Object Detection Grounding using TRL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_vlm_object_detection_grounding',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_vlm_object_detection_grounding.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_vlm_mpo',
          'title': 'Fine-Tuning a Vision Language Model with TRL using MPO',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_vlm_mpo',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_vlm_mpo.ipynb'
        },
        {
          'id': 'ai-cookbook::fine_tuning_vlm_grpo_trl',
          'title': 'Post training an VLM for reasoning with GRPO using TRL',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/fine_tuning_vlm_grpo_trl',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/fine_tuning_vlm_grpo_trl.ipynb'
        }
      ]
    },
    {
      'title': 'Search Recipes',
      'lessons': [
        {
          'id': 'ai-cookbook::semantic_reranking_elasticsearch',
          'title': 'Semantic Reranking with Elasticsearch',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/semantic_reranking_elasticsearch',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/semantic_reranking_elasticsearch.ipynb'
        },
        {
          'id': 'ai-cookbook::vector_search_with_hub_as_backend',
          'title': 'Vector Search on Hugging Face with the Hub as Backend',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/vector_search_with_hub_as_backend',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/vector_search_with_hub_as_backend.ipynb'
        }
      ]
    },
    {
      'title': 'Agents Recipes',
      'lessons': [
        {
          'id': 'ai-cookbook::agents',
          'title': 'Build an agent with tool-calling superpowers using smolagents',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/agents',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/agents.ipynb'
        },
        {
          'id': 'ai-cookbook::agent_rag',
          'title': 'Agentic RAG - turbocharge your RAG with query reformulation and self-query',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/agent_rag',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/agent_rag.ipynb'
        },
        {
          'id': 'ai-cookbook::agent_text_to_sql',
          'title': 'Agent for Text-to-SQL with automatic error correction',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/agent_text_to_sql',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/agent_text_to_sql.ipynb'
        },
        {
          'id': 'ai-cookbook::agent_data_analyst',
          'title': 'Data analyst agent - get your data\'s insights in the blink of an eye',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/agent_data_analyst',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/agent_data_analyst.ipynb'
        },
        {
          'id': 'ai-cookbook::multiagent_web_assistant',
          'title': 'Have several agents collaborate in a multi-agent hierarchy',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/multiagent_web_assistant',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/multiagent_web_assistant.ipynb'
        },
        {
          'id': 'ai-cookbook::multiagent_rag_system',
          'title': 'Multi-agent RAG System 🤖🤝🤖',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/multiagent_rag_system',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/multiagent_rag_system.ipynb'
        },
        {
          'id': 'ai-cookbook::mongodb_smolagents_multi_micro_agents',
          'title': 'MongoDB + SmolAgents Multi-Micro Agents to facilitate a data driven order-delivery AI agent',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/mongodb_smolagents_multi_micro_agents',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/mongodb_smolagents_multi_micro_agents.ipynb'
        },
        {
          'id': 'ai-cookbook::grpo_agent_wordle_hf_jobs',
          'title': 'Train a multi-turn Wordle agent with GRPO on OpenEnv using Hugging Face Jobs',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/grpo_agent_wordle_hf_jobs',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/grpo_agent_wordle_hf_jobs.ipynb'
        }
      ]
    },
    {
      'title': 'Enterprise Hub Cookbook',
      'lessons': [
        {
          'id': 'ai-cookbook::enterprise_cookbook_overview',
          'title': 'Overview',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/enterprise_cookbook_overview',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/enterprise_cookbook_overview.md'
        },
        {
          'id': 'ai-cookbook::enterprise_cookbook_dev_spaces',
          'title': 'Interactive Development In HF Spaces',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/enterprise_cookbook_dev_spaces',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/enterprise_cookbook_dev_spaces.md'
        },
        {
          'id': 'ai-cookbook::enterprise_hub_serverless_inference_api',
          'title': 'Inference API (Serverless)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/enterprise_hub_serverless_inference_api',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/enterprise_hub_serverless_inference_api.ipynb'
        },
        {
          'id': 'ai-cookbook::enterprise_dedicated_endpoints',
          'title': 'Inference Endpoints (Dedicated)',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/enterprise_dedicated_endpoints',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/enterprise_dedicated_endpoints.ipynb'
        },
        {
          'id': 'ai-cookbook::enterprise_cookbook_argilla',
          'title': 'Data annotation with Argilla Spaces',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/enterprise_cookbook_argilla',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/enterprise_cookbook_argilla.ipynb'
        },
        {
          'id': 'ai-cookbook::enterprise_cookbook_gradio',
          'title': 'Creating demos with Spaces and Gradio',
          'kind': 'lesson',
          'hfUrl': 'https://huggingface.co/cookbook/enterprise_cookbook_gradio',
          'ghUrl': 'https://github.com/huggingface/cookbook/blob/main/notebooks/en/enterprise_cookbook_gradio.ipynb'
        }
      ]
    }
  ]
};

export const COURSE_STATS: Record<string, { units: number; lessons: number }> = {
  'llm-course': {
    'units': 14,
    'lessons': 103
  },
  'agents-course': {
    'units': 12,
    'lessons': 74
  },
  'context-course': {
    'units': 7,
    'lessons': 38
  },
  'training-agents-course': {
    'units': 8,
    'lessons': 65
  },
  'smol-course': {
    'units': 5,
    'lessons': 17
  },
  'deep-rl-course': {
    'units': 16,
    'lessons': 114
  },
  'diffusion-course': {
    'units': 6,
    'lessons': 14
  },
  'audio-course': {
    'units': 10,
    'lessons': 50
  },
  'computer-vision-course': {
    'units': 14,
    'lessons': 91
  },
  'ml-for-3d-course': {
    'units': 7,
    'lessons': 29
  },
  'robotics-course': {
    'units': 3,
    'lessons': 11
  },
  'ml-games-course': {
    'units': 7,
    'lessons': 41
  },
  'ai-cookbook': {
    'units': 8,
    'lessons': 74
  }
};
