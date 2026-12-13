import { Manrope_300Light } from '@expo-google-fonts/manrope/300Light';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { useFonts } from '@expo-google-fonts/manrope/useFonts';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Text, useColorScheme, View } from 'react-native';
import type { User } from '@framely/shared';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createAiService } from './src/ai';
import { RECAP_DAYS, RECAP_MAX, recapDue, recapFor, recapFormat, recapProject, resizeRecap, layoutLink, applyCommands, captionDump, createEditor, dumpCommands, dumpName, duplicateProject, newCarousel, newProject, projectWithPhotos, type Editor, type Photo, type Project } from './src/core';
import type { Prefs } from './src/ui/prefs';
import { fetchDesign, knownVersion, loadDesigns, loadPreviews, markDeleted, syncDesigns } from './src/data/designs';
import { flushAiRuns, recordAiRun } from './src/data/aiRuns';
import { photoAnnotation } from './src/data/photos';
import { flushErrors, reportError } from './src/data/report';
import { noteTouch } from './src/ui/activity';
import { shownError } from './src/ui/aiError';
import { watchChanges } from './src/data/changes';
import { loadAccount, updateSettings, useAccount } from './src/data/account';
import { ApiError, asApiError } from './src/data/errors';
import { SignInScreen } from './src/ui/SignInScreen';
import { OfflineScreen } from './src/ui/OfflineScreen';
import { AccountSheet } from './src/ui/AccountSheet';
import { ErrorNotice } from './src/ui/ErrorNotice';
import { Onboarding } from './src/ui/Onboarding';
import * as SplashScreen from 'expo-splash-screen';
import { EditorScreen } from './src/ui/EditorScreen';
import { HomeScreen } from './src/ui/HomeScreen';
import { useInsets } from './src/ui/insets';
import { HomeV3 } from './src/ui/HomeV3';
import { UndoToast } from './src/ui/DesignActions';
import { ArrowUpRight } from './src/ui/icons';
import { onSharedLayout, openLayoutUrl, watchLinks } from './src/ui/incoming';
import { LayoutInviteSheet } from './src/ui/LayoutInviteSheet';
import { shareLayoutLink } from './src/ui/persist/shareLink';
import { scheduleRecapReminder, syncReminders } from './src/ui/persist/notify';
import { photosForDump } from './src/ui/persist/recent';
import { RecapCard } from './src/ui/RecapCard';
import { removeOldFiles } from './src/data/oldFiles';
import { startCrashReporting, withCrashReporting } from './src/data/crash';
import { aiProfile, loadContent, onContentPrepare, useContent, watchContent, type ContentState } from './src/data/content';
import { prepareTextFonts } from './src/ui/text';
import { themeFor, ThemeContext, VariantContext, type ThemeMode, type Variant } from './src/ui/theme';

// Crashes and uncaught errors go to Sentry when this build has a DSN (PRD 8).
startCrashReporting();

// A content release is used only once its text fonts are downloaded and registered.
onContentPrepare(prepareTextFonts);

// Keep the splash up until fonts and settings are loaded, so the first frame is the real screen.
void SplashScreen.preventAutoHideAsync().catch(() => {});

export default withCrashReporting(App);

function App() {
  const [fontsLoaded] = useFonts({ Manrope_300Light, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  // The theme follows the system until the person picks one with the toggle; that choice is kept.
  const system = useColorScheme();
  // Settings come from the server with the account (PRD 5.1, D-10).
  const account = useAccount();
  // Templates, packs, sizes and AI prompts come from the server's content release (PRD 7.4).
  const content = useContent();
  useEffect(() => { removeOldFiles(); void loadAccount(); void loadContent(); watchContent(); }, []);
  const [settingsError, setSettingsError] = useState<ApiError | null>(null);
  const settings = account.status === 'signedIn' ? account.settings : null;
  const prefs: Prefs | null = settings ? {
    theme: settings.theme, onboarded: settings.onboarded, recap: settings.recapEnabled,
    recapDone: settings.recapLastMonth ?? undefined, recapHidden: settings.recapHidden, recapId: settings.recapDesignId ?? undefined,
  } : null;
  const updatePrefs = (p: Partial<Prefs>) => {
    const patch = {
      ...(p.theme !== undefined && { theme: p.theme }),
      ...(p.onboarded !== undefined && { onboarded: p.onboarded }),
      ...(p.recap !== undefined && { recapEnabled: p.recap }),
      ...(p.recapDone !== undefined && { recapLastMonth: p.recapDone }),
      ...(p.recapHidden !== undefined && { recapHidden: p.recapHidden }),
      ...('recapId' in p && { recapDesignId: p.recapId ?? null }),
    };
    if (Object.keys(patch).length) updateSettings(patch).catch((e) => setSettingsError(asApiError(e)));
  };
  const mode: ThemeMode = prefs?.theme ?? (system === 'dark' ? 'dark' : 'light');
  const ready = fontsLoaded && account.status !== 'loading' && content.status !== 'loading';
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  // Local reminders (new trend packs, the monthly recap): planned on the phone once the intro is done.
  useEffect(() => { if (prefs?.onboarded) void syncReminders(prefs.recap); }, [prefs?.onboarded, prefs?.recap]);
  const [variant, setVariant] = useState<Variant>(readVariant);
  useEffect(() => {
    // The web preview switches versions through the URL hash (#v1, #v2, #v3).
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const on = () => setVariant(readVariant());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const theme = useMemo(() => ({ t: themeFor(variant, mode), toggle: () => updatePrefs({ theme: mode === 'light' ? 'dark' : 'light' }) }), [mode, variant]); // eslint-disable-line react-hooks/exhaustive-deps
  const variantValue = useMemo(() => ({ variant, setVariant }), [variant]);
  return (
    <SafeAreaProvider>
      <VariantContext.Provider value={variantValue}>
      <ThemeContext.Provider value={theme}>
        {/* Every touch is noted, so photo reading waits until the person is idle (PRD 5.7). */}
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.t.bg }} onTouchStart={noteTouch}>
          <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
          {ready && <Gate account={account} content={content} variant={variant} prefs={prefs} updatePrefs={updatePrefs} />}
          {settingsError && <SettingsErrorCard error={settingsError} onClose={() => setSettingsError(null)} />}
        </GestureHandlerRootView>
      </ThemeContext.Provider>
      </VariantContext.Provider>
    </SafeAreaProvider>
  );
}

/**
 * Nothing of the app shows until the content release and the account are loaded: the content error or
 * "Update Framely" (PRD 7.4), sign-in (D-1), offline (D-2), then the intro and Home.
 */
function Gate({ account, content, variant, prefs, updatePrefs }: { account: ReturnType<typeof useAccount>; content: ContentState; variant: Variant; prefs: Prefs | null; updatePrefs: (p: Partial<Prefs>) => void }) {
  const insets = useInsets();
  if (content.status === 'error') return <OfflineScreen error={content.error} onRetry={() => void loadContent()} insets={insets} />;
  if (account.status === 'signedOut') return <SignInScreen reason={account.reason} insets={insets} />;
  if (account.status === 'unreachable') return <OfflineScreen error={account.error} onRetry={() => void loadAccount()} insets={insets} />;
  if (account.status !== 'signedIn' || !prefs || content.status !== 'ready') return null;
  if (variant === 'v3' && !prefs.onboarded) return <OnboardingGate onDone={() => updatePrefs({ onboarded: true })} />;
  return <Screens key={variant} variant={variant} prefs={prefs} updatePrefs={updatePrefs} user={account.user} />;
}

/** A change the server didn't save (a setting goes back on screen; a design changed elsewhere offers Reload). */
function SettingsErrorCard({ error, onClose, onReload }: { error: ApiError; onClose: () => void; onReload?: () => void }) {
  const insets = useInsets();
  const t = themeFor('v3', 'dark');
  return (
    <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 96, borderRadius: 20, padding: 16, backgroundColor: t.card }}>
      <ErrorNotice error={error} compact onDark onRetry={onReload} />
      <Text onPress={onClose} accessibilityRole="button" style={{ color: '#FFFFFF', fontFamily: 'Manrope_700Bold', fontSize: 14, alignSelf: 'flex-end' }}>Close</Text>
    </View>
  );
}

function OnboardingGate({ onDone }: { onDone: () => void }) {
  const insets = useInsets();
  return <Onboarding onDone={onDone} insets={insets} />;
}

function readVariant(): Variant {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const h = window.location.hash.replace('#', '');
    if (h === 'v1' || h === 'v2' || h === 'v3') return h;
  }
  return 'v3';
}

function Screens({ variant, prefs, updatePrefs, user }: { variant: Variant; prefs: Prefs; updatePrefs: (p: Partial<Prefs>) => void; user: User }) {
  const [accountOpen, setAccountOpen] = useState(false);
  const insets = useInsets();
  const ai = useMemo(() => createAiService(aiProfile, recordAiRun), []);
  // Free the model's memory (about 2 GB) when the app goes to the background or iOS warns about memory,
  // and send the AI run records and error reports that are waiting.
  useEffect(() => {
    const subs = [
      AppState.addEventListener('change', (s) => { if (s === 'background') { void ai.dispose(); void flushAiRuns(); void flushErrors(); } }),
      AppState.addEventListener('memoryWarning', () => void ai.dispose()),
    ];
    return () => subs.forEach((x) => x?.remove());
  }, [ai]);
  const [designs, setDesigns] = useState<Project[] | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);

  // The account's designs come from the server (PRD 7.2); nothing is read from or saved on the phone.
  const [designsError, setDesignsError] = useState<ApiError | null>(null);
  const [syncError, setSyncError] = useState<ApiError | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const designsNow = useRef<Project[] | null>(null);
  useEffect(() => { editorRef.current = editor; designsNow.current = designs; });
  const fetchAll = () => loadDesigns(setSyncError).then((ds) => { setDesigns(ds); setDesignsError(null); }, (e) => setDesignsError(asApiError(e)));
  const reload = () => {
    setSyncError(null);
    setEditor(null);
    setDesigns(null);
    void fetchAll();
  };
  useEffect(() => { void fetchAll(); }, []);

  // Every change is sent to the server shortly after it is made.
  useEffect(() => {
    if (!designs) return;
    const id = setTimeout(() => void syncDesigns(designs, setSyncError), 400);
    return () => clearTimeout(id);
  }, [designs]);

  // Changes made on the account's other devices arrive here while the app is open.
  useEffect(() => watchChanges((c) => {
    const openId = editorRef.current?.project.id;
    if (c.type === 'design.saved' && (c.version ?? 0) > knownVersion(c.id) && c.id !== openId) {
      // A design open here is left alone: its next save finds the newer version and says so.
      fetchDesign(c.id, setSyncError).then((p) => setDesigns((ds) => (ds ? [p, ...ds.filter((d) => d.id !== p.id)] : ds)), (e) => setSyncError(asApiError(e)));
    } else if (c.type === 'design.deleted') {
      markDeleted(c.id);
      if (c.id === openId) { setEditor(null); setSyncError(ApiError.local('DESIGN_NOT_FOUND')); }
      setDesigns((ds) => (ds ? ds.filter((d) => d.id !== c.id) : ds));
    } else if (c.type === 'photo.ready') {
      const waiting = (designsNow.current ?? []).filter((d) => d.frames.some((f) => f.photo?.id === c.id && !f.photo.uri && !f.photo.thumbUri));
      for (const d of waiting) fetchDesign(d.id, setSyncError).then((p) => setDesigns((ds) => (ds ? ds.map((x) => (x.id === p.id ? p : x)) : ds)), (e) => setSyncError(asApiError(e)));
      // The open design gets the preview of a photo that just became ready.
      const ed = editorRef.current;
      if (ed?.project.frames.some((f) => f.photo?.id === c.id && !f.photo.uri)) void loadPreviews(ed.project, setSyncError).then((uris) => { if (Object.keys(uris).length) ed.setPhotoUris(uris); });
    } else if (c.type === 'photo.annotated') {
      // Another device read this photo: every design here that shows it gets the reading, and this phone won't read it again.
      photoAnnotation(c.id).then((info) => {
        if (!info) return;
        const withInfo = (p: Project): Project => ({ ...p, frames: p.frames.map((f) => (f.photo?.id === c.id ? { ...f, photo: { ...f.photo, ...info } } : f)) });
        setDesigns((ds) => (ds ? ds.map((d) => (d.frames.some((f) => f.photo?.id === c.id) ? withInfo(d) : d)) : ds));
        const ed = editorRef.current;
        const uri = ed?.project.frames.find((f) => f.photo?.id === c.id)?.photo?.uri;
        if (ed && uri) ed.annotatePhoto(uri, info);
      }, (e) => setSyncError(asApiError(e)));
    }
  }), []);
  // While a design is open, every edit is written back to the list (and so saved).
  useEffect(() => {
    if (!editor) return;
    let last = editor.project;
    const off = editor.subscribe(() => {
      const p = editor.project;
      if (p === last) return;
      last = p;
      setDesigns((ds) => (ds ? ds.map((d) => (d.id === p.id ? p : d)) : ds));
    });
    return () => { off(); };
  }, [editor]);

  const open = (p: Project) => {
    setDesigns((ds) => [p, ...(ds ?? []).filter((d) => d.id !== p.id)]);
    const ed = createEditor(p);
    setEditor(ed);
    // Home holds small sizes only; the editor gets each photo's preview as it arrives.
    void loadPreviews(p, setSyncError).then((uris) => { if (Object.keys(uris).length) ed.setPhotoUris(uris); });
    return ed;
  };
  // Photo dump from Home: a new design with the prints and title, then a caption in the background.
  const dump = (photos: Photo[], title: string) => {
    const p = newProject(1080, 1350, dumpName(title));
    void captionDump(open(applyCommands(p, dumpCommands(p, photos, title))), ai, title).catch((e) => setSyncError(shownError(e)));
  };
  const back = () => { setEditor(null); setAutoMagic(false); };
  // "Make it for me" from the home screen: a new design with the photos, then the assistant arranges it.
  const [autoMagic, setAutoMagic] = useState(false);
  const magic = (photos: Photo[]) => {
    open(projectWithPhotos(photos, 1080, 1350, `Design ${(designs?.length ?? 0) + 1}`));
    setAutoMagic(true);
  };

  // Delete with a few seconds to undo, instead of an "are you sure?" dialog.
  const [deleted, setDeleted] = useState<{ design: Project; index: number } | null>(null);
  useEffect(() => {
    if (!deleted) return;
    const id = setTimeout(() => setDeleted(null), 6000);
    return () => clearTimeout(id);
  }, [deleted]);
  const remove = (id: string) => {
    const index = (designs ?? []).findIndex((d) => d.id === id);
    if (index < 0 || !designs) return;
    setDeleted({ design: designs[index], index });
    setDesigns((ds) => (ds ?? []).filter((d) => d.id !== id));
  };
  const restore = () => {
    if (!deleted) return;
    setDesigns((ds) => {
      const next = [...(ds ?? [])];
      next.splice(Math.min(deleted.index, next.length), 0, deleted.design);
      return next;
    });
    setDeleted(null);
  };
  const rename = (id: string, name: string) => setDesigns((ds) => (ds ?? []).map((d) => (d.id === id ? { ...d, name } : d)));
  const duplicate = (id: string) =>
    setDesigns((ds) => {
      const list = ds ?? [];
      const i = list.findIndex((d) => d.id === id);
      if (i < 0) return list;
      const copy = duplicateProject(list[i], list.map((d) => d.name));
      return [...list.slice(0, i + 1), copy, ...list.slice(i + 1)];
    });

  // Share layout: the link carries the layout; a link that arrives opens the invite sheet.
  const [incoming, setIncoming] = useState<Project | null>(null);
  useEffect(() => {
    const off = onSharedLayout(setIncoming);
    const stop = watchLinks();
    return () => { off(); stop(); };
  }, []);
  const [linkNote, setLinkNote] = useState<{ text: string; url: string } | null>(null);
  useEffect(() => {
    if (!linkNote) return;
    const id = setTimeout(() => setLinkNote(null), 7000);
    return () => clearTimeout(id);
  }, [linkNote]);
  const shareLayout = async (id: string) => {
    const d = designs?.find((x) => x.id === id);
    if (!d) return;
    // In the preview the link is copied; the toast's Open acts out a friend tapping it.
    if ((await shareLayoutLink(d)) === 'copied') setLinkNote({ text: 'Layout link copied', url: layoutLink(d) });
  };

  // Monthly recap: once per month, early in the month, last month's photos become a story.
  useEffect(() => {
    if (!designs || !prefs.recap || !recapDue(new Date(), prefs.recapDone)) return;
    const r = recapFor();
    updatePrefs({ recapDone: r.key, recapHidden: false });
    void photosForDump(r.from, r.to, RECAP_MAX).then((photos) => {
      if (photos.length < 2) return;
      const p = recapProject(photos, r.title, 'story', r.name);
      setDesigns((ds) => [p, ...(ds ?? [])]);
      updatePrefs({ recapId: p.id });
      const ed = createEditor(p);
      void captionDump(ed, ai, r.title).then(() => {
        const post = ed.project.post;
        if (post) setDesigns((ds) => (ds ?? []).map((d) => (d.id === p.id ? { ...d, post } : d)));
      }, (e) => reportError(e, 'recap-caption'));
    }).catch((e) => reportError(e, 'recap'));
  }, [designs === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const recapDesign = designs?.find((d) => d.id === prefs.recapId);
  const recapCard = recapDesign && prefs.recapDone === recapFor().key && !prefs.recapHidden && new Date().getDate() <= RECAP_DAYS ? (
    <RecapCard project={recapDesign} month={recapFor().month} reminder={prefs.recap}
      onOpen={() => open(recapDesign)}
      onFormat={(f) => setDesigns((ds) => (ds ?? []).map((d) => (d.id === recapDesign.id && recapFormat(d) !== f ? resizeRecap(d, f) : d)))}
      onReminder={(on) => { updatePrefs({ recap: on }); void scheduleRecapReminder(on); }}
      onDismiss={() => updatePrefs({ recapHidden: true })} />
  ) : null;

  if (designsError) return <OfflineScreen error={designsError} onRetry={reload} insets={insets} />;
  if (!designs) return <View style={{ flex: 1 }} />;

  return (
    <View style={{ flex: 1 }}>
      {editor ? (
        <EditorScreen editor={editor} ai={ai} onBack={back} insets={insets} autoMagic={autoMagic} onAutoMagicDone={() => setAutoMagic(false)} />
      ) : (
        (() => {
          const props = {
            designs,
            insets,
            onOpen: (id: string) => { const d = designs.find((x) => x.id === id); if (d) open(d); },
            onCreate: (s: { width: number; height: number }) => open(newProject(s.width, s.height, `Design ${designs.length + 1}`)),
          };
          return variant === 'v3' ? <HomeV3 {...props} onCreateFrom={open} onMagic={magic} onDump={dump} onCarousel={(n, shape) => open(newCarousel(n, shape, `Carousel ${designs.length + 1}`))} onRename={rename} onDuplicate={duplicate} onDelete={remove} onShareLayout={shareLayout} recap={recapCard} onAccount={() => setAccountOpen(true)} /> : <HomeScreen {...props} photoHeader={variant === 'v2'} />;
        })()
      )}
      {!editor && <UndoToast text={deleted ? `Deleted “${deleted.design.name}”` : null} onUndo={restore} bottom={insets.bottom + 100} />}
      {!editor && !deleted && (
        <UndoToast text={linkNote?.text ?? null} actionText="Open" Icon={ArrowUpRight} undoLabel="Open the link as a friend would"
          onUndo={() => { if (linkNote) openLayoutUrl(linkNote.url); setLinkNote(null); }} bottom={insets.bottom + 100} />
      )}
      {syncError && <SettingsErrorCard error={syncError} onClose={() => setSyncError(null)} onReload={syncError.action === 'reload' ? reload : undefined} />}
      <AccountSheet open={accountOpen} user={user} onClose={() => setAccountOpen(false)} bottomInset={insets.bottom} />
      <LayoutInviteSheet layout={incoming} onClose={() => setIncoming(null)} bottomInset={insets.bottom}
        onUse={(p) => { setIncoming(null); setEditor(null); open({ ...p, name: `Shared layout ${designs.length + 1}` }); }} />
    </View>
  );
}
