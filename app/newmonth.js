/* New Islamic month pages: the dua for the new moon, and for each month its meaning,
   what it is known for, events that happened in it, and days to look forward to.
   Only established reports are used; each claim names its source, and differences of
   opinion are said as such. Every month also has the general sunnah fasts. */

window.NEW_MOON_DUA = {
  ar: 'اللَّهُمَّ أَهْلِلْهُ عَلَيْنَا بِالْيُمْنِ وَالْإِيمَانِ، وَالسَّلَامَةِ وَالْإِسْلَامِ، رَبِّي وَرَبُّكَ اللَّهُ',
  tr: "Allahumma ahlilhu ‘alayna bil yumni wal iman, was salamati wal islam. Rabbi wa rabbuk Allah.",
  en: 'O Allah, bring it upon us with blessing and faith, with safety and Islam. My Lord and your Lord is Allah.',
  src: 'Jami at-Tirmidhi 3451, graded hasan',
};

/* Kept short so each page can breathe on a masjid screen. */
window.EVERY_MONTH = [
  { when: '13, 14 and 15', t: 'The white days. The Prophet ﷺ encouraged fasting these three days each month.', src: "Sunan an-Nasa'i 2420" },
  { when: 'Mondays and Thursdays', t: 'Deeds are presented to Allah on these days, and the Prophet ﷺ loved to fast them.', src: 'Jami at-Tirmidhi 747' },
];

window.HIJRI_INFO = [
  { // 1 Muharram
    ar: 'مُحَرَّم', meaning: 'The sacred month',
    about: [
      { t: 'The first month of the Islamic year, and one of the four sacred months in which wrongdoing is especially grave.', src: 'Surah at-Tawbah 9:36, Sahih al-Bukhari 4662' },
      { t: 'The Prophet ﷺ called it the month of Allah, and said the best fasting after Ramadan is in Muharram.', src: 'Sahih Muslim 1163' },
    ],
    events: [
      { when: 'Around 17 AH', t: 'Under Umar ibn al-Khattab, the Islamic calendar was counted from the Hijrah, beginning with Muharram.' },
      { when: '10 Muharram', t: 'Allah saved Musa and Bani Israil from Firawn. Musa fasted this day in thanks.', src: 'Sahih al-Bukhari 2004' },
      { when: '10 Muharram, 61 AH', t: 'Husayn ibn Ali, the grandson of the Prophet ﷺ, was martyred at Karbala.' },
    ],
    dates: [
      { when: '9 and 10 Muharram', t: 'Fast the day of Ashura. It wipes away the sins of the year before. Fasting the 9th with it was the wish of the Prophet ﷺ.', src: 'Sahih Muslim 1162, 1134' },
    ],
  },
  { // 2 Safar
    ar: 'صَفَر', meaning: 'Empty, as homes emptied when people travelled',
    about: [
      { t: 'The Arabs once thought Safar brought bad luck. Islam removed this belief: there is no bad omen in Safar.', src: 'Sahih al-Bukhari 5757' },
      { t: 'Every day is in the hands of Allah, so plans, nikahs and journeys go ahead with trust in Him.' },
    ],
    events: [
      { when: 'Safar, 2 AH', t: 'The expedition of al-Abwa, the first that the Prophet ﷺ led himself.', src: 'Sirah of Ibn Hisham' },
      { when: 'End of Safar, 1 AH', t: 'According to many historians, the Prophet ﷺ and Abu Bakr left Makkah for the Hijrah at the end of Safar.' },
    ],
    dates: [],
  },
  { // 3 Rabi al-Awwal
    ar: 'رَبِيع الأَوَّل', meaning: 'The first spring',
    about: [
      { t: 'The month in which the Prophet ﷺ was born, according to most historians. He was born on a Monday.', src: 'Sahih Muslim 1162' },
      { t: 'A month to learn his sirah, follow his sunnah and send abundant salawat upon him.', src: 'Surah al-Ahzab 33:56' },
    ],
    events: [
      { when: 'Rabi al-Awwal, 1 AH', t: 'The Prophet ﷺ arrived in Madinah after the Hijrah, and the first masjid, Quba, was built.' },
      { when: 'Rabi al-Awwal, 11 AH', t: 'The Prophet ﷺ passed away in Madinah, on a Monday.', src: 'Sahih al-Bukhari 1387' },
    ],
    dates: [
      { when: 'Every Monday', t: 'The Prophet ﷺ fasted Mondays and said, "That is the day I was born."', src: 'Sahih Muslim 1162' },
    ],
  },
  { // 4 Rabi al-Thani
    ar: 'رَبِيع الآخِر', meaning: 'The second spring',
    about: [
      { t: 'A quiet month with no special acts of its own. A good time to build steady habits, which Allah loves most.', src: 'Sahih al-Bukhari 6464' },
    ],
    events: [
      { when: 'Rabi al-Thani, 561 AH', t: 'The passing of Shaykh Abdul Qadir al-Jilani in Baghdad, the scholar and teacher of many.' },
    ],
    dates: [],
  },
  { // 5 Jumada al-Ula
    ar: 'جُمَادَى الأُولَى', meaning: 'The first dry month',
    about: [
      { t: 'Named when it fell in the dry season, as water froze or grew scarce. It has no special acts of its own.' },
    ],
    events: [
      { when: 'Jumada al-Ula, 8 AH', t: 'The battle of Mutah. Zayd ibn Harithah, Jafar ibn Abi Talib and Abdullah ibn Rawahah were martyred, and Khalid ibn al-Walid led the army home.', src: 'Sahih al-Bukhari 4261, 4262' },
    ],
    dates: [],
  },
  { // 6 Jumada al-Ukhra
    ar: 'جُمَادَى الآخِرَة', meaning: 'The second dry month',
    about: [
      { t: 'The month before Rajab. A good time to prepare the heart for the sacred months and Ramadan ahead.' },
    ],
    events: [
      { when: 'Jumada al-Ukhra, 13 AH', t: 'Abu Bakr as-Siddiq, the first khalifah, passed away and was buried beside the Prophet ﷺ.' },
    ],
    dates: [],
  },
  { // 7 Rajab
    ar: 'رَجَب', meaning: 'Honoured',
    about: [
      { t: 'One of the four sacred months. Avoid wrongdoing and increase in good, as deeds weigh more in these months.', src: 'Surah at-Tawbah 9:36, Sahih al-Bukhari 4662' },
      { t: 'The first of the three months leading to Ramadan. Many begin preparing now with extra fasting, Quran and dua.' },
    ],
    events: [
      { when: 'Rajab, 9 AH', t: 'The expedition of Tabuk, the last that the Prophet ﷺ led.' },
      { when: '27 Rajab, 583 AH', t: 'Salahuddin al-Ayyubi returned Jerusalem and Masjid al-Aqsa to the Muslims.' },
      { when: 'Isra and Miraj', t: 'Many mark the Night Journey on 27 Rajab. Scholars differ on its exact date.' },
    ],
    dates: [
      { when: 'The first night of Rajab', t: 'Imam ash-Shafi\'i wrote that it had reached him that dua is answered on five nights, the first night of Rajab among them. Spend it in dua.', src: 'al-Umm of Imam ash-Shafi\'i' },
    ],
  },
  { // 8 Shaban
    ar: 'شَعْبَان', meaning: 'Branching out, as the tribes spread out in search of water',
    about: [
      { t: 'The Prophet ﷺ fasted more in Shaban than in any month besides Ramadan.', src: 'Sahih al-Bukhari 1969, Sahih Muslim 1156' },
      { t: 'He said it is a month people neglect, in which deeds are raised to Allah, and he loved his deeds to be raised while fasting.', src: "Sunan an-Nasa'i 2357, graded hasan" },
    ],
    events: [
      { when: 'Shaban, 2 AH', t: 'Fasting in Ramadan was made obligatory, according to the historians.' },
      { when: '2 AH', t: 'The qiblah changed from Masjid al-Aqsa to the Kabah. Most historians place it in Shaban, some in Rajab.' },
    ],
    dates: [
      { when: 'The night of 15 Shaban', t: 'Allah looks to His creation and forgives all except one who associates partners with Him or holds hatred. Make peace with others and seek forgiveness.', src: 'Sunan Ibn Majah 1390, graded authentic by several scholars for its many chains' },
    ],
  },
  { // 9 Ramadan
    ar: 'رَمَضَان', meaning: 'Intense heat',
    about: [
      { t: 'The month in which the Quran was revealed, a guidance for mankind. Fasting it is a pillar of Islam.', src: 'Surah al-Baqarah 2:185' },
      { t: 'Whoever fasts Ramadan with faith, hoping for reward, has his past sins forgiven.', src: 'Sahih al-Bukhari 38' },
    ],
    events: [
      { when: '17 Ramadan, 2 AH', t: 'The battle of Badr, the day of criterion.' },
      { when: 'Ramadan, 8 AH', t: 'The conquest of Makkah, and the Kabah was cleared of idols.' },
    ],
    dates: [
      { when: 'The last ten nights', t: 'Seek Laylatul Qadr in the odd nights. It is better than a thousand months.', src: 'Surah al-Qadr 97:3, Sahih al-Bukhari 2017' },
      { when: 'The last ten days', t: "I'tikaf, as the Prophet ﷺ did every year.", src: 'Sahih al-Bukhari 2026' },
      { when: 'Before Eid salaah', t: 'Give Sadaqatul Fitr.', src: 'Sahih al-Bukhari 1503' },
    ],
  },
  { // 10 Shawwal
    ar: 'شَوَّال', meaning: 'Lifting, as camels raised their tails in this season',
    about: [
      { t: 'The month of Eid al-Fitr, a day of thanks to Allah for Ramadan. Fasting on the day of Eid is not allowed.', src: 'Sahih al-Bukhari 1991' },
    ],
    events: [
      { when: 'Shawwal, 3 AH', t: 'The battle of Uhud, where Hamzah, the uncle of the Prophet ﷺ, was martyred.' },
      { when: 'Shawwal, 5 AH', t: 'The battle of the Trench, according to Ibn Ishaq.' },
    ],
    dates: [
      { when: '1 Shawwal', t: 'Eid al-Fitr. Eat something before the Eid salaah, as the Prophet ﷺ ate dates.', src: 'Sahih al-Bukhari 953' },
      { when: 'Six days in Shawwal', t: 'Whoever fasts Ramadan and follows it with six days of Shawwal, it is as if he fasted the whole year.', src: 'Sahih Muslim 1164' },
    ],
  },
  { // 11 Dhul Qadah
    ar: 'ذُو القَعْدَة', meaning: 'Sitting, as the Arabs stayed home from war',
    about: [
      { t: 'One of the four sacred months, and the first of the months of Hajj travel.', src: 'Surah at-Tawbah 9:36, Sahih al-Bukhari 4662' },
      { t: 'The Prophet ﷺ made all his umrahs in Dhul Qadah, except the one with his Hajj.', src: 'Sahih al-Bukhari 1778' },
    ],
    events: [
      { when: 'Dhul Qadah, 6 AH', t: 'The treaty of Hudaybiyyah, which Allah called a clear victory.', src: 'Surah al-Fath 48:1' },
    ],
    dates: [
      { when: 'This month', t: 'Prepare for the best ten days ahead, and make dua for the hujjaj on their way.' },
    ],
  },
  { // 12 Dhul Hijjah
    ar: 'ذُو الحِجَّة', meaning: 'The month of Hajj',
    about: [
      { t: 'A sacred month, and the month of Hajj. Its first ten days are the best days of the year for good deeds.', src: 'Sahih al-Bukhari 969' },
    ],
    events: [
      { when: '9 Dhul Hijjah, 10 AH', t: 'The farewell sermon of the Prophet ﷺ at Arafah.' },
      { when: 'Long ago', t: 'Ibrahim and Ismail showed their submission to Allah, which is remembered in the qurbani.', src: 'Surah as-Saffat 37:102 to 107' },
    ],
    dates: [
      { when: '1 to 10 Dhul Hijjah', t: 'Increase in dhikr, takbir, fasting and charity. If you will give qurbani, do not cut your hair or nails until it is done.', src: 'Sahih al-Bukhari 969, Sahih Muslim 1977' },
      { when: '9 Dhul Hijjah', t: 'The day of Arafah. Fasting it wipes away the sins of the year before and the year after.', src: 'Sahih Muslim 1162' },
      { when: '10 Dhul Hijjah', t: 'Eid al-Adha and the qurbani.' },
      { when: '11 to 13 Dhul Hijjah', t: 'The days of tashriq, days of eating, drinking and remembering Allah. No fasting.', src: 'Sahih Muslim 1141' },
    ],
  },
];
