import {
  BasicInput,
  FieldCard,
  TextMedium,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { RefObject } from 'react';
import { ScrollViewInstance } from 'react-native';

interface IPurposeProps {
  expanded: boolean;
  onToggle: () => void;
  scrollRef: RefObject<ScrollViewInstance | null>;
  purpose: string | null | undefined;
  onPurposeChange: (value: string | null | undefined) => void;
}

export default function Purpose(props: IPurposeProps) {
  const { expanded, onToggle, scrollRef, purpose, onPurposeChange } = props;

  return (
    <FieldCard
      scrollRef={scrollRef}
      testId="note-purpose-field"
      expanded={expanded}
      onToggle={onToggle}
      mb="xs"
      title="Purpose"
      actionName={
        !purpose && !expanded ? (
          <TextMedium size="sm">Add Purpose</TextMedium>
        ) : null
      }
      summary={
        purpose && !expanded ? (
          <TextRegular mb="md">{purpose}</TextRegular>
        ) : null
      }
    >
      {expanded && (
        <BasicInput
          testID="note-purpose-input"
          placeholder="Enter purpose"
          maxLength={100}
          onDelete={() => onPurposeChange(null)}
          value={purpose || undefined}
          onChangeText={(e) => onPurposeChange(e)}
        />
      )}
    </FieldCard>
  );
}
