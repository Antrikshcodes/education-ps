// All content is illustrative. No uploads, account or remote requests are involved.
export const student = { name: "Aarav Mehta", firstName: "Aarav", avatar: "/aarav.webp" };

export const materials = [
  {
    slug: "linear-transformations",
    title: "Linear Transformations",
    course: "Linear Algebra",
    type: "PDF",
    uploaded: "Dec 16",
    lastRead: "2 hours ago",
    progress: 68,
    section: "Mapping a basis",
    excerpt:
      "A linear map is determined by what it does to each basis vector. If T(1, 0) = (2, 1) and T(0, 1) = (0, 3), then T(2, 1) = 2(2, 1) + (0, 3) = (4, 5).",
    prompt:
      "Use the same map to find T(3, −1). Check your answer by multiplying by the matrix with columns (2, 1) and (0, 3).",
  },
  {
    slug: "sorting-algorithms",
    title: "Sorting Algorithms",
    course: "Computer Science",
    type: "PPTX",
    uploaded: "Dec 15",
    lastRead: "Yesterday",
    progress: 42,
    section: "Merging two sorted lists",
    excerpt:
      "Compare the first unmerged value in each list. Take the smaller one and advance only that list. Once either list runs out, append the rest of the other list.",
    prompt:
      "Trace the merge of [2, 5, 9] and [1, 4, 6]. Count the comparisons you make before one list runs out.",
  },
  {
    slug: "memory-and-cognition",
    title: "Memory and Cognition",
    course: "Psychology",
    type: "DOCX",
    uploaded: "Dec 13",
    lastRead: "2 days ago",
    progress: 30,
    section: "Recall and recognition",
    excerpt:
      "Recognition means identifying something you have encountered before. Recall means retrieving it from memory. Recognizing a term in a chapter is often easier than explaining it with the book closed.",
    prompt:
      "Close your notes and describe the difference between recognition and recall. Give an example of each from your last study session.",
  },
  {
    slug: "eigenvalues",
    title: "Eigenvalues and Eigenvectors",
    course: "Linear Algebra",
    type: "PDF",
    uploaded: "Dec 10",
    lastRead: "3 days ago",
    progress: 25,
    section: "Directions preserved by a map",
    excerpt:
      "For a nonzero vector v, the equation Av = λv says that applying A has the same effect as scaling v by λ. The vector is an eigenvector, and the scale factor is its eigenvalue.",
    prompt:
      "Apply the diagonal matrix with entries 2 and 3 to each standard basis vector. Identify the two eigenvalues.",
  },
  {
    slug: "attention",
    title: "Attention and Perception",
    course: "Psychology",
    type: "PDF",
    uploaded: "Dec 08",
    lastRead: "Last week",
    progress: 50,
    section: "Selective attention",
    excerpt:
      "When you follow one conversation in a busy room, you prioritize a single voice among many competing sounds. This is an example of selective attention.",
    prompt:
      "Describe a time you focused on one source of information and overlooked another. What drew your attention?",
  },
] as const;

export type Material = (typeof materials)[number];

export const sessions = [
  { title: "Review linear maps", time: "9:00 AM", duration: 30, done: true },
  { title: "Compare sorting methods", time: "2:30 PM", duration: 45, done: false },
  { title: "Recall memory models", time: "5:00 PM", duration: 20, done: false },
  { title: "Practice eigenvectors", time: "7:30 PM", duration: 25, done: false },
];

export const studyWeek = [
  { day: "Mon", minutes: 105 },
  { day: "Tue", minutes: 65 },
  { day: "Wed", minutes: 135 },
  { day: "Thu", minutes: 90 },
  { day: "Fri", minutes: 160 },
  { day: "Sat", minutes: 75 },
  { day: "Sun", minutes: 120 },
];

export const studyMinutes = studyWeek.reduce((sum, day) => sum + day.minutes, 0);
export const studyTime = Math.floor(studyMinutes / 60) + "h " + (studyMinutes % 60) + "m";

export const statistics = [
  {
    label: "Study Time",
    value: studyTime,
    detail: "Last 7 days",
    trend: studyWeek.map(({ minutes }) => minutes),
  },
  {
    label: "Topics Mastered",
    value: "24",
    detail: "+4 this week",
    trend: [20, 20, 21, 22, 22, 23, 24],
  },
  {
    label: "Current Streak",
    value: "7 days",
    detail: "Personal best",
    trend: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    label: "Average Quiz Score",
    value: "86%",
    detail: "+5 pts this week",
    trend: [81, 83, 82, 84, 86, 85, 86],
  },
] as const;
