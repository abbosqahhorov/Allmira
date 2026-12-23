import { getStores } from "@/server/catalog";

export async function StoreGrid() {
  return (
    <div className="store-grid">
      {(await getStores()).map((s) => (
        <div key={s.id} className="panel">
          <h3>{s.name}</h3>
          <p>{[s.address, s.landmark].filter(Boolean).join(", ")}</p>
          <p>{s.hours}</p>
          {s.phone && <a className="link" href={`tel:${s.phone}`}>{s.phone}</a>}
          {s.mapUrl && <a className="link" href={s.mapUrl} target="_blank" rel="noreferrer">Xaritada ko'rish</a>}
        </div>
      ))}
    </div>
  );
}
