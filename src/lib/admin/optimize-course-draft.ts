export type OptimizedModuleDraft = {
  title: string;
  textContent: string;
};

export type OptimizedCourseDraft = {
  token: string;
  generatedAt: string;
  title: string;
  description: string;
  modules: OptimizedModuleDraft[];
  /** `contentSha256` of the course this draft was written from. */
  sourceSha256?: string;
};
