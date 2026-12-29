/**
 * LeadReach AI University — course metadata for the 13 free Hugging Face courses.
 *
 * All course content, structure and teaching material is created and owned by
 * Hugging Face (https://huggingface.co) and published under open licenses from
 * their public course repositories. LeadReach only mirrors the syllabus and
 * links to the canonical material — full credit for every course goes to the
 * Hugging Face team and community authors.
 *
 * The graduation quizzes below were written by LeadReach as light-weight
 * knowledge checks on top of the public course curricula.
 */

export type LearnLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface QuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CourseQuiz {
  /** Number of correct answers required to pass (out of 5). */
  passScore: number;
  questions: QuizQuestion[];
}

export interface CourseMeta {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  level: LearnLevel;
  category: string;
  /** Human-friendly effort estimate. */
  effort: string;
  /** What the learner walks away with. */
  outcomes: string[];
  prerequisites: string[];
  /** Canonical course home on huggingface.co/learn. */
  hfUrl: string;
  /** Public source repository. */
  repoUrl: string;
  quiz: CourseQuiz;
}

export const COURSE_META: CourseMeta[] = [
  {
    slug: 'llm-course',
    title: 'LLM Course',
    tagline: 'The original Hugging Face course on Transformers',
    description:
      'The course that taught the world Transformers. Start from zero and build up to fine-tuning and sharing state-of-the-art models for NLP and beyond, using the 🤗 Transformers, Datasets, Tokenizers and Accelerate libraries across PyTorch and TensorFlow.',
    level: 'Beginner',
    category: 'LLMs & Transformers',
    effort: '~40 hours',
    outcomes: [
      'Run and adapt pre-trained Transformer models with pipelines',
      'Understand encoder, decoder and sequence-to-sequence architectures',
      'Fine-tune models on your own datasets and share them on the Hub',
      'Use tokenizers, datasets and distributed training in practice',
    ],
    prerequisites: ['Basic Python', 'High-school math (matrices help, not required)'],
    hfUrl: 'https://huggingface.co/learn/llm-course',
    repoUrl: 'https://github.com/huggingface/course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'When you pass text through a 🤗 Transformers pipeline, what happens to it first?',
          options: [
            'The model processes the raw string directly',
            'A tokenizer converts the text into token IDs the model understands',
            'The text is uploaded to the Hub for preprocessing',
            'It is split into words on spaces',
          ],
          correctIndex: 1,
          explanation:
            'Every pipeline starts with a tokenizer that converts raw text into token IDs; the model only ever sees numbers, and the tokenizer’s vocabulary maps them back to text.',
        },
        {
          prompt: 'Which architecture family is BERT an example of, and what is it best at?',
          options: [
            'Decoder-only — generating long text',
            'Encoder-only — understanding tasks like classification and NER',
            'Sequence-to-sequence — translation and summarization',
            'Diffusion — generating images',
          ],
          correctIndex: 1,
          explanation:
            'BERT is an encoder-only Transformer: bidirectional attention makes it excel at understanding text, while GPT-style decoders are the generators.',
        },
        {
          prompt: 'What is the main idea behind transfer learning with Transformers?',
          options: [
            'Training a model from scratch on your small dataset',
            'Starting from a pre-trained checkpoint and fine-tuning it on your task with far less data',
            'Transferring a model between programming languages',
            'Using bigger batches instead of more epochs',
          ],
          correctIndex: 1,
          explanation:
            'Pre-training on huge corpora gives general knowledge; fine-tuning adapts it to your task — often with only a few hundred examples.',
        },
        {
          prompt: 'Why do tokenizers use subword segmentation instead of full words?',
          options: [
            'It makes models run only on CPUs',
            'It balances vocabulary size with the ability to represent any word, including unseen ones',
            'It removes the need for a model entirely',
            'Subwords are always shorter to download',
          ],
          correctIndex: 1,
          explanation:
            'Subword algorithms (BPE, WordPiece, Unigram) keep a compact vocabulary while decomposing rare or unseen words into known pieces.',
        },
        {
          prompt: 'What does 🤗 Accelerate let you do that plain training loops do not?',
          options: [
            'Automatically pick your learning rate',
            'Run the same training code on CPU, GPU, TPU or distributed setups with minimal changes',
            'Convert PyTorch models to TensorFlow',
            'Skip evaluation entirely',
          ],
          correctIndex: 1,
          explanation:
            'Accelerate abstracts device placement and distributed training so one script runs anywhere — the course uses it for multi-GPU fine-tuning.',
        },
      ],
    },
  },
  {
    slug: 'agents-course',
    title: 'Agents Course',
    tagline: 'From LLMs to autonomous agents with tools and reasoning',
    description:
      'Learn to build and deploy your own AI agents: what makes an LLM an agent, the Thought–Action–Observation cycle, frameworks like smolagents and LangGraph, and a final assignment where your agent is graded on a real benchmark.',
    level: 'Beginner',
    category: 'AI Agents',
    effort: '~20 hours',
    outcomes: [
      'Explain what turns an LLM into an agent (tools, memory, planning)',
      'Build agents with smolagents, LangGraph and LlamaIndex',
      'Implement retrieval-augmented generation and multi-agent systems',
      'Complete a benchmarked final assignment and earn the certificate',
    ],
    prerequisites: ['Basic Python', 'Basic knowledge of LLMs'],
    hfUrl: 'https://huggingface.co/learn/agents-course',
    repoUrl: 'https://github.com/huggingface/agents-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'According to the course, what is the key ingredient that upgrades an LLM into an agent?',
          options: [
            'A bigger model with more parameters',
            'The ability to use tools and act in an environment to solve tasks',
            'A faster GPU',
            'Being hosted behind an API',
          ],
          correctIndex: 1,
          explanation:
            'Unit 1 frames an agent as a large language model augmented with tools, memory and planning — the model acts on an environment instead of only producing text.',
        },
        {
          prompt: 'In the Thought–Action–Observation cycle, what does "Observation" refer to?',
          options: [
            'The user watching the agent work',
            'The result the environment returns after the agent executes an action',
            'The agent’s initial goal',
            'A log line printed for debugging',
          ],
          correctIndex: 1,
          explanation:
            'The agent reasons (Thought), calls a tool (Action), and reads the tool’s result (Observation) — then loops until the task is done.',
        },
        {
          prompt: 'Which framework taught in the course lets you write tools as plain Python functions with type hints?',
          options: ['smolagents', 'Excel', 'TensorBoard', 'Datasets'],
          correctIndex: 0,
          explanation:
            'smolagents (CodeAgent) generates Python code that calls your typed functions as tools — one of the three frameworks covered.',
        },
        {
          prompt: 'What does RAG stand for and why do agents use it?',
          options: [
            'Rapid API Generation — for faster APIs',
            'Retrieval-Augmented Generation — grounding answers in retrieved documents',
            'Random Attribute Guessing — model creativity',
            'Recursive Agent Grinding — cheaper training',
          ],
          correctIndex: 1,
          explanation:
            'Retrieval-Augmented Generation fetches relevant knowledge and feeds it to the model, keeping answers grounded and up to date.',
        },
        {
          prompt: 'What is the final assignment of the Agents Course?',
          options: [
            'Writing a blog post about agents',
            'Building an agent and having it evaluated on a benchmark for the certificate',
            'Fine-tuning a model with LoRA',
            'Deploying a React frontend',
          ],
          correctIndex: 1,
          explanation:
            'The course ends with a hands-on assignment: your agent is scored on a benchmark, and passing earns the certificate of completion.',
        },
      ],
    },
  },
  {
    slug: 'context-course',
    title: 'Context Course',
    tagline: 'Context engineering for code agents',
    description:
      'Context engineering is the skill of giving agents the right knowledge, tools and structure to do their best work. Across skills, MCP servers, plugins, subagents and hooks, you learn the full context stack — and finish by building your own minimal agent harness from scratch.',
    level: 'Intermediate',
    category: 'AI Agents',
    effort: '~15 hours',
    outcomes: [
      'Write portable agent skills that make agents expert at specific tasks',
      'Build MCP servers that give agents dynamic access to tools and data',
      'Bundle skills and servers into plugins, and orchestrate subagents',
      'Build a minimal agent harness from scratch',
    ],
    prerequisites: [
      'Basic familiarity with Python and the command line',
      'A Hugging Face account',
      'Access to a code agent (Claude Code, Codex, or open source)',
    ],
    hfUrl: 'https://huggingface.co/learn/context-course',
    repoUrl: 'https://github.com/huggingface/context-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What is a "skill" in the context engineering stack?',
          options: [
            'A model’s parameter count',
            'A portable bundle of instructions that makes an agent expert at a specific task',
            'The GPU tier you rent',
            'A Kubernetes deployment config',
          ],
          correctIndex: 1,
          explanation:
            'Skills are portable knowledge: packaged instructions an agent loads to become expert at a task, shareable across Claude Code, Codex and open agents.',
        },
        {
          prompt: 'What problem does the Model Context Protocol (MCP) solve?',
          options: [
            'It compresses model weights for phones',
            'It gives agents a standard way to discover and call external tools and data sources',
            'It translates prompts into Chinese',
            'It benchmarks LLM latency',
          ],
          correctIndex: 1,
          explanation:
            'MCP is an open protocol that standardizes how agents connect to external tools and data — one server, usable by any MCP-capable agent.',
        },
        {
          prompt: 'Why would you delegate work to a subagent?',
          options: [
            'To hide errors from the user',
            'To run specialized tasks in parallel while keeping the main context small',
            'To avoid using tools entirely',
            'To make prompts longer',
          ],
          correctIndex: 1,
          explanation:
            'Subagents carry out focused jobs in their own context window, then report back — enabling multi-agent workflows without polluting the main thread.',
        },
        {
          prompt: 'In Unit 5, what are hooks used for?',
          options: [
            'Watching, logging, blocking or automating steps in the agent lifecycle',
            'Attaching models to GPUs',
            'Downloading datasets',
            'Renaming Git branches',
          ],
          correctIndex: 1,
          explanation:
            'Hooks observe every step the agent takes and can log, block or automate around it — you even visualize the lifecycle live in Gradio.',
        },
        {
          prompt: 'What do you build in the final bonus unit of the course?',
          options: [
            'A commercial SaaS product',
            'A minimal agent harness from scratch to understand how it all works under the hood',
            'A new programming language',
            'A robotics arm controller',
          ],
          correctIndex: 1,
          explanation:
            'The "Nano Harness" unit has you build your own minimal agent from scratch — demystifying everything the earlier units abstracted away.',
        },
      ],
    },
  },
  {
    slug: 'training-agents-course',
    title: 'Training Agents Course',
    tagline: 'Post-train LLMs to work as agents — SFT, distillation and RL',
    description:
      'How do you turn a raw language model into a reliable agent? This course teaches post-training end to end — supervised fine-tuning on agent traces, distillation, reinforcement learning with GRPO, RL environments and training through real agent harnesses — with every exercise running on Hugging Face Jobs.',
    level: 'Advanced',
    category: 'AI Agents',
    effort: '~25 hours',
    outcomes: [
      'Understand what it means to train an agent: traces and evaluation',
      'Fine-tune on a stronger model’s traces (SFT) and distill from teacher logits',
      'Apply RL with GRPO to learn from scores on the model’s own answers',
      'Train through a real agent harness in an RL environment',
    ],
    prerequisites: ['Comfortable with Python', 'Familiarity with LLM fine-tuning basics'],
    hfUrl: 'https://huggingface.co/learn/training-agents-course',
    repoUrl: 'https://github.com/huggingface/training-agents-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What are "agent traces" in this course?',
          options: [
            'Stack traces from crashed agents',
            'Records of a strong agent’s reasoning and tool calls, used as SFT training data',
            'Model weights saved to disk',
            'Billing logs for GPU time',
          ],
          correctIndex: 1,
          explanation:
            'Unit 2 teaches supervised fine-tuning on traces: the sequence of thoughts, actions and observations a stronger model produced.',
        },
        {
          prompt: 'In distillation (Unit 3), what does the student learn from?',
          options: [
            'Only final answers with no reasoning',
            "The teacher's tokens or probabilities (soft targets)",
            'Random noise',
            'A larger batch of human survey responses',
          ],
          correctIndex: 1,
          explanation:
            'Distillation transfers richer signal than hard labels — the student matches the teacher’s token-level probabilities.',
        },
        {
          prompt: 'What is GRPO used for in Unit 4?',
          options: [
            'Grouping models into clusters',
            'Reinforcement learning where the model learns from a score on its own answers',
            'Compressing prompts',
            'Ranking search results',
          ],
          correctIndex: 1,
          explanation:
            'Group Relative Policy Optimization optimizes the policy using reward scores computed on the model’s own generated answers.',
        },
        {
          prompt: 'Why does the course run exercises on Hugging Face Jobs?',
          options: [
            'So that you do not need a GPU of your own',
            'So every exercise runs on rented compute without your own GPU',
            'Because notebooks are banned',
            'To hide the training code',
          ],
          correctIndex: 1,
          explanation:
            'All exercises are scripts that run on HF Jobs — the full set costs roughly $21–22.50, no personal GPU required.',
        },
        {
          prompt: 'What is the final project of the course?',
          options: [
            'Training the best data-analysis agent you can for the final certificate',
            'Writing a literature review',
            'Building a website',
            'Labeling a dataset by hand',
          ],
          correctIndex: 0,
          explanation:
            'Unit 7 asks you to train the best data-analysis agent you can inside the RL environment — the Final certificate is earned there.',
        },
      ],
    },
  },
  {
    slug: 'smol-course',
    title: 'smol course',
    tagline: 'Aligning small language models on your own machine',
    description:
      'A practical course on aligning language models for your use case, built around SmolLM3 and SmolVLM2. Instruction tuning, chat templates, LoRA and PEFT, preference alignment with DPO, and vision-language models — everything runs on modest local hardware with no paid services.',
    level: 'Intermediate',
    category: 'Model Alignment',
    effort: '~12 hours',
    outcomes: [
      'Apply chat templates correctly for instruction tuning',
      'Fine-tune small models with LoRA / PEFT on a single GPU',
      'Align preferences with Direct Preference Optimization (DPO)',
      'Use and fine-tune small vision-language models',
    ],
    prerequisites: ['Python basics', 'Interest in fine-tuning LLMs'],
    hfUrl: 'https://huggingface.co/learn/smol-course',
    repoUrl: 'https://github.com/huggingface/smol-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'Why do chat templates matter before fine-tuning?',
          options: [
            'They make responses prettier for humans only',
            'They structure conversations with special tokens so the model learns its turn-taking format',
            'They translate text to lowercase',
            'They increase the learning rate',
          ],
          correctIndex: 1,
          explanation:
            'Chat templates insert role and special tokens consistently; models trained with the wrong template confuse user, assistant and system turns.',
        },
        {
          prompt: 'What is LoRA?',
          options: [
            'A low-rank adaptation method that trains tiny matrices instead of all weights',
            'A loss function for images',
            'A model quantization format',
            'A Python web framework',
          ],
          correctIndex: 0,
          explanation:
            'Low-Rank Adaptation freezes the base model and trains small rank-decomposition matrices — PEFT with a fraction of the parameters.',
        },
        {
          prompt: 'What does DPO optimize directly?',
          options: [
            'Pixel loss for images',
            'Preferences between chosen and rejected responses, without a separate reward model',
            'The tokenizer vocabulary',
            'Dataset download speed',
          ],
          correctIndex: 1,
          explanation:
            'Direct Preference Optimization turns preference pairs into a classification-style loss — no explicit reward model or RL loop needed.',
        },
        {
          prompt: 'Which models is the smol course built around?',
          options: [
            'SmolLM3 and SmolVLM2',
            'GPT-4 and Claude',
            'BERT and RoBERTa only',
            'Stable Diffusion',
          ],
          correctIndex: 0,
          explanation:
            'The course is built around the SmolLM3 text models and SmolVLM2 vision-language models — skills that transfer to larger models too.',
        },
        {
          prompt: 'What is the community-driven part of smol course v2?',
          options: [
            'Learners open PRs, do exercises, submit models and climb a leaderboard',
            'Students grade each other’s essays',
            'The price is voted on quarterly',
            'Lessons are locked behind NFTs',
          ],
          correctIndex: 0,
          explanation:
            'smol course v2 is peer reviewed: read, change, exercise, submit a model to the leaderboard and climb it.',
        },
      ],
    },
  },
  {
    slug: 'deep-rl-course',
    title: 'Deep RL Course',
    tagline: 'Deep reinforcement learning, from Q-learning to PPO',
    description:
      'The classic Hugging Face Deep RL course: master the RL framework, train agents with Deep Q-Learning, policy gradients, A2C and PPO, then push beyond into multi-agent, AI-vs-AI soccer and embodied environments — all with free notebooks and the Hub leaderboards.',
    level: 'Intermediate',
    category: 'Reinforcement Learning',
    effort: '~35 hours',
    outcomes: [
      'Explain states, actions, rewards and the exploration/exploitation tradeoff',
      'Train value-based agents with Deep Q-Learning',
      'Train policy-based agents with A2C and PPO',
      'Build multi-agent and embodied environments',
    ],
    prerequisites: ['Python basics', 'Some deep learning familiarity recommended'],
    hfUrl: 'https://huggingface.co/learn/deep-rl-course',
    repoUrl: 'https://github.com/huggingface/deep-rl-class',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What are the three core components of the RL framework?',
          options: [
            'State, action, reward',
            'Dataset, model, loss',
            'Prompt, completion, rating',
            'GPU, CPU, RAM',
          ],
          correctIndex: 0,
          explanation:
            'An agent observes a state, takes an action, and receives a reward — the loop that every RL algorithm optimizes.',
        },
        {
          prompt: 'What is the exploration/exploitation tradeoff?',
          options: [
            'Choosing between trying new actions or using known good ones',
            'Trading GPU time for accuracy',
            'Splitting a dataset into train and test',
            'Choosing PyTorch or TensorFlow',
          ],
          correctIndex: 0,
          explanation:
            'Agents must balance exploiting the best-known action with exploring alternatives that might be better long-term.',
        },
        {
          prompt: 'Which of these is a policy-gradient method?',
          options: ['Deep Q-Network (DQN)', 'PPO', 'k-Means', 'PCA'],
          correctIndex: 1,
          explanation:
            'PPO (Proximal Policy Optimization) directly optimizes the policy network; DQN is value-based, learning action values instead.',
        },
        {
          prompt: 'In Deep Q-Learning, what does the network approximate?',
          options: [
            'The policy directly',
            'The action-value function Q(s, a)',
            'The reward only',
            'The next state image',
          ],
          correctIndex: 1,
          explanation:
            'DQN learns Q(s, a) — expected return for each action — and acts by picking the argmax; the policy is implicit in the values.',
        },
        {
          prompt: 'What do learners train in the AI-vs-AI unit?',
          options: [
            'Agents that play soccer against another trained agent',
            'Static websites',
            'Diffusion models for art',
            'CSV parsers',
          ],
          correctIndex: 0,
          explanation:
            'In the multi-agent unit you train agents for 2v2 soccer against opposing teams — including your own earlier agents.',
        },
      ],
    },
  },
  {
    slug: 'diffusion-course',
    title: 'Diffusion Course',
    tagline: 'Generate images and audio with diffusion models',
    description:
      'Study the theory behind diffusion models, generate with the 🤗 Diffusers library, train models from scratch, fine-tune on new datasets, steer generation with conditioning and guidance, and build your own custom pipelines — from UNet to Stable Diffusion and DDIM inversion.',
    level: 'Intermediate',
    category: 'Generative AI',
    effort: '~15 hours',
    outcomes: [
      'Understand forward and reverse diffusion processes',
      'Generate images and audio with 🤗 Diffusers pipelines',
      'Train and fine-tune diffusion models, and apply guidance',
      'Build custom pipelines with latent (Stable) diffusion',
    ],
    prerequisites: ['Python basics', 'Comfort with PyTorch tensors helps'],
    hfUrl: 'https://huggingface.co/learn/diffusion-course',
    repoUrl: 'https://github.com/huggingface/diffusion-models-class',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What does the forward diffusion process do?',
          options: [
            'Gradually adds noise to data until it becomes pure noise',
            'Sharpens images',
            'Generates images from noise',
            'Compresses model weights',
          ],
          correctIndex: 0,
          explanation:
            'Forward diffusion corrupts data by adding noise over many steps; training then teaches a network to reverse each step.',
        },
        {
          prompt: 'In DDPM, what does the neural network predict at each step?',
          options: [
            'The next frame of a video',
            'The noise added to the current noisy input',
            'The class label',
            'The compression ratio',
          ],
          correctIndex: 1,
          explanation:
            'The UNet is trained to predict the noise component so it can be subtracted — iterating this walks noise back to data.',
        },
        {
          prompt: 'What makes Stable Diffusion "latent"?',
          options: [
            'It is trained only on text',
            'It runs diffusion in a compressed latent space via a VAE instead of pixel space',
            'It has no text encoder',
            'It only makes abstract art',
          ],
          correctIndex: 1,
          explanation:
            'A VAE compresses images to latents; diffusion happens in that cheap latent space, conditioned by a text encoder (CLIP).',
        },
        {
          prompt: 'What is classifier-free guidance used for?',
          options: [
            'Strengthening how strongly generation follows a conditioning signal like text',
            'Choosing an optimizer',
            'Removing the UNet',
            'Speeding up downloads',
          ],
          correctIndex: 0,
          explanation:
            'CFG mixes conditional and unconditional predictions, trading diversity for prompt fidelity — a key steering knob.',
        },
        {
          prompt: 'What is DDIM inversion used for in Unit 4?',
          options: [
            'Turning a real image back into noise so it can be edited and regenerated',
            'Inverting colors',
            'Reversing a git commit',
            'Training without data',
          ],
          correctIndex: 0,
          explanation:
            'DDIM inversion maps an image back to latent noise, enabling editing workflows that regenerate a modified version of the input.',
        },
      ],
    },
  },
  {
    slug: 'audio-course',
    title: 'Audio Course',
    tagline: 'Transformers for audio and speech processing',
    description:
      'Apply Transformers to audio: understand waveforms and spectrograms, classify sound, transcribe speech with Whisper, synthesize voices, and build audio-generation apps — hands-on with 🤗 Transformers audio pipelines.',
    level: 'Beginner',
    category: 'Audio & Speech',
    effort: '~12 hours',
    outcomes: [
      'Read audio as waveforms, frequencies and spectrograms',
      'Build audio classification and speech recognition (ASR) apps',
      'Fine-tune and use Whisper for transcription',
      'Create text-to-speech and audio generation demos',
    ],
    prerequisites: ['Python basics', 'No audio background required'],
    hfUrl: 'https://huggingface.co/learn/audio-course',
    repoUrl: 'https://github.com/huggingface/audio-transformers-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'How is digital audio fundamentally represented to a model?',
          options: [
            'As a list of words',
            'As an array of amplitude samples sampled at some rate (a waveform)',
            'As a color histogram',
            'As a JSON object',
          ],
          correctIndex: 1,
          explanation:
            'Chapter 1 starts with audio as data: a one-dimensional array of samples recorded at a sampling rate like 16 kHz.',
        },
        {
          prompt: 'Why do audio models often consume spectrograms instead of raw waveforms?',
          options: [
            'Spectrograms show time and frequency together, revealing structure models can exploit',
            'Spectrograms are smaller to email',
            'Waveforms cannot be stored',
            'Spectrograms are already text',
          ],
          correctIndex: 0,
          explanation:
            'A spectrogram is a 2D time–frequency view (often Mel-scaled), turning audio into an image-like input for neural networks.',
        },
        {
          prompt: 'Which model family is central to the ASR chapters of the course?',
          options: ['Whisper', 'BERT', 'Stable Diffusion', 'T5'],
          correctIndex: 0,
          explanation:
            'The course fine-tunes and applies OpenAI’s Whisper family for automatic speech recognition in multiple languages.',
        },
        {
          prompt: 'What does an audio classification pipeline return?',
          options: [
            'Waveform plots',
            'Labels with confidence scores for the input clip',
            'A text summary',
            'A new sampling rate',
          ],
          correctIndex: 1,
          explanation:
            'Zero-shot and fine-tuned audio classifiers emit label/score pairs — the entry point of Chapter 2’s tour of applications.',
        },
        {
          prompt: 'In the TTS chapters, what do you build?',
          options: [
            'Text-to-speech demos that synthesize spoken audio from text',
            'Table detectors',
            'SQL parsers',
            'Image upscalers',
          ],
          correctIndex: 0,
          explanation:
            'The course closes the loop with expressive TTS — turning written text into natural speech with 🤗 models and Gradio demos.',
        },
      ],
    },
  },
  {
    slug: 'computer-vision-course',
    title: 'Community Computer Vision Course',
    tagline: 'From pixels to multimodal vision models',
    description:
      'A community-built course with 60+ contributors covering all of computer vision: image fundamentals, CNNs, Vision Transformers, multimodal models, generative vision, video, 3D scenes, ethics and bias, and zero-shot detection — with notebooks throughout.',
    level: 'Beginner',
    category: 'Computer Vision',
    effort: '~30 hours',
    outcomes: [
      'Understand images, imaging and feature extraction',
      'Explain CNNs and Vision Transformers (ViT) architectures',
      'Use multimodal models like CLIP for zero-shot tasks',
      'Apply vision models to video, 3D and generation tasks',
    ],
    prerequisites: ['Python basics', 'Interest in images and video'],
    hfUrl: 'https://huggingface.co/learn/computer-vision-course',
    repoUrl: 'https://github.com/huggingface/computer-vision-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'How are color images typically fed to a neural network?',
          options: [
            'As RGB pixel tensors (3 channels × height × width)',
            'As a single long text string',
            'As MP4 video files',
            'As SVG paths',
          ],
          correctIndex: 0,
          explanation:
            'Unit 1 covers images as multi-channel arrays of pixel intensities — the tensor format every later model consumes.',
        },
        {
          prompt: 'What is the key operation in a convolutional layer?',
          options: [
            'Sliding a small kernel over the image to detect local patterns',
            'Sorting pixel values',
            'Randomly cropping images',
            'Converting color to grayscale',
          ],
          correctIndex: 0,
          explanation:
            'Convolutions reuse a small filter across all locations — giving CNNs translation-invariant local feature detectors.',
        },
        {
          prompt: 'How does a Vision Transformer (ViT) process an image?',
          options: [
            'It splits the image into patches and treats them like tokens',
            'It looks only at the center pixel',
            'It requires video input',
            'It denoises the image first',
          ],
          correctIndex: 0,
          explanation:
            'ViT cuts images into fixed-size patches, embeds them, and runs the standard Transformer stack over patch tokens.',
        },
        {
          prompt: 'What does CLIP learn?',
          options: [
            'A joint embedding space for images and text, enabling zero-shot classification from labels',
            'A chess engine',
            'A compression format',
            'A depth camera driver',
          ],
          correctIndex: 0,
          explanation:
            'CLIP is trained to align image and text embeddings, so natural-language labels can classify images without task training.',
        },
        {
          prompt: 'Which advanced topic does Unit 11 cover?',
          options: [
            'Zero-shot computer vision',
            'Compiling C code',
            'Training LLMs on SQL',
            'Robot vacuum path planning',
          ],
          correctIndex: 0,
          explanation:
            'Unit 11 covers zero-shot CV — detecting and segmenting objects from text prompts without labeled training data.',
        },
      ],
    },
  },
  {
    slug: 'ml-for-3d-course',
    title: 'ML for 3D Course',
    tagline: 'Machine learning for 3D content — meshes, views and generation',
    description:
      'Learn how machine learning meets 3D: what 3D data is (meshes and non-meshes), generative 3D pipelines, multi-view diffusion and text-to-3D workflows, with hands-on units that go from first principles to generated 3D assets.',
    level: 'Beginner',
    category: '3D & Robotics',
    effort: '~10 hours',
    outcomes: [
      'Understand 3D representations: meshes, point clouds and beyond',
      'Explain generative 3D pipelines end to end',
      'Build multi-view diffusion workflows',
      'Create 3D assets from text prompts',
    ],
    prerequisites: ['Python basics', 'No 3D experience required'],
    hfUrl: 'https://huggingface.co/learn/ml-for-3d-course',
    repoUrl: 'https://github.com/huggingface/ml-for-3d-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What is a mesh in 3D?',
          options: [
            'A collection of vertices, edges and faces defining a 3D surface',
            'A neural network layer',
            'A video codec',
            'A texture file format only',
          ],
          correctIndex: 0,
          explanation:
            'Unit 1 defines meshes (vertices, edges, faces) and contrasts them with non-mesh representations like point clouds.',
        },
        {
          prompt: 'What does the multi-view diffusion unit teach?',
          options: [
            'Generating consistent images of an object from multiple viewpoints',
            'Training models on 2 GPUs',
            'Viewing notebooks in dark mode',
            'Spreading a model across shards',
          ],
          correctIndex: 0,
          explanation:
            'Multi-view diffusion generates an object from several consistent angles — a stepping stone to reconstructing full 3D geometry.',
        },
        {
          prompt: 'Which statement about generative 3D pipelines is true?',
          options: [
            'They chain components like text-to-image, multi-view and reconstruction into text-to-3D',
            'They only upscale 2D photos',
            'They require motion-capture suits',
            'They cannot use diffusion models',
          ],
          correctIndex: 0,
          explanation:
            'The course walks through how modern pipelines compose generation stages — prompt to views to geometry — into 3D assets.',
        },
        {
          prompt: 'Which of these is a non-mesh 3D representation covered in the course?',
          options: [
            'Point clouds',
            'Vocabulary lists',
            'Spectrograms',
            'Adjacency matrices of graphs',
          ],
          correctIndex: 0,
          explanation:
            'Point clouds, voxels and implicit fields are the non-mesh families contrasted with polygon meshes in Unit 1.',
        },
        {
          prompt: 'What do learners build by the end of the course?',
          options: [
            '3D assets generated from text prompts',
            'A game console',
            'A CPU cooler',
            'A stock ticker',
          ],
          correctIndex: 0,
          explanation:
            'The final units are hands-on: run text-to-3D workflows and generate your own 3D assets with open models.',
        },
      ],
    },
  },
  {
    slug: 'robotics-course',
    title: 'Robotics Course',
    tagline: 'From classical robotics to learned robot policies with LeRobot',
    description:
      'A journey from classical robotics to modern learning-based approaches: kinematics and control, the LeRobot open-source library, real robot datasets, imitation learning and state-of-the-art policies — bridging theory and practice on real robotic systems.',
    level: 'Intermediate',
    category: '3D & Robotics',
    effort: '~20 hours',
    outcomes: [
      'Explain classical robotics: motion types, kinematics and control limits',
      'Use the LeRobot library and its dataset ecosystem',
      'Train and evaluate learning-based robot policies',
      'Understand how robots learn from data',
    ],
    prerequisites: ['Python basics', 'Linear algebra helps'],
    hfUrl: 'https://huggingface.co/learn/robotics-course',
    repoUrl: 'https://github.com/huggingface/robotics-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What does the course identify as a core limitation of classical control systems?',
          options: [
            'They struggle to adapt to unstructured, real-world environments',
            'They cannot use electricity',
            'They are too new to be trusted',
            'They require the cloud',
          ],
          correctIndex: 0,
          explanation:
            'Unit 2 shows classical robotics is precise in structured settings but brittle in the messy real world — motivating learning-based approaches.',
        },
        {
          prompt: 'What is LeRobot?',
          options: [
            'An open-source library for real-world robot learning built on the HF ecosystem',
            'A remote-control toy brand',
            'A robotics textbook publisher',
            'A CAD program',
          ],
          correctIndex: 0,
          explanation:
            'LeRobot provides state-of-the-art policies, datasets and tools so anyone can train and share robot behaviors.',
        },
        {
          prompt: 'What is LeRobotDataset used for?',
          options: [
            'Loading and streaming robot demonstration data as HF datasets',
            'Buying robot parts',
            'Rendering 3D games',
            'Sending emails',
          ],
          correctIndex: 0,
          explanation:
            'Unit 1 covers LeRobotDataset — including batching and streaming real robot data for training policies.',
        },
        {
          prompt: 'How do learning-based robot policies typically learn from demonstrations?',
          options: [
            'Imitation learning: they learn to reproduce actions shown in demonstration data',
            'By reading PDF manuals',
            'By being hand-coded rule by rule',
            'They never learn — they are static',
          ],
          correctIndex: 0,
          explanation:
            'Imitation (behavior cloning) learns a mapping from observations to expert actions — a foundation of the learning-based units.',
        },
        {
          prompt: 'According to the course intro, why do learning-based approaches transform robotics?',
          options: [
            'They let robots learn behaviors from data instead of hand-engineering every scenario',
            'They eliminate the need for sensors',
            'They make robots cheaper to ship',
            'They remove math entirely',
          ],
          correctIndex: 0,
          explanation:
            'The course’s throughline: robots that learn from data generalize where hand-engineered classical systems break.',
        },
      ],
    },
  },
  {
    slug: 'ml-games-course',
    title: 'ML for Games Course',
    tagline: 'Ship AI-powered game experiences — from NPCs to full demos',
    description:
      'Build AI into games: create a smart robot NPC with Hugging Face and Unity Sentis, use sentence similarity and speech models in game loops, write your own Game Design Document, and finish by building and publishing your own AI-powered game demo.',
    level: 'Intermediate',
    category: 'Games & Creative',
    effort: '~15 hours',
    outcomes: [
      'Run Hugging Face models inside Unity with Sentis',
      'Build conversational and aware NPCs with sentence similarity',
      'Integrate speech recognition and text-to-speech into gameplay',
      'Define, build and publish your own AI game demo',
    ],
    prerequisites: ['Basic Unity familiarity', 'Python or C# basics'],
    hfUrl: 'https://huggingface.co/learn/ml-games-course',
    repoUrl: 'https://github.com/huggingface/making-games-with-ai-course',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What is Unity Sentis used for in this course?',
          options: [
            'Running neural networks directly inside the Unity game engine',
            'Selling in-game items',
            'Rendering ray-traced shadows',
            'Version-controlling game assets',
          ],
          correctIndex: 0,
          explanation:
            'Sentis executes ONNX models in-engine, letting the NPC "brain" run locally inside your game build.',
        },
        {
          prompt: 'How does sentence similarity power the smart NPC?',
          options: [
            'It matches player input to the closest known intents and responses',
            'It speeds up rendering',
            'It generates level geometry',
            'It balances multiplayer matches',
          ],
          correctIndex: 0,
          explanation:
            'Embedding the player’s text and comparing with candidate responses lets the NPC understand free-form input without a rigid dialogue tree.',
        },
        {
          prompt: 'What is a GDD in this course?',
          options: [
            'Game Design Document — the plan for your own game demo',
            'GPU Data Driver',
            'General Debugging Daemon',
            'Global Distribution Database',
          ],
          correctIndex: 0,
          explanation:
            'The demo units guide you from finding an idea to writing your Game Design Document before building.',
        },
        {
          prompt: 'What do the speech units add to the game?',
          options: [
            'Voice interaction: speech recognition and text-to-speech in the game loop',
            'Better physics',
            'Achievements',
            'Anti-cheat',
          ],
          correctIndex: 0,
          explanation:
            'The course integrates ASR and TTS so players can speak to NPCs and hear them answer.',
        },
        {
          prompt: 'What is the final goal of the course?',
          options: [
            'Build and publish your own AI-powered game demo',
            'Memorize Unity shortcuts',
            'Read game reviews',
            'Watch esports',
          ],
          correctIndex: 0,
          explanation:
            'You finish with a shipped demo — the demo units cover finding the idea, the GDD, building and publishing.',
        },
      ],
    },
  },
  {
    slug: 'ai-cookbook',
    title: 'Open-Source AI Cookbook',
    tagline: 'Practical recipes for building with open models',
    description:
      'Not a linear course but a cookbook of hands-on recipes by AI builders, for AI builders: advanced RAG, fine-tuning with TRL and PEFT, GRPO training, LLM-as-judge evaluation, vector databases, embeddings and enterprise deployments — community-driven and growing.',
    level: 'Advanced',
    category: 'Practical Recipes',
    effort: 'Self-paced',
    outcomes: [
      'Build advanced RAG systems with evaluation and semantic caching',
      'Fine-tune LLMs and VLMs with SFT, DPO, MPO and GRPO',
      'Use LLM-as-judge and Cleanlab for evaluation and data quality',
      'Deploy embeddings and inference on dedicated endpoints',
    ],
    prerequisites: ['Python', 'Comfort with notebooks'],
    hfUrl: 'https://huggingface.co/learn/cookbook',
    repoUrl: 'https://github.com/huggingface/cookbook',
    quiz: {
      passScore: 4,
      questions: [
        {
          prompt: 'What is the core idea of RAG?',
          options: [
            'Retrieve relevant documents and add them to the prompt so generation is grounded',
            'Randomize answers for creativity',
            'Rank agents on leaderboards',
            'Reduce all gradients',
          ],
          correctIndex: 0,
          explanation:
            'Retrieval-Augmented Generation fetches relevant context (e.g., via embeddings) and feeds it to the model — the cookbook’s most recurring recipe family.',
        },
        {
          prompt: 'What does "LLM-as-judge" mean?',
          options: [
            'Using a language model to automatically evaluate outputs of other models',
            'A judge AI that issues fines',
            'Fine-tuning lawyers',
            'A model that never hallucinates',
          ],
          correctIndex: 0,
          explanation:
            'LLM-as-judge automates evaluation: a strong model scores answers along criteria you define — used for RAG and agent evaluation recipes.',
        },
        {
          prompt: 'What role do vector databases play in RAG recipes?',
          options: [
            'They store embeddings and retrieve nearest neighbors at query time',
            'They render images',
            'They replace the LLM',
            'They manage CI/CD pipelines',
          ],
          correctIndex: 0,
          explanation:
            'Embeddings of chunks are indexed in vector stores (Milvus, Chroma, Elasticsearch…) for semantic retrieval before generation.',
        },
        {
          prompt: 'Which efficiency technique appears across the cookbook’s fine-tuning recipes?',
          options: [
            'PEFT methods like LoRA',
            'Training on CPUs only',
            'Never loading checkpoints',
            'Increasing batch size to infinity',
          ],
          correctIndex: 0,
          explanation:
            'PEFT/LoRA keeps fine-tuning practical on single GPUs — pairing with TRL for SFT, DPO, MPO and GRPO recipes.',
        },
        {
          prompt: 'What is a "semantic cache" in the RAG recipes?',
          options: [
            'Reusing answers to semantically similar earlier questions instead of re-generating',
            'A browser cache',
            'A GPU cache',
            'Caching model weights on disk',
          ],
          correctIndex: 0,
          explanation:
            'Semantic caches match incoming questions to previous ones by embedding similarity — cutting latency and cost.',
        },
      ],
    },
  },
];

export const COURSE_META_BY_SLUG: Record<string, CourseMeta> = Object.fromEntries(
  COURSE_META.map((course) => [course.slug, course])
);
