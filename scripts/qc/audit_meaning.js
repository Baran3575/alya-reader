// İki dilli anlam, kutupluluk (polarity) ve kalke denetimi (Cilt 4 – 12, salt okunur).
// Kullanım: node scripts/qc/audit_meaning.js [--vol <cilt>] [--json] [--check]
const fs = require('fs');
const { VOLUME_KEYS, VOLUMES } = require('../lib/volumes');
const { extractCleanSourceParagraphs, alignParagraphsOnPage } = require('../translate_llm');

const STANDALONE_CN_RE = /^\s*\(?ÇN\s*:/iu;

// 1. Sarkastik İngilizce ret kalıpları ("Like hell", "No way in hell", "The hell <özne>", "my ass", bağımsız "As if")
const EN_HELL_DENIAL_RE =
  /(?<!\p{L})(?:like\s+hell|no\s+way\s+in\s+hell)(?!\p{L})|(?:^|[“"‘'—–]\s*|[.!?]\s+)the\s+hell\s+(?:i|you|he|she|it|we|they)(?:\s+(?:am|are|is|was|were|will|would|can|could|do|did|does|have|had|shall|should|might|say|care|won[’']t)|[’'](?:m|re|s|ll|d|ve))(?!\p{L})/iu;
const TR_LITERAL_HELL_RE = /(?<!\p{L})cehennem\p{L}*/iu;

// Bedensel/deyimsel "my ass" kullanımlarını hariç tut ("got off my ass", "kick my ass", "pain in my ass")
const EN_PHYSICAL_MY_ASS_RE =
  /(?<!\p{L})(?:off|on|up|out\s+of|kick(?:ing|ed|s)?|kiss(?:ing|ed)?|save(?:d|s)?|saving|cover(?:ing|ed)?|haul(?:ing|ed)?|drag(?:ging|ged)?|bust(?:ing|ed)?|pain\s+in|flat\s+on|land(?:ed|ing)?\s+on|smack(?:ed)?|slap(?:ped)?|hit|hurt(?:s)?|ach(?:e|es|ed|ing))\s+my\s+ass(?!\p{L})/iu;
const EN_SARCASTIC_MY_ASS_RE =
  /(?:[”"’']\s*my\s+ass(?!\p{L})|(?:^|[“"‘'—–]\s*)my\s+ass\s*[!?.…,;”"’']|(?<!\p{L})\p{L}[\p{L}'’-]*\s+my\s+ass\s*[!?.…,;”"’'])/iu;
const TR_LITERAL_ASS_CALQUE_RE = /(?<!\p{L})(?:kıçım\p{L}*|götüm\p{L}*|popom\p{L}*)(?!\p{L})/iu;
const TR_SARCASTIC_ASS_STANDALONE_RE =
  /(?:[”"’']\s*kıçım\p{L}*|(?:^|[“"‘'—–]\s*)kıçım\p{L}*\s*[!?.…,;”"’']|(?<!\p{L})(?:beyefendi|centilmen|erkek\s+arkadaş\p{L}*)\s+kıçım\p{L}*)/iu;

const EN_STANDALONE_AS_IF_RE =
  /(?:^|[“"‘'—–]|[.!?]\s+)(?:yeah,\s*|hah,\s*|pfft,\s*|ha,\s*)?as\s+if\s*[.!?,…”"’']/iu;
const TR_STANDALONE_SANKI_CALQUE_RE =
  /(?:^|[“"‘'—–]|[.!?]\s+)(?:evet\s*,?\s*)?sanki\s*[.!?…”"’']/iu;

// Türkçe ret / olumsuzluk / alaycı reddiye belirteçleri
const TR_REJECTION_LEXICAL_RE =
  /(?<!\p{L})(?:değil\p{L}*|yok(?:tur)?|asla|hayır|hiçbir|hiç\s+de|olmaz|olamaz|imkânsız\p{L}*|mümkün\s+değil|ne\s+münasebet|hadi\s+oradan|çok\s+beklersin\p{L}*|ne\s+gezer|yok\s+daha\s+neler|nah|saçmalama\p{L}*|başlatma\p{L}*|unut\s+onu|hayatta\s+olmaz|aklından\s+bile\s+geçirme|işi\s+yok|alakası\s+yok|olur\s+mu\s+öyle\s+şey|külahıma\s+anlat\p{L}*|pabucumun|palavra\p{L}*|kimi\s+kandırıyor\p{L}*|neresi|neyine|güya|sözde|ne\s+\p{L}+\s+ama)(?!\p{L})/iu;
// Olumlu veya isim-fiil / zarf-fiil sahte olumsuzluklarını dışla (tamam, komedi, konuşmam, başlamam, yamamaya, giymiş, duymuş, doğruymuş, düşünmeden)
const TR_VERBAL_NEG_FALSE_POSITIVE_RE =
  /(?<!\p{L})(?:tamam|komedi|konuşmam|başlamam|yamamaya|giymiş|duymuş|doğruymuş)(?!\p{L})/giu;
const TR_VERBAL_NEG_RE =
  /(?<!\p{L})\p{L}{2,}(?:ma|me)(?:m|z|zsın|zsin|yız|yiz|zler|dım|dim|dık|dik|dı|di|mış|miş|yacak|yecek|yacaktı|yecekti|sın|sin|mak|mek)(?!\p{L})|(?<!\p{L})\p{L}{2,}(?:mama|meme)(?:ya|ye)(?!\p{L})|(?<!\p{L})\p{L}{2,}(?:mıyor|miyor|muyor|müyor|amam|emem|amaz\p{L}*|emez\p{L}*|amad\p{L}*|emed\p{L}*|mayıp|meyip)(?!\p{L})/iu;

// 2. "quote unquote" -> "alıntı" kalkesi
const EN_QUOTE_UNQUOTE_RE = /(?<!\p{L})quote[- ]*(?:un|on)[- ]*quote(?!\p{L})/iu;
const TR_LITERAL_ALINTI_RE = /(?<!\p{L})alıntı\p{L}*/iu;

// 3. "barely / scarcely / hardly ... when / before" ve "barely stopped/kept/held ... from" tersine çevirmesi
const EN_BARELY_WHEN_RE =
  /(?<!\p{L})(?:had\s+)?(?:barely|scarcely|hardly)(?!\p{L})[^.!?]{1,110}(?<!\p{L})(?:when|before)(?!\p{L})/iu;
const EN_BARELY_RESTRAINT_RE =
  /(?<!\p{L})(?:had\s+)?(?:barely|scarcely|hardly)\s+(?:stopped|kept|held|restrained|prevented|managed\s+to\s+stop)(?!\p{L})/iu;
const TR_BARELY_NEGATED_EVENT_RE =
  /(?<!\p{L})(?:aklından\s+bile\s+geçme\p{L}*|bile\s+\p{L}*(?:mamıştı|memişti|mamış\s+olan|memiş\s+olan)|henüz\s+[^.!?]{0,60}\p{L}*(?:mamıştı|memişti|mamış\s+olan|memiş\s+olan)|\p{L}{2,}(?:mamış|memiş)\s+olan)(?!\p{L})/iu;
const TR_BARELY_FAILED_RESTRAINT_RE =
  /(?<!\p{L})(?:alıkoyamad\p{L}*|kendini\s+alam\p{L}*|kendini\s+tutamad\p{L}*|engel\s+olamad\p{L}*)(?!\p{L})/iu;
const TR_TEMPORAL_IMMEDIACY_RE =
  /(?<!\p{L})(?:daha\s+yeni|henüz|ancak|geçmişti\s+ki|olmuştu\s+ki|etmişti\s+ki|varmıştı\s+ki|demişti\s+ki|düşmüştü\s+ki|başlamıştı\s+ki|bitirmişti\s+ki|çıkmıştı\s+ki|\p{L}+(?:masıyla|mesiyle)\s+[^.!?]{1,80}(?:bir\s+oldu|ki))(?!\p{L})/iu;

// 4. "Much less would/could/did..." veya olumsuz + "much less" kapsam tersine çevirmesi
const EN_INVERTED_MUCH_LESS_RE =
  /(?:^|[.!?]\s+)much\s+less\s+(?:would|could|should|did|do|does|can|will|had|dare)\b|(?<!\p{L})(?:never|not|no\s+one|nobody|nothing|hardly|barely|scarcely)(?!\p{L})[^.!?]{0,120},\s*much\s+less\s+(?:would|could|dare|interfere|challenge|do|say|go|make|take|touch)/iu;
const TR_AFFIRMATIVE_COK_DAHA_AZ_RE =
  /(?<!\p{L})çok\s+daha\s+az\b[^.!?]{0,80}(?<!\p{L})(?:vardır|eder(?:di)?|olur(?:du)?|yapabilir\p{L}*|cesaret\p{L}*\s+vardır)(?!\p{L})/iu;

// 4b. Ek kutupluluk, deyim ve sıralı zamir (the former / the latter) kalkeleri
const EN_DIDNT_JUST_BECAUSE_RE =
  /(?<!\p{L})(?:didn[’']t|did\s+not)\s+just\b[^.!?]{1,100}(?<!\p{L})because(?!\p{L})/iu;
const TR_DIDNT_JUST_SPLIT_FLIP_RE =
  /(?<!\p{L})\p{L}{2,}(?:madı|medi)\s+ve\s+[^.!?]{1,80}(?<!\p{L})(?:kabul\s+etti|onayladı|uydu|gitti|yaptı|geçti)(?!\p{L})/iu;

const EN_COULDNT_BRING_RE =
  /(?<!\p{L})(?:couldn[’']t|could\s+not)\s+bring\s+(?:him|her|my|them|your|our)sel(?:f|ves)\s+to\b/iu;
const TR_COULDNT_BRING_INVERTED_RE =
  /(?<!\p{L})kendini\s+(?:alam\p{L}*|alıkoyam\p{L}*)(?!\p{L})/iu;

const EN_FRUSTRATIVE_ONLY_FOR_RE =
  /(?:,|…|—|–|\.\.\.)\s*only\s+for\s+[^.!?]{1,160}(?<!\p{L})to\s+\p{L}+/iu;
const TR_FRUSTRATIVE_ONLY_FOR_CALQUE_RE =
  /(?:(?<!\p{L})(?:yalnızca|sadece)\s+[^.!?]{1,140}(?<!\p{L})için(?!\p{L})|(?:…|\.\.\.|—)\s*[^.!?]{1,140}(?:ması|mesi|maları|meleri)\s+için(?!\p{L}))/iu;

const EN_ANYTHING_BUT_RE = /(?<!\p{L})anything\s+but(?!\p{L})/iu;
const TR_DISINDA_HER_SEY_RE = /(?<!\p{L})dışında\s+her\s+şey(?!\p{L})/iu;

const EN_TELL_ME_ABOUT_IT_RE =
  /(?:^|[“"‘'—–]\s*|[.!?]\s+)tell\s+me\s+about\s+it\s*[.!?,…”"’']/iu;
const TR_BANA_ANLAT_CALQUE_RE =
  /(?:^|[“"‘'—–]\s*|[.!?]\s+)bana\s+(?:ondan\s+|bunu\s+)?anlat\p{L}*\s*[.!?,…”"’']/iu;

const EN_FORMER_LATTER_RE = /(?<!\p{L})the\s+(?:former|latter)(?!\p{L})/iu;
const EN_FORMER_MASOCHIST_EXCLUSION_RE =
  /(?<!\p{L})of\s+course,\s*the\s+former\.\s*i\s+am\s+not\s+a\s+masochist(?!\p{L})/iu;
const TR_ORDINAL_REFERENT_CALQUE_RE =
  /(?<!\p{L})(?:[eE]skisi\p{L}*|[eE]skinin|[iİ]lki\p{L}*|[bB]irincisi\p{L}*|[iİ]kincisi\p{L}*)(?!\p{L})/u;

// 5. Sızmış OCR / ligatür kalıntıları (*nif* vb.)
const TR_LEAKED_NIF_RE = /\*nif\*/iu;

// 5b. Kaynakta karşılığı olmayan romantik hitap / sevgi sözcüğü halüsinasyonları ("Okay." -> "Tamam aşkım.")
const TR_ROMANTIC_ENDEARMENT_RE = /(?<!\p{L})(?:aşkım|tatlım|bebeğim|sevgilim)(?!\p{L})/iu;
const EN_ROMANTIC_ENDEARMENT_RE =
  /(?<!\p{L})(?:honey|darling|sweetheart|sweetie|babe|baby|my\s+love|beloved|dear(?:ie|est)?|lover|boyfriend|girlfriend|cutie|sugar|hun)(?!\p{L})/iu;

// 6. Hane/hizmetkâr rolleri, okul sınıf/kıdem hiyerarşisi ve akrabalık kalkeleri
const EN_MISTRESS_RE = /(?<!\p{L})mistress(?:es)?(?!\p{L})/iu;
const TR_METRES_CALQUE_RE = /(?<!\p{L})metres\p{L}*(?!\p{L})/iu;

const EN_MASTER_RE = /(?<!\p{L})masters?(?:[’']s)?(?!\p{L})/iu;
const EN_MASTER_VALID_EXCLUSION_RE =
  /(?<!\p{L})(?:master\s+of\s+(?:his|her|their|one[’']s)\s+craft|master\s+at\b|manage(?:d|s)?\s+to\s+master\b|if\s+\p{L}+\s+master\b|game\s+master(?:[’']s)?|guild\s*master(?:[’']s)?|master[’']s\s+armor)(?!\p{L})/iu;
const TR_USTA_ROLE_CALQUE_RE = /(?<!\p{L})usta(?:lık\p{L}*|lığ\p{L}*|lar\p{L}*|s\p{L}*|m\p{L}*|n\p{L}*|y\p{L}*|d\p{L}*)?(?!\p{L})/iu;
const TR_USTA_CRAFT_VALID_RE = /(?<!\p{L})(?:ustalıkla|ustaca|ustalaş\p{L}*|işinin\s+ustas\p{L}*|oyun\s+ustas\p{L}*|lonca\s+ustas\p{L}*)(?!\p{L})/iu;
const TR_UNTRANSLATED_MASTER_RE = /(?<!\p{L})Master(?:[’']\p{L}+)?(?!\p{L})/u;

const EN_OL_EPITHET_RE = /(?<!\p{L})ol[’'](?=\s+\p{L})/iu;
const EN_SENIOR_RE = /(?<!\p{L})seniors?(?!\p{L})/iu;
const EN_OLDER_TEEN_RE =
  /(?<!\p{L})(?:older\s+than\s+\p{L}+|older\s+lady|someone\s+younger\b[^.!?]{0,80}\bsomeone\s+older)(?!\p{L})/iu;
const EN_ELDERLY_ALUMNUS_EXCLUSION_RE =
  /(?<!\p{L})(?:oldest\s+and\s+most\s+senior|senior\s+citizen|elderly)(?!\p{L})/iu;
const TR_YASLI_IHTIYAR_RE = /(?<!\p{L})(?:yaşlı\p{L}*|ihtiyar\p{L}*)(?!\p{L})/iu;
const TR_TEARY_EYES_RE = /(?<!\p{L})yaşlı\s+göz\p{L}*/iu;

const EN_SCHOOL_YEAR_GRADE_RE =
  /(?<!\p{L})(?:first|second|third|1st|2nd|3rd)[-\s]+years?(?!\p{L})/iu;
const EN_SCHOOL_YEAR_TEMPORAL_EXCLUSION_RE =
  /(?<!\p{L})(?:while\s+still\s+in\s+the\s+first\s+year\s+of\s+high\s+school|opening\s+ceremony\s+of\s+the\s+first\s+year\s+of\s+high\s+school|winter\s+of\s+(?:our|his|her|my)\s+first\s+year\s+of\s+high\s+school|third\s+year\s+of\s+serialization|since\s+my\s+second\s+year\s+of\s+junior\s+high)(?!\p{L})/iu;
const TR_GRADE_YIL_CALQUE_RE =
  /(?<!\p{L})(?:(?:birinci|ikinci|üçüncü|ilk|1\.|2\.|3\.)\s+yıl\p{L}*|(?:birinci|ikinci|üçüncü)\s+(?:ve|ya\s+da|veya)\s+(?:ikinci|üçüncü)\s+yıl\p{L}*)(?!\p{L})/iu;

const EN_UPPER_RANK_RE = /(?<!\p{L})(?:upperclassm[ae]n|seniors?)(?!\p{L})/iu;
const EN_LOWER_RANK_RE = /(?<!\p{L})(?:underclassm[ae]n|lowerclassm[ae]n|juniors?)(?!\p{L})/iu;
const TR_ALT_SINIF_RE = /(?<!\p{L})alt\s+sınıf\p{L}*(?!\p{L})/iu;
const TR_UST_SINIF_RE = /(?<!\p{L})(?:üst\s+sınıf\p{L}*|son\s+sınıf\p{L}*)(?!\p{L})/iu;

const EN_PATERNAL_GRANDFATHER_RE = /(?<!\p{L})paternal\s+grandfather(?!\p{L})/iu;
const EN_PATERNAL_GRANDPARENTS_RE = /(?<!\p{L})paternal\s+grandparents?(?!\p{L})/iu;
const EN_UNCLE_NAOTAKA_RE = /(?<!\p{L})(?:uncle[\s….,—–-]*naotaka|naotaka[\s….,—–-]*uncle)(?!\p{L})/iu;
const EN_HEADMASTER_GRANDDAUGHTER_RE = /(?<!\p{L})headmaster[’']s\s+granddaughter(?!\p{L})/iu;
const EN_GRANDSON_NEPHEW_NAOTAKA_RE =
  /(?<!\p{L})grandson[^.!?]{0,40}nephew[,\s]+naotaka(?!\p{L})/iu;
const EN_SISTER_IN_LAW_CUT_IT_RE =
  /(?<!\p{L})cut\s+it\s+(?:out\s+)?as\s+my\s+sister-in-law(?!\p{L})/iu;

// 7. İngilizce-Türkçe yalancı eşdeğerler (false friends) ve deyim kalkeleri (idiom calques)
// 7a. False friends (6 kural)
const EN_SYMPATHETIC_RE = /(?<!\p{L})sympath(?:etic(?:ally)?|y|iz(?:e|ed|es|ing))(?!\p{L})/iu;
const TR_SEMPATI_CALQUE_RE = /(?<!\p{L})sempati\p{L}*(?!\p{L})/iu;

const EN_FIGURE_RE = /(?<!\p{L})figures?(?!\p{L})/iu;
const EN_FIGURE_VALID_LOANWORD_RE =
  /(?<!\p{L})(?:leading|public|father|mother|authority|central|historical|key|iconic|character|action|scale|anime|collectible|miniature|plastic|pvc)\s+figures?(?!\p{L})|(?<!\p{L})figures?\s+of\s+(?:a\s+)?(?:father|mother|authority)(?!\p{L})/iu;
const TR_FIGUR_CALQUE_RE = /(?<!\p{L})figür\p{L}*(?!\p{L})/iu;

const EN_NERVOUS_RE = /(?<!\p{L})nervous(?:ly|ness)?(?!\p{L})/iu;
const TR_SINIRLI_CALQUE_RE = /(?<!\p{L})(?:sinirli\p{L}*|sinirlen\p{L}*)(?!\p{L})/iu;
const EN_ANGRY_COOCCUR_RE = /(?<!\p{L})(?:angry|anger|mad|furious|irritat(?:ed|ing)|annoy(?:ed|ing)|frustrat(?:ed|ing))(?!\p{L})/iu;

const EN_COLLEGE_RE = /(?<!\p{L})colleges?(?!\p{L})/iu;
const TR_KOLEJ_CALQUE_RE = /(?<!\p{L})kolej\p{L}*(?!\p{L})/iu;

const EN_INTOXICATED_RE = /(?<!\p{L})intoxicat(?:ed|ing|ion)(?!\p{L})/iu;
const EN_INTOXICATED_ALCOHOL_EXCLUSION_RE =
  /(?<!\p{L})(?:maria\s+intoxication|in\s+her\s+intoxicated\s+state,\s*maria|alcohol\p{L}*|drunk\p{L}*|liquor|booze|whiskey|vodka|sake|beer|cocktail)(?!\p{L})/iu;
const TR_SARHOS_CALQUE_RE = /(?<!\p{L})sarhoş\p{L}*(?!\p{L})/iu;

const EN_SENSIBLE_RE = /(?<!\p{L})sensib(?:le|ly)(?!\p{L})/iu;
const EN_SENSITIVE_RE = /(?<!\p{L})sensitive(?:ly|ness)?(?!\p{L})/iu;
const TR_SENSITIVE_WORDS_RE = /(?<!\p{L})(?:hassas\p{L}*|duyarlı\p{L}*|alıngan\p{L}*|duygusal\p{L}*)(?!\p{L})/iu;
const TR_SENSIBLE_WORDS_RE = /(?<!\p{L})(?:sağduyulu\p{L}*|mantıklı\p{L}*|akıllıca\p{L}*)(?!\p{L})/iu;

// 7b. Idiom calques (9 kural)
const EN_STRAIGHT_FACE_RE = /(?<!\p{L})straight\s+face(?!\p{L})/iu;
const TR_DUZ_YUZ_CALQUE_RE = /(?<!\p{L})düz\s+(?:bir\s+)?yüz\p{L}*(?!\p{L})/iu;

const EN_MY_BAD_RE = /(?<!\p{L})(?:my\s+bad|mb)(?!\p{L})/iu;
const TR_KOTUYUM_CALQUE_RE = /(?<!\p{L})(?:kötüyüm|benim\s+kötü\p{L}*|kötü\s+oldum)(?!\p{L})/iu;

const EN_SECOND_NATURE_RE = /(?<!\p{L})second\s+nature(?!\p{L})/iu;
const TR_IKINCI_DOGA_CALQUE_RE = /(?<!\p{L})ikinci\s+(?:bir\s+)?doğa\p{L}*(?!\p{L})/iu;

const EN_GO_OUT_OF_WAY_RE =
  /(?<!\p{L})(?:go|went|gone|going|goin[’']?|goes)\s+out\s+of\s+(?:his|her|my|your|their|our|one[’']s)\s+way(?!\p{L})/iu;
const TR_YOLUNDAN_CALQUE_RE =
  /(?<!\p{L})(?:yol\p{L}*\s+(?:çık|çekil|ayrıl|sap|dışına)|yoldan\s+çık)\p{L}*(?!\p{L})/iu;

const EN_COLD_WATER_IDIOM_RE =
  /(?<!\p{L})(?:throw|threw|thrown|throwing|pour|poured|pouring|splash|splashed|dump|dumped)\s+cold\s+water\s+on(?!\p{L})/iu;
const TR_SOGUK_SU_CALQUE_RE = /(?<!\p{L})soğuk\s+su\p{L}*(?!\p{L})/iu;

const EN_UNDER_BREATH_RE =
  /(?<!\p{L})under\s+(?:his|her|my|your|their|our)\s+breath(?!\p{L})/iu;
const TR_NEFESININ_ALTINDA_CALQUE_RE = /(?<!\p{L})nefes\p{L}*\s+alt\p{L}*(?!\p{L})/iu;

const EN_READ_THE_ROOM_RE = /(?<!\p{L})read(?:ing)?\s+the\s+room(?!\p{L})/iu;
const TR_ODAYI_OKU_CALQUE_RE = /(?<!\p{L})oda\p{L}*\s+oku\p{L}*(?!\p{L})/iu;

const EN_CALL_IT_A_DAY_RE = /(?<!\p{L})call(?:ed|ing|s)?\s+it\s+a\s+day(?!\p{L})/iu;
const TR_BIR_GUN_DIYELIM_CALQUE_RE =
  /(?<!\p{L})(?:bir\s+gün\s+(?:de|diyelim|ilan)|gün\s+(?:diyelim|ilan))\p{L}*(?!\p{L})/iu;

const EN_ELEPHANT_IN_ROOM_RE = /(?<!\p{L})elephant\s+in\s+the\s+room(?!\p{L})/iu;
const TR_ODADAKI_FIL_CALQUE_RE = /(?<!\p{L})odadaki\s+fil\p{L}*(?!\p{L})/iu;

// 8. Jest kutupluluğu ve iki dilli anlam tersine çevirmeleri (6 kural)
const EN_HEAD_SHAKE_RE =
  /(?<!\p{L})(?:shook|shak(?:e|es|ing))\s+(?:his|her|my|their|your|our)(?:\s+own)?\s+heads?(?!\p{L})/iu;
const EN_HEAD_SHAKE_PHYSICAL_EXCLUSION_RE =
  /(?<!\p{L})(?:twintail\s+hairstyle[^.!?]{0,40}shook\s+her\s+head|shaking\s+her\s+head\s+was\s+something\s+\p{L}+\s+had\s+to\s+avoid|head\s+resting\s+on\s+(?:his|her|my|their)\s+shoulder[^.!?]{0,80}shaking\s+(?:his|her)\s+head|shook\s+its\s+head)(?!\p{L})/iu;
const TR_HEAD_SHAKE_BARE_RE =
  /(?<!\p{L})(?:baş(?:ını|ımı|larını|ımızı|ınızı)|kafa(?:sını|mı|larını|mızı|nızı))\s+(?:[^.!?]{0,35}\s+)?salla(?:d[ıiuü]\p{L}*|yıp|yarak|rken|mak\p{L}*|yan\p{L}*|mış\p{L}*|yor\p{L}*|ma(?:sı|sına|dan|sıyla)\p{L}*)(?!\p{L})/iu;
const TR_HEAD_SHAKE_QUALIFIER_RE =
  /(?<!\p{L})(?:iki\s+yana|sağa\s+sola|bir\s+yandan\s+diğer\s+yana|hayır\s+anlamında|olumsuz\p{L}*|itiraz\p{L}*|istemezcesine)(?!\p{L})/iu;

const EN_NURSING_RE = /(?<!\p{L})nurs(?:e|ed|es|ing)(?!\p{L})/iu;
const TR_EMZIR_RE = /(?<!\p{L})emzir\p{L}*(?!\p{L})/iu;

const EN_BLACK_HISTORY_RE = /(?<!\p{L})black[-\s]+history(?!\p{L})/iu;
const TR_BLACK_HISTORY_CALQUE_RE =
  /(?<!\p{L})(?:siyah\s+(?:tarih|geçmiş)\p{L}*|kara\s+tarih\p{L}*)(?!\p{L})/iu;

const EN_CANT_BE_HELPED_RE =
  /(?<!\p{L})(?:(?:can[’']t|cannot|couldn[’']t|could\s+not)\s+be\s+helped|unable\s+to\s+help\s+as)(?!\p{L})/iu;
const TR_YARDIM_EDEME_RE =
  /(?<!\p{L})yardım\s+(?:da\s+|de\s+)?(?:edeme\p{L}*|edileme\p{L}*|edilemi\p{L}*)(?!\p{L})/iu;

const EN_NEE_VOCATIVE_RE =
  /(?:^|[“"‘'—–]\s*(?:(?:\.\.\.|…)\s*)?|[.!?]\s+)nee\s*(?:[,…!~〜]|\.{1,3})(?!\s*-?\s*san\b)/iu;
const TR_NEE_HAYIR_OPENING_RE =
  /(?:^|[“"‘'—–]\s*(?:(?:\.\.\.|…)\s*)?|[.!?]\s+)hayır(?:\s*[,…!.~〜]|(?!\p{L}))/iu;

const EN_CROSSED_ARMS_RE =
  /(?<!\p{L})cross(?:ed|ing|es)?\s+(?:both\s+)?(?:(?:his|her|my|their|your|our)(?:\s+own)?\s+)?arms(?!\p{L})/iu;
const TR_CROSSED_ARMS_CALQUE_RE =
  /(?<!\p{L})(?:kollar\p{L}*|iki\s+kol\p{L}*)\s+(?:[^.!?]{0,25}\s+)?çaprazla\p{L}*(?!\p{L})/iu;

// 9. Çok anlamlılık (polysemy), ek deyim kalkeleri ve "It's not like..." kutupluluk/kalke kuralları (12 kural)
// 9a. Çok anlamlılık (6 kural): lap/tur, flat/daire, treat/tedavi, date/tarih, dense/yoğun, period/dönem
const EN_LAP_RE = /(?<!\p{L})laps?(?!\p{L})/iu;
const EN_LAP_VALID_RACE_EXCLUSION_RE =
  /(?<!\p{L})(?:victory|final|last|extra|first|second|third|track|pool|swimming|running|race)\s+laps?(?!\p{L})/iu;
const TR_ROUND_TUR_VALID_RE =
  /(?<!\p{L})(?:[iİ]lk|birinci|[iİ]kinci|üçüncü|dördüncü|son|final|1\.|2\.|3\.)\s+tur\p{L}*(?!\p{L})/giu;
const TR_LAP_TUR_CALQUE_RE =
  /(?<!\p{L})tur(?:u|un|una|unu|da|dan|la|lar\p{L}*)?(?!\p{L})/iu;

const EN_FLAT_ADVERB_RE =
  /(?<!\p{L})(?:stop(?:ped|ping|s)?\s+(?:him|her|them|me|you|it|\p{L}+)\s+flat|fall(?:s|ing)?\s+flat|fell\s+flat|flat\s+out|flatly)(?!\p{L})/iu;
const TR_FLAT_DAIRE_CALQUE_RE = /(?<!\p{L})daire\p{L}*(?!\p{L})/iu;

const EN_TREAT_VERB_RE = /(?<!\p{L})treat(?:s|ed|ing)(?!\p{L})/iu;
const EN_TREAT_MEDICAL_EXCLUSION_RE =
  /(?<!\p{L})(?:medical\s+treat\p{L}*|doctor|hospital|infirmary|clinic|medicine|fever|wound|injury|patient|treatment|chuunibyou)(?!\p{L})/iu;
const TR_TEDAVI_CALQUE_RE = /(?<!\p{L})tedavi\p{L}*(?!\p{L})/iu;

const EN_DATE_RE = /(?<!\p{L})dates?(?!\p{L})/iu;
const EN_DATE_CALENDAR_EXCLUSION_RE =
  /(?<!\p{L})(?:release\s+date|date\s+changed|due\s+date|expiration\s+date|start\s+date|end\s+date|birth\s+date|out\s+of\s+date|up\s+to\s+date|to\s+date)(?!\p{L})/iu;
const TR_TARIH_CALQUE_RE = /(?<!\p{L})tarih\p{L}*(?!\p{L})/iu;

const EN_DENSE_RE = /(?<!\p{L})dense(?:ly|ness)?(?!\p{L})/iu;
const EN_DENSE_LITERAL_EXCLUSION_RE =
  /(?<!\p{L})dense\s+(?:intensity|fog|mist|forest|woods|crowd|smoke|air|atmosphere|aura|pressure|concentration|pack|mass|population)(?!\p{L})/iu;
const TR_YOGUN_CALQUE_RE = /(?<!\p{L})yoğun\p{L}*(?!\p{L})/iu;

const EN_CLASS_PERIOD_RE =
  /(?<!\p{L})(?:(?:first|second|third|fourth|fifth|sixth|seventh|1st|2nd|3rd|4th|5th|6th|7th)(?:\s+(?:and|or|to)\s+(?:first|second|third|fourth|fifth|sixth|seventh|1st|2nd|3rd|4th|5th|6th|7th))?\s+periods?)(?!\p{L})/iu;
const TR_CLASS_PERIOD_DONEM_CALQUE_RE =
  /(?<!\p{L})(?:birinci|ikinci|üçüncü|dördüncü|beşinci|altıncı|yedinci|1\.|2\.|3\.|4\.|5\.|6\.|7\.)(?:\s+(?:ve|ya\s+da|veya)\s+(?:birinci|ikinci|üçüncü|dördüncü|beşinci|altıncı|yedinci|1\.|2\.|3\.|4\.|5\.|6\.|7\.))?\s+dönem\p{L}*(?!\p{L})/iu;

// 9b. Ek deyim kalkeleri (5 kural): poker face, in the dark, at this rate, don't mention it, ear to ear
const EN_POKER_FACE_RE = /(?<!\p{L})poker\s+face(?!\p{L})/iu;
const TR_POKER_YUZ_CALQUE_RE = /(?<!\p{L})poker\s+yüz\p{L}*(?!\p{L})/iu;

const EN_IN_THE_DARK_IDIOM_RE =
  /(?<!\p{L})(?:keep(?:ing|s)?|kept|leav(?:e|es|ing)|left|stay(?:ed|ing|s)?|be(?:ing)?|was|were|is|are)\s+(?:[^.!?]{0,40}\s+)?in\s+the\s+dark(?!\p{L})/iu;
const TR_KARANLIKTA_CALQUE_RE = /(?<!\p{L})karanlıkta\p{L}*(?!\p{L})/iu;

const EN_AT_THIS_RATE_RE = /(?<!\p{L})at\s+this\s+rate(?!\p{L})/iu;
const TR_AT_THIS_RATE_CALQUE_RE = /(?<!\p{L})(?:bu\s+oran\p{L}*|bu\s+hızla)(?!\p{L})/iu;

const EN_DONT_MENTION_IT_RE = /(?<!\p{L})(?:don[’']t|do\s+not)\s+mention\s+it(?!\p{L})/iu;
const TR_BUNDAN_BAHSETME_CALQUE_RE =
  /(?<!\p{L})(?:bundan\s+bahsetme\p{L}*|bunun\s+sözünü\s+etme\p{L}*)(?!\p{L})/iu;

const EN_EAR_TO_EAR_RE = /(?<!\p{L})ear\s+to\s+ear(?!\p{L})/iu;
const TR_KULAKTAN_KULAGA_CALQUE_RE = /(?<!\p{L})kulaktan\s+kulağa(?!\p{L})/iu;

// 9c. "It's not like..." kutupluluk tersine çevirmeleri ve "...gibi değil" kalkeleri
const EN_ITS_NOT_LIKE_RE =
  /(?<!\p{L})(?:it[’']s|it\s+is|it\s+was|that[’']s)\s+not\s+like(?!\s+that(?:\s*[.,!?…”"]|$))(?!\p{L})/iu;
const TR_GIBI_DEGIL_CALQUE_RE = /(?<!\p{L})gibi\s+değil(?:di|dir|dim|dik|ler)?(?!\s+mi\b)(?!\p{L})/iu;
const TR_NOT_LIKE_DOUBLE_NEG_INVERSION_RE =
  /(?<!\p{L})\p{L}{2,}(?:madığım|mediğim|madığı|mediği)\s+[^.!?]{0,60}ve\s+[^.!?]{0,80}\p{L}{2,}(?:madığım|mediğim|madığı|mediği)\s+[^.!?]{0,60}söylenemez(?!\p{L})/iu;
const TR_NOT_LIKE_RHETORICAL_FLIP_RE =
  /(?<!\p{L})zaten\s+[^.!?]{0,40}\p{L}{2,}(?:madık|medik|madım|medim)\s+mi(?!\p{L})/iu;

// 9d. Ton tersine çevirmesi, jest/deyim kalkeleri ve çok anlamlılık kuralları (6 kural)
const EN_WRY_SMILE_RE =
  /(?<!\p{L})(?:wry(?:ly)?\s+smil(?:e|ed|es|ing)|smil(?:e|ed|es|ing)\s+wryly|wry\s+(?:little\s+)?(?:smile|grin|smirk)s?)(?!\p{L})/iu;
const EN_SARCASTIC_COOCCUR_RE =
  /(?<!\p{L})(?:sarcas(?:tic(?:ally)?|m)|mock(?:ing(?:ly)?|ery)?|deris(?:ive(?:ly)?|ion)|scorn(?:ful(?:ly)?)?|taunt(?:ing(?:ly)?)?)(?!\p{L})/iu;
const TR_ALAYCI_GULUMSEME_RE =
  /(?<!\p{L})alaycı\s+(?:bir\s+)?(?:gülümse\p{L}*|tebessüm\p{L}*)(?!\p{L})/iu;

const EN_EYES_WIDENED_RE =
  /(?<!\p{L})(?:eyes?\s+widen(?:ed|s|ing)?|widen(?:ed|s|ing)?\s+(?:his|her|my|their|your|our)(?:\s+own)?\s+eyes?)(?!\p{L})/iu;
const TR_GOZLERI_GENISLE_RE =
  /(?<!\p{L})gözler(?:i|ini|im|imi|in|imiz|imizi)\s+(?:[^.!?]{0,25}\s+)?genişle(?:di|miş|yerek|yip|rken|tti|tmiş|tip|terek|ten|yen|diğ\p{L}*|yince|r|yor\p{L}*)(?!\p{L})/iu;

const EN_TURNED_ON_HEEL_RE =
  /(?<!\p{L})turn(?:ed|s|ing)?\s+on\s+(?:his|her|my|their|your|our)\s+heels?(?!\p{L})/iu;
const TR_TOPUKLARININ_UZERINDE_RE = /(?<!\p{L})topuk\p{L}*\s+üzer\p{L}*\s+dön\p{L}*(?!\p{L})/iu;

const EN_CLASS_CHAIR_RE = /(?<!\p{L})class\s+chair(?:person|man|woman|s)?(?!\p{L})/iu;
const TR_SINIF_SANDALYESI_RE = /(?<!\p{L})sınıf\s+sandalye\p{L}*(?!\p{L})/iu;

const EN_BED_HAIR_RE = /(?<!\p{L})bed[-\s]?hair(?!\p{L})/iu;
const TR_YATAKTA_KIL_RE = /(?<!\p{L})yatak\p{L}*\s+kıl\p{L}*(?!\p{L})/iu;

const EN_WITHOUT_REALIZING_RE = /(?<!\p{L})without\s+(?:even\s+)?realiz(?:ing|ed)(?!\p{L})/iu;
const EN_INVOLUNTARY_COOCCUR_RE = /(?<!\p{L})(?:involuntar(?:ily|y)|reflexive(?:ly)?|instinctive(?:ly)?)(?!\p{L})/iu;
const TR_ISTEM_DISI_CALQUE_RE = /(?<!\p{L})[iİ]stem\s+dışı\p{L}*(?!\p{L})/iu;
const TR_FARKINDA_OLMADAN_RE =
  /(?<!\p{L})(?:farkında\s+olmadan|fark\s+etmeden|farkına\s+(?:bile\s+)?varmadan)(?!\p{L})/iu;

// 9e. Alan yalancı eşdeğerleri ve ölçü/deyim kalkeleri (Cilt 7 regresyon kapıları)
const EN_BAND_OUTFIT_RE = /(?<!\p{L})band\s+(?:outfit|costume)s?(?!\p{L})/iu;
const TR_BANDO_OUTFIT_CALQUE_RE = /(?<!\p{L})bando\s+kıyafet\p{L}*(?!\p{L})/iu;

const EN_CLASS_MATTERS_RE = /(?<!\p{L})class\s+(?:matter|affair|issue)s?(?!\p{L})/iu;
const TR_SINIFSAL_CALQUE_RE = /(?<!\p{L})sınıfsal\p{L}*(?!\p{L})/iu;

const EN_HIGH_SPIRITED_RE = /(?<!\p{L})high[-\s]+spirited(?!\p{L})/iu;
const TR_YUKSEK_RUHLU_CALQUE_RE = /(?<!\p{L})yüksek\s+ruhlu\p{L}*(?!\p{L})/iu;

const EN_NOW_NOW_RE = /(?:^|[“"‘'—–]\s*|[.!?]\s+)now,\s*now\s*[.!?,…”"’']/iu;
const TR_SIMDI_SIMDI_CALQUE_RE = /(?:^|[“"‘'—–]\s*|[.!?]\s+)[şŞ]imdi,\s*şimdi\s*[.!?,…”"’']/iu;

const EN_DOZEN_MEASURE_RE =
  /(?<!\p{L})(?:a\s+dozen|dozens\s+of|several\s+dozen)\s+(?:meter|metre|minute)s?(?!\p{L})/iu;
const TR_DUZINE_MEASURE_CALQUE_RE =
  /(?<!\p{L})düzine\p{L}*\s+(?:metre\p{L}*|dakika\p{L}*)(?!\p{L})/iu;

const EN_SCAVENGER_BORROW_RE = /(?<!\p{L})borrow(?:ing|ed|s)?(?!\p{L})/iu;
const EN_MONETARY_LOAN_EXCLUSION_RE =
  /(?<!\p{L})(?:money|yen|cash|dollar|dollars|coin|coins|wallet|loan|debt|fund|funds|pay\s+back|repay)(?!\p{L})/iu;
const TR_BORC_ALMAK_CALQUE_RE = /(?<!\p{L})borç\s+al\p{L}*(?!\p{L})/iu;

// 10b. Anime / LN özel terimi "Dere" korunumu ("Cilve", "utangaç hâlini" veya "sevgi dolu cümle" yerine "Dere" korunmalı)
const EN_DERE_TERM_RE = /(?<!\p{L})dere(?!\p{L})/iu;
const TR_DERE_TERM_RE = /(?<!\p{L})(?:dere(?:[’']\p{L}+)?|tsundere|kuudere|yandere|dandere|deredere)(?!\p{L})/iu;

// Hızlı sayfa ön filtresi: pahalı DP paragraf hizalamasını yalnızca tetikleyici kalıp içeren sayfalarda çalıştırır
const EN_PAGE_MEANING_TRIGGER_RE =
  /(?:like\s+hell|no\s+way\s+in\s+hell|\bthe\s+hell\s+(?:i|you|he|she|it|we|they)\b|my\s+ass|(?:^|[“"‘'—–\n]|[.!?]\s+)(?:yeah,\s*|hah,\s*|pfft,\s*|ha,\s*)?as\s+if\s*[.!?,…”"’']|quote[- \n]*(?:un|on)[- \n]*quote|(?:barely|scarcely|hardly)[\s\S]{1,140}\b(?:when|before|stopped|kept|held|restrained|prevented|managed\s+to\s+stop)\b|much\s+less|(?:didn[’']t|did\s+not)\s+just\b|(?:couldn[’']t|could\s+not)\s+bring\s+(?:him|her|my|them|your|our)sel(?:f|ves)\s+to\b|only\s+for\s+|anything\s+but\b|tell\s+me\s+about\s+it\b|\bthe\s+(?:former|latter)\b|\bmistress(?:es)?\b|\bmasters?(?:[’']s)?\b|\bol[’']|\bseniors?\b|\bjuniors?\b|\bupperclassm[ae]n\b|\bunderclassm[ae]n\b|\blowerclassm[ae]n\b|\bolder\b|\b(?:first|second|third|1st|2nd|3rd)[-\s]+years?\b|\bpaternal\s+grand|\buncle[\s….,—–-]*naotaka\b|\bheadmaster[’']s\s+granddaughter\b|\bgrandson[\s\S]{0,50}\bnephew\b|\bsister-in-law\b|\bsympath(?:etic(?:ally)?|y|iz(?:e|ed|es|ing))\b|\bfigures?\b|\bnervous(?:ly|ness)?\b|\bcolleges?\b|\bintoxicat(?:ed|ing|ion)\b|\bsensib(?:le|ly)\b|\bsensitive(?:ly|ness)?\b|\bstraight\s+face\b|\bmy\s+bad\b|\bmb\b|\bsecond\s+nature\b|\bout\s+of\s+(?:his|her|my|your|their|our|one[’']s)\s+way\b|\bcold\s+water\s+on\b|\bunder\s+(?:his|her|my|your|their|our)\s+breath\b|\bread(?:ing)?\s+the\s+room\b|\bcall(?:ed|ing|s)?\s+it\s+a\s+day\b|\belephant\s+in\s+the\s+room\b|\b(?:shook|shak(?:e|es|ing))\s+(?:his|her|my|their|your|our)(?:\s+own)?\s+heads?\b|\bnurs(?:e|ed|es|ing)\b|\bblack[-\s]+history\b|\b(?:can[’']t|cannot|couldn[’']t|could\s+not)\s+be\s+helped\b|\bunable\s+to\s+help\s+as\b|(?:^|[“"‘'—–\n]\s*(?:(?:\.\.\.|…)\s*)?|[.!?]\s+)nee\s*(?:[,…!~〜]|\.{1,3})|\bcross(?:ed|ing|es)?\s+(?:both\s+)?(?:(?:his|her|my|their|your|our)(?:\s+own)?\s+)?arms\b|\blaps?\b|\b(?:stop(?:ped|ping|s)?\s+\p{L}+\s+flat|fall(?:s|ing)?\s+flat|fell\s+flat|flat\s+out|flatly)\b|\btreat(?:s|ed|ing)\b|\bdates?\b|\bdense(?:ly|ness)?\b|\b(?:first|second|third|fourth|fifth|sixth|seventh|1st|2nd|3rd|4th|5th|6th|7th)\b[^.\n]{0,20}\bperiods?\b|\bpoker\s+face\b|\bin\s+the\s+dark\b|\bat\s+this\s+rate\b|\b(?:don[’']t|do\s+not)\s+mention\s+it\b|\bear\s+to\s+ear\b|\b(?:it[’']s|it\s+is|it\s+was|that[’']s)\s+not\s+like\b|\bwry(?:ly)?\s+(?:little\s+)?(?:smil(?:e|ed|es|ing)|grin|smirk)s?\b|\bsmil(?:e|ed|es|ing)\s+wryly\b|\beyes?\s+widen(?:ed|s|ing)?\b|\bwiden(?:ed|s|ing)?\s+(?:his|her|my|their|your|our)(?:\s+own)?\s+eyes?\b|\bturn(?:ed|s|ing)?\s+on\s+(?:his|her|my|their|your|our)\s+heels?\b|\bclass\s+chair(?:person|man|woman|s)?\b|\bbed[-\s]?hair\b|\bwithout\s+(?:even\s+)?realiz(?:ing|ed)\b|\bband\s+(?:outfit|costume)s?\b|\bclass\s+(?:matter|affair|issue)s?\b|\bhigh[-\s]+spirited\b|\bnow,\s*now\b|\b(?:a\s+dozen|dozens\s+of|several\s+dozen)\s+(?:meter|metre|minute)s?\b|\bborrow(?:ing|ed|s)?\b|\bdere\b)/iu;

function hasTurkishRejectionOrNegation(trText) {
  const s = String(trText || '').replace(TR_VERBAL_NEG_FALSE_POSITIVE_RE, ' ');
  return TR_REJECTION_LEXICAL_RE.test(s) || TR_VERBAL_NEG_RE.test(s);
}

function splitSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?…]+(?:[”"’'])?)\s+(?=[A-ZÇĞİÖŞÜ“"‘'—–])/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

function hasScopedTurkishRejectionOrNegation(enText, trText, enMatcher) {
  const en = String(enText || '');
  const tr = String(trText || '');
  const enQuotes = en.match(/[“"]([^”"]+)[”"]/g) || [];
  const trQuotes = tr.match(/[“"]([^”"]+)[”"]/g) || [];
  const matchedEnQuoteIndices = [];
  for (let i = 0; i < enQuotes.length; i++) {
    if (enMatcher(enQuotes[i])) matchedEnQuoteIndices.push(i);
  }

  if (matchedEnQuoteIndices.length > 0 && trQuotes.length > 0) {
    if (enQuotes.length === trQuotes.length) {
      return matchedEnQuoteIndices.every((qi) => {
        const enInner = enQuotes[qi].replace(/^[“"]|[”"]$/g, '');
        const trInner = trQuotes[qi].replace(/^[“"]|[”"]$/g, '');
        const enSents = splitSentences(enInner);
        const trSents = splitSentences(trInner);
        if (enSents.length > 1 && enSents.length === trSents.length) {
          const matchedSents = enSents.map((s, idx) => (enMatcher(s) ? idx : -1)).filter((idx) => idx >= 0);
          if (matchedSents.length > 0) {
            return matchedSents.every((si) => hasTurkishRejectionOrNegation(trSents[si]));
          }
        }
        return hasTurkishRejectionOrNegation(trInner);
      });
    }
    return trQuotes.some((q) => hasTurkishRejectionOrNegation(q));
  }

  const enNarrative = enQuotes.length > 0 ? en.replace(/[“"]([^”"]+)[”"]/g, ' ').trim() : en;
  const trNarrative = enQuotes.length > 0 && trQuotes.length > 0 ? tr.replace(/[“"]([^”"]+)[”"]/g, ' ').trim() : tr;
  const enScope = enNarrative && enMatcher(enNarrative) ? enNarrative : en;
  const trScope = enNarrative && enMatcher(enNarrative) && trNarrative ? trNarrative : tr;

  const enSents = splitSentences(enScope);
  const trSents = splitSentences(trScope);
  if (enSents.length > 1 && enSents.length === trSents.length) {
    const matchedSents = enSents.map((s, idx) => (enMatcher(s) ? idx : -1)).filter((idx) => idx >= 0);
    if (matchedSents.length > 0) {
      return matchedSents.every((si) => hasTurkishRejectionOrNegation(trSents[si]));
    }
  }

  return hasTurkishRejectionOrNegation(trScope);
}

function isSarcasticMyAss(enText) {
  const s = String(enText || '');
  if (!/(?<!\p{L})my\s+ass(?!\p{L})/iu.test(s)) return false;
  const stripped = s.replace(EN_PHYSICAL_MY_ASS_RE, '');
  return EN_SARCASTIC_MY_ASS_RE.test(stripped);
}

function detectPairMeaningIssues(enText, trText) {
  const en = String(enText || '').trim();
  const tr = String(trText || '').trim();
  const issues = [];

  if (TR_LEAKED_NIF_RE.test(tr)) {
    issues.push({
      kind: 'leaked-nif-token',
      reason: 'Türkçe metinde onarılmamış "*nif*" OCR/ligatür kalıntısı var',
    });
  }

  if (!en || !tr) return issues;

  // 1a. "Like hell" / "No way in hell" / "The hell <özne>"
  if (EN_HELL_DENIAL_RE.test(en)) {
    if (TR_LITERAL_HELL_RE.test(tr)) {
      issues.push({
        kind: 'sarcastic-hell-calque',
        reason: 'Sarkastik ret ("Like hell" / "No way in hell" / "The hell") kelimesi kelimesine "cehennem" ile çevrilmiş',
      });
    } else if (!hasScopedTurkishRejectionOrNegation(en, tr, (seg) => EN_HELL_DENIAL_RE.test(seg))) {
      issues.push({
        kind: 'sarcastic-hell-polarity-flip',
        reason: '"Like hell" / "No way in hell" / "The hell" reddiyesi ilgili replik/cümlede olumlu ifadeye dönmüş',
      });
    }
  }

  // 1b. Sarkastik "my ass"
  if (isSarcasticMyAss(en)) {
    if (TR_LITERAL_ASS_CALQUE_RE.test(tr)) {
      issues.push({
        kind: 'my-ass-calque',
        reason: 'Sarkastik "my ass" reddiyesi kelimesi kelimesine ("kıçım" vb.) çevrilmiş',
      });
    } else if (!hasScopedTurkishRejectionOrNegation(en, tr, (seg) => isSarcasticMyAss(seg))) {
      issues.push({
        kind: 'my-ass-polarity-flip',
        reason: 'Sarkastik "my ass" reddiyesi çeviride ret/alay anlamını yitirmiş',
      });
    }
  }

  // 1c. Bağımsız "As if." / "Yeah, as if."
  if (EN_STANDALONE_AS_IF_RE.test(en)) {
    if (TR_STANDALONE_SANKI_CALQUE_RE.test(tr)) {
      issues.push({
        kind: 'standalone-as-if-calque',
        reason: 'Bağımsız sarkastik "As if." ifadesi kelimesi kelimesine "Sanki." / "Evet sanki." olarak bırakılmış',
      });
    } else if (!hasScopedTurkishRejectionOrNegation(en, tr, (seg) => EN_STANDALONE_AS_IF_RE.test(seg))) {
      issues.push({
        kind: 'standalone-as-if-polarity-flip',
        reason: 'Bağımsız "As if." reddiyesi çeviride ret anlamını yitirmiş',
      });
    }
  }

  // 2. "quote unquote" -> "alıntı" kalkesi
  if (EN_QUOTE_UNQUOTE_RE.test(en) && TR_LITERAL_ALINTI_RE.test(tr)) {
    issues.push({
      kind: 'quote-unquote-calque',
      reason: '"quote unquote" deyimi kelimesi kelimesine "alıntı" köküyle çevrilmiş ("sözüm ona" / "sözde" kullanılmalı)',
    });
  }

  // 3. "barely / scarcely / hardly ... when / before" ve "barely stopped/kept/held ... from" tersine çevirmesi
  if (EN_BARELY_WHEN_RE.test(en)) {
    const hasPastNegation = /(?<!\p{L})\p{L}{2,}(?:mamıştı|memişti|mamış\s+olan|memiş\s+olan)(?!\p{L})/iu.test(tr);
    if (TR_BARELY_NEGATED_EVENT_RE.test(tr) || (hasPastNegation && !TR_TEMPORAL_IMMEDIACY_RE.test(tr))) {
      issues.push({
        kind: 'barely-when-inversion',
        reason: '"barely/scarcely/hardly ... when/before" kalıbındaki gerçekleşmiş ilk eylem Türkçede gerçekleşmemiş gibi olumsuzlanmış',
      });
    }
  }
  if (EN_BARELY_RESTRAINT_RE.test(en) && TR_BARELY_FAILED_RESTRAINT_RE.test(tr)) {
    issues.push({
      kind: 'barely-when-inversion',
      reason: '"barely stopped/kept/held ... from" güçlükle kendini tutma ifadesi "alıkoyamadığı / kendini tutamadığı" şeklinde tersine çevrilmiş',
    });
  }

  // 4. "Much less would..." kapsam tersine çevirmesi
  if (EN_INVERTED_MUCH_LESS_RE.test(en)) {
    if (
      TR_AFFIRMATIVE_COK_DAHA_AZ_RE.test(tr) ||
      !hasScopedTurkishRejectionOrNegation(en, tr, (seg) => EN_INVERTED_MUCH_LESS_RE.test(seg))
    ) {
      issues.push({
        kind: 'much-less-polarity-flip',
        reason: '"much less" olumsuz kapsam pekiştirmesi olumlu/kıyaslamalı ifadeye dönmüş',
      });
    }
  }

  // 4b. "didn't just ... because" bölünmüş kutupluluk tersine çevirmesi
  if (EN_DIDNT_JUST_BECAUSE_RE.test(en) && TR_DIDNT_JUST_SPLIT_FLIP_RE.test(tr)) {
    issues.push({
      kind: 'didnt-just-polarity-flip',
      reason: '"didn’t just ... because" kuşku sorusu Türkçede olumsuz + olumlu çelişkili yüklemle tersine dönmüş',
    });
  }

  // 4c. "couldn't bring oneself to" -> "kendini alamıyordu" tersine çevirmesi
  if (EN_COULDNT_BRING_RE.test(en) && TR_COULDNT_BRING_INVERTED_RE.test(tr)) {
    issues.push({
      kind: 'couldnt-bring-inversion',
      reason: '"couldn’t bring oneself to" çekinme ifadesi "kendini alamıyordu" şeklinde zıt anlama çevrilmiş',
    });
  }

  // 4d. Beklentiyi boşa çıkaran (frustrative) "only for ... to ..." -> amaçsal "yalnızca ... için" kalkesi
  if (EN_FRUSTRATIVE_ONLY_FOR_RE.test(en) && TR_FRUSTRATIVE_ONLY_FOR_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'frustrative-only-for-calque',
      reason: 'Beklentiyi boşa çıkaran "only for ... to ..." kalıbı amaçsal "yalnızca ... için" kalkesiyle çevrilmiş',
    });
  }

  // 4e. "Anything but" -> "dışında her şey" kalkesi
  if (EN_ANYTHING_BUT_RE.test(en) && TR_DISINDA_HER_SEY_RE.test(tr)) {
    issues.push({
      kind: 'anything-but-calque',
      reason: '"Anything but ..." kaçınma deyimi kelimesi kelimesine "dışında her şey" kalkesiyle çevrilmiş',
    });
  }

  // 4f. Bağımsız "Tell me about it." -> "Bana anlat." kalkesi
  if (EN_TELL_ME_ABOUT_IT_RE.test(en) && TR_BANA_ANLAT_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'tell-me-about-it-calque',
      reason: 'Onaylama deyimi "Tell me about it." kelimesi kelimesine "Bana anlat." olarak çevrilmiş',
    });
  }

  // 4g. "the former / the latter" -> sıralı zamir kalkesi (eskisi, eskinin, ilki, birincisi, ikincisi)
  if (
    EN_FORMER_LATTER_RE.test(en) &&
    !EN_FORMER_MASOCHIST_EXCLUSION_RE.test(en) &&
    TR_ORDINAL_REFERENT_CALQUE_RE.test(tr)
  ) {
    issues.push({
      kind: 'ordinal-referent-calque',
      reason: '"the former / the latter" göndermesi bağlamdaki kişi/kavram adı yerine "eskisi / ilki / birincisi / ikincisi" kalkesiyle bırakılmış',
    });
  }

  // 6a. Hane rolü: mistress -> metres
  if (EN_MISTRESS_RE.test(en) && TR_METRES_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'mistress-metres-calque',
      reason: 'Hizmetkâr bağlamındaki "mistress" sözcüğü "hanımı / hanımefendi" yerine "metres" olarak çevrilmiş',
    });
  }

  // 6b. Hane/kafe rolü: master -> usta/ustalık veya çevrilmemiş Master
  if (EN_MASTER_RE.test(en) && !EN_MASTER_VALID_EXCLUSION_RE.test(en)) {
    const trWithoutValidCraft = tr.replace(TR_USTA_CRAFT_VALID_RE, '');
    if (TR_USTA_ROLE_CALQUE_RE.test(trWithoutValidCraft) || TR_UNTRANSLATED_MASTER_RE.test(tr)) {
      issues.push({
        kind: 'master-usta-calque',
        reason: 'Hizmetkâr/hizmetçi kafesi bağlamındaki "master" sözcüğü "efendisi / Efendim" yerine "usta" veya "Master" bırakılmış',
      });
    }
  }

  // 6c. Yaş/hitap sıfatı: senior / older / ol' -> yaşlı / ihtiyar
  const trWithoutTearyEyes = tr.replace(TR_TEARY_EYES_RE, '');
  if (
    TR_YASLI_IHTIYAR_RE.test(trWithoutTearyEyes) &&
    !EN_ELDERLY_ALUMNUS_EXCLUSION_RE.test(en) &&
    (EN_OL_EPITHET_RE.test(en) || EN_SENIOR_RE.test(en) || EN_OLDER_TEEN_RE.test(en))
  ) {
    issues.push({
      kind: 'age-epithet-calque',
      reason: 'Genç/öğrenci bağlamındaki "senior / older / ol’" ifadesi "yaşlı" veya "ihtiyar" olarak çevrilmiş',
    });
  }

  // 6d. Okul sınıf derecesi: first/second/third-year(s) -> yıl
  if (
    EN_SCHOOL_YEAR_GRADE_RE.test(en) &&
    !EN_SCHOOL_YEAR_TEMPORAL_EXCLUSION_RE.test(en) &&
    TR_GRADE_YIL_CALQUE_RE.test(tr)
  ) {
    issues.push({
      kind: 'school-grade-year-calque',
      reason: 'Okul sınıf derecesi ("first/second/third-year") "sınıf" yerine kelimesi kelimesine "yıl" ile çevrilmiş',
    });
  }

  // 6e. Okul kıdem/sınıf tersine çevirmesi: upperclassman/senior <-> underclassman/junior
  const enNoJuniorHigh = en.replace(/(?<!\p{L})junior\s+high(?:\s+school)?(?!\p{L})/giu, '');
  const hasEnUpper = EN_UPPER_RANK_RE.test(enNoJuniorHigh);
  const hasEnLower = EN_LOWER_RANK_RE.test(enNoJuniorHigh);
  if (hasEnUpper && !hasEnLower && TR_ALT_SINIF_RE.test(tr)) {
    issues.push({
      kind: 'school-rank-inversion',
      reason: 'Üst sınıf ("upperclassman / senior") ifadesi "alt sınıf" olarak ters çevrilmiş',
    });
  } else if (hasEnLower && !hasEnUpper && TR_UST_SINIF_RE.test(tr)) {
    issues.push({
      kind: 'school-rank-inversion',
      reason: 'Alt sınıf ("underclassman / junior") ifadesi "üst sınıf / son sınıf" olarak ters çevrilmiş',
    });
  }

  // 6f. Akrabalık kaymaları (Suou-Kuze soyu ve aile ilişkileri)
  if (
    (EN_PATERNAL_GRANDFATHER_RE.test(en) &&
      /(?<!\p{L})(?:babasının\s+(?:büyükbabası|dedesi)|anne\s+taraf\p{L}*)(?!\p{L})/iu.test(tr)) ||
    (EN_PATERNAL_GRANDPARENTS_RE.test(en) &&
      /(?<!\p{L})(?:babasının\s+anne\s+ve\s+babas\p{L}*|anne\s+taraf\p{L}*)(?!\p{L})/iu.test(tr)) ||
    (EN_UNCLE_NAOTAKA_RE.test(en) && /(?<!\p{L})amca\p{L}*(?!\p{L})/iu.test(tr)) ||
    (EN_HEADMASTER_GRANDDAUGHTER_RE.test(en) && !/(?<!\p{L})torun\p{L}*(?!\p{L})/iu.test(tr)) ||
    (EN_GRANDSON_NEPHEW_NAOTAKA_RE.test(en) &&
      /(?<!\p{L})torununuz\s+ve\s+yeğeniniz\s+Naotaka(?!\p{L})/iu.test(tr)) ||
    (EN_SISTER_IN_LAW_CUT_IT_RE.test(en) && /(?<!\p{L})görümce\p{L}*(?!\p{L})/iu.test(tr))
  ) {
    issues.push({
      kind: 'kinship-shift',
      reason: 'Akrabalık ilişkisi (paternal grandfather, Naotaka Dayı, müdürün torunu, yenge/görümce) yanlış aktarılmış',
    });
  }

  // 7a. Yalancı eşdeğerler (false friends)
  if (EN_SYMPATHETIC_RE.test(en) && TR_SEMPATI_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'sympathetic-sempatik-false-friend',
      reason: '"sympathetic / sympathy / sympathize" merhamet/empati ifadesi yalancı eşdeğer "sempatik / sempati" ile çevrilmiş',
    });
  }

  if (EN_FIGURE_RE.test(en) && !EN_FIGURE_VALID_LOANWORD_RE.test(en) && TR_FIGUR_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'figure-figur-false-friend',
      reason: 'Kişi/siluet/vücut bağlamındaki "figure" sözcüğü yalancı eşdeğer "figür" ile çevrilmiş ("siluet / beden / fizik / görünüş" kullanılmalı)',
    });
  }

  if (EN_NERVOUS_RE.test(en) && !EN_ANGRY_COOCCUR_RE.test(en) && TR_SINIRLI_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'nervous-sinirli-false-friend',
      reason: '"nervous / nervousness" gerginlik/heyecan ifadesi "sinirli / sinirlenmek" olarak yanlış çevrilmiş',
    });
  }

  if (EN_COLLEGE_RE.test(en) && TR_KOLEJ_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'college-kolej-false-friend',
      reason: 'Yükseköğretim anlamındaki "college" sözcüğü yalancı eşdeğer "kolej" ile çevrilmiş ("üniversite" kullanılmalı)',
    });
  }

  if (EN_INTOXICATED_RE.test(en) && !EN_INTOXICATED_ALCOHOL_EXCLUSION_RE.test(en) && TR_SARHOS_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'intoxicated-sarhos-false-friend',
      reason: 'Mutfak veya mecazi bağlamdaki "intoxicated / intoxicating" ifadesi "sarhoş" ile çevrilmiş ("alkollü yemek" veya "başı dönmüş / kendinden geçmiş" kullanılmalı)',
    });
  }

  if (
    (EN_SENSIBLE_RE.test(en) && !EN_SENSITIVE_RE.test(en) && TR_SENSITIVE_WORDS_RE.test(tr) && !TR_SENSIBLE_WORDS_RE.test(tr)) ||
    (EN_SENSITIVE_RE.test(en) && !EN_SENSIBLE_RE.test(en) && TR_SENSIBLE_WORDS_RE.test(tr) && !TR_SENSITIVE_WORDS_RE.test(tr))
  ) {
    issues.push({
      kind: 'sensible-sensitive-false-friend',
      reason: '"sensible" (sağduyulu/mantıklı) ile "sensitive" (hassas/duyarlı) birbirine karıştırılmış',
    });
  }

  // 7b. Deyim kalkeleri (idiom calques)
  if (EN_STRAIGHT_FACE_RE.test(en) && TR_DUZ_YUZ_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'straight-face-calque',
      reason: '"straight face" deyimi kelimesi kelimesine "düz bir yüzle" olarak çevrilmiş ("ciddi bir yüzle / istifini bozmadan" kullanılmalı)',
    });
  }

  if (EN_MY_BAD_RE.test(en) && TR_KOTUYUM_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'my-bad-calque',
      reason: '"my bad" özür deyimi kelimesi kelimesine "kötüyüm" olarak çevrilmiş ("benim hatam / kusura bakma" kullanılmalı)',
    });
  }

  if (EN_SECOND_NATURE_RE.test(en) && TR_IKINCI_DOGA_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'second-nature-calque',
      reason: '"second nature" deyimi kelimesi kelimesine "ikinci doğa" olarak çevrilmiş ("alışkanlık / refleks / huy" kullanılmalı)',
    });
  }

  if (EN_GO_OUT_OF_WAY_RE.test(en) && TR_YOLUNDAN_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'go-out-of-way-calque',
      reason: '"go out of one’s way" deyimi kelimesi kelimesine "yolundan çıkmak / çekilmek" olarak çevrilmiş ("özellikle zahmete girmek / üşenmeden" kullanılmalı)',
    });
  }

  if (EN_COLD_WATER_IDIOM_RE.test(en) && TR_SOGUK_SU_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'cold-water-calque',
      reason: '"throw / pour cold water on" deyimi "soğuk su dökmek / serpmek" kalkesiyle çevrilmiş ("coşkusunu söndürmek / havayı buz gibi yapmak" kullanılmalı)',
    });
  }

  if (EN_UNDER_BREATH_RE.test(en) && TR_NEFESININ_ALTINDA_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'under-breath-calque',
      reason: '"under one’s breath" deyimi kelimesi kelimesine "nefesinin altında" olarak çevrilmiş ("alçak sesle / kısık sesle / kendi kendine" kullanılmalı)',
    });
  }

  if (EN_READ_THE_ROOM_RE.test(en) && TR_ODAYI_OKU_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'read-the-room-calque',
      reason: '"read the room" deyimi kelimesi kelimesine "odayı oku" olarak çevrilmiş ("ortamı oku / havayı kokla" kullanılmalı)',
    });
  }

  if (EN_CALL_IT_A_DAY_RE.test(en) && TR_BIR_GUN_DIYELIM_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'call-it-a-day-calque',
      reason: '"call it a day" deyimi kelimesi kelimesine "buna bir gün diyelim" olarak çevrilmiş ("bugünlük bu kadar yeter / paydos edelim" kullanılmalı)',
    });
  }

  if (EN_ELEPHANT_IN_ROOM_RE.test(en) && TR_ODADAKI_FIL_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'elephant-in-room-calque',
      reason: '"elephant in the room" deyimi kelimesi kelimesine "odadaki fil" olarak çevrilmiş ("asıl mesele / herkesin bildiği ama dile getirmediği gerçek" kullanılmalı)',
    });
  }

  // 8. Jest kutupluluğu ve iki dilli anlam tersine çevirmeleri
  if (
    EN_HEAD_SHAKE_RE.test(en) &&
    !EN_HEAD_SHAKE_PHYSICAL_EXCLUSION_RE.test(en) &&
    TR_HEAD_SHAKE_BARE_RE.test(tr) &&
    !TR_HEAD_SHAKE_QUALIFIER_RE.test(tr)
  ) {
    issues.push({
      kind: 'head-shake-polarity-flip',
      reason: 'İngilizce ret/olumsuzlama jesti "shake/shook one’s head", Türkçede onaylama anlamına gelen yalın "başını/kafasını salladı" olarak çevrilmiş ("başını iki yana salladı" / "hayır anlamında başını salladı" kullanılmalı)',
    });
  }

  if (EN_NURSING_RE.test(en) && TR_EMZIR_RE.test(tr)) {
    issues.push({
      kind: 'nursing-emzir-inversion',
      reason: 'Hasta bakımı anlamındaki "nurse / nursed / nursing" fiili Türkçeye yanlışlıkla "emzir-" olarak çevrilmiş ("hasta bakmak / ilgilenmek / başucunda beklemek" kullanılmalı)',
    });
  }

  if (EN_BLACK_HISTORY_RE.test(en) && TR_BLACK_HISTORY_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'black-history-calque',
      reason: 'Japonca kökenli "black history" (kurorekishi) deyimi "siyah tarih / siyah geçmiş / kara tarih" kalkesiyle çevrilmiş ("utanç verici geçmiş / utanç dolu anılar" kullanılmalı)',
    });
  }

  if (EN_CANT_BE_HELPED_RE.test(en) && TR_YARDIM_EDEME_RE.test(tr)) {
    issues.push({
      kind: 'cant-be-helped-inversion',
      reason: 'Deyimsel "can’t/couldn’t be helped" veya "unable to help as" ifadesi "yardım edilemez / yardım edemedi" olarak ters çevrilmiş ("elde değil / çaresi yok / yapacak bir şey yok / kendini alamadan" kullanılmalı)',
    });
  }

  if (EN_NEE_VOCATIVE_RE.test(en) && TR_NEE_HAYIR_OPENING_RE.test(tr)) {
    issues.push({
      kind: 'nee-hayir-inversion',
      reason: 'Japonca hitap/dikkat çekme ünlemi "Nee" Türkçeye "Hayır" olarak yanlış çevrilmiş ("Şey / Hey / Baksana / Dinle" kullanılmalı)',
    });
  }

  if (EN_CROSSED_ARMS_RE.test(en) && TR_CROSSED_ARMS_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'crossed-arms-calque',
      reason: '"cross/crossed/crossing ... arms" jesti Türkçeye "kollarını çaprazla-" kalkesiyle çevrilmiş ("kollarını kavuştur-" kullanılmalı)',
    });
  }

  // 9a. Çok anlamlılık (polysemy) kuralları
  if (EN_LAP_RE.test(en) && !EN_LAP_VALID_RACE_EXCLUSION_RE.test(en)) {
    const trWithoutRoundTur = tr.replace(TR_ROUND_TUR_VALID_RE, ' ');
    if (TR_LAP_TUR_CALQUE_RE.test(trWithoutRoundTur)) {
      issues.push({
        kind: 'lap-tur-polysemy',
        reason: 'Kucak/diz anlamındaki "lap" sözcüğü "tur" olarak yanlış çevrilmiş ("kucak / diz" kullanılmalı)',
      });
    }
  }

  if (EN_FLAT_ADVERB_RE.test(en) && TR_FLAT_DAIRE_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'flat-daire-polysemy',
      reason: 'Zarf/sıfat anlamındaki "flat" ("stopped her flat" vb.) sözcüğü yanlışlıkla "daire" olarak çevrilmiş ("anında / olduğu yerde / kesin biçimde" kullanılmalı)',
    });
  }

  if (EN_TREAT_VERB_RE.test(en) && !EN_TREAT_MEDICAL_EXCLUSION_RE.test(en) && TR_TEDAVI_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'treat-tedavi-polysemy',
      reason: 'İkram/ısmarlama veya davranış anlamındaki "treat" fiili tıbbi "tedavi" olarak yanlış çevrilmiş ("ısmarlamak / ikram etmek / davranmak" kullanılmalı)',
    });
  }

  if (EN_DATE_RE.test(en) && !EN_DATE_CALENDAR_EXCLUSION_RE.test(en) && TR_TARIH_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'date-tarih-polysemy',
      reason: 'Romantik buluşma/randevu anlamındaki "date" sözcüğü takvim anlamıyla "tarih" olarak yanlış çevrilmiş ("randevu / buluşma" kullanılmalı)',
    });
  }

  if (EN_DENSE_RE.test(en) && !EN_DENSE_LITERAL_EXCLUSION_RE.test(en) && TR_YOGUN_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'dense-yogun-polysemy',
      reason: 'Anlayışsız/kalın kafalı anlamındaki "dense" sıfatı fiziksel "yoğun" olarak yanlış çevrilmiş ("kalın kafalı / anlayışsız / saf / kafası basmayan" kullanılmalı)',
    });
  }

  if (EN_CLASS_PERIOD_RE.test(en) && TR_CLASS_PERIOD_DONEM_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'period-donem-polysemy',
      reason: 'Okul ders saati anlamındaki "first/second/... period" ifadesi "dönem" olarak yanlış çevrilmiş ("birinci/ikinci/... ders" kullanılmalı)',
    });
  }

  // 9b. Ek deyim kalkeleri
  if (EN_POKER_FACE_RE.test(en) && TR_POKER_YUZ_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'poker-face-calque',
      reason: '"poker face" deyimi kelimesi kelimesine "poker yüzü" olarak çevrilmiş ("ifadesiz bir yüzle / istifini bozmadan / soğukkanlı bir ifadeyle" kullanılmalı)',
    });
  }

  if (EN_IN_THE_DARK_IDIOM_RE.test(en) && TR_KARANLIKTA_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'in-the-dark-calque',
      reason: '"kept/leave in the dark" deyimi kelimesi kelimesine "karanlıkta" olarak çevrilmiş ("habersiz bırakmak / hiçbir şeyden haberi olmamak" kullanılmalı)',
    });
  }

  if (EN_AT_THIS_RATE_RE.test(en) && TR_AT_THIS_RATE_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'at-this-rate-calque',
      reason: '"at this rate" deyimi kelimesi kelimesine "bu oranda / bu hızla" olarak çevrilmiş ("bu gidişle" kullanılmalı)',
    });
  }

  if (EN_DONT_MENTION_IT_RE.test(en) && TR_BUNDAN_BAHSETME_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'dont-mention-it-calque',
      reason: 'Nezaket deyimi "don’t mention it" kelimesi kelimesine "bundan bahsetme" olarak çevrilmiş ("lafı bile olmaz / rica ederim / önemli değil" kullanılmalı)',
    });
  }

  if (EN_EAR_TO_EAR_RE.test(en) && TR_KULAKTAN_KULAGA_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'ear-to-ear-calque',
      reason: '"grin/smile from ear to ear" deyimi kelimesi kelimesine "kulaktan kulağa" olarak çevrilmiş ("ağzı kulaklarına vararak" kullanılmalı)',
    });
  }

  // 9c. "It's not like..." kutupluluk tersine çevirmeleri ve "...gibi değil" kalkeleri
  if (EN_ITS_NOT_LIKE_RE.test(en)) {
    if (TR_GIBI_DEGIL_CALQUE_RE.test(tr)) {
      issues.push({
        kind: 'not-like-calque',
        reason: '"It’s not like..." kalıbı kelimesi kelimesine "...gibi değil" kalkesiyle çevrilmiş (doğal Türkçe yadsıma/açıklama kurulmalı)',
      });
    } else if (TR_NOT_LIKE_DOUBLE_NEG_INVERSION_RE.test(tr) || TR_NOT_LIKE_RHETORICAL_FLIP_RE.test(tr)) {
      issues.push({
        kind: 'not-like-polarity-flip',
        reason: '"It’s not like..." yadsıma kalıbı Türkçede çift olumsuzluk veya retorik soru ile ters anlama çevrilmiş',
      });
    }
  }

  // 9d. Ton tersine çevirmesi, jest/deyim kalkeleri ve çok anlamlılık kuralları
  if (EN_WRY_SMILE_RE.test(en) && !EN_SARCASTIC_COOCCUR_RE.test(en) && TR_ALAYCI_GULUMSEME_RE.test(tr)) {
    issues.push({
      kind: 'wry-smile-calque',
      reason: '"wry smile" (buruk/acı gülümseme) ifadesi alay anlamı katan "alaycı gülümseme" olarak yanlış çevrilmiş ("buruk gülümseme / acı gülümseme" kullanılmalı)',
    });
  }

  if (EN_EYES_WIDENED_RE.test(en) && TR_GOZLERI_GENISLE_RE.test(tr)) {
    issues.push({
      kind: 'eyes-widened-calque',
      reason: '"eyes widened / widened one’s eyes" deyimi kelimesi kelimesine "gözleri(ni) genişle-" kalkesiyle çevrilmiş ("gözleri fal taşı gibi açıldı / gözlerini iri iri açtı / gözlerini kocaman açtı" kullanılmalı)',
    });
  }

  if (EN_TURNED_ON_HEEL_RE.test(en) && TR_TOPUKLARININ_UZERINDE_RE.test(tr)) {
    issues.push({
      kind: 'turned-on-heel-calque',
      reason: '"turned on one’s heel" deyimi kelimesi kelimesine "topuklarının üzerinde döndü" kalkesiyle çevrilmiş ("arkasını dönüp / aniden arkasını döndü / hızla geriye döndü" kullanılmalı)',
    });
  }

  if (EN_CLASS_CHAIR_RE.test(en) && TR_SINIF_SANDALYESI_RE.test(tr)) {
    issues.push({
      kind: 'class-chair-polysemy',
      reason: 'Sınıf başkanı anlamındaki "class chair" ifadesi "sınıf sandalyesi" olarak yanlış çevrilmiş ("sınıf başkanı" kullanılmalı)',
    });
  }

  if (EN_BED_HAIR_RE.test(en) && TR_YATAKTA_KIL_RE.test(tr)) {
    issues.push({
      kind: 'bed-hair-calque',
      reason: 'Dağınık sabah saçı anlamındaki "bed hair" ifadesi "yatakta kıl" olarak yanlış çevrilmiş ("dağınık uyku saçı / sabah saçı" kullanılmalı)',
    });
  }

  if (
    EN_WITHOUT_REALIZING_RE.test(en) &&
    TR_ISTEM_DISI_CALQUE_RE.test(tr) &&
    !(EN_INVOLUNTARY_COOCCUR_RE.test(en) && TR_FARKINDA_OLMADAN_RE.test(tr))
  ) {
    issues.push({
      kind: 'without-realizing-calque',
      reason: '"without realizing" ifadesi "istem dışı" olarak çevrilmiş ("farkında olmadan / fark etmeden" kullanılmalı)',
    });
  }

  // 9e. Alan yalancı eşdeğerleri ve ölçü/deyim kalkeleri
  if (EN_BAND_OUTFIT_RE.test(en) && TR_BANDO_OUTFIT_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'band-outfit-bando-false-friend',
      reason: 'Müzik grubu kostümü anlamındaki "band outfit" ifadesi "bando kıyafeti" olarak yanlış çevrilmiş ("grup kıyafeti" kullanılmalı)',
    });
  }

  if (EN_CLASS_MATTERS_RE.test(en) && TR_SINIFSAL_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'class-matters-sinifsal-false-friend',
      reason: 'Okul sınıfı işleri anlamındaki "class matters" ifadesi sosyoekonomik anlamlı "sınıfsal" ile çevrilmiş ("sınıf meseleleri / sınıf işleri" kullanılmalı)',
    });
  }

  if (EN_HIGH_SPIRITED_RE.test(en) && TR_YUKSEK_RUHLU_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'high-spirited-calque',
      reason: '"high-spirited" sıfatı kelimesi kelimesine "yüksek ruhlu" kalkesiyle çevrilmiş ("coşkulu / enerjik" kullanılmalı)',
    });
  }

  if (EN_NOW_NOW_RE.test(en) && TR_SIMDI_SIMDI_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'now-now-calque',
      reason: 'Yatıştırıcı "Now, now." ünlemi kelimesi kelimesine "Şimdi, şimdi." olarak çevrilmiş ("Sakin ol, sakin ol." / "Tamam, tamam." kullanılmalı)',
    });
  }

  if (EN_DOZEN_MEASURE_RE.test(en) && TR_DUZINE_MEASURE_CALQUE_RE.test(tr)) {
    issues.push({
      kind: 'dozen-measure-calque',
      reason: 'Metre/dakika ölçü birimiyle geçen "dozen" ifadesi kelimesi kelimesine "düzine" olarak çevrilmiş ("on küsur / onlarca" kullanılmalı)',
    });
  }

  if (
    EN_SCAVENGER_BORROW_RE.test(en) &&
    !EN_MONETARY_LOAN_EXCLUSION_RE.test(en) &&
    TR_BORC_ALMAK_CALQUE_RE.test(tr)
  ) {
    issues.push({
      kind: 'scavenger-borrow-loan-false-friend',
      reason: 'Eşya/kişi ödünç alma anlamındaki "borrow" fiili parasal "borç almak" olarak yanlış çevrilmiş ("ödünç almak / ödünç istemek" kullanılmalı)',
    });
  }

  // 10. Kaynakta karşılığı olmayan romantik hitap / sevgi sözcüğü halüsinasyonları
  if (TR_ROMANTIC_ENDEARMENT_RE.test(tr) && !EN_ROMANTIC_ENDEARMENT_RE.test(en)) {
    issues.push({
      kind: 'hallucinated-endearment',
      reason: 'İngilizce kaynakta karşılığı olmayan romantik hitap/sevgi sözcüğü ("aşkım / tatlım / bebeğim / sevgilim") eklenmiş',
    });
  }

  // 10b. Anime / LN özel terimi "Dere" korunumu
  if (EN_DERE_TERM_RE.test(en) && !TR_DERE_TERM_RE.test(tr)) {
    issues.push({
      kind: 'lost-dere-term',
      reason: 'İngilizce kaynaktaki anime/LN özel terimi "dere" Türkçe çeviride korunmamış ("Dere" korunmalı; "Cilve" veya genel ifadeler kullanılmamalı)',
    });
  }

  return issues;
}

function mapStoryIndexToRawIndex(trAll) {
  const map = [];
  for (let i = 0; i < trAll.length; i++) {
    if (!STANDALONE_CN_RE.test(String(trAll[i] || ''))) {
      map.push(i);
    }
  }
  return map;
}

function auditVolumeMeaning(vol, opts = {}) {
  const cfg = VOLUMES[vol];
  if (!cfg) throw new Error(`Bilinmeyen cilt: ${vol}`);
  const srcArr = opts.srcPages || JSON.parse(fs.readFileSync(cfg.sourceFile, 'utf8'));
  const trData = opts.trData || JSON.parse(fs.readFileSync(cfg.finalFile, 'utf8'));
  const violations = [];
  const seenKeys = new Set();

  const recordViolation = (entry) => {
    const dedup = `${entry.vol}:${entry.page}:${entry.trKey}:${entry.kind}`;
    if (seenKeys.has(dedup)) return;
    seenKeys.add(dedup);
    violations.push(entry);
  };

  for (let pi = 0; pi < srcArr.length; pi++) {
    const pageObj = srcArr[pi];
    if (!pageObj) continue;
    const pageNum = Number(pageObj.page);
    const pageKey = String(pageObj.page);
    const trAll = Array.isArray(trData[pageKey]) ? trData[pageKey] : [];
    const rawIdxMap = mapStoryIndexToRawIndex(trAll);
    const cleanTr = rawIdxMap.map((idx) => String(trAll[idx] || ''));
    const rawPageText = String(pageObj.text || '');
    for (let si = 0; si < cleanTr.length; si++) {
      const trPara = cleanTr[si];
      if (TR_LEAKED_NIF_RE.test(trPara)) {
        const rawIdx = rawIdxMap[si];
        const enParasForNif = extractCleanSourceParagraphs(rawPageText, pageNum, vol);
        recordViolation({
          vol,
          page: pageNum,
          trKey: `${pageKey}.${rawIdx}`,
          kind: 'leaked-nif-token',
          reason: 'Türkçe metinde onarılmamış "*nif*" OCR/ligatür kalıntısı var',
          en: enParasForNif[Math.min(si, Math.max(0, enParasForNif.length - 1))] || '',
          tr: trPara,
        });
      }
    }

    const normalizedRawCheck = rawPageText.replace(/-\s*\n\s*/g, '');
    const hasTrEndearment = cleanTr.some((t) => TR_ROMANTIC_ENDEARMENT_RE.test(t));
    if (!EN_PAGE_MEANING_TRIGGER_RE.test(normalizedRawCheck) && !hasTrEndearment) continue;

    const enParas = extractCleanSourceParagraphs(rawPageText, pageNum, vol);
    const fullEnPage = enParas.join('\n');
    for (let si = 0; si < cleanTr.length; si++) {
      const trPara = cleanTr[si];
      const rawIdx = rawIdxMap[si];
      if (isSarcasticMyAss(fullEnPage) && TR_SARCASTIC_ASS_STANDALONE_RE.test(trPara)) {
        recordViolation({
          vol,
          page: pageNum,
          trKey: `${pageKey}.${rawIdx}`,
          kind: 'my-ass-calque',
          reason: 'Sarkastik "my ass" reddiyesi kelimesi kelimesine ("kıçım" vb.) çevrilmiş',
          en: enParas.find((e) => isSarcasticMyAss(e)) || '',
          tr: trPara,
        });
      }
      if (EN_QUOTE_UNQUOTE_RE.test(fullEnPage) && TR_LITERAL_ALINTI_RE.test(trPara)) {
        recordViolation({
          vol,
          page: pageNum,
          trKey: `${pageKey}.${rawIdx}`,
          kind: 'quote-unquote-calque',
          reason: '"quote unquote" deyimi kelimesi kelimesine "alıntı" köküyle çevrilmiş ("sözüm ona" / "sözde" kullanılmalı)',
          en: enParas.find((e) => EN_QUOTE_UNQUOTE_RE.test(e)) || '',
          tr: trPara,
        });
      }
    }

    if (!enParas.length || !cleanTr.length) continue;

    const prevObj = pi > 0 ? srcArr[pi - 1] : null;
    const nextObj = pi + 1 < srcArr.length ? srcArr[pi + 1] : null;
    const prevEn = prevObj ? extractCleanSourceParagraphs(prevObj.text || '', Number(prevObj.page), vol) : [];
    const nextEn = nextObj ? extractCleanSourceParagraphs(nextObj.text || '', Number(nextObj.page), vol) : [];
    const prevTr = prevObj
      ? (trData[String(prevObj.page)] || []).filter((t) => !STANDALONE_CN_RE.test(String(t || '')))
      : [];
    const nextTr = nextObj
      ? (trData[String(nextObj.page)] || []).filter((t) => !STANDALONE_CN_RE.test(String(t || '')))
      : [];

    const alignment = alignParagraphsOnPage(enParas, cleanTr, {
      prevEnParas: prevEn.slice(-2),
      prevTrParas: prevTr.slice(-2),
      nextEnParas: nextEn.slice(0, 2),
      nextTrParas: nextTr.slice(0, 2),
    });

    const coveredByPairKindAndRawIdx = new Set();
    for (let pairIdx = 0; pairIdx < alignment.pairs.length; pairIdx++) {
      const pair = alignment.pairs[pairIdx];
      if (!pair.enIndices.length || !pair.trIndices.length) continue;
      const enCombined = pair.enIndices.map((i) => enParas[i]).join(' ');
      const trCombined = pair.trIndices.map((i) => cleanTr[i]).join(' ');
      let pairIssues = detectPairMeaningIssues(enCombined, trCombined);
      if (
        pairIssues.some((iss) => /-polarity-flip$/.test(iss.kind) && iss.kind !== 'head-shake-polarity-flip') &&
        pair.trIndices[0] > 0
      ) {
        const prevTrPara = cleanTr[pair.trIndices[0] - 1];
        const prevPair = pairIdx > 0 ? alignment.pairs[pairIdx - 1] : null;
        const prevEn = prevPair ? prevPair.enIndices.map((i) => enParas[i]).join(' ') : '';
        if (prevTrPara && /[“"][^”"]+[”"]/.test(prevTrPara) && !isSarcasticMyAss(prevEn) && !EN_HELL_DENIAL_RE.test(prevEn)) {
          const withPrevIssues = detectPairMeaningIssues(enCombined, `${prevTrPara} ${trCombined}`);
          const remainingKinds = new Set(withPrevIssues.map((x) => x.kind));
          pairIssues = pairIssues.filter(
            (iss) => !/-polarity-flip$/.test(iss.kind) || iss.kind === 'head-shake-polarity-flip' || remainingKinds.has(iss.kind)
          );
        }
      }
      const rawIndices = pair.trIndices.map((si) => rawIdxMap[si]);
      const trKey = `${pageKey}.${rawIndices.join(',')}`;
      for (const issue of pairIssues) {
        for (const rIdx of rawIndices) {
          coveredByPairKindAndRawIdx.add(`${issue.kind}:${rIdx}`);
        }
        recordViolation({
          vol,
          page: pageNum,
          trKey,
          kind: issue.kind,
          reason: issue.reason,
          en: enCombined,
          tr: trCombined,
        });
      }
    }

    // Sayfa kapsamlı yüksek hassasiyetli yedek denetim: cümle birleştirme veya eşleşmeyen paragraflarda kaçan kalke/çok anlamlılıkları yakalar
    const PAGE_SCOPE_FALLBACK_CHECKS = [
      {
        kind: 'sympathetic-sempatik-false-friend',
        enMatch: (e) => EN_SYMPATHETIC_RE.test(e),
        trMatch: (t) => TR_SEMPATI_CALQUE_RE.test(t),
        reason: '"sympathetic / sympathy / sympathize" merhamet/empati ifadesi yalancı eşdeğer "sempatik / sempati" ile çevrilmiş',
      },
      {
        kind: 'under-breath-calque',
        enMatch: (e) => EN_UNDER_BREATH_RE.test(e),
        trMatch: (t) => TR_NEFESININ_ALTINDA_CALQUE_RE.test(t),
        reason: '"under one’s breath" deyimi kelimesi kelimesine "nefesinin altında" olarak çevrilmiş ("alçak sesle / kısık sesle / kendi kendine" kullanılmalı)',
      },
      {
        kind: 'go-out-of-way-calque',
        enMatch: (e) => EN_GO_OUT_OF_WAY_RE.test(e),
        trMatch: (t) => TR_YOLUNDAN_CALQUE_RE.test(t),
        reason: '"go out of one’s way" deyimi kelimesi kelimesine "yolundan çıkmak / çekilmek" olarak çevrilmiş ("özellikle zahmete girmek / üşenmeden" kullanılmalı)',
      },
      {
        kind: 'flat-daire-polysemy',
        enMatch: (e) => EN_FLAT_ADVERB_RE.test(e),
        trMatch: (t) => TR_FLAT_DAIRE_CALQUE_RE.test(t),
        reason: 'Zarf/sıfat anlamındaki "flat" ("stopped her flat" vb.) sözcüğü yanlışlıkla "daire" olarak çevrilmiş ("anında / olduğu yerde / kesin biçimde" kullanılmalı)',
      },
      {
        kind: 'poker-face-calque',
        enMatch: (e) => EN_POKER_FACE_RE.test(e),
        trMatch: (t) => TR_POKER_YUZ_CALQUE_RE.test(t),
        reason: '"poker face" deyimi kelimesi kelimesine "poker yüzü" olarak çevrilmiş ("ifadesiz bir yüzle / istifini bozmadan / soğukkanlı bir ifadeyle" kullanılmalı)',
      },
      {
        kind: 'in-the-dark-calque',
        enMatch: (e) => EN_IN_THE_DARK_IDIOM_RE.test(e),
        trMatch: (t) => TR_KARANLIKTA_CALQUE_RE.test(t),
        reason: '"kept/leave in the dark" deyimi kelimesi kelimesine "karanlıkta" olarak çevrilmiş ("habersiz bırakmak / hiçbir şeyden haberi olmamak" kullanılmalı)',
      },
      {
        kind: 'at-this-rate-calque',
        enMatch: (e) => EN_AT_THIS_RATE_RE.test(e),
        trMatch: (t) => TR_AT_THIS_RATE_CALQUE_RE.test(t),
        reason: '"at this rate" deyimi kelimesi kelimesine "bu oranda / bu hızla" olarak çevrilmiş ("bu gidişle" kullanılmalı)',
      },
      {
        kind: 'dont-mention-it-calque',
        enMatch: (e) => EN_DONT_MENTION_IT_RE.test(e),
        trMatch: (t) => TR_BUNDAN_BAHSETME_CALQUE_RE.test(t),
        reason: 'Nezaket deyimi "don’t mention it" kelimesi kelimesine "bundan bahsetme" olarak çevrilmiş ("lafı bile olmaz / rica ederim / önemli değil" kullanılmalı)',
      },
      {
        kind: 'ear-to-ear-calque',
        enMatch: (e) => EN_EAR_TO_EAR_RE.test(e),
        trMatch: (t) => TR_KULAKTAN_KULAGA_CALQUE_RE.test(t),
        reason: '"grin/smile from ear to ear" deyimi kelimesi kelimesine "kulaktan kulağa" olarak çevrilmiş ("ağzı kulaklarına vararak" kullanılmalı)',
      },
      {
        kind: 'wry-smile-calque',
        enMatch: (e) => EN_WRY_SMILE_RE.test(e) && !EN_SARCASTIC_COOCCUR_RE.test(e),
        trMatch: (t) => TR_ALAYCI_GULUMSEME_RE.test(t),
        reason: '"wry smile" (buruk/acı gülümseme) ifadesi alay anlamı katan "alaycı gülümseme" olarak yanlış çevrilmiş ("buruk gülümseme / acı gülümseme" kullanılmalı)',
      },
      {
        kind: 'eyes-widened-calque',
        enMatch: (e) => EN_EYES_WIDENED_RE.test(e),
        trMatch: (t) => TR_GOZLERI_GENISLE_RE.test(t),
        reason: '"eyes widened / widened one’s eyes" deyimi kelimesi kelimesine "gözleri(ni) genişle-" kalkesiyle çevrilmiş ("gözleri fal taşı gibi açıldı / gözlerini iri iri açtı / gözlerini kocaman açtı" kullanılmalı)',
      },
      {
        kind: 'turned-on-heel-calque',
        enMatch: (e) => EN_TURNED_ON_HEEL_RE.test(e),
        trMatch: (t) => TR_TOPUKLARININ_UZERINDE_RE.test(t),
        reason: '"turned on one’s heel" deyimi kelimesi kelimesine "topuklarının üzerinde döndü" kalkesiyle çevrilmiş ("arkasını dönüp / aniden arkasını döndü / hızla geriye döndü" kullanılmalı)',
      },
      {
        kind: 'class-chair-polysemy',
        enMatch: (e) => EN_CLASS_CHAIR_RE.test(e),
        trMatch: (t) => TR_SINIF_SANDALYESI_RE.test(t),
        reason: 'Sınıf başkanı anlamındaki "class chair" ifadesi "sınıf sandalyesi" olarak yanlış çevrilmiş ("sınıf başkanı" kullanılmalı)',
      },
      {
        kind: 'bed-hair-calque',
        enMatch: (e) => EN_BED_HAIR_RE.test(e),
        trMatch: (t) => TR_YATAKTA_KIL_RE.test(t),
        reason: 'Dağınık sabah saçı anlamındaki "bed hair" ifadesi "yatakta kıl" olarak yanlış çevrilmiş ("dağınık uyku saçı / sabah saçı" kullanılmalı)',
      },
      {
        kind: 'band-outfit-bando-false-friend',
        enMatch: (e) => EN_BAND_OUTFIT_RE.test(e),
        trMatch: (t) => TR_BANDO_OUTFIT_CALQUE_RE.test(t),
        reason: 'Müzik grubu kostümü anlamındaki "band outfit" ifadesi "bando kıyafeti" olarak yanlış çevrilmiş ("grup kıyafeti" kullanılmalı)',
      },
      {
        kind: 'class-matters-sinifsal-false-friend',
        enMatch: (e) => EN_CLASS_MATTERS_RE.test(e),
        trMatch: (t) => TR_SINIFSAL_CALQUE_RE.test(t),
        reason: 'Okul sınıfı işleri anlamındaki "class matters" ifadesi sosyoekonomik anlamlı "sınıfsal" ile çevrilmiş ("sınıf meseleleri / sınıf işleri" kullanılmalı)',
      },
      {
        kind: 'high-spirited-calque',
        enMatch: (e) => EN_HIGH_SPIRITED_RE.test(e),
        trMatch: (t) => TR_YUKSEK_RUHLU_CALQUE_RE.test(t),
        reason: '"high-spirited" sıfatı kelimesi kelimesine "yüksek ruhlu" kalkesiyle çevrilmiş ("coşkulu / enerjik" kullanılmalı)',
      },
      {
        kind: 'now-now-calque',
        enMatch: (e) => EN_NOW_NOW_RE.test(e),
        trMatch: (t) => TR_SIMDI_SIMDI_CALQUE_RE.test(t),
        reason: 'Yatıştırıcı "Now, now." ünlemi kelimesi kelimesine "Şimdi, şimdi." olarak çevrilmiş ("Sakin ol, sakin ol." / "Tamam, tamam." kullanılmalı)',
      },
      {
        kind: 'dozen-measure-calque',
        enMatch: (e) => EN_DOZEN_MEASURE_RE.test(e),
        trMatch: (t) => TR_DUZINE_MEASURE_CALQUE_RE.test(t),
        reason: 'Metre/dakika ölçü birimiyle geçen "dozen" ifadesi kelimesi kelimesine "düzine" olarak çevrilmiş ("on küsur / onlarca" kullanılmalı)',
      },
      {
        kind: 'scavenger-borrow-loan-false-friend',
        enMatch: (e) => EN_SCAVENGER_BORROW_RE.test(e) && !EN_MONETARY_LOAN_EXCLUSION_RE.test(e),
        trMatch: (t) => TR_BORC_ALMAK_CALQUE_RE.test(t),
        reason: 'Eşya/kişi ödünç alma anlamındaki "borrow" fiili parasal "borç almak" olarak yanlış çevrilmiş ("ödünç almak / ödünç istemek" kullanılmalı)',
      },
    ];

    for (const check of PAGE_SCOPE_FALLBACK_CHECKS) {
      if (!check.enMatch(fullEnPage)) continue;
      const matchedEn = enParas.find((e) => check.enMatch(e)) || fullEnPage;
      for (let si = 0; si < cleanTr.length; si++) {
        const rawIdx = rawIdxMap[si];
        if (coveredByPairKindAndRawIdx.has(`${check.kind}:${rawIdx}`)) continue;
        const trPara = cleanTr[si];
        if (check.trMatch(trPara)) {
          recordViolation({
            vol,
            page: pageNum,
            trKey: `${pageKey}.${rawIdx}`,
            kind: check.kind,
            reason: check.reason,
            en: matchedEn,
            tr: trPara,
          });
        }
      }
    }
  }

  return violations;
}

function selectVolumes(args) {
  const selected = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if ((a === '--vol' || a === '--volume' || a === '-v') && args[i + 1]) {
      selected.push(...String(args[i + 1]).split(',').map((x) => x.trim()).filter(Boolean));
      i++;
    } else if (/^--vol(?:ume)?=/.test(a)) {
      selected.push(...a.split('=')[1].split(',').map((x) => x.trim()).filter(Boolean));
    }
  }
  return selected.length ? selected : [...VOLUME_KEYS];
}

function auditAllVolumes(volumes = VOLUME_KEYS) {
  const violations = [];
  const byVolume = {};
  for (const vol of volumes) {
    const v = auditVolumeMeaning(vol);
    byVolume[vol] = v;
    violations.push(...v);
  }
  return { ok: violations.length === 0, violations, byVolume };
}

function runCli(args = process.argv.slice(2)) {
  const asJson = args.includes('--json');
  const doCheck = args.includes('--check');
  const targets = selectVolumes(args);

  for (const v of targets) {
    if (!VOLUMES[v]) {
      console.error(`✗ Bilinmeyen cilt: ${v}`);
      return { ok: false, exitCode: 1, violations: [] };
    }
  }

  const report = auditAllVolumes(targets);

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.violations.length === 0) {
    console.log(`✓ Anlam ve kutupluluk denetimi geçti (${targets.length} cilt, 0 ihlal)`);
  } else {
    const stream = doCheck ? console.error : console.log;
    stream(`✗ Anlam ve kutupluluk ihlali: ${report.violations.length} paragraf`);
    for (const row of report.violations.slice(0, 25)) {
      stream(`  [Cilt ${row.vol} s.${row.trKey}] (${row.kind}) ${row.reason}`);
      stream(`    EN: ${row.en.slice(0, 140)}`);
      stream(`    TR: ${row.tr.slice(0, 140)}`);
    }
  }

  const exitCode = doCheck && !report.ok ? 1 : 0;
  return { ...report, exitCode };
}

if (require.main === module) {
  const res = runCli();
  process.exit(res.exitCode);
}

module.exports = {
  detectPairMeaningIssues,
  isSarcasticMyAss,
  hasTurkishRejectionOrNegation,
  auditVolumeMeaning,
  auditAllVolumes,
  selectVolumes,
  runCli,
};
