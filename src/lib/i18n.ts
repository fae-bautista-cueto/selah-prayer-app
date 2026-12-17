/**
 * App-wide UI localization for Selah:
 *   - en: English
 *   - fi: Suomi (Finnish)
 *   - tl: Tagalog (Filipino)
 */

export type AppLanguage = "en" | "fi" | "tl";

export const APP_LANGUAGE_OPTIONS: Array<{
  code: AppLanguage;
  nativeLabel: string;
  englishLabel: string;
  shortLabel: string;
  defaultBibleId: string;
  defaultBibleLabel: string;
}> = [
  {
    code: "en",
    nativeLabel: "English",
    englishLabel: "English",
    shortLabel: "EN",
    defaultBibleId: "web",
    defaultBibleLabel: "World English Bible",
  },
  {
    code: "fi",
    nativeLabel: "Suomi",
    englishLabel: "Finnish",
    shortLabel: "FI",
    defaultBibleId: "fin_wp",
    defaultBibleLabel: "Raamattu (1933/38)",
  },
  {
    code: "tl",
    nativeLabel: "Tagalog",
    englishLabel: "Filipino",
    shortLabel: "TL",
    defaultBibleId: "tgl_bib",
    defaultBibleLabel: "Ang Salita ng Diyos",
  },
];

export type Dictionary = {
  nav: {
    truth: string;
    truthShort: string;
    truthDesc: string;
    bible: string;
    bibleShort: string;
    bibleDesc: string;
    prayerMap: string;
    prayerMapShort: string;
    prayerMapDesc: string;
    prayerBoard: string;
    prayerBoardShort: string;
    prayerBoardDesc: string;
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
    exploreTitle: string;
    exploreSub: string;
    newSearch: string;
    topicOverview: string;
    relatedThemes: string;
    savedVerses: string;
    noSavedYet: string;
    readChapter: string;
    copy: string;
    copied: string;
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
    refresh: string;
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
    markAnswered: string;
    answeredBadge: string;
    responses: string;
  };
  prayerMap: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    sharePrayer: string;
    tapToPin: string;
    chooseRegion: string;
    search: string;
  };
  profile: {
    eyebrow: string;
    heading: string;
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
    submitFeedback: string;
    helpFaq: string;
    privacyTerms: string;
    communityGuidelines: string;
    aboutSelah: string;
    signOut: string;
    deleteAccount: string;
    deleteConfirm: string;
    cancel: string;
    yesDelete: string;
    send: string;
    sending: string;
    feedbackPlaceholder: string;
  };
};

export const TRANSLATIONS: Record<AppLanguage, Dictionary> = {
  en: {
    nav: {
      truth: "Truth",
      truthShort: "Truth",
      truthDesc: "Scripture for what you're going through",
      bible: "Bible",
      bibleShort: "Bible",
      bibleDesc: "Read all 66 books & highlight verses",
      prayerMap: "Prayer Map",
      prayerMapShort: "Map",
      prayerMapDesc: "Pray with believers around the world",
      prayerBoard: "Prayer Board",
      prayerBoardShort: "Prayers",
      prayerBoardDesc: "Pray, encourage & commit to requests",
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
      navigateSelah: "Navigate Selah",
      overview: "Selah Overview",
      guidelines: "Community Guidelines",
      help: "Help & FAQ",
      privacy: "Privacy & Terms",
      appLanguage: "App language",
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
      exploreTitle: "Explore common questions",
      exploreSub: "Tap any topic to open verified Scripture passages.",
      newSearch: "New search",
      topicOverview: "Topic overview",
      relatedThemes: "Related themes:",
      savedVerses: "Saved passages",
      noSavedYet: "Tap Bookmark on any passage to keep it here.",
      readChapter: "Read chapter",
      copy: "Copy",
      copied: "Copied",
    },
    bible: {
      eyebrow: "Bible",
      heading: "Read the whole story.",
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
      refresh: "Refresh",
      tabs: {
        all: "All",
        open: "Open",
        answered: "Answered",
        mine: "Mine",
        prayed: "Prayed",
      },
      praying: "Praying",
      pray: "Pray",
      commit: "Commit",
      committed: "Committed",
      encourage: "Encourage",
      markAnswered: "Mark answered",
      answeredBadge: "Answered",
      responses: "Responses",
    },
    prayerMap: {
      eyebrow: "Global Prayer",
      heading: "Prayer Map",
      subtitle: "Tap a country to read and pray with believers around the world.",
      sharePrayer: "Share a prayer",
      tapToPin: "Tap map to pin",
      chooseRegion: "Choose a region",
      search: "Search",
    },
    profile: {
      eyebrow: "Account",
      heading: "Profile",
      appLanguageSection: "App Language",
      appLanguageHint: "Switches app menus and pairs your default Bible translation.",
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
      submitFeedback: "Submit feedback",
      helpFaq: "Help & FAQ",
      privacyTerms: "Privacy & Terms",
      communityGuidelines: "Community Guidelines",
      aboutSelah: "About Selah",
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
  },

  fi: {
    nav: {
      truth: "Totuus",
      truthShort: "Totuus",
      truthDesc: "Raamatun sanaa elämäntilanteeseesi",
      bible: "Raamattu",
      bibleShort: "Raamattu",
      bibleDesc: "Lue kaikki 66 kirjaa ja korosta jakeita",
      prayerMap: "Rukouskartta",
      prayerMapShort: "Kartta",
      prayerMapDesc: "Rukoile uskovien kanssa ympäri maailmaa",
      prayerBoard: "Rukousseinä",
      prayerBoardShort: "Rukoukset",
      prayerBoardDesc: "Rukoile, rohkaise ja sitoudu rukoukseen",
      profile: "Profiili",
      profileShort: "Profiili",
      profileDesc: "Tili, tilastot ja kieliasetukset",
      spaces: "Osio",
      more: "Lisää",
      menu: "Valikko",
      signIn: "Kirjaudu",
      signInOrCreate: "Kirjaudu tai luo tili",
      signOut: "Kirjaudu ulos",
      hello: "Hei,",
      navigateSelah: "Siirry Selahissa",
      overview: "Selahin esittely",
      guidelines: "Yhteisön ohjeet",
      help: "Ohje & UKK",
      privacy: "Tietosuoja ja ehdot",
      appLanguage: "Sovelluksen kieli",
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
      exploreTitle: "Yleisiä aiheita",
      exploreSub: "Napauta aihetta lukeaksesi siihen liittyviä Raamatun kohtia.",
      newSearch: "Uusi haku",
      topicOverview: "Aiheen yleiskatsaus",
      relatedThemes: "Liittyvät aiheet:",
      savedVerses: "Tallennetut kohdat",
      noSavedYet: "Tallenna jakeita kirjanmerkillä, niin löydät ne täältä.",
      readChapter: "Lue luku",
      copy: "Kopioi",
      copied: "Kopioitu",
    },
    bible: {
      eyebrow: "Raamattu",
      heading: "Lue koko kertomus.",
      readingIn: "Valittu käännös:",
      tapVersionHint: "Vaihda kieli tai Raamatun käännös yläpuolelta.",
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
      switchToDefault: "Vaihda Raamattuun",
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
      refresh: "Päivitä",
      tabs: {
        all: "Kaikki",
        open: "Avoimet",
        answered: "Vastatut",
        mine: "Omat",
        prayed: "Rukoilin",
      },
      praying: "Rukoilen",
      pray: "Rukoile",
      commit: "Sitoudu",
      committed: "Sitouduttu",
      encourage: "Rohkaise",
      markAnswered: "Merkitse vastatuksi",
      answeredBadge: "Vastattu",
      responses: "Vastaukset",
    },
    prayerMap: {
      eyebrow: "Maailman rukous",
      heading: "Rukouskartta",
      subtitle: "Napauta maata lukeaksesi ja rukoillaksesi uskovien puolesta eri puolilla maailmaa.",
      sharePrayer: "Jaa rukousaihe",
      tapToPin: "Merkitse kartalle",
      chooseRegion: "Valitse alue",
      search: "Hae",
    },
    profile: {
      eyebrow: "Tili",
      heading: "Profiili",
      appLanguageSection: "Sovelluksen kieli",
      appLanguageHint: "Vaihtaa sovelluksen kielen ja oletusarvoisen Raamatun käännöksen.",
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
      submitFeedback: "Lähetä palautetta",
      helpFaq: "Ohje & UKK",
      privacyTerms: "Tietosuoja ja ehdot",
      communityGuidelines: "Yhteisön ohjeet",
      aboutSelah: "Tietoja Selahista",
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
  },

  tl: {
    nav: {
      truth: "Katotohanan",
      truthShort: "Truth",
      truthDesc: "Salita ng Diyos para sa pinagdadaanan mo",
      bible: "Bibliya",
      bibleShort: "Bibliya",
      bibleDesc: "Basahin ang 66 na aklat at i-highlight ang mga talata",
      prayerMap: "Mapa ng Panalangin",
      prayerMapShort: "Mapa",
      prayerMapDesc: "Manalangin kasama ang mga kapatid sa buong mundo",
      prayerBoard: "Panalangin",
      prayerBoardShort: "Dasal",
      prayerBoardDesc: "Manalangin, magpalakas ng loob at magbahagi",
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
      navigateSelah: "Maglibot sa Selah",
      overview: "Tungkol sa Selah",
      guidelines: "Mga Alituntunin",
      help: "Tulong & FAQ",
      privacy: "Privacy at Tuntunin",
      appLanguage: "Wika ng app",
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
      exploreTitle: "Mga karaniwang tanong",
      exploreSub: "Pindutin ang anumang paksa upang makita ang mga talata sa Bibliya.",
      newSearch: "Bagong hanap",
      topicOverview: "Buod ng paksa",
      relatedThemes: "Kaugnay na paksa:",
      savedVerses: "Mga naka-save na talata",
      noSavedYet: "Pindutin ang Bookmark sa anumang talata para ma-save dito.",
      readChapter: "Basahin ang kabanata",
      copy: "Kopyahin",
      copied: "Nakopya",
    },
    bible: {
      eyebrow: "Bibliya",
      heading: "Basahin ang buong kuwento.",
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
      switchToDefault: "Lumipat sa Tagalog",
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
      refresh: "I-refresh",
      tabs: {
        all: "Lahat",
        open: "Bukas",
        answered: "Sinagot",
        mine: "Akin",
        prayed: "Ipinagdasal",
      },
      praying: "Nananalangin",
      pray: "Ipagdasal",
      commit: "Mangako",
      committed: "Nangako",
      encourage: "Palakasin",
      markAnswered: "Markahang sinagot",
      answeredBadge: "Sinagot",
      responses: "Mga tugon",
    },
    prayerMap: {
      eyebrow: "Pandaigdigang Panalangin",
      heading: "Mapa ng Panalangin",
      subtitle: "Pindutin ang isang bansa upang makibasa at manalangin kasama ng iba.",
      sharePrayer: "Magbahagi ng dasal",
      tapToPin: "Pindutin ang mapa",
      chooseRegion: "Pumili ng rehiyon",
      search: "Hanapin",
    },
    profile: {
      eyebrow: "Account",
      heading: "Profile",
      appLanguageSection: "Wika ng App",
      appLanguageHint: "Pinapalitan ang wika ng app at ang pangunahing salin ng Bibliya.",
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
      submitFeedback: "Magpadala ng puna",
      helpFaq: "Tulong & FAQ",
      privacyTerms: "Privacy at Tuntunin",
      communityGuidelines: "Mga Alituntunin",
      aboutSelah: "Tungkol sa Selah",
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
  },
};
