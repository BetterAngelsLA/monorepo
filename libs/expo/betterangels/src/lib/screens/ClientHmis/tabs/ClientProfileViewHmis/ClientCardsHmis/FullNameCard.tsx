import {
  THmisClientProfile,
  HmisNameQualityEnum,
  HmisSuffixEnum,
} from '../../../../../apollo';
import {
  enumDisplaySuffixHmis,
  enumNameQualityHmis,
} from '../../../../../static';
import {
  ClientProfileCard,
  ClientProfileCardContainer,
  TClientProfileCardItem,
} from '../../../../../ui-components';

type TProps = {
  client?: THmisClientProfile;
};

export function FullNameCardHmis(props: TProps) {
  const { client } = props;

  const {
    firstName,
    lastName,
    nameMiddle,
    nameQuality,
    alias,
    nameSuffix,
    personalId,
  } = client || {};

  const content: TClientProfileCardItem[] = [
    {
      header: ['First Name'],
      rows: [[firstName]],
    },
    {
      header: ['Middle Name'],
      rows: [[nameMiddle]],
    },
    {
      header: ['Last Name'],
      rows: [[lastName]],
    },
    {
      header: ['Name Data Quality'],
      rows: [[enumNameQualityHmis[nameQuality as HmisNameQualityEnum]]],
    },
    {
      header: ['Nickname'],
      rows: [[alias]],
    },
    {
      header: ['Suffix'],
      rows: [[enumDisplaySuffixHmis[nameSuffix as HmisSuffixEnum]]],
    },
    {
      header: ['Personal ID'],
      rows: [[personalId]],
    },
  ];

  return (
    <ClientProfileCardContainer>
      <ClientProfileCard items={content} />
    </ClientProfileCardContainer>
  );
}
