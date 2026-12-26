/** Learner-facing copy when yearly membership covers the catalogue. */
export const MEMBER_CATALOGUE_INTRO =
  'Your yearly membership includes every published course — enrol in any course you want to start. No per-course payment.';

export const MEMBER_COURSE_INCLUDED_LABEL = 'Included in your membership';

export const MEMBER_COURSE_DETAIL_HINT =
  'Enrol once to add this course to My learning. Your membership covers access.';

/** Hide list prices and paid/free filters for entitled members. */
export function memberHidesCoursePricing(hasActiveMembership: boolean): boolean {
  return hasActiveMembership;
}
