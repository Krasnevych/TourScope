export type RegionCode =
  | 'UA-71' // Cherkasy Oblast
  | 'UA-74' // Chernihiv Oblast
  | 'UA-77' // Chernivtsi Oblast
  | 'UA-12' // Dnipropetrovsk Oblast
  | 'UA-14' // Donetsk Oblast
  | 'UA-26' // Ivano-Frankivsk Oblast
  | 'UA-63' // Kharkiv Oblast
  | 'UA-65' // Kherson Oblast
  | 'UA-68' // Khmelnytskyi Oblast
  | 'UA-35' // Kirovohrad Oblast
  | 'UA-30' // Kyiv City (special)
  | 'UA-32' // Kyiv Oblast
  | 'UA-09' // Luhansk Oblast
  | 'UA-46' // Lviv Oblast
  | 'UA-48' // Mykolaiv Oblast
  | 'UA-51' // Odessa Oblast
  | 'UA-53' // Poltava Oblast
  | 'UA-56' // Rivne Oblast
  | 'UA-59' // Sumy Oblast
  | 'UA-61' // Ternopil Oblast
  | 'UA-05' // Vinnytsia Oblast
  | 'UA-07' // Volyn Oblast
  | 'UA-21' // Zakarpattia Oblast
  | 'UA-23' // Zaporizhzhia Oblast
  | 'UA-18' // Zhytomyr Oblast

export interface RegionMeta {
  code: RegionCode
  name: string
  nameUk: string
  area: number
  population: number
}
