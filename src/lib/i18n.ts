/**
 * App-wide UI localization for Selah:
 *   - en: English
 *   - fi: Suomi (Finnish)
 *   - tl: Tagalog (Filipino)
 *
 * NOTE: App interface language is intentionally separate from the user's
 * chosen Bible language & translation.
 */

export type AppLanguage = "en" | "fi" | "tl";

export type PrayerCategoryKey =
  | "Anxiety"
  | "Family"
  | "Faith"
  | "Healing"
  | "Provision"
  | "Direction";

export const APP_LANGUAGE_OPTIONS: Array<{
  code: AppLanguage;
  nativeLabel: string;
  englishLabel: string;
  shortLabel: string;
}> = [
  {
    code: "en",
    nativeLabel: "English",
    englishLabel: "English",
    shortLabel: "EN",
  },
  {
    code: "fi",
    nativeLabel: "Suomi",
    englishLabel: "Finnish",
    shortLabel: "FI",
  },
  {
    code: "tl",
    nativeLabel: "Tagalog",
    englishLabel: "Filipino",
    shortLabel: "TL",
  },
];

export type Dictionary = {
  categories: Record<PrayerCategoryKey, string>;
  nav: {
    home: string;
    homeShort: string;
    homeDesc: string;
    truth: string;
    truthShort: string;
    truthDesc: string;
    bible: string;
    bibleShort: string;
    bibleDesc: string;
    saved: string;
    savedShort: string;
    savedDesc: string;
    prayerMap: string;
    prayerMapShort: string;
    prayerMapDesc: string;
    prayerBoard: string;
    prayerBoardShort: string;
    prayerBoardDesc: string;
    settings: string;
    settingsShort: string;
    settingsDesc: string;
    profile: string;
    profileShort: string;
    profileDesc: string;
    spaces: string;
    more: string;
    menu: string;
    signIn: string;
    signInOrCreate: string;
    signOut: string;
    hello: string;
    navigateSelah: string;
    overview: string;
    guidelines: string;
    help: string;
    privacy: string;
    appLanguage: string;
    back: string;
  };
  truth: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    placeholder: string;
    composerHint: string;
    findTruth: string;
    searching: string;
    saved: string;
    bibleVersion: string;
    loadingVersions: string;
    retryVersions: string;
    orTapFeeling: string;
    emotions: readonly [string, string, string, string, string, string];
    exampleTopics: readonly string[];
    exploreTitle: string;
    exploreSub: string;
    newSearch: string;
    backToTruth: string;
    passageOne: string;
    passageMany: string;
    topicOverview: string;
    relatedThemes: string;
    savedVerses: string;
    savedVersesSub: string;
    noSavedTitle: string;
    noSavedYet: string;
    readChapter: string;
    readWholeTruth: string;
    copy: string;
    copied: string;
    bookmark: string;
    bookmarked: string;
    goDeeper: string;
    opening: string;
    exploreRelated: string;
    relatedScriptureIn: string;
    searchingRelated: string;
    noRelatedFound: string;
    chapterShort: string;
    corePassage: string;
    passageNote: string;
    aiRelevanceNote: string;
    directMatch: string;
    studyAid: string;
    loadingSearching: string;
    loadingStages: readonly [string, string, string];
    showing: string;
    of: string;
    verifiedPassagesIn: string;
    groupBySubtopic: string;
    groupedBySubtopic: string;
    allSubtopics: string;
    prev: string;
    next: string;
    page: string;
    continueStudying: string;
    noPassagesTitle: string;
    startOver: string;
    tryAgain: string;
    freeSearchesLeft: string;
    usedAllFreeSearches: string;
    freeSearchesNote: string;
    tourHint: string;
    fullChapter: string;
    tapVerseToCopy: string;
    versionLabel: string;
    chapterAbbr: string;
    loadingChapter: string;
    openInBibleReader: string;
  };
  saved: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    backToSaved: string;
    findTruthCta: string;
    emptyTitle: string;
    emptyBody: string;
    deviceNote: string;
    toastSaved: string;
    toastView: string;
  };
  bible: {
    eyebrow: string;
    heading: string;
    readingIn: string;
    tapVersionHint: string;
    findBookPlaceholder: string;
    searchTopicPrefix: string;
    searchInTruth: string;
    oldTestament: string;
    newTestament: string;
    noBookMatch: string;
    previous: string;
    next: string;
    highlight: string;
    clear: string;
    copy: string;
    copied: string;
    highlightsOne: string;
    highlightsMany: string;
    openingChapter: string;
    chapterError: string;
    tryAgain: string;
    switchToDefault: string;
    chapterUnavailable: string;
    chaptersCount: string;
    chooseChapter: string;
  };
  versionSheet: {
    title: string;
    subtitle: string;
    stepLanguage: string;
    stepTranslation: string;
    searchPlaceholder: string;
    noMatchPrefix: string;
    noMatchHint: string;
    versionsIn: string;
    searchResults: string;
  };
  prayerBoard: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    sharePrayer: string;
    searchPlaceholder: string;
    topic: string;
    allTopics: string;
    reset: string;
    refresh: string;
    loadingBoard: string;
    loadError: string;
    tabs: {
      all: string;
      open: string;
      answered: string;
      mine: string;
      prayed: string;
    };
    praying: string;
    pray: string;
    commit: string;
    committed: string;
    encourage: string;
    connect: string;
    sent: string;
    openToConnecting: string;
    requestSent: string;
    savedForDays: string;
    dailyReminderShort: string;
    yourPrayer: string;
    anonymous: string;
    prayingCount: string;
    markAnswered: string;
    answeredBadge: string;
    responses: string;
    edit: string;
    confirm: string;
    remove: string;
    showMore: string;
    showAll: string;
    pinPrayer: string;
    pinning: string;
    pinModalTitle: string;
    pinModalSub: string;
    pinPlaceholder: string;
    topicOptional: string;
    postAnonymously: string;
    postAnonymouslySub: string;
    openToConnectingSub: string;
    responsesSheetTitle: string;
    emptyCommittedTitle: string;
    emptyCommittedSub: string;
    emptyMineTitle: string;
    emptyMineSub: string;
    emptyFilteredTitle: string;
    emptyFilteredSub: string;
    emptyAllTitle: string;
    emptyAllSub: string;
  };
  prayerMap: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    sharePrayer: string;
    tapToPin: string;
    chooseRegion: string;
    search: string;
    change: string;
    activeRegions: string;
    focusedRegion: string;
    prayFrom: string;
    showAll: string;
    viewAllRegions: string;
    prayersAroundWorld: string;
    prayersLabel: string;
    prayerLabel: string;
    gatheringPrayers: string;
    loadError: string;
    noPrayersYet: string;
    noPrayersRegionHint: string;
    noPrayersGlobalHint: string;
    shareFrom: string;
    prayersAndNotes: string;
    editPrayer: string;
    sendEncouragement: string;
    commitToPray: string;
    requestToConnect: string;
    report: string;
    guidelinesNote: string;
    shareSheetSub: string;
    sharePlaceholder: string;
    locationOptional: string;
    locationPrivacy: string;
    clear: string;
    tapOnMap: string;
    useMyLocation: string;
    locating: string;
    searchRegion: string;
    shareAnonymously: string;
    sharing: string;
    shareBtn: string;
  };
  prayerSheets: {
    encourageEyebrow: string;
    encourageTitle: string;
    encourageDesc: string;
    encouragePresets: readonly [string, string, string, string];
    orReact: string;
    quickReactions: readonly [
      { emoji: string; label: string },
      { emoji: string; label: string },
      { emoji: string; label: string },
      { emoji: string; label: string },
    ];
    encouragePlaceholder: string;
    sendNote: string;
    commitEyebrow: string;
    commitTitle: string;
    commitDesc: string;
    dailyReminderOn: string;
    dailyReminderOff: string;
    tapToTurnOff: string;
    tapToTurnOn: string;
    removeFromList: string;
    saving: string;
    updateBtn: string;
    commitBtn: string;
    daySuffix: string;
    connectEyebrow: string;
    connectTitle: string;
    connectDesc: string;
    connectBullet1: string;
    connectBullet2: string;
    sendingRequest: string;
    sendConnectRequest: string;
    stayAnonymous: string;
    editTitle: string;
    saveChanges: string;
    checkingResponses: string;
    prayersReceived: string;
    noResponsesYet: string;
    lastPrayed: string;
    waitingApproval: string;
    fellowBeliever: string;
    approve: string;
    decline: string;
    approvedEncouragements: string;
    fromPrefix: string;
    connectionRequests: string;
    bothSidesOptIn: string;
    wouldLikeToConnect: string;
    accept: string;
    connected: string;
    optedInConnect: string;
  };
  locationPicker: {
    eyebrow: string;
    title: string;
    subtitle: string;
    dropOnMap: string;
    tapAnyCountry: string;
    approximateRegion: string;
    searchPlaceholder: string;
    quickPick: string;
    matchOne: string;
    matchMany: string;
    keepPrivate: string;
    noMatchTitle: string;
    noMatchSub: string;
    active: string;
    searchAllHint: string;
    shareWithoutLocation: string;
  };
  profile: {
    eyebrow: string;
    heading: string;
    yourName: string;
    addYourName: string;
    saving: string;
    appLanguageSection: string;
    appLanguageHint: string;
    notifications: string;
    notifCommitTitle: string;
    notifCommitSub: string;
    notifEncourageTitle: string;
    notifEncourageSub: string;
    notifFooter: string;
    myJourney: string;
    prayersRequested: string;
    markedAnswered: string;
    iPrayedFor: string;
    support: string;
    installApp: string;
    submitFeedback: string;
    feedbackBug: string;
    feedbackFeature: string;
    feedbackContent: string;
    feedbackOther: string;
    helpFaq: string;
    privacyTerms: string;
    communityGuidelines: string;
    aboutSelah: string;
    aboutToast: string;
    signOut: string;
    deleteAccount: string;
    deleteConfirm: string;
    cancel: string;
    yesDelete: string;
    send: string;
    sending: string;
    feedbackPlaceholder: string;
  };
  home: {
    eyebrow: string;
    greetingNamed: string;
    greetingDefault: string;
    whereToGo: string;
    quickLaunchLabel: string;
    myJourney: string;
    statSavedScripture: string;
    statActiveCommitments: string;
    statConnections: string;
    tabSavedScripture: string;
    tabMyPrayerList: string;
    tabConnections: string;
    openSavedPage: string;
    activeCommitmentsHeading: string;
    myPostedPrayersHeading: string;
    incomingHeading: string;
    matchedHeading: string;
    sentHeading: string;
    connectionsPrivacyNote: string;
  };
  settings: {
    eyebrow: string;
    heading: string;
    subtitle: string;
  };
};

export function translateCategory(t: Dictionary, category?: string | null): string {
  if (!category) return "";
  const hit = t.categories[category as PrayerCategoryKey];
  return hit ?? category;
}

export const TRANSLATIONS: Record<AppLanguage, Dictionary> = {
  en: {
    categories: {
      Anxiety: "Anxiety",
      Family: "Family",
      Faith: "Faith",
      Healing: "Healing",
      Provision: "Provision",
      Direction: "Direction",
    },
    nav: {
      home: "Home",
      homeShort: "Home",
      homeDesc: "Your journey, saved verses & prayer list",
      truth: "Truth",
      truthShort: "Truth",
      truthDesc: "Scripture for what you're going through",
      bible: "Bible",
      bibleShort: "Bible",
      bibleDesc: "Read all 66 books & highlight verses",
      saved: "Saved",
      savedShort: "Saved",
      savedDesc: "Scripture passages you've bookmarked",
      prayerMap: "Prayer Map",
      prayerMapShort: "Map",
      prayerMapDesc: "Pray with believers around the world",
      prayerBoard: "Prayer Board",
      prayerBoardShort: "Prayers",
      prayerBoardDesc: "Pray, encourage & commit to requests",
      settings: "Settings",
      settingsShort: "Settings",
      settingsDesc: "Account, language & notifications",
      profile: "Profile",
      profileShort: "Profile",
      profileDesc: "Account, stats & preferences",
      spaces: "Spaces",
      more: "More",
      menu: "Menu",
      signIn: "Sign in",
      signInOrCreate: "Sign in or create account",
      signOut: "Sign out",
      hello: "Hello,",
      navigateSelah: "Navigate Selah Guided Way",
      overview: "Selah Guided Way Overview",
      guidelines: "Community Guidelines",
      help: "Help & FAQ",
      privacy: "Privacy & Terms",
      appLanguage: "App language",
      back: "Back",
    },
    truth: {
      eyebrow: "The Truth Layer",
      heading: "What are you going through?",
      subtitle:
        "Share what's on your heart, tap a feeling, or ask a question in your own words — and meet Scripture that speaks right to where you are.",
      placeholder: "Share what's on your heart, or ask a question…",
      composerHint: "Full sentences, emotions, and personal questions welcome",
      findTruth: "Find Truth",
      searching: "Searching…",
      saved: "Saved",
      bibleVersion: "Bible",
      loadingVersions: "Loading versions…",
      retryVersions: "Retry versions",
      orTapFeeling: "Or tap a feeling",
      emotions: ["Anxiety", "Fear", "Grief", "Anger", "Lust", "Confusion"],
      exampleTopics: [
        "Grief",
        "Losing someone you love",
        "Feeling abandoned",
        "Fear of the future",
        "Anxiety and overthinking",
        "Forgiving someone who hurt you",
        "Feeling spiritually disconnected",
        "Loneliness",
        "Finding purpose",
        "Hope during difficult times",
        "Learning to trust God",
        "Feeling unworthy of love",
      ],
      exploreTitle: "Explore common questions",
      exploreSub: "Tap any topic to open verified Scripture passages.",
      newSearch: "New search",
      backToTruth: "Back to Truth",
      passageOne: "passage",
      passageMany: "passages",
      topicOverview: "Topic overview",
      relatedThemes: "Related themes:",
      savedVerses: "Bookmarked Scripture",
      savedVersesSub: "Your saved Scripture passages from Truth.",
      noSavedTitle: "No saved passages yet",
      noSavedYet: "Use the Bookmark button on any verse to keep passages close at hand.",
      readChapter: "Read the whole truth",
      readWholeTruth: "Read the whole truth",
      copy: "Copy",
      copied: "Copied",
      bookmark: "Bookmark",
      bookmarked: "Bookmarked",
      goDeeper: "Go deeper",
      opening: "Opening…",
      exploreRelated: "Explore related",
      relatedScriptureIn: "Related Scripture in",
      searchingRelated: "Searching related passages…",
      noRelatedFound: "No additional matching verses found for these themes.",
      chapterShort: "Chapter",
      corePassage: "Core passage",
      passageNote: "Passage note",
      aiRelevanceNote: "AI relevance note",
      directMatch: "Direct Scripture match",
      studyAid: "Study aid · not definitive interpretation",
      loadingSearching: "Searching Scripture for",
      loadingStages: [
        "Understanding what you shared and identifying biblical themes…",
        "Gathering Scripture passages…",
        "Organizing relevant passages and study notes…",
      ],
      showing: "Showing",
      of: "of",
      verifiedPassagesIn: "verified passages in",
      groupBySubtopic: "Group by subtopic",
      groupedBySubtopic: "Grouped by subtopic",
      allSubtopics: "All subtopics",
      prev: "Prev",
      next: "Next",
      page: "Page",
      continueStudying: "Continue studying",
      noPassagesTitle: "No verified passages matched this query",
      startOver: "Start over",
      tryAgain: "Try again",
      freeSearchesLeft: "free searches left",
      usedAllFreeSearches: "You've used all free searches",
      freeSearchesNote:
        "One new search counts as one use. Switching Bible versions, reading full chapters, and bookmarking are always free.",
      tourHint: "Type what's on your heart, or tap a feeling below.",
      fullChapter: "Full Chapter",
      tapVerseToCopy: "Tap any verse to copy it with its reference.",
      versionLabel: "Version",
      chapterAbbr: "Ch.",
      loadingChapter: "Loading",
      openInBibleReader: "Open in Bible Reader",
    },
    saved: {
      eyebrow: "Bookmarked Scripture",
      heading: "Saved",
      subtitle: "Scripture passages you've bookmarked to return to.",
      backToSaved: "Back to Saved",
      findTruthCta: "Find truth",
      emptyTitle: "Passages you bookmark will stay here for quiet days.",
      emptyBody: "Tap the bookmark icon on any verse in Truth to keep it close.",
      deviceNote: "Your saved Scripture passages from Truth",
      toastSaved: "Saved to bookmarks",
      toastView: "View",
    },
    bible: {
      eyebrow: "Bible",
      heading: "Read the whole truth.",
      readingIn: "Reading in",
      tapVersionHint: "Tap the selector above to switch language or Bible translation.",
      findBookPlaceholder: "Find a book…",
      searchTopicPrefix: "Searching by topic, emotion, or question instead of a book?",
      searchInTruth: "Search in Truth →",
      oldTestament: "Old Testament",
      newTestament: "New Testament",
      noBookMatch: "No book matches that name.",
      previous: "Previous",
      next: "Next",
      highlight: "Highlight",
      clear: "Clear",
      copy: "Copy",
      copied: "Copied.",
      highlightsOne: "highlight",
      highlightsMany: "highlights",
      openingChapter: "Opening",
      chapterError: "We couldn't load this chapter right now.",
      tryAgain: "Try again",
      switchToDefault: "Switch to WEB",
      chapterUnavailable: "This chapter isn't available in this translation yet.",
      chaptersCount: "chapters",
      chooseChapter: "Choose a chapter",
    },
    versionSheet: {
      title: "Bible & Translation",
      subtitle: "Choose a language, then select a verified Bible translation.",
      stepLanguage: "1. Language",
      stepTranslation: "2. Translation",
      searchPlaceholder: "Search language or Bible version…",
      noMatchPrefix: "No Bible version matched",
      noMatchHint: "Try English, Suomi, Tagalog, Swedish, German, Spanish, WEB, BSB, KJV, or NET.",
      versionsIn: "translations",
      searchResults: "Matching translations",
    },
    prayerBoard: {
      eyebrow: "Community Prayer",
      heading: "Prayer Board",
      subtitle: "Lift others up, commit to pray, or share what's on your heart.",
      sharePrayer: "Share a prayer",
      searchPlaceholder: "Search prayers or places…",
      topic: "Topic",
      allTopics: "All topics",
      reset: "Reset",
      refresh: "Refresh",
      loadingBoard: "Gathering prayers from the board…",
      loadError: "Couldn't load the prayer board right now.",
      tabs: {
        all: "All",
        open: "Open",
        answered: "Answered",
        mine: "Mine",
        prayed: "Saved",
      },
      praying: "Praying",
      pray: "Pray",
      commit: "Commit",
      committed: "Committed",
      encourage: "Encourage",
      connect: "Connect",
      sent: "Sent",
      openToConnecting: "Open to connecting",
      requestSent: "Request sent",
      savedForDays: "Saved for",
      dailyReminderShort: "daily reminder",
      yourPrayer: "Your prayer",
      anonymous: "Anonymous",
      prayingCount: "praying",
      markAnswered: "Mark answered",
      answeredBadge: "Answered",
      responses: "Responses",
      edit: "Edit",
      confirm: "Confirm",
      remove: "Remove",
      showMore: "Show more prayers",
      showAll: "Show all prayers",
      pinPrayer: "Pin prayer",
      pinning: "Pinning…",
      pinModalTitle: "Pin a prayer to the board",
      pinModalSub: "Share what you'd like others to lift up with you.",
      pinPlaceholder: "Write a prayer request…",
      topicOptional: "Topic (optional)",
      postAnonymously: "Post anonymously",
      postAnonymouslySub: "Keep your name private on the board.",
      openToConnectingSub: "Allow others to send a mutual opt-in connection request.",
      responsesSheetTitle: "Prayers & responses",
      emptyCommittedTitle: "Your saved prayer list is empty",
      emptyCommittedSub: "Tap Commit on any prayer to keep it here for 1, 3, or 7 days.",
      emptyMineTitle: "You haven't pinned a prayer yet",
      emptyMineSub:
        "Pin a request to invite others to pray alongside you and send quiet encouragement.",
      emptyFilteredTitle: "No prayers match your filters",
      emptyFilteredSub: "Try clearing your search or switching topics to see more requests.",
      emptyAllTitle: "The board is quiet for now",
      emptyAllSub: "Be the first to pin a prayer request for the community to lift up.",
    },
    prayerMap: {
      eyebrow: "Global Prayer",
      heading: "Prayer Map",
      subtitle: "Tap a country to read and pray with believers around the world.",
      sharePrayer: "Share a prayer",
      tapToPin: "Drop a pin",
      chooseRegion: "Choose a region",
      search: "Search",
      change: "Change",
      activeRegions: "Active regions",
      focusedRegion: "Focused region",
      prayFrom: "Pray from",
      showAll: "Show all",
      viewAllRegions: "View all regions",
      prayersAroundWorld: "Prayers around the world",
      prayersLabel: "prayers",
      prayerLabel: "prayer",
      gatheringPrayers: "Gathering prayers…",
      loadError: "Couldn't load prayer requests right now.",
      noPrayersYet: "No prayers shared here yet.",
      noPrayersRegionHint:
        "Be the first to lift up a prayer from this region so others around the world can stand with you.",
      noPrayersGlobalHint:
        "Share what's on your heart — with a general region or completely private.",
      shareFrom: "Share from",
      prayersAndNotes: "Prayers & notes",
      editPrayer: "Edit prayer",
      sendEncouragement: "Send encouragement",
      commitToPray: "Commit to pray",
      requestToConnect: "Request to connect",
      report: "Report",
      guidelinesNote:
        "Selah Guided Way is a support space — not a platform for doctrine, debate, or recruitment. Be kind. Be honest.",
      shareSheetSub:
        "Write what's on your heart so believers around the world can pray with you.",
      sharePlaceholder: "What can we pray for?",
      locationOptional: "Location (optional)",
      locationPrivacy: "Only your general region is shown on the map.",
      clear: "Clear",
      tapOnMap: "Tap on map",
      useMyLocation: "Use my location",
      locating: "Locating…",
      searchRegion: "Search region",
      shareAnonymously: "Share anonymously",
      sharing: "Sharing…",
      shareBtn: "Share prayer",
    },
    prayerSheets: {
      encourageEyebrow: "Send encouragement",
      encourageTitle: "Leave a quiet word of support",
      encourageDesc:
        "A short note goes to the poster once approved. It stays one-way — no private conversation opens.",
      encouragePresets: [
        "Praying for you today. 🙏",
        "You are not alone in this. 💛",
        "Holding you up in hope. ✨",
        "God hears you. 🕊️",
      ],
      orReact: "Or react:",
      quickReactions: [
        { emoji: "🙏", label: "Praying for you 🙏" },
        { emoji: "💛", label: "Sending warmth and love 💛" },
        { emoji: "🕊️", label: "Peace be with you 🕊️" },
        { emoji: "🤝", label: "Standing with you 🤝" },
      ],
      encouragePlaceholder: "Or write your own short note…",
      sendNote: "Send note",
      commitEyebrow: "Commit to pray",
      commitTitle: "Add to your prayer list",
      commitDesc: "Saves this request to your own prayer list for the days you choose.",
      dailyReminderOn: "Daily reminder on",
      dailyReminderOff: "Daily reminder off",
      tapToTurnOff: "Tap to turn off",
      tapToTurnOn: "Tap to turn on",
      removeFromList: "Remove from list",
      saving: "Saving…",
      updateBtn: "Update",
      commitBtn: "Commit for",
      daySuffix: "d",
      connectEyebrow: "Request to connect",
      connectTitle: "Mutual opt-in connection",
      connectDesc:
        "This person marked their request open to connecting. One tap sends a request — not a message. Nothing opens unless they opt in too.",
      connectBullet1: "Both sides must opt in — no one can be messaged directly.",
      connectBullet2: "If matched, it moves to private connections, away from the board.",
      sendingRequest: "Sending request…",
      sendConnectRequest: "Send connection request",
      stayAnonymous: "You stay anonymous on the board either way.",
      editTitle: "Edit prayer request",
      saveChanges: "Save changes",
      checkingResponses: "Checking responses…",
      prayersReceived: "Prayers received",
      noResponsesYet:
        "No responses yet — others can pray, commit, or send a quiet word of encouragement.",
      lastPrayed: "Last prayed",
      waitingApproval: "Waiting for your approval",
      fellowBeliever: "A fellow believer",
      approve: "Approve",
      decline: "Decline",
      approvedEncouragements: "Approved encouragements",
      fromPrefix: "from",
      connectionRequests: "Connection requests",
      bothSidesOptIn: "Both sides must opt in before connecting.",
      wouldLikeToConnect: "would like to connect",
      accept: "Accept",
      connected: "Connected",
      optedInConnect: "opted in to connect.",
    },
    locationPicker: {
      eyebrow: "Prayer Location",
      title: "Where are you praying from?",
      subtitle: "Only your general region is shared — never your exact address.",
      dropOnMap: "Drop on map",
      tapAnyCountry: "Tap any country",
      approximateRegion: "Approximate region",
      searchPlaceholder: "Search country or region…",
      quickPick: "Quick pick",
      matchOne: "match",
      matchMany: "matches",
      keepPrivate: "Keep private",
      noMatchTitle: "No matching region found",
      noMatchSub: "Try another spelling, or tap “Drop on map” to place your pin directly.",
      active: "Active",
      searchAllHint: "Type any country name above to search all regions.",
      shareWithoutLocation: "Share without a location",
    },
    profile: {
      eyebrow: "Account",
      heading: "Profile",
      yourName: "Your name",
      addYourName: "Add your name",
      saving: "Saving…",
      appLanguageSection: "App Language",
      appLanguageHint:
        "Changes the app interface language only. Your Bible language and translation stay separate.",
      notifications: "Notifications",
      notifCommitTitle: "Someone commits to pray for me",
      notifCommitSub: "A quiet nudge when a believer joins your prayer",
      notifEncourageTitle: "My prayer receives encouragement",
      notifEncourageSub: "When someone sends you a word of support",
      notifFooter: "We will never notify you of comments unless you have approved them first.",
      myJourney: "My Journey",
      prayersRequested: "Prayers requested",
      markedAnswered: "Marked answered",
      iPrayedFor: "I prayed for",
      support: "Support",
      installApp: "Install Selah Guided Way app",
      submitFeedback: "Submit feedback",
      feedbackBug: "Bug",
      feedbackFeature: "Feature request",
      feedbackContent: "Content issue",
      feedbackOther: "Other",
      helpFaq: "Help & FAQ",
      privacyTerms: "Privacy & Terms",
      communityGuidelines: "Community Guidelines",
      aboutSelah: "About Selah Guided Way",
      aboutToast: "Selah Guided Way — A quiet guided way for honest faith. v0.2",
      signOut: "Sign out",
      deleteAccount: "Delete account",
      deleteConfirm:
        "This permanently removes your sessions, highlights, prayer requests, and preferences.",
      cancel: "Cancel",
      yesDelete: "Yes, delete",
      send: "Send",
      sending: "Sending…",
      feedbackPlaceholder: "Tell us what's on your mind…",
    },
    home: {
      eyebrow: "Your Space",
      greetingNamed: "Hello,",
      greetingDefault: "Welcome back.",
      whereToGo: "Where do you want to go?",
      quickLaunchLabel: "Quick launch",
      myJourney: "My Journey",
      statSavedScripture: "Saved Scripture",
      statActiveCommitments: "Active commitments",
      statConnections: "Connections",
      tabSavedScripture: "Saved Scripture",
      tabMyPrayerList: "My Prayer List",
      tabConnections: "Connections",
      openSavedPage: "Open all Saved",
      activeCommitmentsHeading: "Active commitments",
      myPostedPrayersHeading: "My posted prayers",
      incomingHeading: "Incoming",
      matchedHeading: "Matched",
      sentHeading: "Sent",
      connectionsPrivacyNote:
        "Mutual opt-in only — both sides stay anonymous until you both choose to connect.",
    },
    settings: {
      eyebrow: "Account & Preferences",
      heading: "Settings",
      subtitle: "Manage your profile, language, quiet notifications, and account.",
    },
  },

  fi: {
    categories: {
      Anxiety: "Ahdistus",
      Family: "Perhe",
      Faith: "Usko",
      Healing: "Parantuminen",
      Provision: "Huolenpito",
      Direction: "Suunta",
    },
    nav: {
      home: "Koti",
      homeShort: "Koti",
      homeDesc: "Matkasi, tallennetut jakeet ja rukouslista",
      truth: "Totuus",
      truthShort: "Totuus",
      truthDesc: "Raamatun sanaa elämäntilanteeseesi",
      bible: "Raamattu",
      bibleShort: "Raamattu",
      bibleDesc: "Lue kaikki 66 kirjaa ja korosta jakeita",
      saved: "Tallennetut",
      savedShort: "Tallennetut",
      savedDesc: "Tallennetut Raamatun kohdat",
      prayerMap: "Rukouskartta",
      prayerMapShort: "Kartta",
      prayerMapDesc: "Rukoile uskovien kanssa ympäri maailmaa",
      prayerBoard: "Rukousseinä",
      prayerBoardShort: "Rukoukset",
      prayerBoardDesc: "Rukoile, rohkaise ja sitoudu rukoukseen",
      settings: "Asetukset",
      settingsShort: "Asetukset",
      settingsDesc: "Tili, kieli ja ilmoitukset",
      profile: "Profiili",
      profileShort: "Profiili",
      profileDesc: "Tili, tilastot ja kieliasetukset",
      spaces: "Osiot",
      more: "Lisää",
      menu: "Valikko",
      signIn: "Kirjaudu",
      signInOrCreate: "Kirjaudu tai luo tili",
      signOut: "Kirjaudu ulos",
      hello: "Hei,",
      navigateSelah: "Selah Guided Way -valikko",
      overview: "Selah Guided Way -esittely",
      guidelines: "Yhteisön ohjeet",
      help: "Ohje & UKK",
      privacy: "Tietosuoja ja ehdot",
      appLanguage: "Sovelluksen kieli",
      back: "Takaisin",
    },
    truth: {
      eyebrow: "Totuuden äärellä",
      heading: "Mitä käyt läpi juuri nyt?",
      subtitle:
        "Kerro omin sanoin mitä sydämelläsi on, valitse tunne tai esitä kysymys — ja löydä Raamatun jakeita, jotka puhuvat suoraan tilanteeseesi.",
      placeholder: "Kerro mitä sydämelläsi on, tai kysy jotain…",
      composerHint: "Voit kirjoittaa kokonaisia lauseita, tunteita tai omia kysymyksiä",
      findTruth: "Etsi sanaa",
      searching: "Etsitään…",
      saved: "Tallennetut",
      bibleVersion: "Raamattu",
      loadingVersions: "Ladataan käännöksiä…",
      retryVersions: "Yritä uudelleen",
      orTapFeeling: "Tai valitse tunne",
      emotions: ["Ahdistus", "Pelko", "Suru", "Viha", "Kiusaus", "Hämmennys"],
      exampleTopics: [
        "Suru ja menetys",
        "Rakkaan menettäminen",
        "Hylätyksi tulemisen tunne",
        "Tulevaisuuden pelko",
        "Ahdistus ja yliajattelu",
        "Anteeksiantaminen loukanneelle",
        "Hengellinen etäisyys",
        "Yksinäisyys",
        "Elämän tarkoituksen etsiminen",
        "Toivo vaikeina aikoina",
        "Jumalaan luottaminen",
        "Riittämättömyyden tunne",
      ],
      exploreTitle: "Yleisiä aiheita",
      exploreSub: "Napauta aihetta avataksesi siihen liittyviä Raamatun kohtia.",
      newSearch: "Uusi haku",
      backToTruth: "Takaisin Totuuteen",
      passageOne: "raamatunkohta",
      passageMany: "raamatunkohtaa",
      topicOverview: "Aiheen yleiskatsaus",
      relatedThemes: "Liittyvät aiheet:",
      savedVerses: "Tallennetut raamatunkohdat",
      savedVersesSub: "Tallennetut raamatunkohtasi Totuus-hausta.",
      noSavedTitle: "Ei tallennettuja kohtia vielä",
      noSavedYet: "Tallenna jakeita kirjanmerkillä, niin pidät ne aina lähelläsi.",
      readChapter: "Lue koko totuus",
      readWholeTruth: "Lue koko totuus",
      copy: "Kopioi",
      copied: "Kopioitu",
      bookmark: "Tallenna",
      bookmarked: "Tallennettu",
      goDeeper: "Syvenny",
      opening: "Avataan…",
      exploreRelated: "Liittyvät jakeet",
      relatedScriptureIn: "Liittyviä jakeita käännöksessä",
      searchingRelated: "Haetaan liittyviä jakeita…",
      noRelatedFound: "Näihin aiheisiin ei löytynyt muita jakeita tässä käännöksessä.",
      chapterShort: "Luku",
      corePassage: "Keskeinen kohta",
      passageNote: "Huomio kohdasta",
      aiRelevanceNote: "Tekoälyn huomio",
      directMatch: "Suora osuma Raamatusta",
      studyAid: "Tutkimisen apu · ei lopullinen tulkinta",
      loadingSearching: "Haetaan Raamatusta aiheella",
      loadingStages: [
        "Ymmärretään viestiäsi ja tunnistetaan raamatullisia teemoja…",
        "Kootaan Raamatun jakeita…",
        "Järjestetään osuvimmat kohdat ja muistiinpanot…",
      ],
      showing: "Näytetään",
      of: "/",
      verifiedPassagesIn: "vahvistettua kohtaa käännöksessä",
      groupBySubtopic: "Ryhmittele aiheittain",
      groupedBySubtopic: "Ryhmitelty aiheittain",
      allSubtopics: "Kaikki alateemat",
      prev: "Edellinen",
      next: "Seuraava",
      page: "Sivu",
      continueStudying: "Jatka tutkimista",
      noPassagesTitle: "Hakuun sopivia jakeita ei löytynyt",
      startOver: "Aloita alusta",
      tryAgain: "Yritä uudelleen",
      freeSearchesLeft: "maksutonta hakua jäljellä",
      usedAllFreeSearches: "Olet käyttänyt kaikki maksuttomat haut",
      freeSearchesNote:
        "Yksi uusi haku kuluttaa yhden kerran. Raamatun käännöksen vaihto, lukujen lukeminen ja tallentaminen ovat aina maksuttomia.",
      tourHint: "Kirjoita mitä sydämelläsi on tai valitse tunne alta.",
      fullChapter: "Koko luku",
      tapVerseToCopy: "Napauta mitä tahansa jaetta kopioidaksesi sen viitteineen.",
      versionLabel: "Käännös",
      chapterAbbr: "Luku",
      loadingChapter: "Ladataan",
      openInBibleReader: "Avaa Raamatussa",
    },
    saved: {
      eyebrow: "Tallennetut raamatunkohdat",
      heading: "Tallennetut",
      subtitle: "Raamatun kohdat, jotka olet tallentanut palataksesi niihin.",
      backToSaved: "Takaisin tallennettuihin",
      findTruthCta: "Etsi totuutta",
      emptyTitle: "Tallennetut jakeet odottavat sinua täällä hiljaisia päiviä varten.",
      emptyBody: "Napauta kirjanmerkkiä minkä tahansa jakeen kohdalla Totuus-osiossa.",
      deviceNote: "Tallennetut raamatunkohtasi Totuus-hausta",
      toastSaved: "Tallennettu kirjanmerkkeihin",
      toastView: "Näytä",
    },
    bible: {
      eyebrow: "Raamattu",
      heading: "Lue koko totuus.",
      readingIn: "Valittu käännös:",
      tapVersionHint: "Vaihda Raamatun kieli tai käännös yläpuolelta.",
      findBookPlaceholder: "Etsi kirjaa…",
      searchTopicPrefix: "Etsitkö aihetta, tunnetta tai kysymystä kirjan sijaan?",
      searchInTruth: "Hae Totuus-osiosta →",
      oldTestament: "Vanha testamentti",
      newTestament: "Uusi testamentti",
      noBookMatch: "Yksikään kirja ei vastannut hakua.",
      previous: "Edellinen",
      next: "Seuraava",
      highlight: "Korosta",
      clear: "Poista",
      copy: "Kopioi",
      copied: "Kopioitu.",
      highlightsOne: "korostus",
      highlightsMany: "korostusta",
      openingChapter: "Avataan",
      chapterError: "Lukua ei voitu ladata juuri nyt.",
      tryAgain: "Yritä uudelleen",
      switchToDefault: "Vaihda WEB-käännökseen",
      chapterUnavailable: "Tätä lukua ei ole saatavilla tässä käännöksessä.",
      chaptersCount: "lukua",
      chooseChapter: "Valitse luku",
    },
    versionSheet: {
      title: "Raamattu ja käännös",
      subtitle: "Valitse ensin kieli ja sitten Raamatun käännös.",
      stepLanguage: "1. Kieli",
      stepTranslation: "2. Käännös",
      searchPlaceholder: "Hae kieltä tai käännöstä…",
      noMatchPrefix: "Käännöstä ei löytynyt haulla",
      noMatchHint: "Kokeile esim. Suomi, Raamattu, English, Tagalog, Svenska, Deutsch tai KJV.",
      versionsIn: "käännöstä",
      searchResults: "Hakutulokset",
    },
    prayerBoard: {
      eyebrow: "Yhteinen rukous",
      heading: "Rukousseinä",
      subtitle: "Rukoile toisten puolesta, rohkaise tai jaa oma rukousaiheesi.",
      sharePrayer: "Jaa rukousaihe",
      searchPlaceholder: "Hae rukouksia tai paikkoja…",
      topic: "Aihe",
      allTopics: "Kaikki aiheet",
      reset: "Tyhjennä",
      refresh: "Päivitä",
      loadingBoard: "Haetaan rukousaiheita seinältä…",
      loadError: "Rukousseinää ei voitu ladata juuri nyt.",
      tabs: {
        all: "Kaikki",
        open: "Avoimet",
        answered: "Vastatut",
        mine: "Omat",
        prayed: "Tallennetut",
      },
      praying: "Rukoilen",
      pray: "Rukoile",
      commit: "Sitoudu",
      committed: "Sitouduttu",
      encourage: "Rohkaise",
      connect: "Yhteys",
      sent: "Lähetetty",
      openToConnecting: "Avoin yhteydelle",
      requestSent: "Pyyntö lähetetty",
      savedForDays: "Tallennettu",
      dailyReminderShort: "päivittäinen muistutus",
      yourPrayer: "Oma rukouksesi",
      anonymous: "Nimetön",
      prayingCount: "rukoilee",
      markAnswered: "Merkitse vastatuksi",
      answeredBadge: "Vastattu",
      responses: "Vastaukset",
      edit: "Muokkaa",
      confirm: "Vahvista",
      remove: "Poista",
      showMore: "Näytä lisää rukouksia",
      showAll: "Näytä kaikki rukoukset",
      pinPrayer: "Julkaise rukous",
      pinning: "Julkaistaan…",
      pinModalTitle: "Jaa rukousaihe seinälle",
      pinModalSub: "Kerro, minkä puolesta toivot muiden rukoilevan kanssasi.",
      pinPlaceholder: "Kirjoita rukouspyyntö…",
      topicOptional: "Aihe (valinnainen)",
      postAnonymously: "Julkaise nimettömänä",
      postAnonymouslySub: "Nimesi pysyy piilossa rukousseinällä.",
      openToConnectingSub: "Salli muiden lähettää molemminpuolinen yhteyspyyntö.",
      responsesSheetTitle: "Rukoukset ja vastaukset",
      emptyCommittedTitle: "Rukouslistasi on vielä tyhjä",
      emptyCommittedSub: "Napauta Sitoudu minkä tahansa rukouksen kohdalla tallentaaksesi sen 1, 3 tai 7 päiväksi.",
      emptyMineTitle: "Et ole vielä jakanut rukousaihetta",
      emptyMineSub: "Jaa rukouspyyntö, jotta muut voivat rukoilla puolestasi ja lähettää rohkaisua.",
      emptyFilteredTitle: "Hakuehdoilla ei löytynyt rukouksia",
      emptyFilteredSub: "Tyhjennä haku tai vaihda aihetta nähdäksesi lisää pyyntöjä.",
      emptyAllTitle: "Seinä on tällä hetkellä hiljainen",
      emptyAllSub: "Ole ensimmäinen, joka jakaa rukousaiheen yhteisölle.",
    },
    prayerMap: {
      eyebrow: "Maailman rukous",
      heading: "Rukouskartta",
      subtitle: "Napauta maata lukeaksesi ja rukoillaksesi uskovien puolesta eri puolilla maailmaa.",
      sharePrayer: "Jaa rukousaihe",
      tapToPin: "Merkitse kartalle",
      chooseRegion: "Valitse alue",
      search: "Hae",
      change: "Vaihda",
      activeRegions: "Aktiiviset alueet",
      focusedRegion: "Valittu alue",
      prayFrom: "Rukoile alueelta",
      showAll: "Näytä kaikki",
      viewAllRegions: "Näytä kaikki alueet",
      prayersAroundWorld: "Rukouksia ympäri maailmaa",
      prayersLabel: "rukousta",
      prayerLabel: "rukous",
      gatheringPrayers: "Haetaan rukouksia…",
      loadError: "Rukouspyyntöjä ei voitu ladata juuri nyt.",
      noPrayersYet: "Tältä alueelta ei ole vielä rukousaiheita.",
      noPrayersRegionHint:
        "Ole ensimmäinen, joka jakaa rukousaiheen tältä alueelta, jotta muut voivat rukoilla kanssasi.",
      noPrayersGlobalHint:
        "Kerro mitä sydämelläsi on — yleisellä alueella tai täysin yksityisesti.",
      shareFrom: "Jaa alueelta",
      prayersAndNotes: "Rukoukset ja viestit",
      editPrayer: "Muokkaa rukousta",
      sendEncouragement: "Lähetä rohkaisu",
      commitToPray: "Sitoudu rukoilemaan",
      requestToConnect: "Pyydä yhteyttä",
      report: "Ilmianna",
      guidelinesNote:
        "Selah Guided Way on turvallinen tukitila — ei alusta väittelylle tai käännyttämiselle. Ole ystävällinen ja rehellinen.",
      shareSheetSub:
        "Kirjoita mitä sydämelläsi on, jotta uskovat ympäri maailmaa voivat rukoilla kanssasi.",
      sharePlaceholder: "Minkä puolesta voimme rukoilla?",
      locationOptional: "Sijainti (valinnainen)",
      locationPrivacy: "Kartalla näytetään vain yleinen alueesi.",
      clear: "Tyhjennä",
      tapOnMap: "Valitse kartalta",
      useMyLocation: "Käytä sijaintiani",
      locating: "Paikannetaan…",
      searchRegion: "Hae aluetta",
      shareAnonymously: "Jaa nimettömänä",
      sharing: "Jaetaan…",
      shareBtn: "Jaa rukous",
    },
    prayerSheets: {
      encourageEyebrow: "Lähetä rohkaisu",
      encourageTitle: "Jätä hiljainen rohkaisun sana",
      encourageDesc:
        "Lyhyt viesti välittyy pyynnön jättäjälle hyväksynnän jälkeen. Se on yksisuuntainen — yksityiskeskustelua ei avata.",
      encouragePresets: [
        "Rukoilen puolestasi tänään. 🙏",
        "Et ole tässä yksin. 💛",
        "Kannan sinua toivossa. ✨",
        "Jumala kuulee sinua. 🕊️",
      ],
      orReact: "Tai reagoi:",
      quickReactions: [
        { emoji: "🙏", label: "Rukoilen puolestasi 🙏" },
        { emoji: "💛", label: "Lämpöä ja rakkautta sinulle 💛" },
        { emoji: "🕊️", label: "Rauhaa sinulle 🕊️" },
        { emoji: "🤝", label: "Seison rinnallasi 🤝" },
      ],
      encouragePlaceholder: "Tai kirjoita oma lyhyt viesti…",
      sendNote: "Lähetä viesti",
      commitEyebrow: "Sitoudu rukoukseen",
      commitTitle: "Lisää omaan rukouslistaasi",
      commitDesc: "Tallentaa tämän aiheen omaan rukouslistaasi valitsemiksesi päiviksi.",
      dailyReminderOn: "Päivittäinen muistutus päällä",
      dailyReminderOff: "Päivittäinen muistutus pois päältä",
      tapToTurnOff: "Poista käytöstä",
      tapToTurnOn: "Ota käyttöön",
      removeFromList: "Poista listalta",
      saving: "Tallennetaan…",
      updateBtn: "Päivitä",
      commitBtn: "Sitoudu",
      daySuffix: " pv",
      connectEyebrow: "Yhteyspyyntö",
      connectTitle: "Molemminpuolinen yhteys",
      connectDesc:
        "Tämä henkilö merkitsi pyyntönsä avoimeksi yhteydelle. Yksi napautus lähettää pyynnön — ei viestiä. Mitään ei avata ilman molempien suostumusta.",
      connectBullet1: "Molempien on hyväksyttävä — kukaan ei voi lähettää suoria viestejä.",
      connectBullet2: "Hyväksynnän jälkeen yhteys siirtyy pois julkiselta seinältä.",
      sendingRequest: "Lähetetään pyyntöä…",
      sendConnectRequest: "Lähetä yhteyspyyntö",
      stayAnonymous: "Pysyt silti nimettömänä rukousseinällä.",
      editTitle: "Muokkaa rukouspyyntöä",
      saveChanges: "Tallenna muutokset",
      checkingResponses: "Tarkistetaan vastauksia…",
      prayersReceived: "Saadut rukoukset",
      noResponsesYet:
        "Ei vielä vastauksia — muut voivat rukoilla, sitoutua tai lähettää rohkaisun.",
      lastPrayed: "Viimeksi rukoiltu",
      waitingApproval: "Odottaa hyväksyntääsi",
      fellowBeliever: "Uskova ystävä",
      approve: "Hyväksy",
      decline: "Hylkää",
      approvedEncouragements: "Hyväksytyt rohkaisut",
      fromPrefix: "lähettäjältä",
      connectionRequests: "Yhteyspyynnöt",
      bothSidesOptIn: "Molempien on suostuttava ennen yhteyden avaamista.",
      wouldLikeToConnect: "haluaisi olla yhteydessä",
      accept: "Hyväksy",
      connected: "Yhdistetty",
      optedInConnect: "hyväksyi yhteyden.",
    },
    locationPicker: {
      eyebrow: "Rukouksen sijainti",
      title: "Mistä käsin rukoilet?",
      subtitle: "Vain yleinen alueesi jaetaan — ei koskaan tarkkaa osoitettasi.",
      dropOnMap: "Valitse kartalta",
      tapAnyCountry: "Napauta mitä tahansa maata",
      approximateRegion: "Yleinen alue",
      searchPlaceholder: "Hae maata tai aluetta…",
      quickPick: "Pikavalinta",
      matchOne: "osuma",
      matchMany: "osumaa",
      keepPrivate: "Pidä yksityisenä",
      noMatchTitle: "Aluetta ei löytynyt",
      noMatchSub: "Kokeile toista kirjoitusasua tai valitse sijainti suoraan kartalta.",
      active: "Aktiivinen",
      searchAllHint: "Kirjoita minkä tahansa maan nimi hakeaksesi kaikista alueista.",
      shareWithoutLocation: "Jaa ilman sijaintia",
    },
    profile: {
      eyebrow: "Tili",
      heading: "Profiili",
      yourName: "Nimesi",
      addYourName: "Lisää nimesi",
      saving: "Tallennetaan…",
      appLanguageSection: "Sovelluksen kieli",
      appLanguageHint:
        "Vaihtaa vain sovelluksen käyttöliittymän kielen. Raamatun kieli ja käännös valitaan erikseen.",
      notifications: "Ilmoitukset",
      notifCommitTitle: "Joku sitoutuu rukoilemaan puolestani",
      notifCommitSub: "Hiljainen muistutus, kun joku liittyy rukoukseesi",
      notifEncourageTitle: "Rukoukseni saa rohkaisun",
      notifEncourageSub: "Kun joku lähettää sinulle rohkaisevan sanan",
      notifFooter: "Emme koskaan ilmoita kommenteista, ellet ole ensin hyväksynyt niitä.",
      myJourney: "Matkani",
      prayersRequested: "Rukouspyynnöt",
      markedAnswered: "Vastatut",
      iPrayedFor: "Rukoilin",
      support: "Tuki",
      installApp: "Asenna Selah Guided Way -sovellus",
      submitFeedback: "Lähetä palautetta",
      feedbackBug: "Virhe",
      feedbackFeature: "Toive",
      feedbackContent: "Sisältöhuomio",
      feedbackOther: "Muu",
      helpFaq: "Ohje & UKK",
      privacyTerms: "Tietosuoja ja ehdot",
      communityGuidelines: "Yhteisön ohjeet",
      aboutSelah: "Tietoja: Selah Guided Way",
      aboutToast: "Selah Guided Way — Rauhallinen paikka rehelliselle uskolle. v0.2",
      signOut: "Kirjaudu ulos",
      deleteAccount: "Poista tili",
      deleteConfirm:
        "Tämä poistaa pysyvästi istuntosi, korostuksesi, rukouspyyntösi ja asetuksesi.",
      cancel: "Peruuta",
      yesDelete: "Kyllä, poista",
      send: "Lähetä",
      sending: "Lähetetään…",
      feedbackPlaceholder: "Kerro mitä mielessäsi on…",
    },
    home: {
      eyebrow: "Oma tilasi",
      greetingNamed: "Hei,",
      greetingDefault: "Tervetuloa takaisin.",
      whereToGo: "Mihin haluat mennä?",
      quickLaunchLabel: "Pikavalinnat",
      myJourney: "Matkani",
      statSavedScripture: "Tallennetut jakeet",
      statActiveCommitments: "Aktiiviset sitoumukset",
      statConnections: "Yhteydet",
      tabSavedScripture: "Tallennetut jakeet",
      tabMyPrayerList: "Oma rukouslistani",
      tabConnections: "Yhteydet",
      openSavedPage: "Avaa kaikki tallennetut",
      activeCommitmentsHeading: "Aktiiviset sitoumukset",
      myPostedPrayersHeading: "Omat rukouspyyntöni",
      incomingHeading: "Saapuneet",
      matchedHeading: "Yhdistetyt",
      sentHeading: "Lähetetyt",
      connectionsPrivacyNote:
        "Vain molemminpuolisella suostumuksella — pysytte nimettöminä, kunnes molemmat hyväksyvät.",
    },
    settings: {
      eyebrow: "Tili ja asetukset",
      heading: "Asetukset",
      subtitle: "Hallitse profiiliasi, kieltä, hiljaisia ilmoituksia ja tiliäsi.",
    },
  },

  tl: {
    categories: {
      Anxiety: "Pagkabalisa",
      Family: "Pamilya",
      Faith: "Pananampalataya",
      Healing: "Paggaling",
      Provision: "Paglalaan",
      Direction: "Patnubay",
    },
    nav: {
      home: "Home",
      homeShort: "Home",
      homeDesc: "Iyong paglalakbay, naka-save at mga dasal",
      truth: "Katotohanan",
      truthShort: "Truth",
      truthDesc: "Salita ng Diyos para sa pinagdadaanan mo",
      bible: "Bibliya",
      bibleShort: "Bibliya",
      bibleDesc: "Basahin ang 66 na aklat at i-highlight ang mga talata",
      saved: "Naka-save",
      savedShort: "Naka-save",
      savedDesc: "Mga talatang na-bookmark mo",
      prayerMap: "Mapa ng Panalangin",
      prayerMapShort: "Mapa",
      prayerMapDesc: "Manalangin kasama ang mga kapatid sa buong mundo",
      prayerBoard: "Panalangin",
      prayerBoardShort: "Dasal",
      prayerBoardDesc: "Manalangin, magpalakas ng loob at magbahagi",
      settings: "Settings",
      settingsShort: "Settings",
      settingsDesc: "Account, wika at mga abiso",
      profile: "Profile",
      profileShort: "Profile",
      profileDesc: "Account, stats at wika ng app",
      spaces: "Mga Bahagi",
      more: "Iba pa",
      menu: "Menu",
      signIn: "Mag-sign in",
      signInOrCreate: "Mag-sign in o gumawa ng account",
      signOut: "Mag-sign out",
      hello: "Kumusta,",
      navigateSelah: "Maglibot sa Selah Guided Way",
      overview: "Tungkol sa Selah Guided Way",
      guidelines: "Mga Alituntunin",
      help: "Tulong & FAQ",
      privacy: "Privacy at Tuntunin",
      appLanguage: "Wika ng app",
      back: "Bumalik",
    },
    truth: {
      eyebrow: "Ang Katotohanan",
      heading: "Ano ang pinagdadaanan mo?",
      subtitle:
        "Ibahagi ang nasa puso mo, pumili ng nararamdaman, o magtanong sa sarili mong salita — at makatagpo ng mga talata mula sa Bibliya para sa kalagayan mo.",
      placeholder: "Ibahagi ang nasa puso mo, o magtanong…",
      composerHint: "Puwedeng buong pangungusap, damdamin, o personal na tanong",
      findTruth: "Hanapin",
      searching: "Naghahanap…",
      saved: "Naka-save",
      bibleVersion: "Bibliya",
      loadingVersions: "Kinukuha ang mga salin…",
      retryVersions: "Subukan muli",
      orTapFeeling: "O pumili ng nararamdaman",
      emotions: ["Pagkabalisa", "Takot", "Pagdadalamhati", "Galit", "Tukso", "Kalituhan"],
      exampleTopics: [
        "Pagdadalamhati",
        "Pagkawala ng mahal sa buhay",
        "Pakiramdam na iniwan",
        "Takot sa hinaharap",
        "Pagkabalisa at sobrang pag-iisip",
        "Pagpapatawad sa nakasakit sa iyo",
        "Pakiramdam na malayo sa Diyos",
        "Pag-iisa",
        "Paghahanap ng layunin sa buhay",
        "Pag-asa sa gitna ng pagsubok",
        "Pagtitiwala sa Diyos",
        "Pakiramdam na hindi karapat-dapat mahalin",
      ],
      exploreTitle: "Mga karaniwang tanong",
      exploreSub: "Pindutin ang anumang paksa upang makita ang mga talata sa Bibliya.",
      newSearch: "Bagong hanap",
      backToTruth: "Bumalik sa Katotohanan",
      passageOne: "talata",
      passageMany: "mga talata",
      topicOverview: "Buod ng paksa",
      relatedThemes: "Kaugnay na paksa:",
      savedVerses: "Mga naka-save na talata",
      savedVersesSub: "Mga naka-save mong talata mula sa Katotohanan.",
      noSavedTitle: "Wala pang naka-save na talata",
      noSavedYet: "Pindutin ang Bookmark sa anumang talata para ma-save dito.",
      readChapter: "Basahin ang buong katotohanan",
      readWholeTruth: "Basahin ang buong katotohanan",
      copy: "Kopyahin",
      copied: "Nakopya",
      bookmark: "I-save",
      bookmarked: "Naka-save",
      goDeeper: "Palalimin",
      opening: "Binubuksan…",
      exploreRelated: "Mga kaugnay",
      relatedScriptureIn: "Mga kaugnay na talata sa",
      searchingRelated: "Naghahanap ng kaugnay na talata…",
      noRelatedFound: "Walang karagdagang talatang nakita para sa mga paksang ito.",
      chapterShort: "Kabanata",
      corePassage: "Pangunahing talata",
      passageNote: "Tala sa talata",
      aiRelevanceNote: "Gabay ng AI",
      directMatch: "Direktang tugma sa Bibliya",
      studyAid: "Gabay sa pag-aaral · hindi pinal na interpretasyon",
      loadingSearching: "Naghahanap sa Bibliya para sa",
      loadingStages: [
        "Inuunawa ang ibinahagi mo at hinahanap ang mga paksang biblikal…",
        "Kinukuha ang mga talata mula sa Bibliya…",
        "Inaayos ang mga pinakaangkop na talata at gabay…",
      ],
      showing: "Ipinapakita",
      of: "ng",
      verifiedPassagesIn: "mga talata sa",
      groupBySubtopic: "Igrupo ayon sa paksa",
      groupedBySubtopic: "Naka-grupo ayon sa paksa",
      allSubtopics: "Lahat ng paksa",
      prev: "Nakaraan",
      next: "Susunod",
      page: "Pahina",
      continueStudying: "Magpatuloy sa pag-aaral",
      noPassagesTitle: "Walang talatang tumugma sa hinanap mo",
      startOver: "Magsimula muli",
      tryAgain: "Subukan muli",
      freeSearchesLeft: "libreng hanap ang natitira",
      usedAllFreeSearches: "Nagamit mo na ang lahat ng libreng hanap",
      freeSearchesNote:
        "Ang bawat bagong hanap ay isang gamit. Libre palagi ang pagpalit ng salin ng Bibliya, pagbabasa ng kabanata, at pag-save.",
      tourHint: "Isulat ang nasa puso mo, o pumili ng nararamdaman sa ibaba.",
      fullChapter: "Buong Kabanata",
      tapVerseToCopy: "Pindutin ang anumang talata upang kopyahin ito.",
      versionLabel: "Salin",
      chapterAbbr: "Kab.",
      loadingChapter: "Kinukuha ang",
      openInBibleReader: "Buksan sa Bibliya",
    },
    saved: {
      eyebrow: "Mga Naka-save na Talata",
      heading: "Naka-save",
      subtitle: "Mga talata sa Bibliya na na-bookmark mo upang balikan.",
      backToSaved: "Bumalik sa Naka-save",
      findTruthCta: "Hanapin ang katotohanan",
      emptyTitle: "Ang mga talatang nai-save mo ay mananatili rito para sa tahimik na araw.",
      emptyBody: "Pindutin ang bookmark sa anumang talata sa Katotohanan upang itago ito rito.",
      deviceNote: "Mga naka-save mong talata mula sa Katotohanan",
      toastSaved: "Na-save sa mga bookmark",
      toastView: "Tingnan",
    },
    bible: {
      eyebrow: "Bibliya",
      heading: "Basahin ang buong katotohanan.",
      readingIn: "Binabasa sa",
      tapVersionHint: "Pindutin sa itaas para pumili ng wika o salin ng Bibliya.",
      findBookPlaceholder: "Maghanap ng aklat…",
      searchTopicPrefix: "Naghahanap ba ng paksa, damdamin, o tanong sa halip na aklat?",
      searchInTruth: "Maghanap sa Katotohanan →",
      oldTestament: "Lumang Tipan",
      newTestament: "Bagong Tipan",
      noBookMatch: "Walang aklat na tumugma sa hinanap mo.",
      previous: "Nakaraan",
      next: "Susunod",
      highlight: "I-highlight",
      clear: "Alisin",
      copy: "Kopyahin",
      copied: "Nakopya.",
      highlightsOne: "highlight",
      highlightsMany: "highlights",
      openingChapter: "Binubuksan ang",
      chapterError: "Hindi ma-load ang kabanatang ito ngayon.",
      tryAgain: "Subukan muli",
      switchToDefault: "Lumipat sa WEB",
      chapterUnavailable: "Hindi pa available ang kabanatang ito sa saling ito.",
      chaptersCount: "kabanata",
      chooseChapter: "Pumili ng kabanata",
    },
    versionSheet: {
      title: "Bibliya at Salin",
      subtitle: "Pumili muna ng wika, pagkatapos ay pumili ng salin ng Bibliya.",
      stepLanguage: "1. Wika",
      stepTranslation: "2. Salin ng Bibliya",
      searchPlaceholder: "Maghanap ng wika o salin…",
      noMatchPrefix: "Walang saling tumugma sa",
      noMatchHint: "Subukan ang Tagalog, English, Suomi, Spanish, ASD, ADB, WEB, o KJV.",
      versionsIn: "salin",
      searchResults: "Mga tugmang salin",
    },
    prayerBoard: {
      eyebrow: "Panalangin ng Komunidad",
      heading: "Panalangin",
      subtitle: "Ipagdasal ang iba, magpadala ng pampalakas-loob, o magbahagi ng kahilingan.",
      sharePrayer: "Magbahagi ng dasal",
      searchPlaceholder: "Maghanap ng panalangin o lugar…",
      topic: "Paksa",
      allTopics: "Lahat ng paksa",
      reset: "I-reset",
      refresh: "I-refresh",
      loadingBoard: "Kinukuha ang mga panalangin…",
      loadError: "Hindi ma-load ang mga panalangin ngayon.",
      tabs: {
        all: "Lahat",
        open: "Bukas",
        answered: "Sinagot",
        mine: "Akin",
        prayed: "Naka-save",
      },
      praying: "Nananalangin",
      pray: "Ipagdasal",
      commit: "Mangako",
      committed: "Nangako",
      encourage: "Palakasin",
      connect: "Makipag-ugnay",
      sent: "Naipadala",
      openToConnecting: "Bukas sa pakikipag-ugnayan",
      requestSent: "Naipadala ang hiling",
      savedForDays: "Naka-save nang",
      dailyReminderShort: "araw-araw na paalala",
      yourPrayer: "Iyong panalangin",
      anonymous: "Hindi nagpakilala",
      prayingCount: "nananalangin",
      markAnswered: "Markahang sinagot",
      answeredBadge: "Sinagot",
      responses: "Mga tugon",
      edit: "I-edit",
      confirm: "Kumpirmahin",
      remove: "Alisin",
      showMore: "Magpakita pa ng mga panalangin",
      showAll: "Ipakita lahat ng panalangin",
      pinPrayer: "I-post ang dasal",
      pinning: "Ipo-post…",
      pinModalTitle: "Magbahagi ng panalangin",
      pinModalSub: "Ibahagi ang nais mong ipagdasal ng iba kasama mo.",
      pinPlaceholder: "Isulat ang iyong kahilingan sa panalangin…",
      topicOptional: "Paksa (opsyonal)",
      postAnonymously: "I-post nang hindi nagpapakilala",
      postAnonymouslySub: "Mananatiling pribado ang pangalan mo.",
      openToConnectingSub: "Pahintulutan ang iba na magpadala ng mutual connection request.",
      responsesSheetTitle: "Mga panalangin at tugon",
      emptyCommittedTitle: "Walang laman ang listahan mo ng dasal",
      emptyCommittedSub: "Pindutin ang Mangako sa anumang dasal upang i-save ito nang 1, 3, o 7 araw.",
      emptyMineTitle: "Wala ka pang naibabahaging panalangin",
      emptyMineSub: "Magbahagi ng kahilingan upang may manalangin at magpalakas ng loob mo.",
      emptyFilteredTitle: "Walang panalanging tumugma",
      emptyFilteredSub: "Subukang alisin ang filter o pumili ng ibang paksa.",
      emptyAllTitle: "Tahimik pa ang board sa ngayon",
      emptyAllSub: "Maging una sa pagbabahagi ng kahilingan sa panalangin.",
    },
    prayerMap: {
      eyebrow: "Pandaigdigang Panalangin",
      heading: "Mapa ng Panalangin",
      subtitle: "Pindutin ang isang bansa upang makibasa at manalangin kasama ng iba.",
      sharePrayer: "Magbahagi ng dasal",
      tapToPin: "Maglagay ng pin",
      chooseRegion: "Pumili ng rehiyon",
      search: "Hanapin",
      change: "Palitan",
      activeRegions: "Mga aktibong rehiyon",
      focusedRegion: "Napiling rehiyon",
      prayFrom: "Manalangin mula sa",
      showAll: "Ipakita lahat",
      viewAllRegions: "Tingnan lahat ng rehiyon",
      prayersAroundWorld: "Mga panalangin sa buong mundo",
      prayersLabel: "mga dasal",
      prayerLabel: "dasal",
      gatheringPrayers: "Kinukuha ang mga panalangin…",
      loadError: "Hindi ma-load ang mga panalangin ngayon.",
      noPrayersYet: "Wala pang naibabahaging dasal dito.",
      noPrayersRegionHint:
        "Maging una sa pagbabahagi ng panalangin mula sa rehiyong ito upang masamahan ka ng iba.",
      noPrayersGlobalHint:
        "Ibahagi ang nasa puso mo — may pangkalahatang rehiyon o ganap na pribado.",
      shareFrom: "Magbahagi mula sa",
      prayersAndNotes: "Mga dasal at mensahe",
      editPrayer: "I-edit ang dasal",
      sendEncouragement: "Magpadala ng pampalakas-loob",
      commitToPray: "Mangakong ipagdasal",
      requestToConnect: "Humiling ng pakikipag-ugnayan",
      report: "I-ulat",
      guidelinesNote:
        "Ang Selah Guided Way ay ligtas na espasyo ng suporta — hindi para sa debate. Maging mabait at tapat.",
      shareSheetSub:
        "Isulat ang nasa puso mo upang maipagdasal ka ng mga kapatid sa buong mundo.",
      sharePlaceholder: "Ano ang maipagdarasal namin?",
      locationOptional: "Lokasyon (opsyonal)",
      locationPrivacy: "Pangkalahatang rehiyon lamang ang ipapakita sa mapa.",
      clear: "Alisin",
      tapOnMap: "Pindutin sa mapa",
      useMyLocation: "Gamitin ang lokasyon ko",
      locating: "Hinahanap…",
      searchRegion: "Maghanap ng rehiyon",
      shareAnonymously: "Ibahagi nang hindi nagpapakilala",
      sharing: "Ibinabahagi…",
      shareBtn: "Ibahagi ang dasal",
    },
    prayerSheets: {
      encourageEyebrow: "Magpadala ng pampalakas-loob",
      encourageTitle: "Mag-iwan ng tahimik na salita ng suporta",
      encourageDesc:
        "Ipapadala ang maikling mensahe kapag inaprubahan. One-way lang ito — walang bubukas na pribadong chat.",
      encouragePresets: [
        "Ipinagdarasal kita ngayon. 🙏",
        "Hindi ka nag-iisa rito. 💛",
        "Kasama mo ako sa pag-asa. ✨",
        "Dinirinig ka ng Diyos. 🕊️",
      ],
      orReact: "O mag-react:",
      quickReactions: [
        { emoji: "🙏", label: "Ipinagdarasal kita 🙏" },
        { emoji: "💛", label: "Nagpapadala ng pagmamahal 💛" },
        { emoji: "🕊️", label: "Kapayapaan sa iyo 🕊️" },
        { emoji: "🤝", label: "Kasama mo ako 🤝" },
      ],
      encouragePlaceholder: "O magsulat ng sariling maikling mensahe…",
      sendNote: "Ipadala",
      commitEyebrow: "Mangakong ipagdasal",
      commitTitle: "Idagdag sa listahan ng dasal",
      commitDesc: "Sine-save ang kahilingang ito sa sarili mong listahan para sa napiling araw.",
      dailyReminderOn: "Naka-on ang araw-araw na paalala",
      dailyReminderOff: "Naka-off ang araw-araw na paalala",
      tapToTurnOff: "Pindutin para i-off",
      tapToTurnOn: "Pindutin para i-on",
      removeFromList: "Alisin sa listahan",
      saving: "Sine-save…",
      updateBtn: "I-update",
      commitBtn: "Mangako nang",
      daySuffix: " araw",
      connectEyebrow: "Hiling na makipag-ugnayan",
      connectTitle: "Mutual opt-in na koneksyon",
      connectDesc:
        "Minarkahan ng taong ito na bukas siya sa pakikipag-ugnayan. Isang pindot lang ay magpapadala ng hiling — hindi mensahe. Walang bubukas maliban kung sumang-ayon din siya.",
      connectBullet1: "Kailangang sumang-ayon ang dalawang panig — walang direktang mensahe.",
      connectBullet2: "Kapag nagkasundo, lilipat ito sa pribadong koneksyon.",
      sendingRequest: "Ipinapadala…",
      sendConnectRequest: "Ipadala ang hiling",
      stayAnonymous: "Mananatili kang hindi nagpapakilala sa board.",
      editTitle: "I-edit ang panalangin",
      saveChanges: "I-save ang pagbabago",
      checkingResponses: "Tinitingnan ang mga tugon…",
      prayersReceived: "Mga natanggap na panalangin",
      noResponsesYet:
        "Wala pang tugon — maaaring manalangin, mangako, o magpadala ng pampalakas-loob ang iba.",
      lastPrayed: "Huling ipinagdasal",
      waitingApproval: "Naghihintay ng iyong pag-apruba",
      fellowBeliever: "Isang kapatid",
      approve: "Aprubahan",
      decline: "Tanggihan",
      approvedEncouragements: "Mga inaprubahang mensahe",
      fromPrefix: "mula kay",
      connectionRequests: "Mga hiling ng koneksyon",
      bothSidesOptIn: "Kailangang sumang-ayon ang dalawang panig bago makipag-ugnayan.",
      wouldLikeToConnect: "ay nais makipag-ugnayan",
      accept: "Tanggapin",
      connected: "Konektado",
      optedInConnect: "ay nagkasundong makipag-ugnayan.",
    },
    locationPicker: {
      eyebrow: "Lokasyon ng Panalangin",
      title: "Saan ka nananalangin?",
      subtitle: "Pangkalahatang rehiyon lang ang ibinabahagi — hindi ang eksaktong address mo.",
      dropOnMap: "Ilagay sa mapa",
      tapAnyCountry: "Pindutin ang anumang bansa",
      approximateRegion: "Tinatayang rehiyon",
      searchPlaceholder: "Maghanap ng bansa o rehiyon…",
      quickPick: "Mabilisang pili",
      matchOne: "tugma",
      matchMany: "mga tugma",
      keepPrivate: "Panatilihing pribado",
      noMatchTitle: "Walang rehiyong nakita",
      noMatchSub: "Subukan ang ibang baybay o pindutin ang “Ilagay sa mapa”.",
      active: "Aktibo",
      searchAllHint: "Mag-type ng pangalan ng bansa sa itaas upang hanapin lahat.",
      shareWithoutLocation: "Ibahagi nang walang lokasyon",
    },
    profile: {
      eyebrow: "Account",
      heading: "Profile",
      yourName: "Iyong pangalan",
      addYourName: "Ilagay ang iyong pangalan",
      saving: "Sine-save…",
      appLanguageSection: "Wika ng App",
      appLanguageHint:
        "Pinapalitan lamang nito ang wika ng app. Hiwalay ang pinili mong wika at salin ng Bibliya.",
      notifications: "Mga Abiso",
      notifCommitTitle: "May nangakong ipagdarasal ako",
      notifCommitSub: "Banayad na paalala kapag may sumama sa iyong panalangin",
      notifEncourageTitle: "May pampalakas-loob sa aking dasal",
      notifEncourageSub: "Kapag may nagpadala ng salita ng pag-asa sa iyo",
      notifFooter: "Hindi kami magpapadala ng abiso sa mga komento maliban kung inaprubahan mo.",
      myJourney: "Aking Paglalakbay",
      prayersRequested: "Mga hiniling",
      markedAnswered: "Mga sinagot",
      iPrayedFor: "Ipinagdasal ko",
      support: "Suporta",
      installApp: "I-install ang Selah Guided Way app",
      submitFeedback: "Magpadala ng puna",
      feedbackBug: "Bug",
      feedbackFeature: "Hiling na feature",
      feedbackContent: "Isyu sa nilalaman",
      feedbackOther: "Iba pa",
      helpFaq: "Tulong & FAQ",
      privacyTerms: "Privacy at Tuntunin",
      communityGuidelines: "Mga Alituntunin",
      aboutSelah: "Tungkol sa Selah Guided Way",
      aboutToast: "Selah Guided Way — Tahimik na espasyo para sa tapat na pananampalataya. v0.2",
      signOut: "Mag-sign out",
      deleteAccount: "Burahin ang account",
      deleteConfirm:
        "Permanenteng buburahin nito ang iyong mga session, highlight, panalangin, at setting.",
      cancel: "Kanselahin",
      yesDelete: "Oo, burahin",
      send: "Ipadala",
      sending: "Ipinapadala…",
      feedbackPlaceholder: "Sabihin sa amin ang nasa isip mo…",
    },
    home: {
      eyebrow: "Iyong Espasyo",
      greetingNamed: "Kumusta,",
      greetingDefault: "Maligayang pagbabalik.",
      whereToGo: "Saan mo gustong pumunta?",
      quickLaunchLabel: "Mabilisang punta",
      myJourney: "Aking Paglalakbay",
      statSavedScripture: "Naka-save na Talata",
      statActiveCommitments: "Aktibong pangako",
      statConnections: "Mga Koneksyon",
      tabSavedScripture: "Naka-save na Talata",
      tabMyPrayerList: "Aking Listahan ng Dasal",
      tabConnections: "Mga Koneksyon",
      openSavedPage: "Buksan lahat ng Naka-save",
      activeCommitmentsHeading: "Mga aktibong pangako sa dasal",
      myPostedPrayersHeading: "Aking mga ibinahaging dasal",
      incomingHeading: "Dumarating",
      matchedHeading: "Konektado",
      sentHeading: "Naipadala",
      connectionsPrivacyNote:
        "Mutual opt-in lamang — mananatiling anonymous ang dalawang panig hanggang parehong sumang-ayon.",
    },
    settings: {
      eyebrow: "Account at Mga Setting",
      heading: "Settings",
      subtitle: "Ayusin ang iyong profile, wika ng app, mga abiso, at account.",
    },
  },
};
