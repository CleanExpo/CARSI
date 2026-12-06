import type { LearnerLearningJourneyPayload } from '@/types/learner-learning-journey';

/** Whether the journey API returned anything worth showing in home or course rails. */
export function hasLearnerJourneyContent(journey: LearnerLearningJourneyPayload): boolean {
  return (
    journey.activity_nudges.length > 0 ||
    journey.skill_gaps.length > 0 ||
    Boolean(journey.pathway_next) ||
    journey.course_recommendations.length > 0 ||
    journey.milestones.length > 0 ||
    Boolean(journey.headline?.trim())
  );
}