import type { CertificateDay } from '@/lib/certificate/certificate-day';

/** A citation from the course's lesson source lists (BACKLOG #26). Linked, never embedded. */
export type ProofPackReference = {
  label: string;
  /** Absolute http(s) URL, or null for a source cited by name only. */
  url: string | null;
  /** "dd/mm/yyyy" read date as the lesson gives it, or null. */
  read_on: string | null;
};

export type ProofPackCredentialRow = {
  credential_id: string;
  course_title: string;
  /**
   * Present ONLY for a course listed in data/seed/cec-approvals.json (GP-748): hours from the
   * registry, never the raw column, duration or prose. A non-approved course has neither key.
   */
  iicrc_discipline?: string | null;
  cec_hours?: number;
  /** The first completion: the one any `cec_hours` was earned by. */
  completed_date: CertificateDay;
  /** A later completion of the same course, when there was one. It does not change the credit. */
  completed_again_date?: CertificateDay;
  /** When the certificate was last issued; it moves on every download. */
  issued_date: CertificateDay;
  verification_url: string;
  /** Reference material cited by the course; empty when it cites none. */
  references: ProofPackReference[];
};

export type ProofPackPayload = {
  /** 2: the CEC keys became optional and are omitted when the learner has no approved course. */
  schema_version: 2;
  learner_name: string;
  learner_email: string;
  issuing_organisation: string;
  generated_at: string;
  summary: {
    completed_courses: number;
    /** Present only when at least one completed course is CEC-approved (GP-748). */
    total_cec_hours?: number;
  };
  /** Approved courses only; present only when at least one completed course is CEC-approved. */
  cec_by_discipline?: { discipline: string; cec_hours: number }[];
  credentials: ProofPackCredentialRow[];
};
