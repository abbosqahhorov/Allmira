/** Jurnaldagi yozuvlar nomi: tarix sahifasi va hisobotda bir xil */
export const ACTION: Record<string, string> = {
  sign_in: "Boshqaruvga kirdi", password_changed: "Parolini almashtirdi", evening_on: "Kechki hisobotni Telegram'iga uladi", evening_off: "Kechki hisobotni to'xtatdi", second_on: "Kirishda ikkinchi kodni yoqdi", second_off: "Kirishda ikkinchi kodni o'chirdi", second_dropped: "Xodimning ikkinchi kodini o'chirdi", password_reset: "Xodimga yangi parol berdi",
  staff_created: "Xodim qo'shdi", staff_updated: "Xodimni o'zgartirdi", staff_closed: "Xodimning kirishini yopdi", staff_opened: "Xodimning kirishini ochdi",
  product_created: "Tovar ochdi", products_imported: "Excel'dan tovar yukladi", barcodes_assigned: "Shtrix-kod berdi", product_updated: "Tovarni o'zgartirdi", product_active: "Tovarni saytga chiqardi", product_hidden: "Tovarni yashirdi",
  photos_added: "Surat yukladi", photo_removed: "Suratni olib tashladi", video_added: "Video yukladi", stock_corrected: "Qoldiqni qo'lda tuzatdi", discount_set: "Chegirma qo'ydi", discount_removed: "Chegirmani olib tashladi",
  exchange_completed: "Almashtirishni yopdi", cash_accepted: "Kuryerdan pul oldi", inquiry_handled: "Murojaatni yopdi", contacts_saved: "Aloqani o'zgartirdi", store_saved: "Do'konni o'zgartirdi",
  search_words_saved: "Qidiruv lug'atini to'ldirdi", search_words_removed: "Qidiruv lug'atidan o'chirdi", banner_saved: "Bannerni saqladi", banner_shown: "Bannerni saytga chiqardi", banner_hidden: "Bannerni yashirdi", collection_saved: "To'plamni saqladi", ad_created: "Reklama havolasi ochdi",
  question_answered: "Savolga javob berdi", review_moderated: "Fikrni ko'rib chiqdi", receipt_created: "Kirim qildi", count_approved: "Sanoqni tasdiqladi",
  transfer_cancelled: "Ko'chirishni bekor qildi", transfer_missing: "Ko'chirishda kam chiqdi", product_draft: "Tovarni qoralamaga qaytardi",
  telegram_connected: "Telegram botni uladi", telegram_disconnected: "Telegram botni uzdi", telegram_shop_on: "Do'konni Telegram ichida yoqdi", telegram_shop_off: "Do'konni Telegram ichida o'chirdi", telegram_group_set: "Telegram guruhini tanladi",
  look_changed: "Sayt ko'rinishini o'zgartirdi", prices_changed: "Asosiy narxni o'zgartirdi", variants_added: "Yangi rang yoki razmer qo'shdi", variant_shown: "Variantni qayta chiqardi", variant_hidden: "Variantni yashirdi",
  attribute_saved: "Xususiyatlar ro'yxatini o'zgartirdi", attribute_value_deleted: "Ro'yxatdan qiymat o'chirdi", brand_saved: "Brendni saqladi", brand_deleted: "Brendni o'chirdi",
  supplier_saved: "Yetkazib beruvchini saqladi", family_saved: "Ona-bola to'plamini saqladi", family_deleted: "Ona-bola to'plamini o'chirdi", look_saved: "Obrazni saqladi", look_deleted: "Obrazni o'chirdi", backup_made: "Zaxira nusxa oldi", backup_downloaded: "Zaxira nusxani yuklab oldi", site_closed: "Saytni texnik ishlar uchun yopdi", site_opened: "Saytni ochdi", late_saved: "Kechikish chegarasini o'zgartirdi", page_saved: "Sayt matnini o'zgartirdi", page_reset: "Sayt matnini asl holiga qaytardi",
  zone_saved: "Yetkazish hududini saqladi", category_saved: "Kategoriyani saqladi", translations_saved: "Tarjimalarni saqladi", search_codes_saved: "Google va Yandex kodlarini saqladi", category_created: "Kategoriya qo'shdi",
  sign_in_failed: "Kira olmadi", sign_out: "Chiqdi", session_closed: "Qurilmani chiqardi", customer_note_saved: "Mijozga izoh yozdi", ad_saved: "Reklama havolasini o'zgartirdi",
  transfer_sent: "Boshqa do'konga jo'natdi", transfer_received: "Ko'chirilgan tovarni qabul qildi", count_started: "Sanoq boshladi", count_submitted: "Sanoqni tasdiqlashga yubordi",
  exchange_approved: "Almashtirishga ruxsat berdi", exchange_rejected: "Almashtirishni rad etdi", collection_product_added: "To'plamga tovar qo'shdi", collection_product_removed: "To'plamdan tovar oldi",
  rights_changed: "Xodim huquqlarini o'zgartirdi", staff_removed: "Xodimni o'chirdi", promo_saved: "Promo-kodni saqladi", bonus_changed: "Mijoz bonusini o'zgartirdi", bonus_rules_saved: "Bonus qoidalarini o'zgartirdi", reminder_saved: "Savat eslatmasini o'zgartirdi",
};
export const ENTITY = {
  order: "Buyurtma", product: "Tovar", variant: "Qoldiq", receipt: "Kirim", transfer: "Ko'chirish", stock_count: "Sanoq", exchange: "Almashtirish", discount: "Narx va chegirma", category: "Kategoriya",
  staff: "Xodim", customer: "Mijoz", banner: "Banner", collection: "To'plam", look: "Obraz", family: "Ona-bola to'plami", settings: "Sozlamalar", translations: "Tarjimalar", stores: "Do'kon", zone: "Hudud", ad: "Reklama", promo: "Promo-kod",
};
/** Buyurtma holatini shu ishga o'tkazgan xodim nima qilgani */
export const ORDER_ACTION: Record<string, string> = {
  new: "Buyurtma ochdi", confirmed: "Buyurtmani tasdiqladi", picked: "Buyurtmani yig'di", in_transit: "Buyurtmani olib ketdi", ready: "Olib ketishga tayyorladi", delivered: "Buyurtmani topshirdi", failed: "Buyurtmani topshira olmadi", cancelled: "Buyurtmani bekor qildi",
};
