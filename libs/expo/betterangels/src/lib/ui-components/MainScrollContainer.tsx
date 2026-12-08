import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  RNKeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from '@monorepo/expo/shared/ui-components';
import { type Ref, type ReactNode, forwardRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
} from 'react-native';

// Height of the keyboard toolbar the scroll view has to clear.
const iOSToolbarHeightApprox = 44;
const androidToolbarHeightApprox = 50;

const keyboardToolbarHeight =
  Platform.OS === 'ios' ? iOSToolbarHeightApprox : androidToolbarHeightApprox;

interface IMainScrollContainerProps {
  children: ReactNode;
  bg?: string;
  pt?: 'sm' | 'md' | 'lg' | 0;
  px?: 'sm' | 'md' | 0;
  pb?: number;
  keyboardAware?: boolean;
}

// RN 0.88 names a ScrollView ref as a host instance, not the component type.
type ScrollHandle = ScrollViewInstance;

const MainScrollContainer = forwardRef<ScrollHandle, IMainScrollContainerProps>(
  (props: IMainScrollContainerProps, ref) => {
    const {
      bg = Colors.WHITE,
      pt = 'md',
      px = 'sm',
      pb = 80,
      keyboardAware,
      children,
    } = props;

    const ViewContainer = keyboardAware
      ? RNKeyboardAwareScrollView
      : ScrollView;

    const viewContainerProps = keyboardAware
      ? {
          bottomOffset: keyboardToolbarHeight,
        }
      : {};

    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ViewContainer
          ref={ref as Ref<KeyboardAwareScrollViewRef>}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1, backgroundColor: bg }}
          contentContainerStyle={{
            paddingHorizontal: px ? Spacings[px] : undefined,
            paddingBottom: pb,
            paddingTop: pt && Spacings[pt],
            flexGrow: 1,
          }}
          {...viewContainerProps}
        >
          {children}
        </ViewContainer>
      </KeyboardAvoidingView>
    );
  },
);

export default MainScrollContainer;
