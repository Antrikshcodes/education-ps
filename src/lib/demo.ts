// All content is illustrative. No uploads, account or remote requests are involved.
export const student = { name: "Aarav Mehta", firstName: "Aarav", avatar: "/aarav.webp" };

export const materials = [
  { title: "Linear transformations", course: "Linear Algebra", pages: 18, lastRead: "Today" },
  { title: "Memory and cognition", course: "Psychology", pages: 24, lastRead: "Yesterday" },
  { title: "Sorting algorithms", course: "Computer Science", pages: 12, lastRead: "2 days ago" },
  {
    title: "Eigenvalues and eigenvectors",
    course: "Linear Algebra",
    pages: 16,
    lastRead: "3 days ago",
  },
  { title: "Attention and perception", course: "Psychology", pages: 22, lastRead: "Last week" },
];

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
