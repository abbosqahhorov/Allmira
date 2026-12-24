import { getStores } from "@/server/catalog";
import { Icon } from "../icon";
import { Link } from "./i18n";
import { getT } from "@/server/i18n";

export async function StoreGrid() {
  const t = await getT();
  return (
    <div className="store-grid">
      {(await getStores()).map((s) => (
        <div key={s.id}>
          <Icon name="store" />
          <b>{s.name}</b>
          <span>{[s.address, s.landmark].filter(Boolean).join(", ")}</span>
          <span>{s.hours}</span>
          {s.phone && <a className="link" href={`tel:${s.phone}`}>{s.phone}</a>}
          <Link className="link" href={`/dokonlar/${s.id}`}>{t("Batafsil")}</Link>
        </div>
      ))}
    </div>
  );
}
