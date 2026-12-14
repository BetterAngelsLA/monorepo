import { Spacings, TMarginProps } from '@monorepo/expo/shared/static';
import { FieldCard, TextRegular } from '@monorepo/expo/shared/ui-components';
import { ReactNode } from 'react';
import { View } from 'react-native';

interface IFieldCardProps extends TMarginProps {
  children?: ReactNode;
  title: string;
  actionName: string | ReactNode;
  value?: ReactNode;
  disabled?: boolean;
  required?: boolean;
  error?: string | undefined;
  expanded?: boolean;
  loading?: boolean;
  onPress: () => void;
}

export function FieldCardHmisNote(props: IFieldCardProps) {
  const {
    children,
    value,
    title,
    actionName,
    disabled,
    loading,
    required,
    error,
    expanded,
    onPress,
    mb,
    mt,
    my,
    mx,
    ml,
    mr,
  } = props;

  const isExpanded = !!expanded;
  const hasValue = !!value;

  return (
    <FieldCard
      title={title}
      actionName={!isExpanded && !hasValue ? actionName : undefined}
      required={required}
      error={error}
      expanded={isExpanded}
      onToggle={onPress}
      loading={loading}
      disabled={disabled}
      accessible
      mb={mb}
      mt={mt}
      my={my}
      mx={mx}
      ml={ml}
      mr={mr}
      summary={
        !isExpanded && hasValue ? (
          typeof value === 'string' ? (
            <TextRegular mb="md">{value}</TextRegular>
          ) : (
            <View style={{ marginBottom: Spacings.md }}>{value}</View>
          )
        ) : undefined
      }
    >
      {isExpanded ? children : undefined}
    </FieldCard>
  );
}
