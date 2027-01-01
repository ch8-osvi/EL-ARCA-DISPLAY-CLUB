export async function prepareGuest() {
  if (!("serviceWorker" in navigator)) throw Error();
  const reg = await navigator.serviceWorker.register("/tycoon/offline", {
    scope: "/tycoon",
  });
  await navigator.serviceWorker.ready;
  if (!reg.active) throw Error();
  const urls = performance
    .getEntriesByType("resource")
    .map((e) => e.name)
    .filter((v) => v.startsWith(location.origin + "/_next/static/"));
  const art = [
    "agua",
    "cable",
    "casa",
    "charger",
    "cristal",
    "marble",
    "mica",
    "pelly",
    "planta",
    "tukola",
    "vitrina",
  ].map((v) => v + ".svg");
  const images =
    "back boy carry cart chips cnc coin corner desk fridge girl lock logo-game mostrador noe pay phone rack salon scope shelf soda star step upgrade walk".split(
      " ",
    );
  for (let i = 0; i < 8; i++) images.push("local" + i, "stride" + i);
  const channel = new MessageChannel();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error()), 120000);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      e.data ? resolve() : reject(Error());
    };
    reg.active!.postMessage(
      [
        ...urls,
        ...[...art, ...images.map((v) => v + ".webp")].map(
          (v) => "/elarcagame/" + v,
        ),
      ],
      [channel.port2],
    );
  });
}
