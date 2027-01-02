import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { industryNameInSentence } from '@/lib/marketing/industry-name';

export type IndustryFaq = {
  question: string;
  answer: string;
};

interface IndustryFAQSectionProps {
  industryName: string;
  faqs: IndustryFaq[];
}

export function IndustryFAQSection({ industryName, faqs }: IndustryFAQSectionProps) {
  if (faqs.length === 0) return null;
  return (
    <HomeFaqSection
      faqs={faqs}
      title="Questions crews and managers ask"
      lead={`Straight answers about ${industryNameInSentence(industryName)} training, records and CEC hours.`}
    />
  );
}
