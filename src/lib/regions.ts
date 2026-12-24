/** O'zbekiston viloyatlari, tuman va shaharlari. Buyurtma qayerga ketgani shu nomlar bo'yicha hisoblanadi */
const list = (text: string) => text.split(", ");

export const REGIONS: Record<string, string[]> = {
  "Toshkent shahri": list("Bektemir tumani, Chilonzor tumani, Mirobod tumani, Mirzo Ulug'bek tumani, Olmazor tumani, Sergeli tumani, Shayxontohur tumani, Uchtepa tumani, Yakkasaroy tumani, Yangihayot tumani, Yashnobod tumani, Yunusobod tumani"),
  "Toshkent viloyati": list("Angren shahri, Bekobod shahri, Chirchiq shahri, Nurafshon shahri, Ohangaron shahri, Olmaliq shahri, Yangiyo'l shahri, Bekobod tumani, Bo'ka tumani, Bo'stonliq tumani, Chinoz tumani, Ohangaron tumani, Oqqo'rg'on tumani, O'rta Chirchiq tumani, Parkent tumani, Piskent tumani, Qibray tumani, Quyi Chirchiq tumani, Toshkent tumani, Yangiyo'l tumani, Yuqori Chirchiq tumani, Zangiota tumani"),
  "Andijon viloyati": list("Andijon shahri, Xonobod shahri, Andijon tumani, Asaka tumani, Baliqchi tumani, Bo'ston tumani, Buloqboshi tumani, Izboskan tumani, Jalaquduq tumani, Marhamat tumani, Oltinko'l tumani, Paxtaobod tumani, Qo'rg'ontepa tumani, Shahrixon tumani, Ulug'nor tumani, Xo'jaobod tumani"),
  "Buxoro viloyati": list("Buxoro shahri, Kogon shahri, Buxoro tumani, G'ijduvon tumani, Jondor tumani, Kogon tumani, Olot tumani, Peshku tumani, Qorako'l tumani, Qorovulbozor tumani, Romitan tumani, Shofirkon tumani, Vobkent tumani"),
  "Farg'ona viloyati": list("Farg'ona shahri, Marg'ilon shahri, Qo'qon shahri, Quvasoy shahri, Bag'dod tumani, Beshariq tumani, Buvayda tumani, Dang'ara tumani, Farg'ona tumani, Furqat tumani, Oltiariq tumani, O'zbekiston tumani, Qo'shtepa tumani, Quva tumani, Rishton tumani, So'x tumani, Toshloq tumani, Uchko'prik tumani, Yozyovon tumani"),
  "Jizzax viloyati": list("Jizzax shahri, Arnasoy tumani, Baxmal tumani, Do'stlik tumani, Forish tumani, G'allaorol tumani, Mirzacho'l tumani, Paxtakor tumani, Sharof Rashidov tumani, Yangiobod tumani, Zafarobod tumani, Zarbdor tumani, Zomin tumani"),
  "Namangan viloyati": list("Namangan shahri, Chortoq tumani, Chust tumani, Kosonsoy tumani, Mingbuloq tumani, Namangan tumani, Norin tumani, Pop tumani, To'raqo'rg'on tumani, Uchqo'rg'on tumani, Uychi tumani, Yangiqo'rg'on tumani"),
  "Navoiy viloyati": list("Navoiy shahri, Zarafshon shahri, G'ozg'on shahri, Karmana tumani, Konimex tumani, Navbahor tumani, Nurota tumani, Qiziltepa tumani, Tomdi tumani, Uchquduq tumani, Xatirchi tumani"),
  "Qashqadaryo viloyati": list("Qarshi shahri, Shahrisabz shahri, Chiroqchi tumani, Dehqonobod tumani, G'uzor tumani, Kasbi tumani, Kitob tumani, Ko'kdala tumani, Koson tumani, Mirishkor tumani, Muborak tumani, Nishon tumani, Qamashi tumani, Qarshi tumani, Shahrisabz tumani, Yakkabog' tumani"),
  "Qoraqalpog'iston Respublikasi": list("Nukus shahri, Amudaryo tumani, Beruniy tumani, Bo'zatov tumani, Chimboy tumani, Ellikqal'a tumani, Kegeyli tumani, Mo'ynoq tumani, Nukus tumani, Qanliko'l tumani, Qo'ng'irot tumani, Qorao'zak tumani, Shumanay tumani, Taxiatosh tumani, Taxtako'pir tumani, To'rtko'l tumani, Xo'jayli tumani"),
  "Samarqand viloyati": list("Samarqand shahri, Kattaqo'rg'on shahri, Bulung'ur tumani, Ishtixon tumani, Jomboy tumani, Kattaqo'rg'on tumani, Narpay tumani, Nurobod tumani, Oqdaryo tumani, Pastdarg'om tumani, Paxtachi tumani, Payariq tumani, Qo'shrabot tumani, Samarqand tumani, Toyloq tumani, Urgut tumani"),
  "Sirdaryo viloyati": list("Guliston shahri, Shirin shahri, Yangiyer shahri, Boyovut tumani, Guliston tumani, Mirzaobod tumani, Oqoltin tumani, Sardoba tumani, Sayxunobod tumani, Sirdaryo tumani, Xovos tumani"),
  "Surxondaryo viloyati": list("Termiz shahri, Angor tumani, Bandixon tumani, Boysun tumani, Denov tumani, Jarqo'rg'on tumani, Muzrabot tumani, Oltinsoy tumani, Qiziriq tumani, Qumqo'rg'on tumani, Sariosiyo tumani, Sherobod tumani, Sho'rchi tumani, Termiz tumani, Uzun tumani"),
  "Xorazm viloyati": list("Urganch shahri, Xiva shahri, Bog'ot tumani, Gurlan tumani, Hazorasp tumani, Qo'shko'pir tumani, Shovot tumani, Tuproqqal'a tumani, Urganch tumani, Xiva tumani, Xonqa tumani, Yangiariq tumani, Yangibozor tumani"),
};
export const REGION_NAMES = Object.keys(REGIONS);

export type Place = { region: string; district: string };
/** Hudud sozlamasida yozilgani o'zgarmaydi, bo'sh qolganini xaridor tanlaydi */
export const placeOf = (zone: Place, chosen: Place): Place => {
  const region = zone.region || chosen.region;
  return { region, district: zone.district || (region === chosen.region || !chosen.region ? chosen.district : "") };
};
export const isPlace = ({ region, district }: Place) => Object.hasOwn(REGIONS, region) && REGIONS[region]!.includes(district);
