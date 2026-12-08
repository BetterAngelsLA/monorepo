import { createContext, useContext, type ReactNode } from 'react';

/** Identifies the editor that owns the current keyboard toolbar content. */
export type TKeyboardToolbarOwner = object;

export type TSetKeyboardToolbarContent = (
  content: ReactNode,
  owner: TKeyboardToolbarOwner,
) => void;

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
