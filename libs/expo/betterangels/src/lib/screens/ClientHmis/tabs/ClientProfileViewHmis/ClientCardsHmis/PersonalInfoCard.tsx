import { formatScalarDate } from '@monorepo/shared/scalars';
import {
  THmisClientProfile,
  HmisDobQualityEnum,
  HmisSsnQualityEnum,
  HmisVeteranStatusEnum,
} from '../../../../../apollo';
import {
  enumDobQualityHmis,
  enumSsnQualityHmis,
  enumVeteranStatusHmis,
} from '../../../../../static';
import {
  ClientProfileCard,
  ClientProfileCardContainer,
  TClientProfileCardItem,
} from '../../../../../ui-components';

type TProps = {
  client?: THmisClientProfile;
};

export function PersonalInfoCardHmis(props: TProps) {
  const { client } = props;

  const { age, birthDate, dobQuality, ssn, ssnQuality, veteran } = client || {};

  const formattedDob = birthDate && formatScalarDate(birthDate, 'MM/dd/yyyy');

  const content: TClientProfileCardItem[] = [
    {
      header: ['Date of Birth'],
      rows: [[formattedDob]],
    },
    {
      header: ['Age'],
      rows: [[age === null || age === undefined ? undefined : String(age)]],
    },
    {
      header: ['Quality of DOB'],
      rows: [[enumDobQualityHmis[dobQuality as HmisDobQualityEnum]]],
    },
    {
      header: ['Social Security Number'],
      rows: [[ssn]],
    },
    {
      header: ['Quality of SSN'],
      rows: [[enumSsnQualityHmis[ssnQuality as HmisSsnQualityEnum]]],
    },
    {
      header: ['Veteran Status'],
      rows: [[enumVeteranStatusHmis[veteran as HmisVeteranStatusEnum]]],
    },
  ];

  return (
    <ClientProfileCardContainer>
      <ClientProfileCard items={content} />
    </ClientProfileCardContainer>
  );
}
