/**
 * Hamma xaridorga umumiy natija. Xaridor ko'p bo'lsa, katalog har sahifa uchun qaytadan yuklanmaydi va yig'ilmaydi.
 * Har necha soniyada faqat belgi (version) so'raladi, u o'zgargan bo'lsagina hammasi qayta yuklanadi.
 * Shu paytda so'raganlar bitta yuklashni birga kutadi. Buyurtma ochilganda narx va qoldiq baribir bazadan tekshiriladi.
 */
type Options<T> = {
  /** O'zgarish ko'pi bilan shuncha soniyada ko'rinadi */
  check: number;
  version: () => Promise<string>;
  /** Belgi o'zgarmasa ham shu vaqtdan keyin yangilanadi: chegirma boshlanishi yoki tugashi kabi */
  freshUntil: (value: T, now: number) => number;
};
type Kept<T> = { value: T; version: string; settled: boolean; checkAt: number; until: number };

export function shared<T>(load: () => Promise<T>, { check, version, freshUntil }: Options<T>): () => Promise<T> {
  // Testda har qadam bazani o'zgartiradi, belgini kutib turilmaydi
  if (process.env.NODE_ENV === "test") return load;
  let kept: Kept<T> | null = null;
  let running: Promise<T> | null = null;

  async function renew() {
    // Belgi yuklashdan oldin olinadi: yuklash paytidagi o'zgarish keyingi tekshiruvda bilinadi
    const now = await version(), same = kept?.version === now;
    if (!kept || kept.until <= Date.now() || !same || !kept.settled) {
      const value = await load(), at = Date.now();
      // Belgi tranzaksiya yakunidan oldin oshadi, shuning uchun o'zgarishdan keyin yana bir marta yuklanadi
      kept = { value, version: now, settled: !kept || same, checkAt: 0, until: freshUntil(value, at) };
    }
    kept.checkAt = Date.now() + check * 1000;
    return kept.value;
  }

  return () => {
    if (kept && kept.checkAt > Date.now()) return Promise.resolve(kept.value);
    return (running ??= renew().finally(() => { running = null; }));
  };
}
