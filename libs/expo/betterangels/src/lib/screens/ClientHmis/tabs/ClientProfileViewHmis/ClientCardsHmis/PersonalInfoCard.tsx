import { formatScalarDate } from '@monorepo/shared/scalars';
import {
  THmisClientProfile,
  HmisDobQualityEnum,
  HmisVeteranStatusEnum,
} from '../../../../../apollo';
import {
  enumDobQualityHmis,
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

  const { birthDate, dobQuality, veteran } = client || {};

  const formattedDob = birthDate && formatScalarDate(birthDate, 'MM/dd/yyyy');

  const content: TClientProfileCardItem[] = [
    {
      header: ['Date of Birth'],
      rows: [[formattedDob]],
    },
    {
      header: ['Quality of DOB'],
      rows: [[enumDobQualityHmis[dobQuality as HmisDobQualityEnum]]],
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
