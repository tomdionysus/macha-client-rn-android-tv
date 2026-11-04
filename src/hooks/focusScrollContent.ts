import { createContext, type RefObject } from 'react';
import type { View } from 'react-native';

/**
 * The scrolled content a focusable sits in, so it can measure itself against
 * that content instead of the window. `measureInWindow` answers where an
 * element is drawn now, which moves with the scroll: an element measured
 * while the page is scrolled would compare wrongly with one measured at the
 * top. Measured against the content and placed at the content's unscrolled
 * window position, every element compares as if the page were at its top, as
 * the focus scorer expects.
 */
export interface FocusScrollContent {
  /** A view wrapping the scrolled content; its descendants measure against it. */
  content: RefObject<View | null>;
  /** The content's window position with the page at its top; undefined until known. */
  origin: { x: number; y: number } | undefined;
  /**
   * Bumped when the content may have moved without a focusable's own layout
   * changing (results reordered: a card inside a wrapper keeps its place in
   * the wrapper while the wrapper moves). Every focusable measures again.
   */
  generation: number;
}

export const FocusScrollContentContext = createContext<FocusScrollContent | undefined>(undefined);
