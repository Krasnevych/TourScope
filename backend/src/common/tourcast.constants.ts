export const MARTIAL_LAW_GAP = {
  start: new Date('2021-01-01T00:00:00.000Z'),
  end: new Date('2022-12-31T23:59:59.999Z'),
} as const

export const GAP_NOTE =
  'Дані туристичної статистики за 2021-2022 роки не оприлюднювалися через воєнний стан.'

export interface OblastMeta {
  id: string
  nameUk: string
  nameEn: string
  capitalCity: string
  latitude: number
  longitude: number
}

export const OBLASTS: OblastMeta[] = [
  {
    id: 'vinnytsia',
    nameUk: 'Вінницька область',
    nameEn: 'Vinnytsia Oblast',
    capitalCity: 'Вінниця',
    latitude: 49.233,
    longitude: 28.468,
  },
  {
    id: 'volyn',
    nameUk: 'Волинська область',
    nameEn: 'Volyn Oblast',
    capitalCity: 'Луцьк',
    latitude: 50.747,
    longitude: 25.325,
  },
  {
    id: 'dnipro',
    nameUk: 'Дніпропетровська область',
    nameEn: 'Dnipro Oblast',
    capitalCity: 'Дніпро',
    latitude: 48.465,
    longitude: 35.046,
  },
  {
    id: 'donetsk',
    nameUk: 'Донецька область',
    nameEn: 'Donetsk Oblast',
    capitalCity: 'Краматорськ',
    latitude: 48.732,
    longitude: 37.583,
  },
  {
    id: 'zhytomyr',
    nameUk: 'Житомирська область',
    nameEn: 'Zhytomyr Oblast',
    capitalCity: 'Житомир',
    latitude: 50.255,
    longitude: 28.658,
  },
  {
    id: 'zakarpattia',
    nameUk: 'Закарпатська область',
    nameEn: 'Zakarpattia Oblast',
    capitalCity: 'Ужгород',
    latitude: 48.621,
    longitude: 22.288,
  },
  {
    id: 'zaporizhzhia',
    nameUk: 'Запорізька область',
    nameEn: 'Zaporizhzhia Oblast',
    capitalCity: 'Запоріжжя',
    latitude: 47.839,
    longitude: 35.14,
  },
  {
    id: 'ivano-frankivsk',
    nameUk: 'Івано-Франківська область',
    nameEn: 'Ivano-Frankivsk Oblast',
    capitalCity: 'Івано-Франківськ',
    latitude: 48.922,
    longitude: 24.711,
  },
  {
    id: 'kyiv-oblast',
    nameUk: 'Київська область',
    nameEn: 'Kyiv Oblast',
    capitalCity: 'Київ',
    latitude: 50.401,
    longitude: 30.253,
  },
  {
    id: 'kirovohrad',
    nameUk: 'Кіровоградська область',
    nameEn: 'Kirovohrad Oblast',
    capitalCity: 'Кропивницький',
    latitude: 48.508,
    longitude: 32.262,
  },
  {
    id: 'luhansk',
    nameUk: 'Луганська область',
    nameEn: 'Luhansk Oblast',
    capitalCity: 'Сіверськодонецьк',
    latitude: 48.948,
    longitude: 38.492,
  },
  {
    id: 'lviv',
    nameUk: 'Львівська область',
    nameEn: 'Lviv Oblast',
    capitalCity: 'Львів',
    latitude: 49.842,
    longitude: 24.031,
  },
  {
    id: 'mykolaiv',
    nameUk: 'Миколаївська область',
    nameEn: 'Mykolaiv Oblast',
    capitalCity: 'Миколаїв',
    latitude: 46.975,
    longitude: 31.994,
  },
  {
    id: 'odesa',
    nameUk: 'Одеська область',
    nameEn: 'Odesa Oblast',
    capitalCity: 'Одеса',
    latitude: 46.469,
    longitude: 30.74,
  },
  {
    id: 'poltava',
    nameUk: 'Полтавська область',
    nameEn: 'Poltava Oblast',
    capitalCity: 'Полтава',
    latitude: 49.593,
    longitude: 34.54,
  },
  {
    id: 'rivne',
    nameUk: 'Рівненська область',
    nameEn: 'Rivne Oblast',
    capitalCity: 'Рівне',
    latitude: 50.619,
    longitude: 26.251,
  },
  {
    id: 'sumy',
    nameUk: 'Сумська область',
    nameEn: 'Sumy Oblast',
    capitalCity: 'Суми',
    latitude: 50.908,
    longitude: 34.8,
  },
  {
    id: 'ternopil',
    nameUk: 'Тернопільська область',
    nameEn: 'Ternopil Oblast',
    capitalCity: 'Тернопіль',
    latitude: 49.553,
    longitude: 25.594,
  },
  {
    id: 'kharkiv',
    nameUk: 'Харківська область',
    nameEn: 'Kharkiv Oblast',
    capitalCity: 'Харків',
    latitude: 49.993,
    longitude: 36.23,
  },
  {
    id: 'kherson',
    nameUk: 'Херсонська область',
    nameEn: 'Kherson Oblast',
    capitalCity: 'Херсон',
    latitude: 46.636,
    longitude: 32.617,
  },
  {
    id: 'khmelnytskyi',
    nameUk: 'Хмельницька область',
    nameEn: 'Khmelnytskyi Oblast',
    capitalCity: 'Хмельницький',
    latitude: 49.423,
    longitude: 26.987,
  },
  {
    id: 'cherkasy',
    nameUk: 'Черкаська область',
    nameEn: 'Cherkasy Oblast',
    capitalCity: 'Черкаси',
    latitude: 49.444,
    longitude: 32.06,
  },
  {
    id: 'chernivtsi',
    nameUk: 'Чернівецька область',
    nameEn: 'Chernivtsi Oblast',
    capitalCity: 'Чернівці',
    latitude: 48.292,
    longitude: 25.935,
  },
  {
    id: 'chernihiv',
    nameUk: 'Чернігівська область',
    nameEn: 'Chernihiv Oblast',
    capitalCity: 'Чернігів',
    latitude: 51.498,
    longitude: 31.289,
  },
  {
    id: 'kyiv-city',
    nameUk: 'Київ',
    nameEn: 'Kyiv City',
    capitalCity: 'Київ',
    latitude: 50.45,
    longitude: 30.523,
  },
]

export const OBLAST_IDS = new Set(OBLASTS.map((oblast) => oblast.id))

export function isMartialLawGapMonth(year: number, month: number): boolean {
  return year >= 2021 && year <= 2022 && month >= 1 && month <= 12
}
