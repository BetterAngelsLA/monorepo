import { createContext, useContext, type ReactNode } from 'react';

type TSetKeyboardToolbarContent = (content: ReactNode) => void;

const KeyboardToolbarContentContext = createContext<TSetKeyboardToolbarContent>(
  () => undefined,
);

/**
 * Lets the focused editor put its own controls in the native keyboard
 * accessory. The provider owns the toolbar itself, so editors never render a
 * second bar above the keyboard.
 */
export function useKeyboardToolbarContent(): TSetKeyboardToolbarContent {
  return useContext(KeyboardToolbarContentContext);
}

export { KeyboardToolbarContentContext };
