export type Lang = 'en' | 'or' | 'hi'

export const LANG_LABELS: Record<Lang, string> = {
  en: 'English',
  or: 'ଓଡ଼ିଆ',
  hi: 'हिन्दी',
}

export const REPORT_I18N: Record<
  Lang,
  {
    eyebrow: string
    heading: string
    subheading: string
    step1Photo: string
    uploadPhoto: string
    changePhoto: string
    step2Location: string
    useLiveGps: string
    findingGps: string
    trackLive: string
    stopTrack: string
    detectedPlace: string
    selectedLocation: string
    findingPlace: string
    addressPlaceholder: string
    searchPlaceholder: string
    step3Category: string
    step4Details: string
    titleLabel: string
    titlePlaceholder: string
    descLabel: string
    descPlaceholder: string
    optionalContact: string
    namePlaceholder: string
    contactPlaceholder: string
    privacyNote: string
    submitNew: string
    sameProblemTitle: string
    sameProblemBody: string
    away: string
    yesSame: string
    noSeparate: string
    trackTitle: string
    trackPlaceholder: string
    trackEyebrow: string
    receiptNew: string
    receiptLinked: string
    receiptNoteLinked: string
    receiptNoteNew: string
    categories: Record<
      'pothole' | 'streetlight' | 'garbage' | 'water' | 'drainage' | 'sidewalk' | 'other',
      string
    >
  }
> = {
  en: {
    eyebrow: 'Citizen Reporting · Bhubaneswar',
    heading: 'Report a local problem',
    subheading:
      'Add a photo and location so the right municipal team can fix it quickly.',
    step1Photo: '1. Photo of the problem',
    uploadPhoto: 'Take or upload photo',
    changePhoto: 'Change photo',
    step2Location: '2. Where is it?',
    useLiveGps: 'Use my live location',
    findingGps: 'Finding location…',
    trackLive: 'Track live',
    stopTrack: 'Stop tracking',
    detectedPlace: 'Detected live location',
    selectedLocation: 'Selected location',
    findingPlace: 'Finding place name…',
    addressPlaceholder: 'Street, landmark, or area name',
    searchPlaceholder: 'Search any street, landmark, colony, or city…',
    step3Category: '3. What kind of problem?',
    step4Details: '4. Short description',
    titleLabel: 'Headline',
    titlePlaceholder: 'e.g. Deep pothole near bus stop',
    descLabel: 'More details (optional)',
    descPlaceholder: 'Add a nearby landmark or why it is urgent.',
    optionalContact: 'Your details (optional — kept private for staff only)',
    namePlaceholder: 'Your name',
    contactPlaceholder: 'Phone or email for updates',
    privacyNote:
      'Your name and contact details are never shown on public pages.',
    submitNew: 'Submit report',
    sameProblemTitle: 'Is this the same problem?',
    sameProblemBody:
      'A neighbor recently reported a problem nearby. Adding your photo helps staff prioritize it faster.',
    away: 'away',
    yesSame: 'Yes, same problem',
    noSeparate: 'No, submit separately',
    trackTitle: 'Check your report',
    trackPlaceholder: 'Enter code, e.g. RPT-1002',
    trackEyebrow: 'Status lookup',
    receiptNew: 'Report received',
    receiptLinked: 'Added to existing report',
    receiptNoteLinked:
      'Your photo and note were saved with the existing issue.',
    receiptNoteNew: 'Sent to the right department with a service deadline.',
    categories: {
      pothole: 'Pothole',
      streetlight: 'Streetlight',
      garbage: 'Garbage',
      water: 'Water leak',
      drainage: 'Drainage',
      sidewalk: 'Sidewalk',
      other: 'Other',
    },
  },
  or: {
    eyebrow: 'ନାଗରିକ ଅଭିଯୋଗ · ଭୁବନେଶ୍ୱର',
    heading: 'ସ୍ଥାନୀୟ ସମସ୍ୟା ଜଣାନ୍ତୁ',
    subheading:
      'ଏକ ଫଟୋ ଓ ସ୍ଥାନ ଦିଅନ୍ତୁ ଯେପରି ସଠିକ୍ ପୌର ବିଭାଗ ଶୀଘ୍ର ସମାଧାନ କରିପାରିବ।',
    step1Photo: '୧. ସମସ୍ୟାର ଫଟୋ',
    uploadPhoto: 'ଫଟୋ ନିଅନ୍ତୁ କିମ୍ବା ଅପଲୋଡ୍ କରନ୍ତୁ',
    changePhoto: 'ଫଟୋ ବଦଳାନ୍ତୁ',
    step2Location: '୨. ଏହା କେଉଁଠି ଅଛି?',
    useLiveGps: 'ମୋର ବର୍ତ୍ତମାନର ସ୍ଥାନ ନିଅନ୍ତୁ',
    findingGps: 'ସ୍ଥାନ ଖୋଜା ଚାଲିଛି…',
    trackLive: 'ଲାଇଭ୍ ଟ୍ରାକ୍ କରନ୍ତୁ',
    stopTrack: 'ଟ୍ରାକ୍ ବନ୍ଦ କରନ୍ତୁ',
    detectedPlace: 'ମିଳିଥିବା ସ୍ଥାନ',
    selectedLocation: 'ବଛାଯାଇଥିବା ସ୍ଥାନ',
    findingPlace: 'ସ୍ଥାନର ନାମ ଖୋଜା ଚାଲିଛି…',
    addressPlaceholder: 'ରାସ୍ତା, ଲ୍ୟାଣ୍ଡମାର୍କ କିମ୍ବା ଅଞ୍ଚଳର ନାମ',
    searchPlaceholder: 'ରାସ୍ତା, ସ୍ଥାନ କିମ୍ବା କଲୋନୀ ଖୋଜନ୍ତୁ…',
    step3Category: '୩. ସମସ୍ୟାର ପ୍ରକାର କ’ଣ?',
    step4Details: '୪. ସଂକ୍ଷିପ୍ତ ବିବରଣୀ',
    titleLabel: 'ଶୀର୍ଷକ',
    titlePlaceholder: 'ଯଥା: ବସ୍ ଷ୍ଟପ୍ ପାଖରେ ବଡ଼ ଖାଲ',
    descLabel: 'ଅଧିକ ବିବରଣୀ (ଐଚ୍ଛିକ)',
    descPlaceholder: 'ନିକଟସ୍ଥ ଚିହ୍ନ ବା ଜରୁରୀ ହେବାର କାରଣ ଲେଖନ୍ତୁ।',
    optionalContact: 'ଆପଣଙ୍କ ତଥ୍ୟ (ଐଚ୍ଛିକ — କେବଳ କର୍ମଚାରୀଙ୍କ ପାଇଁ ଗୋପନୀୟ)',
    namePlaceholder: 'ଆପଣଙ୍କ ନାମ',
    contactPlaceholder: 'ଫୋନ୍ କିମ୍ବା ଇମେଲ୍',
    privacyNote: 'ଆପଣଙ୍କ ନାମ ଓ ଫୋନ୍ ନମ୍ବର ସାର୍ବଜନୀନ ପୃଷ୍ଠାରେ ଦେଖାଯିବ ନାହିଁ।',
    submitNew: 'ଅଭିଯୋଗ ପଠାନ୍ତୁ',
    sameProblemTitle: 'ଏହା କି ସେହି ଏକା ସମସ୍ୟା?',
    sameProblemBody:
      'ନିକଟରେ ଆଉ ଜଣେ ନାଗରିକ ଏହି ସ୍ଥାନରେ ସମାନ ସମସ୍ୟା ଜଣାଇଛନ୍ତି। ଆପଣଙ୍କ ଫଟୋ ଯୋଡ଼ିଲେ ଶୀଘ୍ର ସମାଧାନ ହେବ।',
    away: 'ଦୂରରେ',
    yesSame: 'ହଁ, ସେହି ଏକା ସମସ୍ୟା',
    noSeparate: 'ନା, ଅଲଗା ପଠାନ୍ତୁ',
    trackTitle: 'ଅଭିଯୋଗର ସ୍ଥିତି ଦେଖନ୍ତୁ',
    trackPlaceholder: 'କୋଡ୍ ଲେଖନ୍ତୁ, ଯଥା RPT-1002',
    trackEyebrow: 'ସ୍ଥିତି ଯାଞ୍ଚ',
    receiptNew: 'ଅଭିଯୋଗ ଗ୍ରହଣ ହେଲା',
    receiptLinked: 'ପୂର୍ବ ଅଭିଯୋଗରେ ଯୋଡ଼ାଗଲା',
    receiptNoteLinked: 'ଆପଣଙ୍କ ଫଟୋ ଓ ବିବରଣୀ ପୂର୍ବ ଅଭିଯୋଗ ସହ ସୁରକ୍ଷିତ ରହିଛି।',
    receiptNoteNew: 'ସଠିକ୍ ବିଭାଗକୁ ସମୟ ସୀମା ସହ ପଠାଯାଇଛି।',
    categories: {
      pothole: 'ରାସ୍ତା ଖାଲ',
      streetlight: 'ଷ୍ଟ୍ରିଟ୍ ଲାଇଟ୍',
      garbage: 'ଆବର୍ଜନା',
      water: 'ପାଣି ଲିକ୍',
      drainage: 'ନାଳ ଅବରୋଧ',
      sidewalk: 'ଫୁଟପାଥ୍',
      other: 'ଅନ୍ୟାନ୍ୟ',
    },
  },
  hi: {
    eyebrow: 'नागरिक शिकायत · भुवनेश्वर',
    heading: 'स्थानीय समस्या की रिपोर्ट करें',
    subheading:
      'एक फ़ोटो और स्थान जोड़ें ताकि सही नगर निगम विभाग इसे जल्दी ठीक कर सके।',
    step1Photo: '1. समस्या की फ़ोटो',
    uploadPhoto: 'फ़ोटो लें या अपलोड करें',
    changePhoto: 'फ़ोटो बदलें',
    step2Location: '2. समस्या कहाँ है?',
    useLiveGps: 'मेरा वर्तमान स्थान उपयोग करें',
    findingGps: 'स्थान खोजा जा रहा है…',
    trackLive: 'लाइव ट्रैक करें',
    stopTrack: 'ट्रैकिंग रोकें',
    detectedPlace: 'पहचाना गया स्थान',
    selectedLocation: 'चुना गया स्थान',
    findingPlace: 'जगह का नाम खोजा जा रहा है…',
    addressPlaceholder: 'सड़क, लैंडमार्क या इलाके का नाम',
    searchPlaceholder: 'कोई भी सड़क, लैंडमार्क या कॉलोनी खोजें…',
    step3Category: '3. समस्या किस प्रकार की है?',
    step4Details: '4. संक्षिप्त विवरण',
    titleLabel: 'शीर्षक',
    titlePlaceholder: 'जैसे: बस स्टॉप के पास गहरा गड्ढा',
    descLabel: 'अधिक जानकारी (वैकल्पिक)',
    descPlaceholder: 'पास की पहचान या यह क्यों ज़रूरी है, लिखें।',
    optionalContact: 'आपका विवरण (वैकल्पिक — केवल कर्मचारियों के लिए निजी)',
    namePlaceholder: 'आपका नाम',
    contactPlaceholder: 'अपडेट के लिए फ़ोन या ईमेल',
    privacyNote: 'आपका नाम और संपर्क विवरण सार्वजनिक पेज पर नहीं दिखते।',
    submitNew: 'रिपोर्ट भेजें',
    sameProblemTitle: 'क्या यह वही समस्या है?',
    sameProblemBody:
      'पास में किसी ने हाल ही में यही समस्या दर्ज की है। अपनी फ़ोटो जोड़ने से काम तेज़ी से पूरा होगा।',
    away: 'दूर',
    yesSame: 'हाँ, वही समस्या है',
    noSeparate: 'नहीं, अलग से भेजें',
    trackTitle: 'अपनी रिपोर्ट जांचें',
    trackPlaceholder: 'कोड दर्ज करें, जैसे RPT-1002',
    trackEyebrow: 'स्थिति जांच',
    receiptNew: 'रिपोर्ट दर्ज हो गई',
    receiptLinked: 'मौजूदा रिपोर्ट में जोड़ा गया',
    receiptNoteLinked: 'आपकी फ़ोटो और नोट मौजूदा मामले में सुरक्षित हैं।',
    receiptNoteNew: 'सही विभाग को समय सीमा के साथ भेज दिया गया है।',
    categories: {
      pothole: 'गड्ढा',
      streetlight: 'स्ट्रीट लाइट',
      garbage: 'कचरा',
      water: 'पानी रिसाव',
      drainage: 'नाला जाम',
      sidewalk: 'फुटपाथ',
      other: 'अन्य',
    },
  },
}
