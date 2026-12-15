import type {
  DemographicChoices,
  ReferralRequirementChoices,
  ShelterProgramChoices,
  StatusChoices,
} from '@monorepo/ba-platform/types';

export type Shelter = {
  id: string;
  address: string | null;
  cityCouncilDistrict: number | null;
  demographics: DemographicChoices[];
  name: string | null;
  organization: { id: string; name: string } | null;
  programs: ShelterProgramChoices[];
  referralRequirements: ReferralRequirementChoices[];
  spa: string | null;
  status: StatusChoices;
  /** Total entered on the shelter's profile, not a count of bed records. */
  totalBeds: number | null;
  updatedAt: string;
};
