import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  DEFAULT_SEARCH_CATEGORIES,
  DEFAULT_SEARCH_SORT,
  isSearchable,
  orderMedia,
  SEARCH_CATEGORIES,
  SEARCH_SORTS,
  type MediaApi,
  type MediaSortKey,
  type SearchCategoryKey,
  type MediaSummary,
  type AlphabetIndexKey,
} from '@machafoundation/core';
import { MediaCard } from '../components/MediaCard';
import { TvTextInput } from '../components/TvTextInput';
import { SortControl } from '../components/SortControl';
import { CategoryToggles } from '../components/CategoryToggles';
import { Focusable } from '../components/Focusable';
import { RefreshIcon } from '../components/NavIcons';
import { AlphabetIndex, alphabetStripWidth } from '../components/AlphabetIndex';
import { availableToPlay } from '@machafoundation/core';
import { isMediaFocusId, mediaFocusId, useAlphabetIndex } from '../hooks/useAlphabetIndex';
import { ErrorMessage, Loading, PageTitle } from '../components/Status';
import { jumpTarget, scrollTarget } from '../hooks/focusScroll';
import { tvFocus } from '../hooks/tvFocus';
import { FocusScrollContentContext, type FocusScrollContent } from '../hooks/focusScrollContent';
import { CARD_FRAME, colour, controlRow, focusFrame, layout, pageGutter, px, rem } from '../styles/theme';

/** What Search offers: core's defaults, which leave out books. Books are not on the television. */
export const TV_SEARCH_CATEGORIES = SEARCH_CATEGORIES.filter((category) => DEFAULT_SEARCH_CATEGORIES.includes(category.key));

/**
 * Search, with the web client's query rules: nothing is asked below core's
 * minimum, and results clear rather than stand under a half-typed query.
 * `TvTextInput` raises the leanback IME, and the focus registry stands down
 * (`tvFocus.suspend()`) while it owns the D-pad.
 */
export function SearchScreen({
  api,
  onOpen,
}: {
  api: MediaApi;
  onOpen: (media: MediaSummary) => void;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MediaSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<Error | undefined>();
  const [sort, setSort] = useState<MediaSortKey>(DEFAULT_SEARCH_SORT);
  const [categories, setCategories] = useState<SearchCategoryKey[]>([...DEFAULT_SEARCH_CATEGORIES]);
  // Core's search names every hit: an episode with its series, a track as
  // "Artist - Album (year)".
  const ordered = useMemo(() => orderMedia(results, sort, SEARCH_SORTS), [results, sort]);
  // Asks the same question again (`.search-bar-refresh`).
  const [refreshToken, setRefreshToken] = useState(0);
  // The A-Z index only in title order, where a letter marks a run of the grid.
  const indexed = sort === 'title';
  // A letter leads only to titles that can take focus.
  const alphabet = useAlphabetIndex(useMemo(() => (indexed ? ordered.filter(availableToPlay) : []), [indexed, ordered]));

  const scroller = useRef<ScrollView | null>(null);
  const screen = useRef<View | null>(null);
  const content = useRef<View | null>(null);
  /** The screen's box in window coordinates; it does not scroll. */
  const [viewport, setViewport] = useState<{ x: number; y: number; height: number }>();
  /** The content wrapper's offset within the scrolled page. */
  const [contentOffset, setContentOffset] = useState<{ x: number; y: number }>();
  const scrollY = useRef(0);
  /** The same scroll as state, for the pinned strip's focus rectangles. */
  const [scrollTop, setScrollTop] = useState(0);
  const contentHeight = useRef(0);
  const [generation, setGeneration] = useState(0);
  const origin = useMemo(
    () => (viewport && contentOffset ? { x: viewport.x + contentOffset.x, y: viewport.y + contentOffset.y } : undefined),
    [viewport, contentOffset],
  );
  const scrollContent = useMemo<FocusScrollContent>(() => ({ content, origin, generation }), [origin, generation]);
  // Reordered results move cards inside their wrappers without a layout event
  // of their own: everything measures again.
  useEffect(() => setGeneration((value) => value + 1), [ordered, origin]);

  useEffect(() => {
    const normalised = query.trim();
    // Core's rule: "the", "an" and "a" do not count towards the minimum.
    if (!isSearchable(normalised)) {
      setResults([]);
      setError(undefined);
      setSearching(false);
      return undefined;
    }
    let active = true;
    setSearching(true);
    setError(undefined);
    const timer = setTimeout(() => {
      void api
        .search(normalised, undefined, { categories })
        .then((value) => {
          if (active) setResults(value);
        })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason : new Error(String(reason)));
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, SETTLE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, query, categories, refreshToken]);

  // The search bar sits above the results and scrolls away with them: when
  // focus leaves the results and the strip for anything else (the bar, Up from
  // the first row), bring the page back to its top so the focus is seen.
  useEffect(() => {
    const unsubscribe = tvFocus.subscribe((id) => {
      if (id === undefined || id.startsWith('alphabet:') || isMediaFocusId(id)) return;
      if (scrollY.current === 0) return;
      scrollY.current = 0;
      setScrollTop(0);
      scroller.current?.scrollTo({ y: 0, animated: true });
    });
    return () => {
      unsubscribe();
    };
  }, []);

  /** Where the page must scroll to for this card, from the rectangle the scorer holds. */
  const cardExtent = (mediaId: string) => {
    const rect = tvFocus.rectOf(mediaFocusId(mediaId));
    if (!rect || !viewport) return undefined;
    return { offset: rect.top - viewport.y, length: rect.height };
  };

  const scrollPage = (target: number) => {
    if (target === scrollY.current) return;
    scrollY.current = target;
    setScrollTop(target);
    scroller.current?.scrollTo({ y: target, animated: true });
  };

  /** Focus the letter's first title and put its row at the top (`jumpTarget`). */
  const jumpToKey = (key: AlphabetIndexKey) => {
    const mediaId = alphabet.jumpTo(key);
    const extent = mediaId === undefined ? undefined : cardExtent(mediaId);
    if (!extent || !viewport) return;
    scrollPage(jumpTarget(extent, rem(1.4), Math.max(0, contentHeight.current - viewport.height)));
  };

  /**
   * Bring a focused card fully into view. Focus restored by Back can land
   * before the card is measured, so an unmeasured card is tried again shortly.
   */
  const revealCard = (mediaId: string, attempts = REVEAL_ATTEMPTS) => {
    const extent = cardExtent(mediaId);
    if (!extent || !viewport) {
      if (attempts > 0) setTimeout(() => revealCard(mediaId, attempts - 1), REVEAL_RETRY_MS);
      return;
    }
    const target = scrollTarget(extent, viewport.height, scrollY.current, rem(1.4));
    if (target !== undefined) scrollPage(target);
  };

  return (
    <View
      ref={screen}
      style={styles.screen}
      onLayout={() => {
        screen.current?.measureInWindow((x, y, _width, height) => setViewport({ x, y, height }));
      }}
    >
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.page}
        scrollEnabled={false}
        onContentSizeChange={(_, height) => {
          contentHeight.current = height;
        }}
      >
        {/* The strip, a sibling of the scroller, stays outside: it is pinned, not scrolled. */}
        <FocusScrollContentContext.Provider value={scrollContent}>
        <View
          ref={content}
          collapsable={false}
          onLayout={(event) => setContentOffset({ x: event.nativeEvent.layout.x, y: event.nativeEvent.layout.y })}
        >
        <PageTitle>Search</PageTitle>

        {/*
          * `.search-bar { --search-control-height: 3.5rem; display: flex; gap: 1rem;
          * width: 100% }`: field, sort, type toggles, refresh (`controlRow`).
          */}
        <View style={styles.bar}>
          <TvTextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your library"
            defaultFocus
            fieldStyle={styles.field}
            boxStyle={styles.fieldBox}
            boxFocusedStyle={styles.fieldBoxFocused}
            inputStyle={styles.fieldInput}
          />
          <SortControl sorts={SEARCH_SORTS} value={sort} onChange={setSort} height={controlRow.height} />
          <CategoryToggles
            categories={TV_SEARCH_CATEGORIES}
            selected={categories}
            onChange={setCategories}
            height={controlRow.height}
          />
          <Focusable
            ring={false}
            onSelect={() => setRefreshToken((value) => value + 1)}
            style={styles.refresh}
            focusedStyle={styles.refreshFocused}
          >
            {({ focused }) => <RefreshIcon size={px(22)} colour={focused ? colour.heading : colour.textDim} />}
          </Focusable>
        </View>

        {error ? <ErrorMessage error={error} /> : null}

        {query.trim().length === 0 ? null : searching && results.length === 0 ? (
          <Loading />
        ) : !isSearchable(query) || categories.length === 0 || results.length === 0 ? (
          // `.search-empty`: one line for every way a query comes back empty.
          <Text style={styles.empty}>Nothing found. Try different search terms or filters.</Text>
        ) : (
          <View style={[styles.grid, indexed && styles.gridIndexed]}>
            {ordered.map((item) => (
              <MediaCard
                key={item.id}
                media={item}
                addressable
                squareInPosterHeight
                onSelect={() => onOpen(item)}
                onOpenLink={onOpen}
                onFocusChange={(focused) => focused && revealCard(item.id)}
              />
            ))}
          </View>
        )}
        </View>
        </FocusScrollContentContext.Provider>
      </ScrollView>
      {indexed && ordered.length > 0 ? (
        <AlphabetIndex availableKeys={alphabet.availableKeys} onSelect={jumpToKey} scrollOffset={scrollTop} />
      ) : null}
    </View>
  );
}

/** Settle before the node is asked. Asserted: the web client's figure, kept identical. */
const SETTLE_MS = 180;
/** How often, and how far apart, a reveal waits for a card not yet measured. */
const REVEAL_ATTEMPTS = 5;
const REVEAL_RETRY_MS = 60;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  page: {
    paddingTop: rem(1),
    paddingBottom: rem(4),
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: controlRow.height,
    gap: rem(1),
    paddingHorizontal: pageGutter,
    marginBottom: rem(1.4),
  },
  // `.search-input { flex: 1; min-width: 0 }`
  field: {
    flex: 1,
    minWidth: 0,
    marginBottom: 0,
  },
  /**
   * `.search-input { background: #19191c; border: 1px solid #3a3a40;
   * border-radius: .65rem; font-size: 1.15rem }`, with `focusFrame.border`.
   */
  fieldBox: {
    height: controlRow.height,
    justifyContent: 'center',
    borderRadius: controlRow.radius,
    backgroundColor: colour.inputBackground,
    borderWidth: focusFrame.border,
    borderColor: colour.inputBorder,
  },
  fieldBoxFocused: {
    borderColor: colour.focus,
  },
  fieldInput: {
    paddingVertical: 0,
    paddingHorizontal: rem(1.2),
    fontSize: rem(1.15),
    minWidth: 0,
  },
  // `.search-bar-refresh { width/height: var(--search-control-height); border-radius: .65rem }`
  refresh: {
    width: controlRow.height,
    height: controlRow.height,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: controlRow.radius,
    backgroundColor: colour.inputBackground,
    borderWidth: focusFrame.border,
    borderColor: colour.inputBorder,
  },
  refreshFocused: {
    borderColor: colour.focus,
  },
  // `.search-empty { place-items: center; color: var(--text-dim); font-size: 1.1rem }`
  empty: {
    marginTop: rem(4),
    textAlign: 'center',
    color: colour.textDim,
    fontSize: rem(1.1),
  },
  // `.media-grid { gap: 1.4rem 1rem }`, with `.search-results { row-gap: 1rem }`.
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // Less each card's focus frame. See `layout.rowGap`.
    rowGap: Math.max(rem(0.4), rem(1) - CARD_FRAME * 2),
    columnGap: layout.rowGap,
    paddingHorizontal: pageGutter,
    // Top-aligned, so a longer caption cannot push the other titles down.
    alignItems: 'flex-start',
  },
  // The strip is pinned over this edge when it is showing.
  gridIndexed: {
    paddingRight: pageGutter + alphabetStripWidth,
  },
});
