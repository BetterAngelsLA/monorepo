import type {
  DemographicChoices,
  ReferralRequirementChoices,
  ShelterProgramChoices,
  StatusChoices,
} from '@monorepo/ba-platform/types';

export type Shelter = {
  id: string;
  address: string | null;
  /** Counted from the shelter's bed records. */
  bedCounts: { available: number; total: number };
  cityCouncilDistrict: number | null;
  demographics: DemographicChoices[];
  demographicsOther: string | null;
  name: string | null;
  organization: { id: string; name: string } | null;
  programs: ShelterProgramChoices[];
  programsOther: string | null;
  referralRequirements: ReferralRequirementChoices[];
  spa: string | null;
  status: StatusChoices;
  updatedAt: string;
};
