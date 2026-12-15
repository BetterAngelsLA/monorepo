import {
  KeyboardEvents,
  KeyboardToolbar,
} from '@monorepo/expo/shared/ui-components';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import {
  KeyboardToolbarContentContext,
  type TKeyboardToolbarOwner,
} from './keyboardToolbarContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = { children: ReactNode };

export default function KeyboardToolbarProvider({ children }: Props) {
  const [openSeq, setOpenSeq] = useState(0); // used to force remount
  const [toolbar, setToolbar] = useState<{
    content: ReactNode;
    owner: TKeyboardToolbarOwner;
  } | null>(null);

  const setToolbarContent = useCallback(
    (content: ReactNode, owner: TKeyboardToolbarOwner) => {
      setToolbar((current) => {
        if (content) return { content, owner };

        return current?.owner === owner ? null : current;
      });
    },
    [],
  );

  const insets = useSafeAreaInsets();

  useEffect(() => {
    const sub = KeyboardEvents.addListener('keyboardWillShow', () => {
      // iOS 18 + Fabric: the input accessory (toolbar) can be snapshotted on the first open
      // (observed on iPhone XS 18.5), causing the Done/Next/Prev buttons not to fire.
      // This bumps the key to force a fresh mount each time the keyboard opens.
      setOpenSeq((n) => n + 1);
    });

    return () => sub.remove();
  }, []);

  return (
    <KeyboardToolbarContentContext.Provider value={setToolbarContent}>
      {children}

      <KeyboardToolbar insets={insets} key={openSeq}>
        <KeyboardToolbar.Content>{toolbar?.content}</KeyboardToolbar.Content>
        <KeyboardToolbar.Done />
      </KeyboardToolbar>
    </KeyboardToolbarContentContext.Provider>
  );
}
